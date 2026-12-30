# Users and roles

Identity administration is the HRIS admin area under `/admin`. Roles,
permission tokens, scopes and masking are defined in
[`docs/hris/02-identity-rbac.md`](hris/02-identity-rbac.md); the identity model
replaces the boilerplate single-role `users.role_id` model.

## Users — `/admin/users`

- Requires `hris.identity.user.read` to view and
  `hris.identity.user.manage` to create/update/assign roles
  (`hris.identity.role.manage` for role assignment).
- Lists users in the actor's tenant/scope with search, status/account-type/role
  filters and cursor pagination; shows account type, status, roles and
  effective access.
- **Create** (`CreateUserDialog`, `createIdentityUserAction`): name, email,
  account type, company/employee link where applicable, roles and initial
  password (8–128 characters). The credential account is created with Better
  Auth's password hasher in the same transaction; audit rows are written. When
  the initial password is blank, the dialog shows a one-time invitation link
  for the new user instead of closing immediately.
- **Invitation link** (`createUserInvitationAction`): every row action menu
  for an `ACTIVE` or `PENDING_ACTIVATION` account (except yourself) can
  generate `/accept-invitation?token=...` for setting a password without
  email. The same action is available on an employee profile under People when
  that employee has a linked login account. The link expires after 7 days, is
  shown once, and can be regenerated at any time; regenerating invalidates the
  previous link. Suspended/revoked accounts and platform-admin protection rules
  apply like other admin actions. The recipient page sets the password and does
  not change account status.
- **Edit** (`updateIdentityUserAction`, `setIdentityUserStatusAction`,
  `assignUserRoleAction`, `revokeUserRoleAction`): update profile/email,
  status (`PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`), account type
  and effective-dated role assignments. Changing status away from `ACTIVE`
  revokes sessions; changing email revokes active invitation links; role
  changes write audit rows and invalidate actor cache.
- **Impersonation**: start/stop from the user screen with a reason and mode
  (`READ_ONLY` default, max 60 minutes); the app shell renders the banner and
  read-only impersonation refuses mutations (`hris.identity.impersonate`,
  Platform/Tenant Admin account types).
- Platform-admin accounts and roles are protected: only the platform-admin
  account type can manage platform-admin accounts/roles, and self-escalation
  is refused (`SELF_ESCALATION_FORBIDDEN`). The Platform / Super Admin role
  (`HRIS-ROLE-001`) is immutable; other seeded system role permissions can be
  adjusted by the platform-admin account type.
- HR provisions internal accounts from this screen; the demo seed includes 12
  accounts with assigned roles and scopes.

## Roles — `/admin/roles`

- Requires `hris.identity.role.read`; create/edit/delete tenant custom roles
  requires `hris.identity.role.manage`.
- Lists the 11 system roles (`HRIS-ROLE-001..011`, kind `SYSTEM`) and tenant
  custom roles (kind `TENANT`, e.g. seeded `LEAVE_HR_HEAD`), with code, kind,
  description, permission count and assigned user count.
- `/admin/roles/[id]` shows the role's permission tokens. Platform Admin can
  edit permissions on seeded system roles except the protected
  `HRIS-ROLE-001`; system role codes and names stay fixed and system roles
  cannot be deleted. Tenant custom roles can be created/edited/deleted via
  `createTenantRoleAction` / `updateTenantRoleAction` /
  `deleteTenantRoleAction`; roles assigned to users cannot be deleted.
- Permission tokens are picked from the 100-entry registry; invalid keys are
  rejected and the role preset/registry tests cover the catalog.

## Access scopes — `/admin/access`

- Requires `hris.identity.access.manage`.
- Lists effective-dated `AccessScope` rows (`OWN`, `DIRECT_REPORTS`,
  `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`) with optional company/org-unit
  constraints and `effectiveFrom`/`effectiveTo`.
- Create/update actions (`createAccessScopeAction`, `updateAccessScopeAction`)
  grant or revoke scoped access with audit rows; scope changes invalidate the
  actor cache.

## Audit log — `/admin/audit`

- Requires `hris.audit.read`.
- Tenant-scoped, cursor-paginated `AuditEvent` list with actor/action/entity/
  date filters. Audit rows are append-only (PostgreSQL trigger blocks
  UPDATE/DELETE) and snapshots are redacted through the shared redaction
  module; export uses the reporting export pipeline.

## Adding or changing roles programmatically

Use the identity server actions in `src/lib/identity/actions.ts` or the shared
registry in `src/lib/identity/permission-registry.ts`. Do not add a second
authorization path or bypass `requirePermission`/`getActor()`.
