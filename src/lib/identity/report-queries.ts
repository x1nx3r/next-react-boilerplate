import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { isEffective } from "@/lib/identity/actor-core";
import { hasAny } from "@/lib/identity/authorize";
import { getAllowedTenantIds, type ScopeDb } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
const VIEW_VALUES = [
  "all",
  "users_with_roles",
  "users_without_roles",
  "expiring_access",
] as const;
type AccessReviewView = (typeof VIEW_VALUES)[number];
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
function filterInteger(
  filters: FilterInput,
  ...keys: string[]
): number | undefined {
  const raw = filterString(filters, ...keys);
  if (raw === undefined) return undefined;
  if (!/^-?\d+$/.test(raw)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  return parsed;
}
function normalizeView(raw: string | undefined): AccessReviewView {
  if (!raw) return "all";
  const normalized = raw.trim().toLowerCase();
  if (normalized === "users-with-roles" || normalized === "with_roles") {
    return "users_with_roles";
  }
  if (normalized === "users-without-roles" || normalized === "without_roles") {
    return "users_without_roles";
  }
  if (normalized === "expiring" || normalized === "expiring-access") {
    return "expiring_access";
  }
  if ((VIEW_VALUES as readonly string[]).includes(normalized)) {
    return normalized as AccessReviewView;
  }
  throw domainError("VALIDATION_FAILED", { view: "invalid_view" });
}
export async function identityAccessReviewReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  if (
    !actor?.tenantId ||
    !hasAny(actor, ["hris.identity.user.read", "hris.audit.read"], {
      tenantId: actor.tenantId,
    })
  ) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Missing permission hris.identity.user.read or hris.audit.read.",
    );
  }
  const db = tx ?? getPlatformPrisma();
  const now = new Date();
  const view = normalizeView(filterString(filters, "view", "type", "kind"));
  const expiringWithinDays =
    filterInteger(filters, "expiringWithinDays", "withinDays") ?? 30;
  if (expiringWithinDays < 1 || expiringWithinDays > 365) {
    throw domainError("VALIDATION_FAILED", {
      expiringWithinDays: "out_of_range",
    });
  }
  const companyFilter = filterString(filters, "companyId");
  if (companyFilter) {
    const company = await db.company.findUnique({
      where: { id: companyFilter },
      select: { id: true, tenantId: true },
    });
    if (!company) throw domainError("NOT_FOUND");
    if (company.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!actor.companyIds.includes(company.id)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  const allowedTenantIds = await getAllowedTenantIds(
    actor,
    db as unknown as ScopeDb,
  );
  if (allowedTenantIds.length === 0) {
    return { rows: [], total: 0, asOf: now.toISOString() };
  }
  const tenantWide = (actor.scopes ?? []).some(
    (scope) =>
      isEffective(scope, now) &&
      (scope.scopeType === "TENANT" || scope.scopeType === "GROUP"),
  );
  const allowedCompanies = new Set(actor.companyIds ?? []);
  const users = await db.user.findMany({
    where: { tenantId: { in: allowedTenantIds } },
    include: {
      userRoles: { include: { role: true } },
      accessScopes: true,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const expiryLimit = now.getTime() + expiringWithinDays * 24 * 60 * 60 * 1000;
  const rows: Array<Record<string, unknown>> = [];
  for (const user of users) {
    const companyBindings = [
      ...user.userRoles.map((role) => role.companyId),
      ...user.accessScopes.map((scope) => scope.companyId),
    ].filter((id): id is string => typeof id === "string" && id.length > 0);
    if (companyFilter) {
      if (!companyBindings.includes(companyFilter)) continue;
    } else if (!tenantWide) {
      if (
        companyBindings.length === 0 ||
        !companyBindings.some((companyId) => allowedCompanies.has(companyId))
      ) {
        continue;
      }
    }
    const activeRoles = user.userRoles.filter((role) => isEffective(role, now));
    const activeScopes = user.accessScopes.filter((scope) =>
      isEffective(scope, now),
    );
    const expiringRoleDates = user.userRoles
      .map((role) => role.effectiveTo)
      .filter((date): date is Date => date !== null);
    const expiringScopeDates = user.accessScopes
      .map((scope) => scope.effectiveTo)
      .filter((date): date is Date => date !== null);
    const futureExpiries = [...expiringRoleDates, ...expiringScopeDates]
      .filter(
        (date) =>
          date.getTime() > now.getTime() && date.getTime() <= expiryLimit,
      )
      .sort((left, right) => left.getTime() - right.getTime());
    const expiring = futureExpiries.length > 0;
    const recordType =
      activeRoles.length === 0 ? "USER_WITHOUT_ROLES" : "USER_WITH_ROLES";
    if (view === "users_with_roles" && activeRoles.length === 0) continue;
    if (view === "users_without_roles" && activeRoles.length > 0) continue;
    if (view === "expiring_access" && !expiring) continue;
    rows.push({
      recordType,
      userId: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      accountType: user.accountType,
      roles: activeRoles.map((role) => role.role.code).join(","),
      roleCodes: activeRoles.map((role) => role.role.code).join(","),
      scopes: activeScopes
        .map((scope) =>
          scope.companyId
            ? `${scope.scopeType}:${scope.companyId}`
            : scope.orgUnitId
              ? `${scope.scopeType}:${scope.orgUnitId}`
              : scope.scopeType,
        )
        .join(","),
      scopeTypes: [
        ...new Set(activeScopes.map((scope) => scope.scopeType)),
      ].join(","),
      companyIds: [...new Set(companyBindings)].join(","),
      expiring,
      expiresAt: futureExpiries[0] ? futureExpiries[0].toISOString() : null,
    });
  }
  return { rows, total: rows.length, asOf: now.toISOString() };
}
/**
 * User ids in the actor's company scope for tenant resources without a
 * company column (e.g. export jobs). Returns null when the actor's scope
 * covers the whole tenant/group, so callers skip the user filter.
 */
export async function listUserIdsInActorScope(
  actor: ActorContext,
  tx?: DbClient,
): Promise<string[] | null> {
  if (!actor?.tenantId) return [];
  const now = new Date();
  const tenantWide = (actor.scopes ?? []).some(
    (scope) =>
      isEffective(scope, now) &&
      (scope.scopeType === "TENANT" || scope.scopeType === "GROUP"),
  );
  if (tenantWide) return null;
  const allowedCompanies = new Set(actor.companyIds ?? []);
  const db = tx ?? getPlatformPrisma();
  const users = await db.user.findMany({
    where: { tenantId: actor.tenantId },
    select: {
      id: true,
      userRoles: { select: { companyId: true } },
      accessScopes: { select: { companyId: true } },
    },
  });
  const visible: string[] = [];
  for (const user of users) {
    const bindings = [
      ...user.userRoles.map((role) => role.companyId),
      ...user.accessScopes.map((scope) => scope.companyId),
    ].filter((id): id is string => typeof id === "string" && id.length > 0);
    if (
      bindings.length > 0 &&
      bindings.some((companyId) => allowedCompanies.has(companyId))
    ) {
      visible.push(user.id);
    }
  }
  return visible;
}
export async function resolveReportCompanyHeader(
  actor: ActorContext,
  tenantId: string,
  companyId?: string | null,
  tx?: DbClient,
): Promise<{ companyName: string; tenantName: string }> {
  if (actor.tenantId !== tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const db = tx ?? getPlatformPrisma();
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true },
  });
  let resolvedCompanyId = companyId ?? null;
  if (!resolvedCompanyId) {
    const company = await db.company.findFirst({
      where: {
        tenantId,
        ...(actor.companyIds.length > 0
          ? { id: { in: actor.companyIds } }
          : {}),
      },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    resolvedCompanyId = company?.id ?? null;
  }
  let companyName: string | null = null;
  if (resolvedCompanyId) {
    const company = await db.company.findUnique({
      where: { id: resolvedCompanyId },
      select: { name: true, tenantId: true },
    });
    if (company && company.tenantId === tenantId) companyName = company.name;
  }
  return {
    companyName: companyName ?? tenant?.name ?? "Company",
    tenantName: tenant?.name ?? "Tenant",
  };
}
