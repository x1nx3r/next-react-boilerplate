import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { isEffective, type ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

export type ScopeActor = Pick<
  ActorContext,
  "userId" | "tenantId" | "companyIds" | "scopes"
>;

export type ScopeDb = Pick<
  PrismaClient,
  | "identityLink"
  | "employee"
  | "reportingAssignment"
  | "organizationUnit"
  | "company"
>;

export type OrgUnitEdge = { id: string; parentId: string | null };

async function getDb(tx?: ScopeDb): Promise<ScopeDb> {
  if (tx) return tx;
  const { prisma } = await import("@/lib/db/prisma");
  return prisma;
}

/**
 * Tenant ids the actor may read. Fail-closed: no actor, tenant or effective
 * scope returns an empty list. Non-GROUP scopes are bound to the home tenant;
 * a GROUP scope also covers every tenant that owns one of the actor's
 * resolved group companies (cross-tenant access requires this scope and is
 * audited by callers).
 */
export async function getAllowedTenantIds(
  actor:
    Pick<ScopeActor, "tenantId" | "companyIds" | "scopes"> | null | undefined,
  tx?: ScopeDb,
): Promise<string[]> {
  if (!actor?.tenantId) return [];
  const now = new Date();
  const scopes = (actor.scopes ?? []).filter((scope) =>
    isEffective(scope, now),
  );
  if (scopes.length === 0) return [];
  const tenantIds = new Set<string>([actor.tenantId]);
  const hasGroupScope = scopes.some((scope) => scope.scopeType === "GROUP");
  if (hasGroupScope) {
    const companyIds = (actor.companyIds ?? []).filter(Boolean);
    if (companyIds.length > 0) {
      const db = await getDb(tx);
      const companies = await db.company.findMany({
        where: { id: { in: companyIds } },
        select: { tenantId: true },
      });
      for (const company of companies) tenantIds.add(company.tenantId);
    }
  }
  return [...tenantIds];
}

/**
 * Resolves the Employee record behind an authenticated actor from the stable
 * IdentityLink (HRIS-ENT-005). The link is persisted at provisioning time with
 * personId/employeeId; email matching is never used, so an email change keeps
 * the employee mapping. Returns null when the actor has no active employee
 * link inside its tenant.
 */
export async function resolveActorEmployeeId(
  actor: Pick<ScopeActor, "userId" | "tenantId"> | null | undefined,
  tx?: ScopeDb,
): Promise<string | null> {
  if (!actor?.userId || !actor.tenantId) return null;
  const db = await getDb(tx);
  const link = await db.identityLink.findFirst({
    where: {
      userId: actor.userId,
      tenantId: actor.tenantId,
      revokedAt: null,
      employeeId: { not: null },
      employee: {
        is: {
          tenantId: actor.tenantId,
          person: { tenantId: actor.tenantId },
        },
      },
    },
    select: { employeeId: true },
    orderBy: { createdAt: "desc" },
  });
  return link?.employeeId ?? null;
}

async function directReportIdsFor(
  input: { tenantId: string; managerEmployeeId: string },
  db: ScopeDb,
  now: Date = new Date(),
): Promise<string[]> {
  const assignments = await db.reportingAssignment.findMany({
    where: {
      tenantId: input.tenantId,
      managerEmployeeId: input.managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { employeeId: true },
  });
  return [...new Set(assignments.map((assignment) => assignment.employeeId))];
}

/**
 * Employees with an active PRIMARY ReportingAssignment whose manager is the
 * actor's employee record.
 */
export async function getDirectReportEmployeeIds(
  actor: Pick<ScopeActor, "userId" | "tenantId"> | null | undefined,
  tx?: ScopeDb,
): Promise<string[]> {
  if (!actor?.tenantId) return [];
  const db = await getDb(tx);
  const managerEmployeeId = await resolveActorEmployeeId(actor, db);
  if (!managerEmployeeId) return [];
  return directReportIdsFor(
    { tenantId: actor.tenantId, managerEmployeeId },
    db,
  );
}

export type ResolvedEmployeeScope = {
  actorEmployeeId: string | null;
  directReportIds?: readonly string[];
};

/**
 * Resolves the actor's employee link and direct reports once so callers can
 * reuse them for both scope filtering and per-row masking without repeating
 * the same queries.
 */
export async function resolveEmployeeScopeIdentity(
  actor: Pick<ScopeActor, "userId" | "tenantId"> | null | undefined,
  tx?: ScopeDb,
): Promise<{ actorEmployeeId: string | null; directReportIds: string[] }> {
  if (!actor?.tenantId) {
    return { actorEmployeeId: null, directReportIds: [] };
  }
  const db = await getDb(tx);
  const actorEmployeeId = await resolveActorEmployeeId(actor, db);
  if (!actorEmployeeId) {
    return { actorEmployeeId: null, directReportIds: [] };
  }
  const directReportIds = await directReportIdsFor(
    { tenantId: actor.tenantId, managerEmployeeId: actorEmployeeId },
    db,
  );
  return { actorEmployeeId, directReportIds };
}

/**
 * Pure subtree helper: walks parentId edges from rootId and returns the root
 * plus all descendants. Unknown roots return an empty array (fail-closed) and
 * cycles are visited once.
 */
export function collectOrgSubtreeIds(
  rootId: string,
  units: readonly OrgUnitEdge[],
): string[] {
  if (!rootId) return [];
  const known = new Set<string>();
  const childrenByParent = new Map<string, string[]>();
  for (const unit of units) {
    known.add(unit.id);
    if (!unit.parentId) continue;
    const children = childrenByParent.get(unit.parentId);
    if (children) children.push(unit.id);
    else childrenByParent.set(unit.parentId, [unit.id]);
  }
  if (!known.has(rootId)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    result.push(current);
    for (const child of childrenByParent.get(current) ?? []) {
      if (!seen.has(child)) queue.push(child);
    }
  }
  return result;
}

/** Descendant org unit ids, including the given unit itself. */
export async function getOrgSubtreeIds(
  orgUnitId: string,
  tx?: ScopeDb,
): Promise<string[]> {
  if (!orgUnitId) return [];
  const db = await getDb(tx);
  const root = await db.organizationUnit.findUnique({
    where: { id: orgUnitId },
    select: { tenantId: true },
  });
  if (!root) return [];
  const units = await db.organizationUnit.findMany({
    where: { tenantId: root.tenantId },
    select: { id: true, parentId: true },
  });
  return collectOrgSubtreeIds(orgUnitId, units);
}

export type EmployeeScopeBranch =
  | { kind: "employee"; employeeId: string }
  | { kind: "employees"; employeeIds: readonly string[] }
  | {
      kind: "department";
      orgUnitIds: readonly string[];
      companyId?: string | null;
    }
  | {
      kind: "companies";
      companyIds: readonly string[];
      /** Home-tenant scopes stay tenant-bound; GROUP leaves this unset. */
      tenantId?: string | null;
    };

/**
 * Pure Prisma where-builder for employee list/detail queries. Branches are
 * OR-combined under an explicit tenantId AND. A missing tenant or empty scope
 * set returns a fail-closed matcher (`id in []`).
 */
export function buildEmployeeScopeWhere(input: {
  tenantId: string | null | undefined;
  allowedTenantIds?: readonly string[];
  branches: readonly EmployeeScopeBranch[];
}): Prisma.EmployeeWhereInput {
  const tenantId = input.tenantId?.trim();
  if (!tenantId) return { id: { in: [] } };
  const tenantIds = [
    ...new Set([
      tenantId,
      ...(input.allowedTenantIds ?? []).filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      ),
    ]),
  ];
  const tenantFilter: Prisma.EmployeeWhereInput =
    tenantIds.length > 1 ? { tenantId: { in: tenantIds } } : { tenantId };
  const branches: Prisma.EmployeeWhereInput[] = [];
  for (const branch of input.branches) {
    switch (branch.kind) {
      case "employee":
        if (branch.employeeId) {
          branches.push({ id: branch.employeeId });
        }
        break;
      case "employees":
        if (branch.employeeIds.length > 0) {
          branches.push({ id: { in: [...branch.employeeIds] } });
        }
        break;
      case "department":
        if (branch.orgUnitIds.length > 0) {
          branches.push({
            employment: {
              is: {
                orgUnitId: { in: [...branch.orgUnitIds] },
                tenantId,
                ...(branch.companyId ? { companyId: branch.companyId } : {}),
              },
            },
          });
        }
        break;
      case "companies":
        if (branch.companyIds.length > 0) {
          branches.push({
            companyId: { in: [...branch.companyIds] },
            ...(branch.tenantId ? { tenantId: branch.tenantId } : {}),
          });
        }
        break;
    }
  }
  if (branches.length === 0) return { ...tenantFilter, id: { in: [] } };
  return { AND: [tenantFilter, { OR: branches }] };
}

/**
 * Prisma where fragment for employees visible to the actor, combining every
 * effective AccessScope row:
 * OWN -> actor employee, DIRECT_REPORTS -> active PRIMARY reports,
 * DEPARTMENT -> current Employment in the org-unit subtree (and company),
 * COMPANY/TENANT/GROUP -> the actor's resolved companyIds. GROUP may span the
 * tenant's group (see getAllowedTenantIds); every other scope stays inside the
 * home tenant. No actor, no tenant or no effective scope denies everything.
 */
export async function employeeScopeWhere(
  actor: ScopeActor | null | undefined,
  tx?: ScopeDb,
  preloaded?: ResolvedEmployeeScope,
): Promise<Prisma.EmployeeWhereInput> {
  if (!actor?.tenantId) return { id: { in: [] } };
  const now = new Date();
  const scopes = (actor.scopes ?? []).filter((scope) =>
    isEffective(scope, now),
  );
  if (scopes.length === 0) {
    return { tenantId: actor.tenantId, id: { in: [] } };
  }
  let dbPromise: Promise<ScopeDb> | null = null;
  const getLazyDb = (): Promise<ScopeDb> => {
    dbPromise ??= getDb(tx);
    return dbPromise;
  };
  const branches: EmployeeScopeBranch[] = [];
  let actorEmployeeId: string | null | undefined =
    preloaded && "actorEmployeeId" in preloaded
      ? preloaded.actorEmployeeId
      : undefined;
  const preloadedDirectReportIds = preloaded?.directReportIds;

  const getActorEmployeeId = async (): Promise<string | null> => {
    if (actorEmployeeId === undefined) {
      actorEmployeeId = await resolveActorEmployeeId(actor, await getLazyDb());
    }
    return actorEmployeeId;
  };

  for (const scope of scopes) {
    switch (scope.scopeType) {
      case "OWN": {
        const employeeId = await getActorEmployeeId();
        if (employeeId) branches.push({ kind: "employee", employeeId });
        break;
      }
      case "DIRECT_REPORTS": {
        const managerEmployeeId = await getActorEmployeeId();
        if (!managerEmployeeId) break;
        const employeeIds =
          preloadedDirectReportIds !== undefined
            ? [...preloadedDirectReportIds]
            : await directReportIdsFor(
                { tenantId: actor.tenantId, managerEmployeeId },
                await getLazyDb(),
                now,
              );
        if (employeeIds.length > 0) {
          branches.push({ kind: "employees", employeeIds });
        }
        break;
      }
      case "DEPARTMENT": {
        if (!scope.orgUnitId) break;
        const orgUnitIds = await getOrgSubtreeIds(
          scope.orgUnitId,
          await getLazyDb(),
        );
        if (orgUnitIds.length > 0) {
          branches.push({
            kind: "department",
            orgUnitIds,
            companyId: scope.companyId,
          });
        }
        break;
      }
      case "COMPANY":
      case "TENANT":
      case "GROUP": {
        const companyIds =
          scope.scopeType === "COMPANY" && scope.companyId
            ? [scope.companyId]
            : (actor.companyIds ?? []);
        if (companyIds.length > 0) {
          branches.push({
            kind: "companies",
            companyIds,
            tenantId: scope.scopeType === "GROUP" ? null : actor.tenantId,
          });
        }
        break;
      }
    }
  }
  const allowedTenantIds = scopes.some((scope) => scope.scopeType === "GROUP")
    ? await getAllowedTenantIds(actor, await getLazyDb())
    : undefined;
  return buildEmployeeScopeWhere({
    tenantId: actor.tenantId,
    allowedTenantIds,
    branches,
  });
}

/** Throws FORBIDDEN_SCOPE when the employee is outside the actor's scope. */
export async function assertEmployeeInScope(
  actor: ScopeActor | null | undefined,
  employeeId: string,
  tx?: ScopeDb,
): Promise<void> {
  if (!actor?.tenantId || !employeeId) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside scope");
  }
  const db = await getDb(tx);
  const scopeWhere = await employeeScopeWhere(actor, db);
  const employee = await db.employee.findFirst({
    where: { AND: [{ id: employeeId }, scopeWhere] },
    select: { id: true },
  });
  if (!employee) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside scope");
  }
}

