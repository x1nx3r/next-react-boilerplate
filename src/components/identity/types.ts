export type CompanyOption = {
  id: string;
  code: string;
  name: string;
  tenantId: string;
};

export type RoleOption = {
  id: string;
  code: string;
  name: string;
  kind: string;
  isSystem: boolean;
  tenantId: string | null;
};

export type EmployeeOption = {
  id: string;
  name: string;
  employeeCode: string;
  email: string | null;
  companyId: string;
  tenantId: string;
};

export type UserRoleView = {
  id: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  companyId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type UserRowView = {
  id: string;
  name: string;
  email: string;
  accountType: string;
  status: string;
  jobTitle: string | null;
  tenantId: string;
  roles: UserRoleView[];
  employeeCode: string | null;
  employeeMasked: boolean;
  hasPassword: boolean;
  hasActiveInvitation: boolean;
};

export type InvitationTarget = Pick<
  UserRowView,
  "id" | "name" | "email" | "status" | "hasPassword" | "hasActiveInvitation"
>;

export type ActiveImpersonationView = {
  id: string;
  actorName: string;
  actorEmail: string;
  targetName: string;
  targetEmail: string;
  mode: string;
  startedAt: string;
  expiresAt: string;
};

export type AccessScopeView = {
  id: string;
  scopeType: string;
  companyId: string | null;
  orgUnitId: string | null;
  companyLabel: string | null;
  orgUnitLabel: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type AccessUserView = {
  id: string;
  name: string;
  email: string;
  accountType: string;
  status: string;
  tenantId: string;
  scopes: AccessScopeView[];
};

export type OrgUnitOption = {
  id: string;
  name: string;
  code: string;
  companyId: string;
  tenantId: string;
};

export type PermissionOption = {
  key: string;
  module: string;
  label: string;
};
