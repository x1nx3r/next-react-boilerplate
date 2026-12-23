import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import { maskPersonFields } from "@/lib/identity/mask";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  getAllowedTenantIds,
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
  scopeMatches,
} from "@/lib/identity/scope";

/**
 * Lists user accounts inside the actor's tenant boundary (group tenants for a
 * GROUP-scoped actor) and attaches the linked employee's masked administrative
 * code. Employee lookups run through employeeScopeWhere; person fields go
 * through maskPersonFields before anything reaches the page.
 */
export async function listIdentityUsers(actor: ActorContext) {
  requirePermission(actor, "hris.identity.user.read");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return [];
  const [scopeWhere, resolvedActorEmployeeId, directReportIds] =
    await Promise.all([
      employeeScopeWhere(actor),
      resolveActorEmployeeId(actor),
      getDirectReportEmployeeIds(actor),
    ]);
  let actorEmployeeId = resolvedActorEmployeeId;
  if (actorEmployeeId) {
    try {
      await assertEmployeeInScope(actor, actorEmployeeId);
    } catch (error) {
      if (error instanceof PermissionError) actorEmployeeId = null;
      else throw error;
    }
  }
  const [users, employees] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: { in: tenantIds } },
      include: {
        userRoles: { include: { role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.employee.findMany({
      where: scopeWhere,
      select: {
        id: true,
        employeeCode: true,
        person: {
          select: {
            legalName: true,
            preferredName: true,
            dateOfBirth: true,
            gender: true,
            photoDocumentId: true,
            personalEmail: true,
            phone: true,
            address: true,
          },
        },
      },
    }),
  ]);
  const isHr = can(actor, "hris.employee.update");
  const employeesByEmail = new Map<string, (typeof employees)[number]>();
  for (const employee of employees) {
    const email = employee.person.personalEmail?.trim().toLowerCase();
    if (email) employeesByEmail.set(email, employee);
  }
  const scopeActor = { ...actor, allowedTenantIds: tenantIds };
  return users
    .filter(
      (user) =>
        user.tenantId != null &&
        scopeMatches(scopeActor, { tenantId: user.tenantId }),
    )
    .map((user) => {
      const employee = employeesByEmail.get(user.email.trim().toLowerCase());
      if (!employee) return { ...user, employee: null };
      const masked = maskPersonFields(
        { ...employee.person, employeeCode: employee.employeeCode },
        actor,
        {
          isHr,
          isSelf: employee.id === actorEmployeeId,
          isManager: directReportIds.includes(employee.id),
        },
      );
      return {
        ...user,
        employee: {
          id: employee.id,
          employeeCode: masked.data.employeeCode ?? null,
          maskedFields: masked.maskedFields,
        },
      };
    });
}

/** Roles visible to the actor: system roles plus tenant-local roles in scope. */
export async function listIdentityRoles(actor: ActorContext) {
  requirePermission(actor, "hris.identity.role.read");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return [];
  return prisma.role.findMany({
    where: {
      OR: [{ tenantId: null }, { tenantId: { in: tenantIds } }],
    },
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { userRoles: true } },
    },
    orderBy: { code: "asc" },
  });
}
