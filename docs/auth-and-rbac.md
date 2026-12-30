# Authentication and RBAC

The HRIS uses Better Auth for authentication and an app-owned RBAC model in
`src/lib/identity/`. The full role catalog, permission registry, scopes and
masking rules are specified in
[`docs/hris/02-identity-rbac.md`](hris/02-identity-rbac.md).

## Authentication

- Better Auth lives at `src/lib/auth/auth.ts` and handles `/api/auth/*`.
- Email/password is enabled; public self-registration is disabled
  (`disableSignUp: true`). HR provisions internal accounts from
  `/admin/users`; candidate accounts are created by
  `POST /api/v1/public/[tenantCode]/candidate/register` with
  `accountType = CANDIDATE` and no HRIS roles/permissions.
- Google OIDC is optional. When both `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET` are set, Better Auth configures the `google` social
  provider and `/login` renders "Sign in with Google"
  (`authClient.signIn.social` with `safeNextPath`). When either value is empty,
  the provider is not registered and the email/password UI is unchanged.
- Google sign-in requires a pre-provisioned account (FR-127). Better Auth's
  `user.validateUserInfo` gate rejects external OAuth/SSO `create-user` with
  `ACCOUNT_NOT_PROVISIONED`; an existing provisioned user with the same
  verified Google email is linked and signed in. Session status checks still
  apply, so only `ACTIVE` users get a session. OAuth callback errors redirect
  to `/login?error=...`, where `authErrorMessage` translates the code.
- Account statuses are `PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`,
  `REVOKED`; only `ACTIVE` can hold a session. The `session.create.before`
  Better Auth hook rejects other statuses, and `getSession()` re-checks them.
- Sessions live in Postgres; cookie name prefix is `next-boilerplate`, session
  lifetime is 7 days with a 5-minute cookie cache. Since W8.A, `getSession()`
  also verifies the live `Session` row (`id`, `userId`, `expiresAt`) on every
  request, so a revoked/deleted session fails closed immediately.
- Password reset uses a one-hour token and revokes other sessions.
- Invitation links let admins hand a new account a set-password link without
  SMTP. Links are hashed at rest, single-use, expire after 7 days, and can be
  regenerated from `/admin/users`; accepting one creates or updates the
  credential account and revokes sessions. See
  [ADR 0022](adr/0022-user-invitation-links.md).
- Two-factor authentication uses the Better Auth `twoFactor` plugin: 6-digit
  30-second TOTP plus 10 backup codes; `/settings/security` enrolls/disables
  it, `/two-factor` handles the challenge.
- Rate limiting is enabled outside tests and E2E (`NODE_ENV !== "test"` and
  `E2E !== "1"`); W8.A adds per-route auth, confirm-password (5/min),
  sensitive-mutation and signed-download limits.
- Mutating `/api/*` and Server Action requests enforce same-origin checks
  (`Origin`/`Sec-Fetch-Site`) and reject cross-site browser requests;
  server-to-server callers without an `Origin` header keep working. Login
  redirects use `safeNextPath` (`src/lib/auth/safe-next-path.ts`).
- Sensitive actions can require a recent password confirmation via
  `/confirm-password` (15-minute `pwd_confirmed` cookie,
  `hasRecentPasswordConfirmation()`).
- Mail uses SMTP (`SMTP_HOST`/`SMTP_PORT`/`MAIL_FROM`); Mailpit is available at
  `http://localhost:8025` in the Compose stack. Without SMTP, auth links are
  logged instead of failing the request.

## Actors, roles and permissions

- `getActor()` (`src/lib/identity/actor.ts` / `actor-core.ts`) resolves the
  session user, tenant, effective-dated `UserRole`s, `AccessScope`s and the
  effective permission set. Unknown assignments deny by default.
- `requirePermission` / `can` in `src/lib/identity/authorize.ts` are the only
  authorization entry points; tokens come from the 100-entry registry in
  `src/lib/identity/permission-registry.ts`.
- Seeded roles: 11 system roles `HRIS-ROLE-001..011` (Platform/Super Admin,
  Tenant Admin, HRD/HR Admin, Payroll, Recruiter, Hiring Manager, Manager,
  Employee, Finance, Attendance Admin, Auditor) plus tenant custom
  `LEAVE_HR_HEAD` with `hris.leave.approve` (12 roles total). Account types
  mirror the personas; `CANDIDATE` is portal-only.
- Data scopes: `OWN`, `DIRECT_REPORTS` (PRIMARY `ReportingAssignment`),
  `DEPARTMENT` (org subtree), `COMPANY`, `TENANT`, `GROUP`; `AccessScope` rows
  can be effective-dated and company/org constrained. Narrow scopes stay
  employee-scoped; company-wide guards use COMPANY/TENANT/GROUP only.
- Employee-backed accounts persist `IdentityLink.personId`/`employeeId`; email
  changes update `emailSnapshot` and never change the employee mapping.
