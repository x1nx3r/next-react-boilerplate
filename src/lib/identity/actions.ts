"use server";

import { revalidatePath } from "next/cache";
import { hashPassword } from "better-auth/crypto";
import { ulid } from "ulid";
import { writeAudit } from "@/lib/audit/write";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import { getAllowedTenantIds, employeeScopeWhere } from "@/lib/identity/scope";
import {
  SELF_ESCALATION_FORBIDDEN,
  acceptInvitationSchema,
  assignUserRoleSchema,
  computeImpersonationExpiry,
  createAccessScopeSchema,
  createInvitationSchema,
  createTenantRoleSchema,
  createUserSchema,
  deleteTenantRoleSchema,
  endMyImpersonationSchema,
  isSelfRoleAssignment,
  normalizeEffectiveDates,
  parseDateValue,
  purgeEmployeeActionSchema,
  relinkIdentityLinkSchema,
  resetUserMfaSchema,
  revokeUserRoleSchema,
  selfRoleEscalation,
  setUserStatusSchema,
  startImpersonationSchema,
  stopImpersonationSchema,
  updateAccessScopeSchema,
  updateTenantRoleSchema,
  updateUserSchema,
  validateScopeTarget,
  type ScopeTypeValue,
} from "@/lib/identity/schemas";
import {
  acceptInvitation,
  issueUserInvitation,
} from "@/lib/identity/invitations";
import { resetUserMfa } from "@/lib/identity/mfa";
import { purgeEmployee } from "@/lib/identity/purge";
import { relinkIdentityLink } from "@/lib/identity/relink";
import { enforceTokenRateLimit } from "@/lib/platform/rate-limit";
import {
  DEFAULT_EMPLOYEE_ROLE_CODE,
  PLATFORM_ADMIN_ROLE_CODE,
  canEditSystemRolePermissions,
  isProtectedSystemRole,
} from "@/lib/identity/system-roles";
import {
  ActionError,
  actionClient,
  authActionClient,
  permissionActionClient,
} from "@/lib/safe-action";

function trimmedOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function uniqueIds(values: readonly string[] | undefined): string[] {
  return [
    ...new Set((values ?? []).map((value) => value.trim()).filter(Boolean)),
  ];
}

function rethrowPermission(error: unknown): never {
  if (error instanceof PermissionError) {
    throw new ActionError("errors.forbidden");
  }
  throw error;
}

function assertPermission(actor: ActorContext, token: string): void {
  try {
    requirePermission(actor, token);
  } catch (error) {
    rethrowPermission(error);
  }
}

async function assertTenantAccess(
  actor: ActorContext,
  tenantId: string | null | undefined,
): Promise<void> {
  if (!tenantId) {
    throw new ActionError("errors.forbidden");
  }
  const allowed = await getAllowedTenantIds(actor);
  if (!allowed.includes(tenantId)) {
    throw new ActionError("errors.forbidden");
  }
}

async function getActorAccountType(actor: ActorContext): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { accountType: true },
  });
  if (!user) throw new ActionError("errors.unauthorized");
  return user.accountType;
}

function actorHasScopeType(
  actor: ActorContext,
  types: readonly ScopeTypeValue[],
): boolean {
  return actor.scopes.some((scope) =>
    types.includes(scope.scopeType as ScopeTypeValue),
  );
}

async function resolveScopeReferences(
  actor: ActorContext,
  target: { tenantId: string },
  input: {
    scopeType: ScopeTypeValue;
    companyId?: string | null;
    orgUnitId?: string | null;
  },
): Promise<{ companyId: string | null; orgUnitId: string | null }> {
  const targetError = validateScopeTarget(input);
  if (targetError) throw new ActionError(targetError);
  const scopeType = input.scopeType;
  if (scopeType === "GROUP" && !actorHasScopeType(actor, ["GROUP"])) {
    throw new ActionError("errors.forbidden");
  }
  if (
    scopeType === "TENANT" &&
    !actorHasScopeType(actor, ["GROUP", "TENANT"])
  ) {
    throw new ActionError("errors.forbidden");
  }
  let companyId = trimmedOrNull(input.companyId);
  const orgUnitId = trimmedOrNull(input.orgUnitId);
  if (companyId) {
    const company = await prisma.company.findFirst({
      where: { id: companyId, tenantId: target.tenantId },
      select: { id: true },
    });
    if (!company) throw new ActionError("errors.INVALID_SCOPE_COMPANY");
    if (!actor.companyIds.includes(companyId)) {
      throw new ActionError("errors.forbidden");
    }
  }
  if (orgUnitId) {
    const orgUnit = await prisma.organizationUnit.findFirst({
      where: {
        id: orgUnitId,
        tenantId: target.tenantId,
        ...(companyId ? { companyId } : {}),
      },
      select: { id: true, companyId: true },
    });
    if (!orgUnit) throw new ActionError("errors.INVALID_SCOPE_ORG_UNIT");
    if (!actor.companyIds.includes(orgUnit.companyId)) {
      throw new ActionError("errors.forbidden");
    }
    if (scopeType === "DEPARTMENT" && !companyId) {
      companyId = orgUnit.companyId;
    }
  }
  return { companyId, orgUnitId };
}

