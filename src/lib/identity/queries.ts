import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  hasAny,
  requirePermission,
} from "@/lib/identity/authorize";
import { maskPersonFields } from "@/lib/identity/mask";
import { domainError } from "@/lib/platform/errors";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  getAllowedTenantIds,
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
  scopeMatches,
} from "@/lib/identity/scope";
import {
  normalizeUserListFilters,
  type UserListFilters,
} from "@/lib/identity/schemas";

/**
 * Lists user accounts inside the actor's tenant boundary (group tenants for a
 * GROUP-scoped actor) and attaches the linked employee's masked administrative
 * code. Employee lookups run through employeeScopeWhere; person fields go
 * through maskPersonFields before anything reaches the page.
 *
 * Optional search/status/accountType filters are applied server-side.
 */
export async function listIdentityUsers(
  actor: ActorContext,
  rawFilters: Partial<UserListFilters> = {},
) {
  requirePermission(actor, "hris.identity.user.read");
  const filters = normalizeUserListFilters(rawFilters);
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return { data: [], nextCursor: null };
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
  const now = new Date();
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), TABLE_PAGE_SIZE_MAX);
  if (filters.cursor) {
    const cursorRow = await prisma.user.findFirst({
      where: { id: filters.cursor, tenantId: { in: tenantIds } },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const userWhere = {
    tenantId: { in: tenantIds },
    ...(filters.statuses && filters.statuses.length > 0
      ? { status: { in: filters.statuses } }
      : filters.status
        ? { status: filters.status }
        : {}),
    ...(filters.accountTypes && filters.accountTypes.length > 0
      ? { accountType: { in: filters.accountTypes } }
      : filters.accountType
        ? { accountType: filters.accountType }
        : {}),
    ...(filters.email
      ? {
          email: { contains: filters.email, mode: "insensitive" as const },
        }
      : {}),
    ...(filters.name
      ? {
          name: { contains: filters.name, mode: "insensitive" as const },
        }
      : {}),
    ...(filters.roleIds && filters.roleIds.length > 0
      ? {
          userRoles: {
            some: {
              roleId: { in: filters.roleIds },
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
            },
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            {
              email: { contains: filters.search, mode: "insensitive" as const },
            },
            {
              name: { contains: filters.search, mode: "insensitive" as const },
            },
          ],
        }
      : {}),
  };
  const orderBy = filters.sort
    ? [
        { [filters.sort.field]: filters.sort.direction },
        { id: filters.sort.direction },
      ]
    : [{ createdAt: "desc" as const }, { id: "desc" as const }];
  const [rawUsers, employees] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      include: {
        userRoles: {
          include: { role: true },
          orderBy: { effectiveFrom: "desc" },
        },
        accounts: {
          where: { providerId: "credential" },
          select: { id: true },
          take: 1,
        },
        userInvitations: {
          where: {
            usedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: { id: true },
          take: 1,
        },
      },
      orderBy,
      take: limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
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
  const hasMore = rawUsers.length > limit;
  const users = hasMore ? rawUsers.slice(0, limit) : rawUsers;
  const nextCursor =
    hasMore && users.length > 0 ? (users[users.length - 1]?.id ?? null) : null;
  const isHr = can(actor, "hris.employee.update");
  const employeesByEmail = new Map<string, (typeof employees)[number]>();
  for (const employee of employees) {
    const email = employee.person.personalEmail?.trim().toLowerCase();
    if (email) employeesByEmail.set(email, employee);
  }
  const scopeActor = { ...actor, allowedTenantIds: tenantIds };
  const data = users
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
  return { data, nextCursor };
}

export type EmployeeInvitationTarget = {
  id: string;
  name: string;
  email: string;
  status: string;
  hasPassword: boolean;
  hasActiveInvitation: boolean;
};

/**
 * Returns the linked login account for an employee when the actor may issue
 * invitation links. Used by the People employee profile as a shortcut to the
 * same invitation action exposed on /admin/users.
 */
export async function getEmployeeInvitationTarget(
  actor: ActorContext,
  employeeId: string,
): Promise<EmployeeInvitationTarget | null> {
  requirePermission(actor, "hris.identity.user.manage");
  const tenantIds = await getAllowedTenantIds(actor);
  if (!employeeId || tenantIds.length === 0) return null;
  const now = new Date();
  const link = await prisma.identityLink.findFirst({
    where: {
      employeeId,
      tenantId: { in: tenantIds },
      provider: "PASSWORD",
      revokedAt: null,
      employee: { tenantId: { in: tenantIds } },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          tenantId: true,
          accounts: {
            where: { providerId: "credential" },
            select: { id: true },
            take: 1,
          },
          userInvitations: {
            where: {
              usedAt: null,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!link || !link.user.tenantId) return null;
  return {
    id: link.user.id,
    name: link.user.name,
    email: link.user.email,
    status: link.user.status,
    hasPassword: link.user.accounts.length > 0,
    hasActiveInvitation: link.user.userInvitations.length > 0,
  };
}

/** Reads the actor's account type for role-management policy decisions. */
export async function getActorAccountType(
  actor: ActorContext,
): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { accountType: true },
  });
  return user?.accountType ?? null;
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

/** Reads one role within the actor's tenant boundary. */
export async function getIdentityRole(actor: ActorContext, roleId: string) {
  requirePermission(actor, "hris.identity.role.read");
  if (!roleId) return null;
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return null;
  return prisma.role.findFirst({
    where: {
      id: roleId,
      OR: [{ tenantId: null }, { tenantId: { in: tenantIds } }],
    },
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { userRoles: true } },
    },
  });
}

/** Full permission catalog for role editors. */
export async function listPermissionCatalog(actor: ActorContext) {
  requirePermission(actor, "hris.identity.permission.read");
  return prisma.permission.findMany({
    select: { key: true, module: true, label: true },
    orderBy: [{ module: "asc" }, { key: "asc" }],
  });
}

/** Lightweight user lookup for filters and selects. */
export async function listIdentityUserOptions(actor: ActorContext) {
  requirePermission(actor, "hris.identity.user.read");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return [];
  return prisma.user.findMany({
    where: { tenantId: { in: tenantIds } },
    select: {
      id: true,
      name: true,
      email: true,
      tenantId: true,
      accountType: true,
      status: true,
    },
    orderBy: { name: "asc" },
    take: 500,
  });
}

/**
 * Employees the actor can link when provisioning an account. Names and codes
 * pass through the same masking rules as the directory.
 */
export async function listProvisionableEmployees(actor: ActorContext) {
  requirePermission(actor, "hris.identity.user.manage");
  const homeTenantId = actor.tenantId;
  const tenantIds = await getAllowedTenantIds(actor);
  if (!homeTenantId || !tenantIds.includes(homeTenantId)) return [];
  const [scopeWhere, actorEmployeeId, directReportIds] = await Promise.all([
    employeeScopeWhere(actor),
    resolveActorEmployeeId(actor),
    getDirectReportEmployeeIds(actor),
  ]);
  const employees = await prisma.employee.findMany({
    where: { AND: [{ tenantId: homeTenantId }, scopeWhere] },
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
      tenantId: true,
      person: {
        select: {
          legalName: true,
          preferredName: true,
          personalEmail: true,
        },
      },
    },
    orderBy: { employeeCode: "asc" },
    take: 250,
  });
  const isHr = can(actor, "hris.employee.update");
  return employees.map((employee) => {
    const masked = maskPersonFields(
      {
        legalName: employee.person.legalName,
        preferredName: employee.person.preferredName,
        personalEmail: employee.person.personalEmail,
        employeeCode: employee.employeeCode,
      },
      actor,
      {
        isHr,
        isSelf: employee.id === actorEmployeeId,
        isManager: directReportIds.includes(employee.id),
      },
    );
    const nameMasked = masked.maskedFields.includes("legalName");
    const codeMasked = masked.maskedFields.includes("employeeCode");
    const emailMasked = masked.maskedFields.includes("personalEmail");
    return {
      id: employee.id,
      name: nameMasked
        ? "\u2022\u2022\u2022\u2022"
        : (masked.data.legalName ?? masked.data.preferredName ?? "\u2014"),
      employeeCode: codeMasked
        ? "\u2022\u2022\u2022\u2022"
        : (masked.data.employeeCode ?? "\u2014"),
      email: emailMasked ? null : (masked.data.personalEmail ?? null),
      companyId: employee.companyId,
      tenantId: employee.tenantId,
      maskedFields: masked.maskedFields,
    };
  });
}

/** Employees in the actor's tenant boundary and data scope for relinking. */
export async function listRelinkableEmployees(actor: ActorContext) {
  requirePermission(actor, "hris.identity.link.manage");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return [];
  const [scopeWhere, actorEmployeeId, directReportIds] = await Promise.all([
    employeeScopeWhere(actor),
    resolveActorEmployeeId(actor),
    getDirectReportEmployeeIds(actor),
  ]);
  const employees = await prisma.employee.findMany({
    where: { AND: [{ tenantId: { in: tenantIds } }, scopeWhere] },
    select: {
      id: true,
      employeeCode: true,
      companyId: true,
      tenantId: true,
      person: {
        select: {
          legalName: true,
          preferredName: true,
          personalEmail: true,
        },
      },
    },
    orderBy: { employeeCode: "asc" },
    take: 250,
  });
  const isHr = can(actor, "hris.employee.update");
  return employees.map((employee) => {
    const masked = maskPersonFields(
      {
        legalName: employee.person.legalName,
        preferredName: employee.person.preferredName,
        personalEmail: employee.person.personalEmail,
        employeeCode: employee.employeeCode,
      },
      actor,
      {
        isHr,
        isSelf: employee.id === actorEmployeeId,
        isManager: directReportIds.includes(employee.id),
      },
    );
    const nameMasked = masked.maskedFields.includes("legalName");
    const codeMasked = masked.maskedFields.includes("employeeCode");
    const emailMasked = masked.maskedFields.includes("personalEmail");
    return {
      id: employee.id,
      name: nameMasked
        ? "\u2022\u2022\u2022\u2022"
        : (masked.data.legalName ?? masked.data.preferredName ?? "\u2014"),
      employeeCode: codeMasked
        ? "\u2022\u2022\u2022\u2022"
        : (masked.data.employeeCode ?? "\u2014"),
      email: emailMasked ? null : (masked.data.personalEmail ?? null),
      companyId: employee.companyId,
      tenantId: employee.tenantId,
      maskedFields: masked.maskedFields,
    };
  });
}

/** Companies inside both the actor's tenant boundary and company scope. */
export async function listIdentityCompanies(actor: ActorContext) {
  if (
    !hasAny(actor, [
      "hris.identity.user.read",
      "hris.identity.role.read",
      "hris.identity.access.manage",
    ])
  ) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Missing permission");
  }
  const tenantIds = await getAllowedTenantIds(actor);
  const companyIds = actor.companyIds ?? [];
  if (tenantIds.length === 0 || companyIds.length === 0) return [];
  return prisma.company.findMany({
    where: { tenantId: { in: tenantIds }, id: { in: companyIds } },
    select: { id: true, code: true, name: true, tenantId: true },
    orderBy: { code: "asc" },
  });
}

/** Access scopes grouped with their users plus the reference data for forms. */
export async function listIdentityAccessScopes(actor: ActorContext) {
  requirePermission(actor, "hris.identity.access.manage");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) {
    return { users: [], companies: [], orgUnits: [] };
  }
  const companyIds = actor.companyIds ?? [];
  const [users, companies, orgUnits] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: { in: tenantIds } },
      select: {
        id: true,
        name: true,
        email: true,
        accountType: true,
        status: true,
        tenantId: true,
        accessScopes: {
          orderBy: { effectiveFrom: "desc" },
          include: {
            company: { select: { id: true, code: true, name: true } },
            orgUnit: {
              select: { id: true, code: true, name: true, companyId: true },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    companyIds.length === 0
      ? Promise.resolve([])
      : prisma.company.findMany({
          where: { tenantId: { in: tenantIds }, id: { in: companyIds } },
          select: { id: true, code: true, name: true, tenantId: true },
          orderBy: { code: "asc" },
        }),
    companyIds.length === 0
      ? Promise.resolve([])
      : prisma.organizationUnit.findMany({
          where: {
            tenantId: { in: tenantIds },
            companyId: { in: companyIds },
          },
          select: {
            id: true,
            code: true,
            name: true,
            companyId: true,
            tenantId: true,
          },
          orderBy: { name: "asc" },
        }),
  ]);
  return { users, companies, orgUnits };
}

/**
 * Active impersonation sessions visible to an administrator. Requires the
 * impersonate token; targets are constrained to the actor's tenant boundary.
 */
export async function listActiveImpersonations(actor: ActorContext) {
  requirePermission(actor, "hris.identity.impersonate");
  const tenantIds = await getAllowedTenantIds(actor);
  if (tenantIds.length === 0) return [];
  const now = new Date();
  const rows = await prisma.impersonationSession.findMany({
    where: {
      endedAt: null,
      expiresAt: { gt: now },
      OR: [
        { actorUserId: actor.userId },
        { target: { tenantId: { in: tenantIds } } },
      ],
    },
    include: {
      actor: { select: { id: true, name: true, email: true } },
      target: {
        select: { id: true, name: true, email: true, tenantId: true },
      },
    },
    orderBy: { startedAt: "desc" },
    take: 50,
  });
  return rows.filter(
    (row) =>
      row.target.tenantId != null && tenantIds.includes(row.target.tenantId),
  );
}

/**
 * Resolves the active impersonation that applies to the current session user,
 * using the same predicate as src/lib/identity/actor.ts. Used by the banner.
 */
export async function getActiveImpersonation(actor: ActorContext) {
  if (!actor.impersonation) return null;
  const now = new Date();
  return prisma.impersonationSession.findFirst({
    where: {
      actorUserId: actor.userId,
      endedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { startedAt: "desc" },
    include: {
      actor: { select: { id: true, name: true, email: true } },
      target: { select: { id: true, name: true, email: true } },
    },
  });
}