export type ScopeMatchTarget = {
  tenantId?: string | null;
  companyId?: string | null;
  orgUnitId?: string | null;
};

export type ScopeMatchActor = Pick<
  ScopeActor,
  "tenantId" | "companyIds" | "scopes"
> & {
  /** Resolved group tenant ids, e.g. from getAllowedTenantIds. */
  allowedTenantIds?: readonly string[];
};

/**
 * Pure scope match for non-employee resources. Tenant must match when
 * supplied. COMPANY/TENANT/GROUP scopes match when the target company is in
 * the actor's resolved companyIds (or when the target has no company).
 * DEPARTMENT matches an org unit by exact node; callers that have descendant
 * nodes should resolve them with getOrgSubtreeIds first. OWN and
 * DIRECT_REPORTS do not cover non-employee resources.
 */
export function scopeMatches(
  actor: ScopeMatchActor | null | undefined,
  target: ScopeMatchTarget,
  now: Date = new Date(),
): boolean {
  if (!actor?.tenantId) return false;
  const scopes = (actor.scopes ?? []).filter((scope) =>
    isEffective(scope, now),
  );
  if (scopes.length === 0) return false;
  const companyIds = actor.companyIds ?? [];
  return scopes.some((scope) => {
    if (
      target.tenantId != null &&
      target.tenantId !== actor.tenantId &&
      scope.scopeType !== "GROUP"
    ) {
      return false;
    }
    if (
      scope.companyId &&
      target.companyId != null &&
      scope.companyId !== target.companyId
    ) {
      return false;
    }
    switch (scope.scopeType) {
      case "GROUP":
        if (target.companyId != null) {
          return companyIds.includes(target.companyId);
        }
        // Without a companyId, a cross-tenant target is matched only when the
        // caller supplied the resolved group tenant ids.
        return (
          target.tenantId == null ||
          target.tenantId === actor.tenantId ||
          (actor.allowedTenantIds ?? []).includes(target.tenantId)
        );
      case "COMPANY":
      case "TENANT":
        return target.companyId == null
          ? true
          : companyIds.includes(target.companyId);
      case "DEPARTMENT":
        return (
          target.orgUnitId != null &&
          scope.orgUnitId != null &&
          target.orgUnitId === scope.orgUnitId
        );
      case "OWN":
      case "DIRECT_REPORTS":
        return false;
    }
  });
}
