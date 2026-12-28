import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { toLeaveNumber } from "@/lib/attendance/leave-calc";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, can } from "@/lib/identity/authorize";
import { requireConfigPermission, getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { assertEmployeeAccessible, type AttendanceDb } from "./context";
import { normalizeWfhQuotaPeriod, type WfhQuotaPeriodValue } from "./wfh-quota";
import {
  dateOnlyStringFromUtcDate,
  localDateString,
  parseDateOnlyString,
  utcDateFromDateOnly,
} from "./time";

export type EmployeeWfhPolicySnapshot = {
  today: string;
  effective: EffectiveWfhPolicy;
  history: EmployeeWfhPolicyView[];
};

export type EmployeeWfhPolicyView = {
  id: string;
  employeeId: string;
  effectiveFrom: string;
  wfhEnabled: boolean | null;
  quotaPeriod: WfhQuotaPeriodValue | null;
  quotaDays: number | null;
  reason: string;
  createdBy: string;
  createdAt: string;
};

export type EffectiveWfhPolicy = {
  enabled: boolean;
  quotaPeriod: WfhQuotaPeriodValue;
  quotaDays: number;
  source: "EMPLOYEE" | "POLICY";
  override: EmployeeWfhPolicyView | null;
};

export type EmployeeLeaveQuotaOverrideView = {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  periodYear: number;
  annualQuota: number;
  reason: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};

type WfhPolicyRow = {
  id: string;
  employeeId: string;
  effectiveFrom: Date;
  wfhEnabled: boolean | null;
  quotaPeriod: "MONTHLY" | "WEEKLY" | null;
  quotaDays: number | null;
  reason: string;
  createdBy: string;
  createdAt: Date;
};

type LeaveOverrideRow = {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  periodYear: number;
  annualQuota: unknown;
  reason: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  version: number;
};

function serializeWfhPolicy(row: WfhPolicyRow): EmployeeWfhPolicyView {
  return {
    id: row.id,
    employeeId: row.employeeId,
    effectiveFrom: dateOnlyStringFromUtcDate(row.effectiveFrom),
    wfhEnabled: row.wfhEnabled,
    quotaPeriod: row.quotaPeriod
      ? normalizeWfhQuotaPeriod(row.quotaPeriod)
      : null,
    quotaDays: row.quotaDays,
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeLeaveOverride(
  row: LeaveOverrideRow,
): EmployeeLeaveQuotaOverrideView {
  return {
    id: row.id,
    employeeId: row.employeeId,
    leaveTypeId: row.leaveTypeId,
    periodYear: row.periodYear,
    annualQuota: toLeaveNumber(row.annualQuota),
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

function assertPolicyWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot change employee policy.",
    );
  }
}

function requireLeaveQuotaPermission(
  actor: ActorContext,
  resource: { tenantId: string; companyId: string | null },
): void {
  if (
    can(actor, "hris.leave.policy.manage", resource) ||
    can(actor, "hris.leave.balance.adjust", resource)
  ) {
    return;
  }
  throw new PermissionError(
    "FORBIDDEN_SCOPE",
    "Missing permission: hris.leave.policy.manage or hris.leave.balance.adjust",
  );
}

function requireDateOnly(value: unknown, field: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!parseDateOnlyString(text)) {
    throw domainError("VALIDATION_FAILED", { [field]: "must_be_a_date" });
  }
  return text;
}

export type WfhPolicyInput = {
  effectiveFrom: string;
  wfhEnabled: boolean | null;
  quotaPeriod: WfhQuotaPeriodValue | null;
  quotaDays: number | null;
  reason: string;
};

function parseWfhPolicyInput(
  input: WfhPolicyInput,
): WfhPolicyInput & { effectiveFromDate: Date } {
  const effectiveFrom = requireDateOnly(input.effectiveFrom, "effectiveFrom");
  const size = typeof input.quotaDays === "number" ? input.quotaDays : null;
  if (size !== null && (!Number.isInteger(size) || size < 0 || size > 31)) {
    throw domainError("VALIDATION_FAILED", {
      quotaDays: "must_be_between_0_and_31",
    });
  }
  if (size !== null && size > 7 && input.quotaPeriod === "WEEKLY") {
    throw domainError("VALIDATION_FAILED", {
      quotaDays: "weekly_must_be_between_0_and_7",
    });
  }
  if (typeof input.wfhEnabled !== "boolean" && input.wfhEnabled !== null) {
    throw domainError("VALIDATION_FAILED", {
      wfhEnabled: "must_be_boolean_or_null",
    });
  }
  const quotaPeriod =
    input.quotaPeriod === null
      ? null
      : input.quotaPeriod === "MONTHLY" || input.quotaPeriod === "WEEKLY"
        ? input.quotaPeriod
        : null;
  if (input.quotaPeriod !== null && quotaPeriod === null) {
    throw domainError("VALIDATION_FAILED", {
      quotaPeriod: "invalid_value",
    });
  }
  if (input.wfhEnabled === null && quotaPeriod === null && size === null) {
    throw domainError("VALIDATION_FAILED", {
      override: "at_least_one_field_required",
    });
  }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length === 0 || reason.length > 500) {
    throw domainError("VALIDATION_FAILED", { reason: "required" });
  }
  return {
    effectiveFrom,
    effectiveFromDate: utcDateFromDateOnly(effectiveFrom),
    wfhEnabled: input.wfhEnabled,
    quotaPeriod,
    quotaDays: size,
    reason,
  };
}

