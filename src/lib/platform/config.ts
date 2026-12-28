import type { Prisma } from "@/generated/prisma/client";
import { ConfigArea } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";

/** Every documented key and default from docs/hris/03-platform.md §6. */
export const DEFAULT_CONFIG: Partial<
  Record<ConfigArea, Record<string, unknown>>
> = {
  ORGANIZATION: {
    max_org_depth: 5,
  },
  EMPLOYMENT: {
    probation_default_days: 90,
    contract_alert_window: { amount: 30, unit: "DAYS" },
    working_week: [1, 2, 3, 4, 5],
    self_service_fields: [
      "phone",
      "address",
      "emergencyContact",
      "education",
      "photo",
    ],
    onboarding_gate_activation: false,
    allowed_email_domains: [],
  },
  ATTENDANCE: {
    late_tolerance_minutes: 0,
    photo_required: true,
    geofence_radius_m: 150,
    correction_window_days: 7,
    wfh_enabled: true,
    wfh_quota_period: "MONTHLY",
    wfh_monthly_quota_days: 4,
    wfh_weekly_quota_days: 1,
    holidays: [],
    offline_enabled: false,
    device_registry: [],
  },
  LEAVE: {
    approval_tiers: ["MANAGER", "HRD"],
    carry_forward_default_pct: 50,
    carry_forward_expiry: "03-31",
    allow_backdated: true,
  },
  PAYROLL: {
    proration_method: "WORKING_DAYS",
    tax_method: "TER_MONTHLY",
    ptkp_table: {
      "TK/0": 54000000,
      "TK/1": 58500000,
      "TK/2": 63000000,
      "TK/3": 67500000,
      "K/0": 58500000,
      "K/1": 63000000,
      "K/2": 67500000,
      "K/3": 72000000,
    },
    ter_table: [
      { min: 0, max: 5400000, rate: 0 },
      { min: 5400001, max: 5650000, rate: 0.0025 },
      { min: 5650001, max: 15000000, rate: 0.02 },
      { min: 15000001, max: 50000000, rate: 0.05 },
      { min: 50000001, max: null, rate: 0.07 },
    ],
    bpjs_rates: {
      kesehatan: { employee: 0.01, employer: 0.04, cap: 12000000 },
      jht: { employee: 0.02, employer: 0.037 },
      jp: { employee: 0.01, employer: 0.02, cap: 10000000 },
    },
    payslip_password_policy: "LAST4_NIK",
    payment_enabled: false,
    monthlyization_method: "MONTHLY",
    variance_threshold: 0.1,
  },
  HIRING: {
    sources: ["CAREER_PORTAL", "REFERRAL", "JOB_BOARD", "SOCIAL", "OTHER"],
    default_pipeline: [
      "APPLIED",
      "SCREENING",
      "INTERVIEW",
      "ASSESSMENT",
      "USER_REVIEW",
      "OFFER",
      "HIRED",
    ],
    offer_expiry_days: 7,
    public_stage_labels: {
      applied: "Diterima",
      screening: "Sedang ditinjau",
      interview: "Wawancara",
      offer: "Penawaran",
      hired: "Diterima kerja",
      rejected: "Belum sesuai",
      withdrawn: "Dibatalkan",
    },
  },
  PERFORMANCE: {
    rating_scale: 5,
    default_weights: { kpi: 70, competency: 30 },
    calibration_enabled: false,
    enable_360: false,
    allow_ten_point_scale: false,
    peer_anonymous: true,
  },
  NOTIFICATION: {
    email_enabled: false,
  },
  DOCUMENTS: {
    max_upload_mb: 10,
    export_retention_hours: 24,
  },
};

const CONFIG_CACHE_TTL_MS = 30_000;
type ConfigCacheEntry = { value: unknown; expiresAt: number };
const configCache = new Map<string, ConfigCacheEntry>();

function cacheKey(
  tenantId: string,
  companyId: string | null,
  area: ConfigArea,
  key: string,
): string {
  return [tenantId, companyId ?? "*", area, key].join("|");
}

/** Clears all cached config values, or only those for one tenant. */
export function invalidateConfigCache(tenantId?: string): void {
  if (!tenantId) {
    configCache.clear();
    return;
  }
  const prefix = `${tenantId}|`;
  for (const key of configCache.keys()) {
    if (key.startsWith(prefix)) configCache.delete(key);
  }
}

export function isConfigArea(value: unknown): value is ConfigArea {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(ConfigArea, value)
  );
}

function hasDefault(area: ConfigArea, key: string): boolean {
  const areaDefaults = DEFAULT_CONFIG[area];
  return (
    areaDefaults !== undefined &&
    Object.prototype.hasOwnProperty.call(areaDefaults, key)
  );
}

function cloneValue<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function defaultValue(area: ConfigArea, key: string): unknown | undefined {
  if (!hasDefault(area, key)) return undefined;
  return cloneValue(DEFAULT_CONFIG[area]?.[key]);
}