async function resolvePermissionRows(keys: readonly string[]) {
  const uniqueKeys = uniqueIds(keys);
  if (uniqueKeys.length === 0) {
    throw new ActionError("validation.permissionsRequired");
  }
  const permissions = await prisma.permission.findMany({
    where: { key: { in: uniqueKeys } },
    select: { id: true, key: true },
  });
  if (permissions.length !== uniqueKeys.length) {
    throw new ActionError("errors.INVALID_PERMISSION");
  }
  return permissions;
}

/** Permission-gated refresh for the identity admin user list. */
export const refreshIdentityUsersAction = permissionActionClient(
  "hris.identity.user.read",
).action(async () => {
  revalidatePath("/admin/users");
  return { ok: true };
});

export const createIdentityUserAction = permissionActionClient(
  "hris.identity.user.manage",
)
  .inputSchema(createUserSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.user.manage");
    const tenantId = actor.tenantId;
    await assertTenantAccess(actor, tenantId);
    const actorAccountType = await getActorAccountType(actor);
    const email = parsedInput.email.trim().toLowerCase();
    const employeeId = trimmedOrNull(parsedInput.employeeId);
    const companyIds = uniqueIds(parsedInput.companyIds);
    const requestedRoleIds = uniqueIds(parsedInput.roleIds);
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) throw new ActionError("errors.emailInUse");

    if (companyIds.length > 0) {
      const companies = await prisma.company.findMany({
        where: { id: { in: companyIds }, tenantId },
        select: { id: true },
      });
      if (companies.length !== companyIds.length) {
        throw new ActionError("errors.INVALID_COMPANY");
      }
      if (companyIds.some((id) => !actor.companyIds.includes(id))) {
        throw new ActionError("errors.forbidden");
      }
    }

    let employee: {
      id: string;
      companyId: string;
      personId: string;
      person: { personalEmail: string | null };
    } | null = null;
    if (employeeId) {
      const scopeWhere = await employeeScopeWhere(actor);
      employee = await prisma.employee.findFirst({
        where: { AND: [{ id: employeeId, tenantId }, scopeWhere] },
        select: {
          id: true,
          companyId: true,
          personId: true,
          person: { select: { personalEmail: true } },
        },
      });
      if (!employee) throw new ActionError("errors.notFound");
      const personEmail =
        employee.person.personalEmail?.trim().toLowerCase() ?? null;
      if (personEmail && personEmail !== email) {
        throw new ActionError("errors.EMPLOYEE_EMAIL_MISMATCH");
      }
    }

    let roleIds = requestedRoleIds;
    if (roleIds.length === 0) {
      const defaultRole = await prisma.role.findFirst({
        where: { tenantId: null, code: DEFAULT_EMPLOYEE_ROLE_CODE },
        select: { id: true },
      });
      if (defaultRole) roleIds = [defaultRole.id];
    }
    const roles =
      roleIds.length > 0
        ? await prisma.role.findMany({
            where: {
              id: { in: roleIds },
              OR: [{ tenantId: null }, { tenantId }],
            },
            select: { id: true, code: true },
          })
        : [];
    if (roles.length !== roleIds.length) {
      throw new ActionError("errors.roleNotFound");
    }
    if (
      roles.some((role) => role.code === PLATFORM_ADMIN_ROLE_CODE) &&
      actorAccountType !== "PLATFORM_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }

    const initialPassword = parsedInput.initialPassword?.trim() ?? "";
    const passwordHash = initialPassword
      ? await hashPassword(initialPassword)
      : null;
    const now = new Date();
    const accessScopes: { scopeType: ScopeTypeValue; companyId: string }[] =
      companyIds.map((companyId) => ({
        scopeType: "COMPANY",
        companyId,
      }));
    if (employee) {
      const ownCompanyId =
        companyIds.length === 1 ? companyIds[0] : employee.companyId;
      if (!accessScopes.some((scope) => scope.companyId === ownCompanyId)) {
        accessScopes.push({ scopeType: "COMPANY", companyId: ownCompanyId });
      }
      accessScopes.push({ scopeType: "OWN", companyId: ownCompanyId });
    }

    const created = await prisma.$transaction(async (tx) => {
      if (employee && !trimmedOrNull(employee.person.personalEmail)) {
        await tx.person.update({
          where: { id: employee.personId },
          data: { personalEmail: email },
        });
      }
      const user = await tx.user.create({
        data: {
          name: parsedInput.name.trim(),
          email,
          tenantId,
          accountType: parsedInput.accountType,
          status: "PENDING_ACTIVATION",
          emailVerified: false,
        },
        select: { id: true },
      });
      await tx.identityLink.create({
        data: {
          userId: user.id,
          tenantId,
          provider: "PASSWORD",
          externalSubject: user.id,
          emailSnapshot: email,
          personId: employee?.personId ?? null,
          employeeId: employee?.id ?? null,
        },
      });
      if (passwordHash) {
        await tx.account.create({
          data: {
            id: ulid(),
            userId: user.id,
            accountId: user.id,
            providerId: "credential",
            password: passwordHash,
          },
        });
      }
      const roleCompanyId = companyIds.length === 1 ? companyIds[0] : null;
      for (const role of roles) {
        await tx.userRole.create({
          data: {
            userId: user.id,
            roleId: role.id,
            companyId: roleCompanyId,
            effectiveFrom: now,
            assignedBy: actor.userId,
          },
        });
      }
      if (accessScopes.length > 0) {
        await tx.accessScope.createMany({
          data: accessScopes.map((scope) => ({
            userId: user.id,
            scopeType: scope.scopeType,
            companyId: scope.companyId,
            effectiveFrom: now,
          })),
        });
      }
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_USER_CREATED",
        entityType: "User",
        entityId: user.id,
        after: {
          email,
          accountType: parsedInput.accountType,
          roleIds: roles.map((role) => role.id),
          companyIds,
          employeeId,
        },
        requestId: actor.requestId,
      });
      const invitation = passwordHash
        ? null
        : await issueUserInvitation(actor, { userId: user.id }, tx);
      return { user, invitation };
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/access");
    return {
      ok: true,
      userId: created.user.id,
      invitationUrl: created.invitation?.url ?? null,
      invitationExpiresAt: created.invitation?.expiresAt ?? null,
    };
  });