/**
 * Resolves WFH policy for an employee on a work date. Employee overrides win
 * over company/tenant config, including enabling WFH when company disables it.
 */
export async function resolveWfhPolicy(
  db: AttendanceDb,
  employee: { id: string; tenantId: string; companyId: string },
  workDate: string,
): Promise<EffectiveWfhPolicy> {
  const effectiveDate = utcDateFromDateOnly(workDate);
  const overrideRow = await db.employeeWfhPolicy.findFirst({
    where: {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      effectiveFrom: { lte: effectiveDate },
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });
  const [companyEnabled, companyPeriodRaw, monthlyRaw, weeklyRaw] =
    await Promise.all([
      getConfig<boolean>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "wfh_enabled",
        db,
      ),
      getConfig<string>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "wfh_quota_period",
        db,
      ),
      getConfig<number>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "wfh_monthly_quota_days",
        db,
      ),
      getConfig<number>(
        employee.tenantId,
        employee.companyId,
        "ATTENDANCE",
        "wfh_weekly_quota_days",
        db,
      ),
    ]);
  const companyPeriod = normalizeWfhQuotaPeriod(companyPeriodRaw);
  const monthly =
    typeof monthlyRaw === "number" && Number.isFinite(monthlyRaw)
      ? Math.trunc(monthlyRaw)
      : 4;
  const weekly =
    typeof weeklyRaw === "number" && Number.isFinite(weeklyRaw)
      ? Math.trunc(weeklyRaw)
      : 1;
  const quotaPeriod = overrideRow?.quotaPeriod
    ? normalizeWfhQuotaPeriod(overrideRow.quotaPeriod)
    : companyPeriod;
  const companyDays = quotaPeriod === "WEEKLY" ? weekly : monthly;
  const quotaDays =
    overrideRow?.quotaDays !== null && overrideRow?.quotaDays !== undefined
      ? overrideRow.quotaDays
      : companyDays;
  const override = overrideRow ? serializeWfhPolicy(overrideRow) : null;
  return {
    enabled:
      overrideRow?.wfhEnabled !== null && overrideRow?.wfhEnabled !== undefined
        ? overrideRow.wfhEnabled
        : companyEnabled !== false,
    quotaPeriod,
    quotaDays,
    source: override ? "EMPLOYEE" : "POLICY",
    override,
  };
}