function assertJsonSerializable(value: unknown, path = "value"): void {
  if (value === null) return;
  const kind = typeof value;
  if (kind === "string" || kind === "boolean") return;
  if (kind === "number") {
    if (!Number.isFinite(value as number)) {
      throw domainError("VALIDATION_FAILED", {
        [path]: "must_be_finite_number",
      });
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertJsonSerializable(item, `${path}[${index}]`),
    );
    return;
  }
  if (kind === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw domainError("VALIDATION_FAILED", {
        [path]: "must_be_json_serializable",
      });
    }
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      assertJsonSerializable(item, `${path}.${key}`);
    }
    return;
  }
  throw domainError("VALIDATION_FAILED", {
    [path]: "must_be_json_serializable",
  });
}

function matchesDefaultType(defaultValue: unknown, value: unknown): boolean {
  if (defaultValue === null) return true;
  if (Array.isArray(defaultValue)) {
    if (!Array.isArray(value)) return false;
    if (defaultValue.length === 0) return true;
    return value.every((item) => {
      const probe = defaultValue[0];
      if (Array.isArray(probe) || (probe && typeof probe === "object")) {
        return item !== null && typeof item === "object";
      }
      return typeof item === typeof probe;
    });
  }
  if (typeof defaultValue === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (typeof defaultValue === "string") return typeof value === "string";
  if (typeof defaultValue === "boolean") return typeof value === "boolean";
  if (typeof defaultValue === "object") {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  return false;
}

function validateConfigValue(
  area: ConfigArea,
  key: string,
  value: unknown,
  reason: string | null,
): void {
  assertJsonSerializable(value);
  if (hasDefault(area, key)) {
    const fallback = DEFAULT_CONFIG[area]?.[key];
    if (!matchesDefaultType(fallback, value)) {
      throw domainError("VALIDATION_FAILED", {
        value: "type_mismatch_with_default",
      });
    }
    return;
  }
  if (!reason) {
    throw domainError("VALIDATION_FAILED", {
      key: "unknown_config_key_requires_reason",
    });
  }
}

async function readConfigValue(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string | null,
  area: ConfigArea,
  key: string,
  at: Date,
): Promise<{ found: boolean; value: unknown }> {
  const orderBy: Prisma.ConfigEntryOrderByWithRelationInput[] = [
    { effectiveFrom: "desc" },
    { createdAt: "desc" },
    { id: "desc" },
  ];
  const whereBase = {
    tenantId,
    area,
    key,
    effectiveFrom: { lte: at },
  };
  if (companyId) {
    const companyRow = await db.configEntry.findFirst({
      where: { ...whereBase, companyId },
      orderBy,
    });
    if (companyRow) return { found: true, value: companyRow.value };
  }
  const tenantRow = await db.configEntry.findFirst({
    where: { ...whereBase, companyId: null },
    orderBy,
  });
  if (tenantRow) return { found: true, value: tenantRow.value };
  return { found: false, value: undefined };
}

/**
 * Resolves the effective value: company row over tenant row, then the code
 * default. Unknown keys resolve to null.
 */
export async function getConfig<T = unknown>(
  tenantId: string,
  companyId: string | null,
  area: ConfigArea | string,
  key: string,
  tx?: Prisma.TransactionClient,
): Promise<T | null> {
  if (!isConfigArea(area) || typeof key !== "string" || key.length === 0) {
    return null;
  }
  if (typeof tenantId !== "string" || tenantId.length === 0) {
    const fallback = defaultValue(area, key);
    return fallback === undefined ? null : (fallback as T);
  }
  const normalizedCompanyId = companyId ?? null;
  const cache = cacheKey(tenantId, normalizedCompanyId, area, key);
  // A caller-supplied transaction may hold uncommitted rows that could roll
  // back; never read or write the shared cache from that transaction.
  const useCache = tx === undefined;
  if (useCache) {
    const cached = configCache.get(cache);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T;
    }
  }
  const db = tx ?? getPlatformPrisma();
  const resolved = await readConfigValue(
    db,
    tenantId,
    normalizedCompanyId,
    area,
    key,
    new Date(),
  );
  let value: unknown;
  if (resolved.found) {
    value = resolved.value;
  } else {
    const fallback = defaultValue(area, key);
    if (fallback === undefined) return null;
    value = fallback;
  }
  if (useCache) {
    configCache.set(cache, {
      value,
      expiresAt: Date.now() + CONFIG_CACHE_TTL_MS,
    });
  }
  return value as T;
}

export async function getConfigValue<T = unknown>(
  tenantId: string,
  companyId: string | null,
  area: ConfigArea | string,
  key: string,
  tx?: Prisma.TransactionClient,
): Promise<T | null> {
  return getConfig<T>(tenantId, companyId, area, key, tx);
}

export async function requireConfig<T = unknown>(
  tenantId: string,
  companyId: string | null,
  area: ConfigArea | string,
  key: string,
  tx?: Prisma.TransactionClient,
): Promise<T> {
  const value = await getConfig<T>(tenantId, companyId, area, key, tx);
  if (value === null) {
    throw domainError(
      "NOT_FOUND",
      { config: `${String(area)}.${key}` },
      `Unknown configuration key ${String(area)}.${key}.`,
    );
  }
  return value;
}

export type SetConfigInput = {
  area: ConfigArea | string;
  key: string;
  value: unknown;
  companyId?: string | null;
  effectiveFrom?: Date | string;
  reason?: string | null;
};

function parseEffectiveFrom(value: Date | string | undefined): Date {
  if (value === undefined) return new Date();
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", {
      effectiveFrom: "must_be_a_valid_date",
    });
  }
  return parsed;
}