- Field masking: `hris.statutory.view` unmasks statutory/bank fields,
  `hris.salary.view` unmasks salary/payroll amounts, and own-payslip reads use
  `hris.payroll.payslip.read` within scope. Masked values are returned as
  `null` with `maskedFields` (or `••••` in lists/exports).
- Impersonation uses separate `ImpersonationSession` rows (reason required,
  `READ_ONLY` default, max 60 minutes, banner shown); mutating actions are
  refused in read-only mode.
- Payroll separation of duties: verifier, approver, finance sign-off and
  finalizer must be distinct (`SEPARATION_OF_DUTIES_VIOLATION`).

## Identity administration

Screens under `/admin`:

- `/admin/users` — provision/update users, status, account type, role
  assignments, impersonation start/stop (`hris.identity.user.*`).
- `/admin/roles`, `/admin/roles/[id]` — view system roles; Platform Admin can
  edit permissions on seeded system roles except the protected
  `HRIS-ROLE-001` (code/name stay fixed; system roles cannot be deleted);
  create/edit/delete tenant custom roles (`hris.identity.role.*`).
- `/admin/access` — effective-dated access scopes
  (`hris.identity.access.manage`).
- `/admin/audit` — tenant-scoped audit log queries (`hris.audit.read`).

Server actions live in `src/lib/identity/actions.ts` and enforce the same
tenant, permission and privilege-escalation checks as the API. Only actors
authorised for platform administration can manage platform-admin accounts;
users cannot escalate their own roles; sessions are revoked when an account is
suspended/revoked or its access ends.

Additional identity administration controls:

- **Controlled purge/anonymization** — `POST /api/v1/employees/{employeeId}/purge`
  (`hris.employee.purge`, HRD only) requires `confirm: true` (missing/false
  returns `422 VALIDATION_FAILED` with `confirm`). It returns
  `409 PURGE_BLOCKED` for `Person.legalHold`, an employee status other than
  `TERMINATED`/`ARCHIVED`, a linked document with `legalHold = true`, or an
  open employee workflow. Success anonymizes Person PII and linked login
  accounts in one transaction, preserves IDs/employee code/payroll/audit
  history, and appends sensitive `PURGE_EXECUTED` audit. Replays on an already
  anonymized Person do not write a second audit.
- **MFA admin reset** — `POST /api/v1/users/{userId}/mfa-reset`
  (`hris.identity.mfa.admin`) requires a recent password confirmation; without
  it the request fails with `403 STEP_UP_REQUIRED`. Success deletes `TwoFactor`
  and `Session` rows, clears `User.twoFactorEnabled`, and audits sensitive
  `IDENTITY_MFA_RESET`. `/admin/users` exposes the reset confirmation dialog.
- **Manual IdentityLink relink** — `POST /api/v1/users/{userId}/relink`
  (`hris.identity.link.manage`) takes `employeeId`, `reason` and optional
  `provider` (default `PASSWORD`). It validates tenant and employee scope,
  updates or creates the link with `personId`/`employeeId`, clears `revokedAt`,
  refreshes `emailSnapshot` from the account email without changing the email
  identity, and audits sensitive `IDENTITY_LINK_RELINKED`. `/admin/users`
  exposes the relink dialog.
- **Invitation links** — `createUserInvitationAction`
  (`hris.identity.user.manage`) generates a one-time
  `/accept-invitation?token=...` URL for an active or pending account and
  revokes prior active links; it is available from `/admin/users` and appears
  automatically when Create user omits the initial password. Regenerating
  writes sensitive `IDENTITY_INVITATION_ISSUED`. The public
  `/accept-invitation` page sets the password through
  `acceptInvitationAction`, audits `IDENTITY_INVITATION_ACCEPTED`, and leaves
  the activation status unchanged. Links also expire and are revoked by
  suspension/revocation, termination, email or password changes, and
  successful sign-in.

## Adding a role or permission

1. Add the token to `PERMISSION_REGISTRY` in
   `src/lib/identity/permission-registry.ts` and any role preset in
   `SYSTEM_ROLE_SEEDS`.
2. Update the matching table in `docs/hris/02-identity-rbac.md`.
3. Add permission labels in both `src/messages/en.json` and
   `src/messages/id.json`.
4. Update `prisma/seed.ts` behaviour only via the registry; run
   `make db-seed`.
5. Add/adjust unit tests under `tests/unit/identity-*` or
   `tests/unit/permission-registry.test.ts`.

## Career portal candidate accounts

Candidate accounts are Better Auth users with `accountType = CANDIDATE` and
`status = ACTIVE`. Registration creates the user, a `PASSWORD` `IdentityLink`,
a credential `Account` with the Better Auth password hash and the `Candidate`
row (linked by `Candidate.externalSubject = User.id`; there is no
`Candidate.userId` column). Candidate sessions hold no HRIS roles or
permissions and internal `/api/v1` handlers reject them with
`FORBIDDEN_SCOPE`.
