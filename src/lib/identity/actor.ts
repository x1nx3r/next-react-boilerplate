import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ulid } from "ulid";
import { prisma } from "@/lib/db/prisma";
import {
  assertInternalAccountType,
  resolveCompanyIds,
  resolvePermissionSet,
  type ActorContext,
  type ImpersonationModeValue,
  type ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getSession } from "@/lib/identity/session";

async function resolveRequestId(): Promise<string> {
  const headerStore = await headers();
  const headerValue = headerStore.get("x-request-id")?.trim();
  return headerValue && headerValue.length > 0 ? headerValue : `req_${ulid()}`;
}

export const getActor = cache(async (): Promise<ActorContext | null> => {
  const session = await getSession();
  if (!session) return null;
  // Candidate accounts are portal-only and hold no HRIS permissions. Reject
  // them centrally here so no internal route or action can be reached even if
  // it does not call requirePermission. Public career portal routes resolve
  // the candidate session through requirePortalCandidateSession instead.
  assertInternalAccountType(session.user.accountType);
  const now = new Date();
  const userId = session.user.id;
  const tenantId = session.user.tenantId ?? "";

  const [userRoles, scopes, impersonationRow, tenant, requestId] =
    await Promise.all([
      prisma.userRole.findMany({
        where: { userId },
        include: {
          role: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
        },
      }),
      prisma.accessScope.findMany({
        where: {
          userId,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        orderBy: { effectiveFrom: "desc" },
      }),
      prisma.impersonationSession.findFirst({
        where: {
          actorUserId: userId,
          endedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: { startedAt: "desc" },
      }),
      tenantId
        ? prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
              groupId: true,
              companies: { select: { id: true } },
            },
          })
        : Promise.resolve(null),
      resolveRequestId(),
    ]);

  const tenantCompanyIds = tenant?.companies.map((company) => company.id) ?? [];
  let groupCompanyIds: string[] | undefined;
  if (tenant && scopes.some((scope) => scope.scopeType === "GROUP")) {
    const groupCompanies = await prisma.company.findMany({
      where: { groupId: tenant.groupId },
      select: { id: true },
    });
    groupCompanyIds = groupCompanies.map((company) => company.id);
  }

  const permissions = resolvePermissionSet({
    userTenantId: session.user.tenantId,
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

  const activeScopes = scopes.map((scope) => ({
    id: scope.id,
    scopeType: scope.scopeType as ScopeTypeValue,
    companyId: scope.companyId,
    orgUnitId: scope.orgUnitId,
    effectiveFrom: scope.effectiveFrom,
    effectiveTo: scope.effectiveTo,
  }));

  const companyIds = resolveCompanyIds({
    scopes: activeScopes,
    tenantCompanyIds,
    groupCompanyIds,
    now,
  });

  const impersonation = impersonationRow
    ? {
        actorUserId: impersonationRow.actorUserId,
        mode: impersonationRow.mode as ImpersonationModeValue,
      }
    : null;

  return {
    userId,
    tenantId,
    companyIds,
    permissions,
    scopes: activeScopes,
    impersonation,
    requestId,
  };
});

export async function requireActor(): Promise<ActorContext> {
  try {
    const actor = await getActor();
    if (!actor) {
      redirect("/login");
    }
    return actor;
  } catch (error) {
    if (error instanceof PermissionError && error.code === "FORBIDDEN_SCOPE") {
      redirect("/403");
    }
    throw error;
  }
}