/**
 * Configuration writes normally require `hris.config.manage`. Attendance
 * Admin may manage ATTENDANCE policy keys through `hris.attendance.policy.manage`.
 */
export function requireConfigPermission(
  actor: ActorContext,
  input: {
    area?: string;
    companyId?: string | null;
    operation: "read" | "write";
  },
): void {
  const companyId = input.companyId ?? null;
  const resource = { tenantId: actor.tenantId, companyId };
  if (can(actor, "hris.config.manage", resource)) return;
  if (
    input.area === "ATTENDANCE" &&
    can(actor, "hris.attendance.policy.manage", resource)
  ) {
    return;
  }
  if (
    input.area === "LEAVE" &&
    can(actor, "hris.leave.policy.manage", resource)
  ) {
    return;
  }
  // Preserve the canonical error code/message from the primary permission.
  requirePermission(actor, "hris.config.manage", resource);
}

export async function setConfig(
  actor: ActorContext,
  input: SetConfigInput,
  tx?: Prisma.TransactionClient,
) {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot change configuration.",
    );
  }
  if (!isConfigArea(input.area)) {
    throw domainError("VALIDATION_FAILED", { area: "invalid_config_area" });
  }
  const area = input.area;
  if (area === "WORKFLOW") {
    throw domainError("VALIDATION_FAILED", {
      area: "workflow_config_uses_workflow_definitions",
    });
  }
  const key = typeof input.key === "string" ? input.key.trim() : "";
  if (key.length === 0) {
    throw domainError("VALIDATION_FAILED", { key: "must_not_be_empty" });
  }
  const companyId = input.companyId ?? null;
  requireConfigPermission(actor, {
    area,
    companyId,
    operation: "write",
  });
  const reason =
    typeof input.reason === "string" && input.reason.trim().length > 0
      ? input.reason.trim()
      : null;
  validateConfigValue(area, key, input.value, reason);
  const effectiveFrom = parseEffectiveFrom(input.effectiveFrom);

  const run = async (db: Prisma.TransactionClient) => {
    if (companyId) {
      const company = await db.company.findFirst({
        where: { id: companyId, tenantId: actor.tenantId },
        select: { id: true },
      });
      if (!company) {
        throw domainError("TENANT_SCOPE_VIOLATION", {
          companyId: "not_in_tenant",
        });
      }
    }
    const previous = await readConfigValue(
      db,
      actor.tenantId,
      companyId,
      area,
      key,
      effectiveFrom,
    );
    const entry = await db.configEntry.create({
      data: {
        tenantId: actor.tenantId,
        companyId,
        area,
        key,
        value: toJsonValue(input.value),
        effectiveFrom,
        createdBy: actor.userId,
        reason,
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId,
      action: "CONFIG_UPDATED",
      entityType: "ConfigEntry",
      entityId: entry.id,
      before: previous.found
        ? {
            area,
            key,
            companyId,
            value: previous.value,
            effectiveFrom: effectiveFrom.toISOString(),
          }
        : null,
      after: {
        area,
        key,
        companyId,
        value: input.value,
        effectiveFrom: effectiveFrom.toISOString(),
        reason,
      },
      reason,
    });
    return entry;
  };

  const entry = tx
    ? await run(tx)
    : await getPlatformPrisma().$transaction(run);
  invalidateConfigCache(actor.tenantId);
  return entry;
}

export type ListConfigFilter = {
  area?: ConfigArea | string;
  key?: string;
  companyId?: string | null;
  limit?: number;
  cursor?: string;
};

export async function listConfig(
  actor: ActorContext,
  filter: ListConfigFilter = {},
  tx?: Prisma.TransactionClient,
) {
  if (filter.area !== undefined && !isConfigArea(filter.area)) {
    throw domainError("VALIDATION_FAILED", { area: "invalid_config_area" });
  }
  requireConfigPermission(actor, {
    area: filter.area,
    companyId: filter.companyId ?? null,
    operation: "read",
  });
  const db = tx ?? getPlatformPrisma();
  const where: Prisma.ConfigEntryWhereInput = { tenantId: actor.tenantId };
  if (filter.area !== undefined) where.area = filter.area;
  if (filter.key) where.key = filter.key;
  if (filter.companyId !== undefined) {
    where.companyId = filter.companyId;
  } else {
    where.OR = [
      { companyId: null },
      { companyId: { in: actor.companyIds ?? [] } },
    ];
  }
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 200);
  const rows = await db.configEntry.findMany({
    where,
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data,
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}
