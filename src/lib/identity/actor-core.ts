import { can, PermissionError } from "@/lib/identity/authorize";
/**
 * Rejects portal-only candidate accounts from every internal endpoint. Called
 * by getActor() for all internal routes/actions and by token-only internal
 * routes that do not resolve an ActorContext.
 */
export function assertInternalAccountType(
  accountType: string | null | undefined,
): void {
  if (accountType === "CANDIDATE") {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Candidate accounts cannot access internal endpoints.",
    );
  }
}
export type ScopeTypeValue =
  "OWN" | "DIRECT_REPORTS" | "DEPARTMENT" | "COMPANY" | "TENANT" | "GROUP";

export type ImpersonationModeValue = "READ_ONLY" | "READ_WRITE";

export type ActorScope = {
  id?: string;
  scopeType: ScopeTypeValue;
  companyId: string | null;
  orgUnitId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};

export type ActorContext = {
  userId: string;
  tenantId: string;
  companyIds: string[];
  permissions: Set<string>;
  scopes: ActorScope[];
  impersonation: {
    actorUserId: string;
    mode: ImpersonationModeValue;
  } | null;
  requestId: string;
};

export type RoleAssignmentInput = {
  effectiveFrom: Date;
  effectiveTo: Date | null;
  companyId?: string | null;
  role: {
    code: string;
    tenantId: string | null;
    permissions: { permission: { key: string } }[];
  };
};

export function isEffective(
  window: { effectiveFrom: Date; effectiveTo: Date | null },
  now: Date,
): boolean {
  if (window.effectiveFrom.getTime() > now.getTime()) return false;
  if (window.effectiveTo && window.effectiveTo.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export function resolvePermissionSet(input: {
  userTenantId: string | null;
  assignments: RoleAssignmentInput[];
  now: Date;
}): Set<string> {
  const permissions = new Set<string>();
  for (const assignment of input.assignments) {
    if (!isEffective(assignment, input.now)) continue;
    const roleTenant = assignment.role.tenantId;
    if (roleTenant && roleTenant !== input.userTenantId) continue;
    for (const entry of assignment.role.permissions) {
      permissions.add(entry.permission.key);
    }
  }
  return permissions;
}

/**
 * Companies the actor may operate on at company-wide scope (COMPANY, TENANT
 * or GROUP). Narrow scopes (OWN, DIRECT_REPORTS, DEPARTMENT) contribute their
 * member companyId to `actor.companyIds` for employee-scoped reads, but never
 * grant company-wide access.
 */
export function resolveCompanyWideIds(input: {
  scopes: readonly ActorScope[];
  companyIds: readonly string[];
  now?: Date;
}): string[] {
  const now = input.now ?? new Date();
  const ids = new Set<string>();
  for (const scope of input.scopes ?? []) {
    if (!isEffective(scope, now)) continue;
    if (scope.scopeType === "TENANT" || scope.scopeType === "GROUP") {
      for (const id of input.companyIds ?? []) ids.add(id);
    } else if (scope.scopeType === "COMPANY") {
      if (scope.companyId) ids.add(scope.companyId);
      else for (const id of input.companyIds ?? []) ids.add(id);
    }
  }
  return [...ids].sort();
}

export function resolveCompanyIds(input: {
  scopes: ActorScope[];
  tenantCompanyIds: string[];
  groupCompanyIds?: string[];
  now: Date;
}): string[] {
  const companyIds = new Set<string>();
  for (const scope of input.scopes) {
    if (!isEffective(scope, input.now)) continue;
    if (scope.scopeType === "TENANT") {
      for (const id of input.tenantCompanyIds) companyIds.add(id);
    } else if (scope.scopeType === "GROUP") {
      for (const id of input.groupCompanyIds ?? input.tenantCompanyIds) {
        companyIds.add(id);
      }
    } else if (scope.companyId) {
      companyIds.add(scope.companyId);
    } else if (scope.scopeType === "COMPANY") {
      for (const id of input.tenantCompanyIds) companyIds.add(id);
    }
  }
  return [...companyIds].sort();
}

export function canHoldSession(status: string): boolean {
  return status === "ACTIVE";
}

/** A Better Auth cookie cache is only valid while the DB session row lives. */
export function isLiveSessionRecord(
  record: { userId: string; expiresAt: Date } | null | undefined,
  userId: string,
  now: Date,
): boolean {
  if (!record) return false;
  if (record.userId !== userId) return false;
  return record.expiresAt.getTime() > now.getTime();
}

export type SessionDenialReason =
  | "ACCOUNT_PENDING"
  | "ACCOUNT_SUSPENDED"
  | "ACCOUNT_REVOKED"
  | "ACCOUNT_INACTIVE";

export function sessionDenialReason(
  status: string,
): SessionDenialReason | null {
  if (status === "ACTIVE") return null;
  if (status === "PENDING_ACTIVATION") return "ACCOUNT_PENDING";
  if (status === "SUSPENDED") return "ACCOUNT_SUSPENDED";
  if (status === "REVOKED") return "ACCOUNT_REVOKED";
  return "ACCOUNT_INACTIVE";
}

/**
 * Legacy boolean helper kept for existing callers/tests; delegates to the
 * shared authorization engine so unknown tokens stay denied.
 */
export function hasPermission(
  actor: Pick<ActorContext, "permissions">,
  permission: string,
): boolean {
  return can(actor, permission);
}
