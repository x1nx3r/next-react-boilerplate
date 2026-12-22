# 0012 — HRIS tenancy and app-owned RBAC model

- Status: accepted
- Date: 2026-12-22

## Context

The boilerplate RBAC has one `users.role_id`, three roles and coarse
permissions. The HRIS requires groups, tenants and companies, 11 canonical
roles, permission tokens, data scopes, field-level masking, effective-dated
role assignments and impersonation.

## Decision

Rework the boilerplate RBAC into the HRIS identity model.

- Tenancy is `Group -> Tenant -> Company`; seed one group with one tenant per
  legal entity (STC, TCN, TCL) and one company each, with the schema allowing
  `Tenant 1:N Company`.
- Roles are the 11 canonical `HRIS-ROLE-*` rows plus tenant-local custom
  roles. `Role`, `Permission`, `RolePermission` remain Prisma models; `User`
  gains `tenantId`, `accountType` and the `UserStatus` enum
  (`PENDING_ACTIVATION/ACTIVE/SUSPENDED/REVOKED`); `users.role_id` is removed.
- A user's authorization comes from effective-dated `UserRole` rows and
  `AccessScope` rows (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`,
  `TENANT`, `GROUP`), resolved to a permission set of canonical `hris.*`
  tokens per request.
- Field-level masking and tenant/scope filtering are centralized in the
  identity module and used by every query and serializer.
- Better Auth remains the authentication provider; public self-registration
  is disabled for the HRIS app and accounts are provisioned through the
  activation gate.

## Consequences

- Existing boilerplate admin screens and the old `src/lib/rbac` module are
  replaced by the identity module.
- Every slice must use the shared authorization and scope helpers; no
  module-local permission logic.
