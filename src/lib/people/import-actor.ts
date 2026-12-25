import type { Prisma } from "@/generated/prisma/client";
import {
  resolveCompanyIds,
  resolvePermissionSet,
  type ActorContext,
  type ScopeTypeValue,
} from "@/lib/identity/actor-core";

export type RequesterActorDb = Pick<
  Prisma.TransactionClient,
  "user" | "userRole" | "accessScope" | "tenant" | "company"
>;

/**
 * Rebuilds an ActorContext for a job requester from the current database
 * state (user status, role permissions and effective access scopes). Mirrors
 * the session actor resolution and the signed-download token resolution so a
 * queued job always runs with the requester's present permissions and scope.
 */
export async function resolveRequesterActor(
  db: RequesterActorDb,
  input: {
    userId: string;
    tenantId: string;
    requestId: string;
    now?: Date;
  },
): Promise<ActorContext | null> {
  const now = input.now ?? new Date();
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true, tenantId: true, status: true, accountType: true },
  });
  if (
    !user ||
    user.status !== "ACTIVE" ||
    user.tenantId !== input.tenantId ||
    user.accountType === "CANDIDATE"
  ) {
    return null;
  }
  const userRoles = await db.userRole.findMany({
    where: { userId: user.id },
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  });
  const scopeRows = await db.accessScope.findMany({
    where: {
      userId: user.id,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    orderBy: { effectiveFrom: "desc" },
  });
  const tenant = await db.tenant.findUnique({
    where: { id: input.tenantId },
    select: {
      groupId: true,
      companies: { select: { id: true } },
    },
  });
  const tenantCompanyIds = tenant?.companies.map((company) => company.id) ?? [];
  let groupCompanyIds: string[] | undefined;
  if (tenant && scopeRows.some((scope) => scope.scopeType === "GROUP")) {
    const groupCompanies = await db.company.findMany({
      where: { groupId: tenant.groupId },
      select: { id: true },
    });
    groupCompanyIds = groupCompanies.map((company) => company.id);
  }
  const permissions = resolvePermissionSet({
    userTenantId: user.tenantId,
    assignments: userRoles.map((assignment) => ({
      effectiveFrom: assignment.effectiveFrom,
      effectiveTo: assignment.effectiveTo,
      companyId: assignment.companyId,
      role: {
        code: assignment.role.code,
        tenantId: assignment.role.tenantId,
        permissions: assignment.role.permissions.map(({ permission }) => ({
          permission: { key: permission.key },
        })),
      },
    })),
    now,
  });
  const scopes = scopeRows.map((scope) => ({
    id: scope.id,
    scopeType: scope.scopeType as ScopeTypeValue,
    companyId: scope.companyId,
    orgUnitId: scope.orgUnitId,
    effectiveFrom: scope.effectiveFrom,
    effectiveTo: scope.effectiveTo,
  }));
  const companyIds = resolveCompanyIds({
    scopes,
    tenantCompanyIds,
    groupCompanyIds,
    now,
  });
  return {
    userId: user.id,
    tenantId: input.tenantId,
    companyIds,
    permissions,
    scopes,
    impersonation: null,
    requestId: input.requestId,
  };
}

/**
 * Adds the command tokens a background job is allowed to execute on the
 * requester's behalf (for example employee create/update for a bulk import
 * started with `hris.bulk.import`). Field-scope tokens such as statutory and
 * salary view are never added.
 */
export function serviceActorWithPermissions(
  actor: ActorContext,
  extraPermissions: readonly string[],
): ActorContext {
  const permissions = new Set(actor.permissions);
  for (const token of extraPermissions) permissions.add(token);
  return { ...actor, permissions };
}