export const createUserInvitationAction = permissionActionClient(
  "hris.identity.user.manage",
)
  .inputSchema(createInvitationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const issued = await issueUserInvitation(ctx.actor, parsedInput);
    revalidatePath("/admin/users");
    return issued;
  });

export const acceptInvitationAction = actionClient
  .inputSchema(acceptInvitationSchema)
  .action(async ({ parsedInput }) => {
    enforceTokenRateLimit(parsedInput.token, "auth:accept-invitation", {
      limit: 10,
      windowMs: 60_000,
    });
    return acceptInvitation(parsedInput);
  });

export const updateIdentityUserAction = permissionActionClient(
  "hris.identity.user.manage",
)
  .inputSchema(updateUserSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.user.manage");
    const actorAccountType = await getActorAccountType(actor);
    const target = await prisma.user.findUnique({
      where: { id: parsedInput.userId },
      select: {
        id: true,
        name: true,
        email: true,
        accountType: true,
        jobTitle: true,
        tenantId: true,
      },
    });
    if (!target || !target.tenantId) {
      throw new ActionError("errors.userNotFound");
    }
    const tenantId = target.tenantId;
    await assertTenantAccess(actor, tenantId);
    if (
      target.accountType === "PLATFORM_ADMIN" &&
      actorAccountType !== "PLATFORM_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (
      target.id === actor.userId &&
      parsedInput.accountType !== target.accountType
    ) {
      throw new ActionError("errors.CANNOT_MODIFY_SELF");
    }
    if (
      parsedInput.accountType === "PLATFORM_ADMIN" &&
      actorAccountType !== "PLATFORM_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    const email = parsedInput.email.trim().toLowerCase();
    if (email !== target.email) {
      const conflict = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (conflict && conflict.id !== target.id) {
        throw new ActionError("errors.emailInUse");
      }
    }
    const jobTitle = trimmedOrNull(parsedInput.jobTitle);
    const emailChanged = email !== target.email;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          name: parsedInput.name.trim(),
          email,
          accountType: parsedInput.accountType,
          jobTitle,
          ...(emailChanged ? { emailVerified: false } : {}),
        },
      });
      if (emailChanged) {
        await tx.identityLink.updateMany({
          where: { userId: target.id, provider: "PASSWORD" },
          data: { emailSnapshot: email },
        });
        await tx.userInvitation.updateMany({
          where: { userId: target.id, usedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_USER_UPDATED",
        entityType: "User",
        entityId: target.id,
        before: {
          name: target.name,
          email: target.email,
          accountType: target.accountType,
          jobTitle: target.jobTitle,
        },
        after: {
          name: parsedInput.name.trim(),
          email,
          accountType: parsedInput.accountType,
          jobTitle,
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/users");
    return { ok: true };
  });

export const setIdentityUserStatusAction = permissionActionClient(
  "hris.identity.user.manage",
)
  .inputSchema(setUserStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.user.manage");
    const actorAccountType = await getActorAccountType(actor);
    const target = await prisma.user.findUnique({
      where: { id: parsedInput.userId },
      select: {
        id: true,
        status: true,
        accountType: true,
        tenantId: true,
      },
    });
    if (!target || !target.tenantId) {
      throw new ActionError("errors.userNotFound");
    }
    await assertTenantAccess(actor, target.tenantId);
    if (
      target.accountType === "PLATFORM_ADMIN" &&
      actorAccountType !== "PLATFORM_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (target.id === actor.userId && parsedInput.status !== "ACTIVE") {
      throw new ActionError("errors.CANNOT_MODIFY_SELF");
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { status: parsedInput.status },
      });
      if (parsedInput.status !== "ACTIVE") {
        await tx.session.deleteMany({ where: { userId: target.id } });
        await tx.userInvitation.updateMany({
          where: { userId: target.id, usedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await writeAudit(tx, {
        tenantId: target.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_USER_STATUS_CHANGED",
        entityType: "User",
        entityId: target.id,
        before: { status: target.status },
        after: { status: parsedInput.status },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/users");
    return { ok: true };
  });

export const assignUserRoleAction = permissionActionClient(
  "hris.identity.role.manage",
)
  .inputSchema(assignUserRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.role.manage");
    if (isSelfRoleAssignment(actor.userId, parsedInput.userId)) {
      throw new ActionError(`errors.${SELF_ESCALATION_FORBIDDEN}`);
    }
    const actorAccountType = await getActorAccountType(actor);
    const target = await prisma.user.findUnique({
      where: { id: parsedInput.userId },
      select: { id: true, tenantId: true },
    });
    if (!target || !target.tenantId) {
      throw new ActionError("errors.userNotFound");
    }
    const tenantId = target.tenantId;
    await assertTenantAccess(actor, tenantId);
    const role = await prisma.role.findFirst({
      where: {
        id: parsedInput.roleId,
        OR: [{ tenantId: null }, { tenantId }],
      },
      select: { id: true, code: true, tenantId: true },
    });
    if (!role) throw new ActionError("errors.roleNotFound");
    if (
      role.code === PLATFORM_ADMIN_ROLE_CODE &&
      actorAccountType !== "PLATFORM_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    const companyId = trimmedOrNull(parsedInput.companyId);
    if (companyId) {
      const company = await prisma.company.findFirst({
        where: { id: companyId, tenantId: target.tenantId },
        select: { id: true },
      });
      if (!company) throw new ActionError("errors.INVALID_COMPANY");
      if (!actor.companyIds.includes(companyId)) {
        throw new ActionError("errors.forbidden");
      }
    }
    const window = normalizeEffectiveDates({
      effectiveFrom: parsedInput.effectiveFrom,
      effectiveTo: parsedInput.effectiveTo,
    });
    if (!window.ok) throw new ActionError(window.error);

    const duplicate = await prisma.userRole.findFirst({
      where: {
        userId: target.id,
        roleId: role.id,
        companyId: companyId,
        effectiveTo: null,
      },
      select: { id: true },
    });
    if (duplicate) throw new ActionError("errors.ROLE_ALREADY_ASSIGNED");

    const assignmentId = await prisma.$transaction(async (tx) => {
      const assignment = await tx.userRole.create({
        data: {
          userId: target.id,
          roleId: role.id,
          companyId,
          effectiveFrom: window.effectiveFrom,
          effectiveTo: window.effectiveTo,
          assignedBy: actor.userId,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ROLE_ASSIGNED",
        entityType: "UserRole",
        entityId: assignment.id,
        after: {
          userId: target.id,
          roleId: role.id,
          roleCode: role.code,
          companyId,
          effectiveFrom: window.effectiveFrom.toISOString(),
          effectiveTo: window.effectiveTo?.toISOString() ?? null,
        },
        requestId: actor.requestId,
      });
      return assignment.id;
    });
    revalidatePath("/admin/users");
    return { ok: true, userRoleId: assignmentId };
  });

export const revokeUserRoleAction = permissionActionClient(
  "hris.identity.role.manage",
)
  .inputSchema(revokeUserRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.role.manage");
    const assignment = await prisma.userRole.findUnique({
      where: { id: parsedInput.userRoleId },
      select: {
        id: true,
        userId: true,
        roleId: true,
        effectiveFrom: true,
        effectiveTo: true,
        user: { select: { tenantId: true } },
        role: { select: { code: true } },
      },
    });
    if (!assignment) throw new ActionError("errors.notFound");
    if (!assignment.user.tenantId) {
      throw new ActionError("errors.forbidden");
    }
    await assertTenantAccess(actor, assignment.user.tenantId);
    if (assignment.effectiveTo) {
      throw new ActionError("errors.ROLE_ALREADY_REVOKED");
    }
    const requestedEnd = trimmedOrNull(parsedInput.effectiveTo);
    let effectiveTo: Date;
    if (requestedEnd) {
      const parsed = parseDateValue(requestedEnd);
      if (!parsed || parsed.getTime() < assignment.effectiveFrom.getTime()) {
        throw new ActionError("validation.effectiveWindow");
      }
      effectiveTo = parsed;
    } else {
      const now = new Date();
      effectiveTo =
        now.getTime() >= assignment.effectiveFrom.getTime()
          ? now
          : assignment.effectiveFrom;
    }
    await prisma.$transaction(async (tx) => {
      await tx.userRole.update({
        where: { id: assignment.id },
        data: { effectiveTo },
      });
      await writeAudit(tx, {
        tenantId: assignment.user.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ROLE_REVOKED",
        entityType: "UserRole",
        entityId: assignment.id,
        before: {
          userId: assignment.userId,
          roleId: assignment.roleId,
          roleCode: assignment.role.code,
          effectiveFrom: assignment.effectiveFrom.toISOString(),
          effectiveTo: null,
        },
        after: { effectiveTo: effectiveTo.toISOString() },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/users");
    return { ok: true };
  });

export const createTenantRoleAction = permissionActionClient(
  "hris.identity.role.manage",
)
  .inputSchema(createTenantRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.role.manage");
    const tenantId = actor.tenantId;
    await assertTenantAccess(actor, tenantId);
    const code = parsedInput.code.trim();
    const existing = await prisma.role.findFirst({
      where: { tenantId, code },
      select: { id: true },
    });
    if (existing) throw new ActionError("errors.ROLE_CODE_IN_USE");
    const permissions = await resolvePermissionRows(parsedInput.permissionKeys);
    const description = trimmedOrNull(parsedInput.description);
    const roleId = await prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          tenantId,
          code,
          name: parsedInput.name.trim(),
          description,
          kind: "TENANT",
          isSystem: false,
          permissions: {
            create: permissions.map((permission) => ({
              permissionId: permission.id,
            })),
          },
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ROLE_CREATED",
        entityType: "Role",
        entityId: role.id,
        after: {
          code,
          name: parsedInput.name.trim(),
          description,
          permissionKeys: permissions.map((permission) => permission.key),
        },
        requestId: actor.requestId,
      });
      return role.id;
    });
    revalidatePath("/admin/roles");
    return { ok: true, roleId };
  });

export const updateTenantRoleAction = permissionActionClient(
  "hris.identity.role.manage",
)
  .inputSchema(updateTenantRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.role.manage");
    const role = await prisma.role.findUnique({
      where: { id: parsedInput.roleId },
      include: {
        permissions: {
          include: { permission: { select: { key: true } } },
        },
      },
    });
    if (!role) throw new ActionError("errors.roleNotFound");
    const isSystemRole = role.isSystem || role.kind === "SYSTEM";
    let systemEdit = false;
    if (isSystemRole) {
      const actorAccountType = await getActorAccountType(actor);
      if (
        isProtectedSystemRole(role) ||
        !canEditSystemRolePermissions(role, actorAccountType)
      ) {
        throw new ActionError("errors.immutableRole");
      }
      systemEdit = true;
    } else if (role.kind !== "TENANT" || !role.tenantId) {
      throw new ActionError("errors.immutableRole");
    } else {
      await assertTenantAccess(actor, role.tenantId);
    }
    const permissions = await resolvePermissionRows(parsedInput.permissionKeys);
    const description = trimmedOrNull(parsedInput.description);
    const nextName = systemEdit ? role.name : parsedInput.name.trim();
    const beforeKeys = role.permissions
      .map((entry) => entry.permission.key)
      .sort();
    const actorHoldsRole = await prisma.userRole.findFirst({
      where: { userId: actor.userId, roleId: role.id },
      select: { id: true },
    });
    const escalated = selfRoleEscalation({
      actorHoldsRole: !!actorHoldsRole,
      actorPermissions: [...actor.permissions],
      currentPermissionKeys: beforeKeys,
      requestedPermissionKeys: permissions.map((permission) => permission.key),
    });
    if (escalated.length > 0) {
      throw new ActionError(`errors.${SELF_ESCALATION_FORBIDDEN}`);
    }
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      await tx.rolePermission.createMany({
        data: permissions.map((permission) => ({
          roleId: role.id,
          permissionId: permission.id,
        })),
      });
      await tx.role.update({
        where: { id: role.id },
        data: {
          name: nextName,
          description,
        },
      });
      await writeAudit(tx, {
        tenantId: role.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ROLE_UPDATED",
        entityType: "Role",
        entityId: role.id,
        before: {
          name: role.name,
          description: role.description,
          permissionKeys: beforeKeys,
        },
        after: {
          name: nextName,
          description,
          permissionKeys: permissions
            .map((permission) => permission.key)
            .sort(),
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/roles");
    revalidatePath(`/admin/roles/${role.id}`);
    revalidatePath("/admin/users");
    return { ok: true };
  });

export const deleteTenantRoleAction = permissionActionClient(
  "hris.identity.role.manage",
)
  .inputSchema(deleteTenantRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.role.manage");
    const role = await prisma.role.findUnique({
      where: { id: parsedInput.roleId },
      include: { _count: { select: { userRoles: true } } },
    });
    if (!role) throw new ActionError("errors.roleNotFound");
    if (role.isSystem || role.kind !== "TENANT" || !role.tenantId) {
      throw new ActionError("errors.immutableRole");
    }
    await assertTenantAccess(actor, role.tenantId);
    if (role._count.userRoles > 0) {
      throw new ActionError("errors.roleInUse");
    }
    await prisma.$transaction(async (tx) => {
      await tx.role.delete({ where: { id: role.id } });
      await writeAudit(tx, {
        tenantId: role.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ROLE_DELETED",
        entityType: "Role",
        entityId: role.id,
        before: {
          code: role.code,
          name: role.name,
          description: role.description,
          tenantId: role.tenantId,
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/roles");
    revalidatePath("/admin/users");
    return { ok: true };
  });

export const createAccessScopeAction = permissionActionClient(
  "hris.identity.access.manage",
)
  .inputSchema(createAccessScopeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.access.manage");
    const target = await prisma.user.findUnique({
      where: { id: parsedInput.userId },
      select: { id: true, tenantId: true },
    });
    if (!target || !target.tenantId) {
      throw new ActionError("errors.userNotFound");
    }
    const tenantId = target.tenantId;
    await assertTenantAccess(actor, tenantId);
    const resolved = await resolveScopeReferences(
      actor,
      { tenantId },
      {
        scopeType: parsedInput.scopeType,
        companyId: parsedInput.companyId,
        orgUnitId: parsedInput.orgUnitId,
      },
    );
    const window = normalizeEffectiveDates({
      effectiveFrom: parsedInput.effectiveFrom,
      effectiveTo: parsedInput.effectiveTo,
    });
    if (!window.ok) throw new ActionError(window.error);
    const scopeId = await prisma.$transaction(async (tx) => {
      const created = await tx.accessScope.create({
        data: {
          userId: target.id,
          scopeType: parsedInput.scopeType,
          companyId: resolved.companyId,
          orgUnitId: resolved.orgUnitId,
          effectiveFrom: window.effectiveFrom,
          effectiveTo: window.effectiveTo,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ACCESS_GRANTED",
        entityType: "AccessScope",
        entityId: created.id,
        after: {
          userId: target.id,
          scopeType: parsedInput.scopeType,
          companyId: resolved.companyId,
          orgUnitId: resolved.orgUnitId,
          effectiveFrom: window.effectiveFrom.toISOString(),
          effectiveTo: window.effectiveTo?.toISOString() ?? null,
        },
        requestId: actor.requestId,
      });
      return created.id;
    });
    revalidatePath("/admin/access");
    return { ok: true, scopeId };
  });

export const updateAccessScopeAction = permissionActionClient(
  "hris.identity.access.manage",
)
  .inputSchema(updateAccessScopeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.access.manage");
    const scope = await prisma.accessScope.findUnique({
      where: { id: parsedInput.scopeId },
      include: { user: { select: { id: true, tenantId: true } } },
    });
    if (!scope || !scope.user.tenantId) {
      throw new ActionError("errors.notFound");
    }
    await assertTenantAccess(actor, scope.user.tenantId);
    const resolved = await resolveScopeReferences(
      actor,
      { tenantId: scope.user.tenantId },
      {
        scopeType: parsedInput.scopeType,
        companyId: parsedInput.companyId,
        orgUnitId: parsedInput.orgUnitId,
      },
    );
    const window = normalizeEffectiveDates({
      effectiveFrom: parsedInput.effectiveFrom,
      effectiveTo: parsedInput.effectiveTo,
    });
    if (!window.ok) throw new ActionError(window.error);
    await prisma.$transaction(async (tx) => {
      await tx.accessScope.update({
        where: { id: scope.id },
        data: {
          scopeType: parsedInput.scopeType,
          companyId: resolved.companyId,
          orgUnitId: resolved.orgUnitId,
          effectiveFrom: window.effectiveFrom,
          effectiveTo: window.effectiveTo,
        },
      });
      await writeAudit(tx, {
        tenantId: scope.user.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IDENTITY_ACCESS_UPDATED",
        entityType: "AccessScope",
        entityId: scope.id,
        before: {
          scopeType: scope.scopeType,
          companyId: scope.companyId,
          orgUnitId: scope.orgUnitId,
          effectiveFrom: scope.effectiveFrom.toISOString(),
          effectiveTo: scope.effectiveTo?.toISOString() ?? null,
        },
        after: {
          scopeType: parsedInput.scopeType,
          companyId: resolved.companyId,
          orgUnitId: resolved.orgUnitId,
          effectiveFrom: window.effectiveFrom.toISOString(),
          effectiveTo: window.effectiveTo?.toISOString() ?? null,
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/access");
    return { ok: true };
  });

export const startImpersonationAction = permissionActionClient(
  "hris.identity.impersonate",
)
  .inputSchema(startImpersonationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.impersonate");
    const actorAccountType = await getActorAccountType(actor);
    if (
      actorAccountType !== "PLATFORM_ADMIN" &&
      actorAccountType !== "TENANT_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    if (parsedInput.targetUserId === actor.userId) {
      throw new ActionError("errors.CANNOT_IMPERSONATE_SELF");
    }
    const target = await prisma.user.findUnique({
      where: { id: parsedInput.targetUserId },
      select: {
        id: true,
        name: true,
        email: true,
        tenantId: true,
        status: true,
      },
    });
    if (!target) throw new ActionError("errors.userNotFound");
    if (!target.tenantId) throw new ActionError("errors.forbidden");
    const tenantId = target.tenantId;
    await assertTenantAccess(actor, tenantId);
    if (target.status !== "ACTIVE") {
      throw new ActionError("errors.IMPERSONATION_INACTIVE_TARGET");
    }
    const now = new Date();
    const existing = await prisma.impersonationSession.findFirst({
      where: {
        endedAt: null,
        expiresAt: { gt: now },
        OR: [{ actorUserId: actor.userId }, { targetUserId: target.id }],
      },
      select: { id: true },
    });
    if (existing) throw new ActionError("errors.IMPERSONATION_ACTIVE");
    const mode = parsedInput.mode ?? "READ_ONLY";
    const expiresAt = computeImpersonationExpiry(
      now,
      parsedInput.durationMinutes,
    );
    const sessionId = await prisma.$transaction(async (tx) => {
      const session = await tx.impersonationSession.create({
        data: {
          actorUserId: actor.userId,
          targetUserId: target.id,
          reason: parsedInput.reason.trim(),
          mode,
          expiresAt,
          startedAt: now,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IMPERSONATION_STARTED",
        entityType: "ImpersonationSession",
        entityId: session.id,
        reason: parsedInput.reason.trim(),
        after: {
          actorUserId: actor.userId,
          targetUserId: target.id,
          mode,
          expiresAt: expiresAt.toISOString(),
        },
        requestId: actor.requestId,
      });
      return session.id;
    });
    revalidatePath("/admin/users");
    revalidatePath("/", "layout");
    return { ok: true, sessionId };
  });

export const stopImpersonationAction = permissionActionClient(
  "hris.identity.impersonate",
)
  .inputSchema(stopImpersonationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.impersonate");
    const actorAccountType = await getActorAccountType(actor);
    if (
      actorAccountType !== "PLATFORM_ADMIN" &&
      actorAccountType !== "TENANT_ADMIN"
    ) {
      throw new ActionError("errors.forbidden");
    }
    const session = await prisma.impersonationSession.findUnique({
      where: { id: parsedInput.sessionId },
      select: {
        id: true,
        endedAt: true,
        actorUserId: true,
        targetUserId: true,
        mode: true,
        target: { select: { tenantId: true } },
      },
    });
    if (!session) throw new ActionError("errors.notFound");
    if (session.endedAt) throw new ActionError("errors.notFound");
    if (!session.target.tenantId) {
      throw new ActionError("errors.forbidden");
    }
    await assertTenantAccess(actor, session.target.tenantId);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.impersonationSession.update({
        where: { id: session.id },
        data: { endedAt: now },
      });
      await writeAudit(tx, {
        tenantId: session.target.tenantId ?? actor.tenantId,
        actorUserId: actor.userId,
        action: "IMPERSONATION_STOPPED",
        entityType: "ImpersonationSession",
        entityId: session.id,
        after: {
          actorUserId: session.actorUserId,
          targetUserId: session.targetUserId,
          mode: session.mode,
          endedAt: now.toISOString(),
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/admin/users");
    revalidatePath("/", "layout");
    return { ok: true };
  });

export const endMyImpersonationAction = authActionClient
  .inputSchema(endMyImpersonationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    const session = await prisma.impersonationSession.findFirst({
      where: {
        id: parsedInput.sessionId,
        actorUserId: actor.userId,
        endedAt: null,
      },
      select: {
        id: true,
        actorUserId: true,
        targetUserId: true,
        mode: true,
      },
    });
    if (!session) throw new ActionError("errors.notFound");
    const target = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: { tenantId: true },
    });
    const tenantId = target?.tenantId ?? actor.tenantId;
    if (!tenantId) throw new ActionError("errors.forbidden");
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.impersonationSession.update({
        where: { id: session.id },
        data: { endedAt: now },
      });
      await writeAudit(tx, {
        tenantId,
        actorUserId: actor.userId,
        action: "IMPERSONATION_STOPPED",
        entityType: "ImpersonationSession",
        entityId: session.id,
        after: {
          actorUserId: session.actorUserId,
          targetUserId: session.targetUserId,
          mode: session.mode,
          endedAt: now.toISOString(),
        },
        requestId: actor.requestId,
      });
    });
    revalidatePath("/", "layout");
    return { ok: true };
  });

export const purgeEmployeeAction = permissionActionClient("hris.employee.purge")
  .inputSchema(purgeEmployeeActionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.employee.purge");
    const result = await purgeEmployee(actor, parsedInput.employeeId, {
      confirm: parsedInput.confirm,
      reason: parsedInput.reason,
    });
    revalidatePath("/people");
    revalidatePath(`/people/${parsedInput.employeeId}`);
    revalidatePath("/admin/users");
    return result;
  });

export const resetUserMfaAction = permissionActionClient(
  "hris.identity.mfa.admin",
)
  .inputSchema(resetUserMfaSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.mfa.admin");
    const result = await resetUserMfa(actor, parsedInput);
    revalidatePath("/admin/users");
    return result;
  });

export const relinkIdentityLinkAction = permissionActionClient(
  "hris.identity.link.manage",
)
  .inputSchema(relinkIdentityLinkSchema)
  .action(async ({ parsedInput, ctx }) => {
    const actor = ctx.actor;
    assertPermission(actor, "hris.identity.link.manage");
    const result = await relinkIdentityLink(actor, parsedInput);
    revalidatePath("/admin/users");
    return result;
  });