export async function getEmployeeWfhPolicySnapshot(
  actor: ActorContext,
  employeeId: string,
): Promise<EmployeeWfhPolicySnapshot> {
  const db = getPlatformPrisma() as unknown as AttendanceDb;
  const employee = await assertEmployeeAccessible(db, actor, employeeId);
  requireConfigPermission(actor, {
    area: "ATTENDANCE",
    companyId: employee.companyId,
    operation: "read",
  });
  const timezone = employee.company?.timezone?.trim() || "Asia/Jakarta";
  const today = localDateString(new Date(), timezone);
  const [effective, rows] = await Promise.all([
    resolveWfhPolicy(db, employee, today),
    db.employeeWfhPolicy.findMany({
      where: { tenantId: actor.tenantId, employeeId: employee.id },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);
  return {
    today,
    effective,
    history: rows.map(serializeWfhPolicy),
  };
}

export async function setEmployeeWfhPolicy(
  actor: ActorContext,
  input: WfhPolicyInput & { employeeId: string },
  options?: {
    tx?: Prisma.TransactionClient;
    idempotencyKey?: string;
    scopeKey?: string;
  },
): Promise<EmployeeWfhPolicyView> {
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertPolicyWritable(actor);
  const parsed = parseWfhPolicyInput(input);
  const employeeId =
    typeof input.employeeId === "string" ? input.employeeId.trim() : "";
  if (!employeeId) {
    throw domainError("VALIDATION_FAILED", { employeeId: "required" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await assertEmployeeAccessible(
      db as unknown as AttendanceDb,
      actor,
      employeeId,
    );
    requireConfigPermission(actor, {
      area: "ATTENDANCE",
      companyId: employee.companyId,
      operation: "write",
    });
    const existing = await db.employeeWfhPolicy.findUnique({
      where: {
        employeeId_effectiveFrom: {
          employeeId: employee.id,
          effectiveFrom: parsed.effectiveFromDate,
        },
      },
    });
    if (existing && existing.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    const data = {
      wfhEnabled: parsed.wfhEnabled,
      quotaPeriod: parsed.quotaPeriod,
      quotaDays: parsed.quotaDays,
      reason: parsed.reason,
      createdBy: actor.userId,
    };
    const saved = existing
      ? await db.employeeWfhPolicy.update({
          where: { id: existing.id },
          data,
        })
      : await db.employeeWfhPolicy.create({
          data: {
            tenantId: actor.tenantId,
            employeeId: employee.id,
            effectiveFrom: parsed.effectiveFromDate,
            ...data,
          },
        });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "EMPLOYEE_WFH_POLICY_UPDATED",
      entityType: "EmployeeWfhPolicy",
      entityId: saved.id,
      before: existing ? serializeWfhPolicy(existing) : null,
      after: serializeWfhPolicy(saved),
      reason: parsed.reason,
    });
    return serializeWfhPolicy(saved);
  };
  if (options?.tx) return run(options.tx);
  return getPlatformPrisma().$transaction(run);
}

export async function listEmployeeWfhPolicies(
  actor: ActorContext,
  employeeId: string,
): Promise<EmployeeWfhPolicyView[]> {
  const db = getPlatformPrisma() as unknown as AttendanceDb;
  const employee = await assertEmployeeAccessible(db, actor, employeeId);
  requireConfigPermission(actor, {
    area: "ATTENDANCE",
    companyId: employee.companyId,
    operation: "read",
  });
  const rows = await db.employeeWfhPolicy.findMany({
    where: { tenantId: actor.tenantId, employeeId: employee.id },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
  return rows.map(serializeWfhPolicy);
}

export type LeaveQuotaOverrideInput = {
  employeeId: string;
  leaveTypeId: string;
  periodYear: number;
  annualQuota: number;
  reason: string;
  expectedVersion?: number;
};

export async function resolveEffectiveLeaveQuota(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    leaveTypeId: string;
    periodYear: number;
    leaveTypeAnnualQuota: unknown;
  },
): Promise<{
  annualQuota: number | null;
  source: "EMPLOYEE" | "LEAVE_TYPE";
  overrideId: string | null;
}> {
  const override = await db.employeeLeaveQuotaOverride.findUnique({
    where: {
      employeeId_leaveTypeId_periodYear: {
        employeeId: input.employeeId,
        leaveTypeId: input.leaveTypeId,
        periodYear: input.periodYear,
      },
    },
    select: { id: true, annualQuota: true, tenantId: true },
  });
  if (override && override.tenantId === input.tenantId) {
    return {
      annualQuota: toLeaveNumber(override.annualQuota),
      source: "EMPLOYEE",
      overrideId: override.id,
    };
  }
  const base =
    input.leaveTypeAnnualQuota === null ||
    input.leaveTypeAnnualQuota === undefined
      ? null
      : toLeaveNumber(input.leaveTypeAnnualQuota);
  return { annualQuota: base, source: "LEAVE_TYPE", overrideId: null };
}

export async function listEmployeeLeaveQuotaOverrides(
  actor: ActorContext,
  employeeId: string,
): Promise<EmployeeLeaveQuotaOverrideView[]> {
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = getPlatformPrisma() as unknown as AttendanceDb;
  const employee = await assertEmployeeAccessible(db, actor, employeeId);
  requireLeaveQuotaPermission(actor, {
    tenantId: actor.tenantId,
    companyId: employee.companyId,
  });
  const rows = await db.employeeLeaveQuotaOverride.findMany({
    where: { tenantId: actor.tenantId, employeeId: employee.id },
    orderBy: [{ periodYear: "desc" }, { leaveTypeId: "asc" }, { id: "asc" }],
    take: 500,
  });
  return rows.map(serializeLeaveOverride);
}

export async function setEmployeeLeaveQuotaOverride(
  actor: ActorContext,
  input: LeaveQuotaOverrideInput,
  options?: { tx?: Prisma.TransactionClient },
): Promise<EmployeeLeaveQuotaOverrideView> {
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  assertPolicyWritable(actor);
  const employeeId =
    typeof input.employeeId === "string" ? input.employeeId.trim() : "";
  const leaveTypeId =
    typeof input.leaveTypeId === "string" ? input.leaveTypeId.trim() : "";
  if (!employeeId) {
    throw domainError("VALIDATION_FAILED", { employeeId: "required" });
  }
  if (!leaveTypeId) {
    throw domainError("VALIDATION_FAILED", { leaveTypeId: "required" });
  }
  const periodYear = Number(input.periodYear);
  if (!Number.isInteger(periodYear) || periodYear < 1900 || periodYear > 2200) {
    throw domainError("VALIDATION_FAILED", {
      periodYear: "must_be_between_1900_and_2200",
    });
  }
  const annualQuota = Number(input.annualQuota);
  if (!Number.isFinite(annualQuota) || annualQuota < 0 || annualQuota > 366) {
    throw domainError("VALIDATION_FAILED", {
      annualQuota: "must_be_between_0_and_366",
    });
  }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length === 0 || reason.length > 500) {
    throw domainError("VALIDATION_FAILED", { reason: "required" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await assertEmployeeAccessible(
      db as unknown as AttendanceDb,
      actor,
      employeeId,
    );
    requireLeaveQuotaPermission(actor, {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    const leaveType = await db.leaveType.findUnique({
      where: { id: leaveTypeId },
      select: { id: true, tenantId: true },
    });
    if (!leaveType)
      throw domainError("NOT_FOUND", { leaveTypeId: "not_found" });
    if (leaveType.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    const existing = await db.employeeLeaveQuotaOverride.findUnique({
      where: {
        employeeId_leaveTypeId_periodYear: {
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodYear,
        },
      },
    });
    if (
      existing &&
      typeof input.expectedVersion === "number" &&
      existing.version !== input.expectedVersion
    ) {
      throw domainError("CONFLICT_STATE", { version: "stale" });
    }
    const saved = existing
      ? await db.employeeLeaveQuotaOverride.update({
          where: { id: existing.id },
          data: {
            annualQuota,
            reason,
            version: { increment: 1 },
          },
        })
      : await db.employeeLeaveQuotaOverride.create({
          data: {
            tenantId: actor.tenantId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            periodYear,
            annualQuota,
            reason,
            createdBy: actor.userId,
          },
        });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: employee.companyId,
      action: "EMPLOYEE_LEAVE_QUOTA_UPDATED",
      entityType: "EmployeeLeaveQuotaOverride",
      entityId: saved.id,
      before: existing ? serializeLeaveOverride(existing) : null,
      after: serializeLeaveOverride(saved),
      reason,
    });
    return serializeLeaveOverride(saved);
  };
  if (options?.tx) return run(options.tx);
  return getPlatformPrisma().$transaction(run);
}

/** Lists active leave quota overrides for a year in one tenant (accrual job). */
export async function loadLeaveQuotaOverrideMap(
  db: Prisma.TransactionClient,
  input: { tenantId: string; periodYear: number },
): Promise<Map<string, number>> {
  const rows = await db.employeeLeaveQuotaOverride.findMany({
    where: {
      tenantId: input.tenantId,
      periodYear: input.periodYear,
    },
    select: { employeeId: true, leaveTypeId: true, annualQuota: true },
  });
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(
      `${row.employeeId}|${row.leaveTypeId}`,
      toLeaveNumber(row.annualQuota),
    );
  }
  return map;
}
