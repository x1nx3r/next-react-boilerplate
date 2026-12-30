export const PLATFORM_ADMIN_ROLE_CODE = "HRIS-ROLE-001";
export const DEFAULT_EMPLOYEE_ROLE_CODE = "HRIS-ROLE-008";

export type RoleIdentity = {
  code: string;
  kind: string;
  isSystem: boolean;
  tenantId: string | null;
};

export function isProtectedSystemRole(
  role: Pick<RoleIdentity, "code">,
): boolean {
  return role.code === PLATFORM_ADMIN_ROLE_CODE;
}

/**
 * Platform admins may adjust permissions on seeded system roles except the
 * protected Platform Admin role. System role code and name stay fixed so
 * workflow role codes and seed invariants remain stable.
 */
export function canEditSystemRolePermissions(
  role: RoleIdentity,
  actorAccountType: string | null | undefined,
): boolean {
  return (
    actorAccountType === "PLATFORM_ADMIN" &&
    role.kind === "SYSTEM" &&
    role.isSystem &&
    role.tenantId === null &&
    !isProtectedSystemRole(role)
  );
}
