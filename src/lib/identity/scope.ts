import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { isEffective, type ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

export type ScopeActor = Pick<
  ActorContext,
  "userId" | "tenantId" | "companyIds" | "scopes"
>;

export type ScopeDb = Pick<
  PrismaClient,
  "user" | "employee" | "reportingAssignment" | "organizationUnit"
>;

export type OrgUnitEdge = { id: string; parentId: string | null };

async function getDb(tx?: ScopeDb): Promise<ScopeDb> {
  if (tx) return tx;
  const { prisma } = await import("@/lib/db/prisma");
  return prisma;
}

/**
 * Resolves the Employee record behind an authenticated actor. The foundation
 * schema has no direct User->Employee foreign key yet, so the link is made by
 * matching the login email to Person.personalEmail (case-insensitive) inside
 * the actor's tenant. Returns null when no employee matches.
 */
export async function resolveActorEmployeeId(
  actor: Pick<ScopeActor, "userId" | "tenantId"> | null | undefined,
  tx?: ScopeDb,
): Promise<string | null> {
  if (!actor?.userId || !actor.tenantId) return null;
  const db = await getDb(tx);
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { email: true, tenantId: true },
  });
  if (!user) return null;
  if (user.tenantId && user.tenantId !== actor.tenantId) return null;
  const email = user.email?.trim();
  if (!email) return null;
  const employee = await db.employee.findFirst({
    where: {
      tenantId: actor.tenantId,
      person: {
        tenantId: actor.tenantId,
        personalEmail: { equals: email, mode: "insensitive" },
      },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return employee?.id ?? null;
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
  | { kind: "companies"; companyIds: readonly string[] };

/**
 * Pure Prisma where-builder for employee list/detail queries. Branches are
 * OR-combined under an explicit tenantId AND. A missing tenant or empty scope
 * set returns a fail-closed matcher (`id in []`).
 */
export function buildEmployeeScopeWhere(input: {
  tenantId: string | null | undefined;
  branches: readonly EmployeeScopeBranch[];
}): Prisma.EmployeeWhereInput {
  const tenantId = input.tenantId?.trim();
  if (!tenantId) return { id: { in: [] } };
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
          branches.push({ companyId: { in: [...branch.companyIds] } });
        }
        break;
    }
  }
  if (branches.length === 0) return { tenantId, id: { in: [] } };
  return { AND: [{ tenantId }, { OR: branches }] };
}

/**
 * Prisma where fragment for employees visible to the actor, combining every
 * effective AccessScope row:
 * OWN -> actor employee, DIRECT_REPORTS -> active PRIMARY reports,
 * DEPARTMENT -> current Employment in the org-unit subtree (and company),
 * COMPANY/TENANT/GROUP -> the actor's resolved companyIds.
 * No actor, no tenant or no effective scope denies everything.
 */
export async function employeeScopeWhere(
  actor: ScopeActor | null | undefined,
  tx?: ScopeDb,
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
  let actorEmployeeId: string | null | undefined;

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
        const employeeIds = await directReportIdsFor(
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
          branches.push({ kind: "companies", companyIds });
        }
        break;
      }
    }
  }
  return buildEmployeeScopeWhere({ tenantId: actor.tenantId, branches });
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

/**
 * Pure scope match for non-employee resources. Tenant must match when
 * supplied. COMPANY/TENANT/GROUP scopes match when the target company is in
 * the actor's resolved companyIds (or when the target has no company).
 * DEPARTMENT matches an org unit by exact node; callers that have descendant
 * nodes should resolve them with getOrgSubtreeIds first. OWN and
 * DIRECT_REPORTS do not cover non-employee resources.
 */
export function scopeMatches(
  actor:
    Pick<ScopeActor, "tenantId" | "companyIds" | "scopes"> | null | undefined,
  target: ScopeMatchTarget,
  now: Date = new Date(),
): boolean {
  if (!actor?.tenantId) return false;
  if (target.tenantId != null && target.tenantId !== actor.tenantId) {
    return false;
  }
  const scopes = (actor.scopes ?? []).filter((scope) =>
    isEffective(scope, now),
  );
  if (scopes.length === 0) return false;
  const companyIds = actor.companyIds ?? [];
  return scopes.some((scope) => {
    if (
      scope.companyId &&
      target.companyId != null &&
      scope.companyId !== target.companyId
    ) {
      return false;
    }
    switch (scope.scopeType) {
      case "COMPANY":
      case "TENANT":
      case "GROUP":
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
