# 02 — Identity, roles and access

## 1. Tenancy

```text
Group (STC Group)
  └── Tenant (STC, TCN, TCL)          commercial and policy boundary
        └── Company (legal entity)    employer; 1:1 with tenant in seed
```

- A `Tenant` is the isolation boundary for all data and configuration. Every
  domain table carries `tenantId`; legal-entity tables also carry `companyId`.
- Seed: one `Group` ("STC Group") with three tenants (`STC`, `TCN`, `TCL`),
  each with one company of the same code. Schema supports `Tenant 1:N Company`
  for later use.
- A user belongs to one home tenant. Explicit `AccessScope` rows may grant
  additional companies; cross-tenant access needs a group-scope role and is
  audited.
- Cross-entity moves (`COMPANY_CHANGE`) close the old employment and create a
  new one in the target tenant under the same `Person`, preserving history.

### Scope resolution

- `ActorContext.companyIds` lists every company the actor belongs to through an
  effective `AccessScope` row (including narrow `OWN`, `DIRECT_REPORTS` and
  `DEPARTMENT` scopes). It answers membership and drives employee-scoped reads
  through `employeeScopeWhere()`.
- Company-wide operations use `resolveCompanyWideIds()` / payroll
  `companyWideIds()`: only `COMPANY`, `TENANT` and `GROUP` scopes produce
  company-wide ids. Narrow scopes never widen to the whole company in payroll
  guards or list queries.
- Actor→Employee identity comes from `IdentityLink.employeeId` (with
  `personId`), set at provisioning time and preserved across email changes.

## 2. Authentication

| Topic           | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider        | Better Auth, email + password kept for local, demo and E2E use; Google OIDC is a configuration of the same Better Auth provider when env credentials exist                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Google OIDC     | Enabled when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; `/login` shows "Sign in with Google" only when configured. Pre-provisioned accounts only: unknown Google users are rejected with `ACCOUNT_NOT_PROVISIONED` (no auto-creation); existing provisioned users link by verified Google email, and status checks still gate sessions                                                                                                                                                                                                                                 |
| Provisioning    | HR provisioning actions and built-in outbox consumers for `employee.created` / `employment.started` (`FR-131`) provision or reuse a user with the default `EMPLOYEE` role and an `OWN` `AccessScope` bound to the employment company; public self-registration is disabled. Missing person email is audited (`IDENTITY_PROVISIONING_SKIPPED`) and notifies tenant admins; email matches an existing user in another tenant are never linked (`BR-002`, `IDENTITY_PROVISIONING_CONFLICT` audit/notification). Replays are idempotent; rehire reuses the linked account and link row |
| Account states  | `PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`; only `ACTIVE` can hold a session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Activation gate | Evaluated deterministically on provisioning and on `employment.status.changed` to `PROBATION`/`ACTIVE`: tenant and company active, employment status not `TERMINATED`/`ARCHIVED`, email domain allowed by `EMPLOYMENT.allowed_email_domains` (empty = unrestricted), and when `EMPLOYMENT.onboarding_gate_activation` is true all required onboarding tasks are `COMPLETED`/`WAIVED`. Passing sets `ACTIVE`; failing sets or keeps `PENDING_ACTIVATION` and records the reasons on the audit event                                                                                 |
| Identity link   | `IdentityLink(tenantId, provider, externalSubject)` is the stable key; employee-backed links persist `personId`/`employeeId` (HRIS-ENT-005). Email changes update `emailSnapshot` only; actor→employee resolution reads the link and never matches by email (HRIS-AC-144). Rehire reuses the person's link and account and points the link at the new employee row. Manual relink (`hris.identity.link.manage`, `POST /api/v1/users/{userId}/relink`) updates `personId`/`employeeId`, clears `revokedAt` and refreshes `emailSnapshot` without changing the account email         |
| Sessions        | Better Auth session table; revocation by deleting sessions. Setting a user's status away from `ACTIVE` in identity admin deletes their sessions immediately. Termination/archive (`employee.terminated`, `employment.status.changed`, and the `identity.syncEmploymentStatus` job for effective-dated rows) sets status `REVOKED`, deletes sessions, ends active `UserRole`/`AccessScope` rows by setting `effectiveTo` while preserving history, and audits `IDENTITY_ACCESS_REVOKED`                                                                                             |
| Invitations     | Admins with `hris.identity.user.manage` can issue/regenerate a single-use `/accept-invitation?token=...` link for `ACTIVE` or `PENDING_ACTIVATION` accounts (not self, with platform-admin protection). Tokens are hashed at rest, expire after 7 days, and are revoked on regeneration, status change, email/password change, termination, successful sign-in or acceptance. Acceptance creates/updates the `credential` account, revokes sessions, audits `IDENTITY_INVITATION_ACCEPTED` and leaves `User.status` unchanged (activation gate stays authoritative)                |
| Impersonation   | `ImpersonationSession` with reason, mode (`READ_ONLY` default), expiry (max 60 min), banner, audit of start/stop and every action                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| MFA             | TOTP schema present (Better Auth twoFactor); enrollment UI stays; enforcement is deferred (`VO-IAM-002 = off`). Admin reset (`hris.identity.mfa.admin` + recent password confirmation via `STEP_UP_REQUIRED`) deletes factors and sessions, clears `twoFactorEnabled` and audits `IDENTITY_MFA_RESET`                                                                                                                                                                                                                                                                              |
| SAML            | Deferred; `IdentityLink.provider` supports `SAML` later                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

The boilerplate's public sign-up, `registration_approval` setting and
single-role `users.role_id` are removed by the identity rework. User
administration is the HRIS identity admin screen.

## 3. Role catalog

Eleven canonical system roles (shared catalog with `Role.tenantId` null) plus
the seed's tenant custom `LEAVE_HR_HEAD` role on tenant STC (12 seeded roles
total; tenant-local custom roles have `tenantId` set, and user-created custom
roles use a `CUSTOM_*` code). A user can hold multiple roles with effective
dates; the default single role is `EMPLOYEE`.

| Code          | Role                   | Persona                                               | Data scope default | Summary of permissions                                                     |
| ------------- | ---------------------- | ----------------------------------------------------- | ------------------ | -------------------------------------------------------------------------- |
| HRIS-ROLE-001 | Platform / Super Admin | platform administration, support                      | GROUP              | tenant and identity administration, impersonation, config, audit read      |
| HRIS-ROLE-002 | Tenant Admin           | company configuration                                 | TENANT             | tenant config, roles, workflow config, org, master data, audit read        |
| HRIS-ROLE-003 | HRD / HR Admin         | people operations                                     | COMPANY            | employee lifecycle, org, documents, onboarding, leave policy, reports      |
| HRIS-ROLE-004 | Payroll                | payroll processing (Admin and Owner tiers via tokens) | COMPANY            | payroll periods, runs, verify; Owner tier: approve, finalize, paid, adjust |
| HRIS-ROLE-005 | Recruiter              | hiring operations                                     | COMPANY            | vacancies, pipeline, scorecards, offers, conversion                        |
| HRIS-ROLE-006 | Hiring Manager         | assigned requisitions                                 | ASSIGNED           | read assigned vacancies, pipeline, scorecards, offer input                 |
| HRIS-ROLE-007 | Manager                | team approval and performance                         | DIRECT_REPORTS     | team read, approvals, attendance correction, leave, performance assessment |
| HRIS-ROLE-008 | Employee               | self-service                                          | OWN                | own profile, attendance, leave, payslip, assessments, development plan     |
| HRIS-ROLE-009 | Finance                | financial verification and payout                     | COMPANY            | finance sign-off, payout recording, payroll summary reads                  |
| HRIS-ROLE-010 | Attendance Admin       | sites, schedules, corrections                         | COMPANY            | site/geofence, schedule, shift, correction admin, attendance policy        |
| HRIS-ROLE-011 | Auditor                | read-only audit and reporting                         | TENANT             | audit read, report view/export, read-only everywhere                       |

Platform Admin may adjust permissions on seeded system roles through
`/admin/roles/[id]` (`updateTenantRoleAction`), except the protected
`HRIS-ROLE-001` Platform / Super Admin role. System role codes and names stay
fixed and system roles cannot be deleted; seed reruns preserve edited system
permissions.

Permission tiers (not roles): Payroll Admin = `hris.payroll.run.execute` +
`verify` + `component.manage` + `period.manage`; Payroll Owner =
`hris.payroll.run.approve` + `finalize` + `paid` + `adjust`. The HR Head
approval tier (`BR-077`) is represented by a tenant-configurable workflow step
that resolves to users holding `hris.leave.approve` and an assigned
`LEAVE_HR_HEAD` role mapping; seed a custom tenant role `LEAVE_HR_HEAD` with
`hris.leave.approve` for the workflow step. Performance administration uses
`HRD` permissions; there is no separate performance role.

## 4. Permission token registry

Every authorization check uses one of these 100 tokens
(`src/lib/identity/permission-registry.ts`). Tokens are the only vocabulary:
no module invents another. `tenant` and `scope` are always applied on top of
the token.

### Identity and platform

| Token                               | Allows                                                           |
| ----------------------------------- | ---------------------------------------------------------------- |
| `hris.identity.user.read`           | list/read user accounts in scope                                 |
| `hris.identity.user.manage`         | provision, update status/account type/email of user accounts     |
| `hris.identity.role.read`           | list roles and permission mappings                               |
| `hris.identity.role.manage`         | create/update roles and assign roles to users                    |
| `hris.identity.permission.read`     | read the permission catalog                                      |
| `hris.identity.link.manage`         | relink IdentityLink                                              |
| `hris.identity.access.manage`       | grant/revoke effective-dated access scope                        |
| `hris.identity.impersonate`         | start/stop impersonation (Platform/Tenant Admin only)            |
| `hris.identity.mfa.admin`           | reset MFA factors for a user                                     |
| `hris.audit.read`                   | query/export audit events                                        |
| `hris.config.manage`                | edit configuration entries (all areas except workflow)           |
| `hris.workflow.config`              | create/update workflow definitions and routing                   |
| `hris.workflow.cancel`              | cancel workflow instances; cancel-after-approved is compensating |
| `hris.workflow.delegate`            | create workflow delegations                                      |
| `hris.workflow.force_close`         | force-close stale workflow instances (Platform/Tenant Admin)     |
| `hris.document.read`                | list/read documents in scope                                     |
| `hris.document.upload`              | register/upload document versions                                |
| `hris.document.manage`              | archive documents, manage versions and document types            |
| `hris.notification.template.manage` | edit notification templates                                      |
| `hris.report.view`                  | view reports in scope                                            |
| `hris.report.export`                | request report exports                                           |
| `hris.report.catalog.manage`        | manage report catalog entries and shared views                   |
| `hris.export`                       | sensitive bulk export (employee/candidate/audit data)            |

### People (MOD-001)

| Token                      | Allows                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `hris.employee.read`       | directory, profile, timeline reads in scope                                                    |
| `hris.employee.create`     | create employee/person/employment; rehire                                                      |
| `hris.employee.update`     | update HR-owned profile and employment fields                                                  |
| `hris.employee.purge`      | controlled anonymization/purge (HRD only)                                                      |
| `hris.self.read`           | read own profile                                                                               |
| `hris.self.update`         | update whitelisted self-service fields                                                         |
| `hris.timeline.read`       | read employee timeline in scope                                                                |
| `hris.org.read`            | read organization tree                                                                         |
| `hris.org.manage`          | create/update/archive organization units                                                       |
| `hris.position.read`       | read positions                                                                                 |
| `hris.position.manage`     | create/update/archive positions                                                                |
| `hris.master.read`         | read master values (job family, level, grade, employment type/status)                          |
| `hris.master.manage`       | manage master values                                                                           |
| `hris.assignment.manage`   | manage ReportingAssignment (manager changes)                                                   |
| `hris.event.create`        | create employment events (promotion, transfer, status change, contract change, company change) |
| `hris.numbering.configure` | edit employee code templates                                                                   |
| `hris.bulk.import`         | bulk import jobs                                                                               |
| `hris.bulk.export`         | bulk employee export jobs                                                                      |
| `hris.onboarding.read`     | read onboarding checklists                                                                     |
| `hris.onboarding.manage`   | generate and complete onboarding tasks                                                         |
| `hris.onboarding.waive`    | waive required onboarding tasks                                                                |

### Attendance & leave (MOD-005)

| Token                                | Allows                                                         |
| ------------------------------------ | -------------------------------------------------------------- |
| `hris.attendance.read`               | read attendance events/days/history in scope                   |
| `hris.attendance.schedule.manage`    | shifts and employee schedules                                  |
| `hris.attendance.site.manage`        | sites and geofences                                            |
| `hris.attendance.policy.manage`      | attendance policy config (late threshold, WFH, photo, offline) |
| `hris.attendance.correction.approve` | approve/reject attendance corrections                          |
| `hris.attendance.correction.admin`   | admin/bulk corrections                                         |
| `hris.attendance.event.ingest`       | device/agent event ingestion (service accounts)                |
| `hris.leave.read`                    | read leave requests and balances in scope                      |
| `hris.leave.request`                 | submit/cancel own leave requests                               |
| `hris.leave.approve`                 | approve/reject leave (tier steps)                              |
| `hris.leave.override`                | HRD override of overlap/cancel on behalf                       |
| `hris.leave.policy.manage`           | leave types and policy                                         |
| `hris.leave.balance.adjust`          | manual leave balance adjustments                               |

### Payroll (MOD-002)

| Token                              | Allows                                                  |
| ---------------------------------- | ------------------------------------------------------- |
| `hris.payroll.period.read`         | read payroll periods                                    |
| `hris.payroll.period.manage`       | open/close payroll periods                              |
| `hris.payroll.component.read`      | read salary components                                  |
| `hris.payroll.component.manage`    | manage salary components                                |
| `hris.payroll.compensation.read`   | read compensation records                               |
| `hris.payroll.compensation.manage` | manage effective-dated compensation                     |
| `hris.payroll.run.read`            | read runs, items, variance                              |
| `hris.payroll.run.execute`         | create run, calculate                                   |
| `hris.payroll.run.verify`          | verify run                                              |
| `hris.payroll.run.approve`         | approve run (Payroll Owner tier)                        |
| `hris.payroll.finance.signoff`     | Finance sign-off on APPROVED step                       |
| `hris.payroll.finalize`            | finalize run (Owner tier)                               |
| `hris.payroll.paid`                | record payout                                           |
| `hris.payroll.adjust`              | create post-final adjustments                           |
| `hris.payroll.adjustment.read`     | read adjustments                                        |
| `hris.payroll.payslip.read`        | read payslips in scope (own/team/company by data scope) |
| `hris.payroll.monthlyvalue.read`   | read monthly value / total reward                       |
| `hris.payroll.integration.manage`  | payroll integration status and retry                    |
| `hris.salary.view`                 | unmask salary fields                                    |
| `hris.statutory.view`              | unmask NIK/NPWP/BPJS/bank fields                        |

### Hiring (MOD-003)

| Token                            | Allows                                         |
| -------------------------------- | ---------------------------------------------- |
| `hris.hiring.vacancy.read`       | read vacancies and pipeline                    |
| `hris.hiring.vacancy.edit`       | create/update/publish/close vacancies          |
| `hris.hiring.config.manage`      | pipeline config, scorecard config, source list |
| `hris.hiring.candidate.read`     | read candidates and applications               |
| `hris.hiring.application.manage` | move application stages, schedule interviews   |
| `hris.hiring.scorecard.submit`   | submit interview scorecards                    |
| `hris.hiring.offer.manage`       | create, preview and send offers                |
| `hris.hiring.convert`            | candidate-to-employee conversion               |
| `hris.hiring.portal.manage`      | career portal settings                         |

### Performance (MOD-004)

| Token                                 | Allows                                        |
| ------------------------------------- | --------------------------------------------- |
| `hris.performance.cycle.read`         | read cycles                                   |
| `hris.performance.cycle.manage`       | configure, publish and close cycles           |
| `hris.performance.goal.manage`        | set goals and weights for employees           |
| `hris.performance.assessment.self`    | submit own self assessment                    |
| `hris.performance.assessment.manager` | submit manager assessments for direct reports |
| `hris.performance.assessment.peer`    | submit 360 peer assessments                   |
| `hris.performance.calibrate`          | apply calibration results                     |
| `hris.competency.framework.manage`    | competency frameworks and levels              |
| `hris.competency.mapping.manage`      | position competency mapping                   |
| `hris.competency.gap.read`            | read competency gaps                          |
| `hris.developmentplan.manage`         | create and update development plans           |
| `hris.developmentplan.approve`        | approve development plans                     |
| `hris.careerpath.manage`              | career paths and readiness criteria           |
| `hris.talent.review`                  | talent review sessions (extra, deferred UI)   |

### Role permission presets (seed)

| Role                               | Tokens granted                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HRIS-ROLE-001 Platform Admin       | all tokens                                                                                                                                                                                                                                                                                                                                                                                                                             |
| HRIS-ROLE-002 Tenant Admin         | identity user/role/read/manage, permission.read, access.manage, link.manage, config.manage, workflow.config, org._, master._, document.manage/read/upload, report.*, audit.read, export, numbering.configure, hiring.portal.manage                                                                                                                                                                                                     |
| HRIS-ROLE-003 HRD                  | employee._, self._, timeline.read, org._, position.read/manage, master.read/manage, assignment.manage, event.create, document.read/upload/manage, onboarding._, attendance.* (read, schedule, site, policy, correction.admin/approve), leave.* (read, approve, override, policy, balance.adjust), payroll.payslip.read, salary.view, statutory.view, report.view/export, workflow.config, letter/notification read, audit.read, export |
| HRIS-ROLE-004 Payroll (Admin tier) | payroll.period.read/manage, component.read/manage, compensation.read/manage, run.read/execute/verify, adjustment.read, payslip.read, monthlyvalue.read, integration.manage, salary.view, statutory.view, report.view/export                                                                                                                                                                                                            |
| HRIS-ROLE-004 Payroll (Owner tier) | Admin tier + run.approve, finalize, paid, adjust                                                                                                                                                                                                                                                                                                                                                                                       |
| HRIS-ROLE-005 Recruiter            | hiring.* (read, vacancy.edit, candidate.read, application.manage, scorecard.submit, offer.manage, convert), report.view, export                                                                                                                                                                                                                                                                                                        |
| HRIS-ROLE-006 Hiring Manager       | hiring.vacancy.read, candidate.read, scorecard.submit, report.view (assigned scope)                                                                                                                                                                                                                                                                                                                                                    |
| HRIS-ROLE-007 Manager              | employee.read (direct reports), self.*, timeline.read, attendance.read, correction.approve, leave.read, leave.approve, performance.cycle.read, assessment.manager, competency.gap.read, developmentplan.manage, report.view, payroll.payslip.read (own only)                                                                                                                                                                           |
| HRIS-ROLE-008 Employee             | self.read, self.update, timeline.read, attendance.read (own), leave.read, leave.request, performance.cycle.read, assessment.self, assessment.peer, competency.gap.read (own), developmentplan.manage (own), payroll.payslip.read (own)                                                                                                                                                                                                 |
| HRIS-ROLE-009 Finance              | payroll.period.read, run.read, finance.signoff, paid, payslip.read, salary.view, report.view/export, audit.read, identity read                                                                                                                                                                                                                                                                                                         |
| HRIS-ROLE-010 Attendance Admin     | attendance.read/schedule.manage/site.manage/policy.manage/correction.admin/event.ingest, employee.read, report.view/export, leave.read                                                                                                                                                                                                                                                                                                 |
| HRIS-ROLE-011 Auditor              | audit.read, report.view, report.export, export, employee.read, payroll.payslip.read, identity read, read-only access to listed modules                                                                                                                                                                                                                                                                                                 |

A user's effective permissions are the union of granted roles, intersected
with their active `AccessScope`. Deny wins.

## 5. Data scope and field masking

- `AccessScope` gives a user a `scopeType` and optional `companyId` /
  `orgUnitId`, with `effectiveFrom` / `effectiveTo`.
- `OWN`: records where the user is the subject (employee self-service).
- `DIRECT_REPORTS`: employees where an active PRIMARY `ReportingAssignment`
  points to the user's employee record.
- `DEPARTMENT`: employees in the `orgUnitId` subtree.
- `COMPANY` / `TENANT` / `GROUP`: all employees in those boundaries.
- Lists apply scope as a Prisma `where` fragment; detail reads outside scope
  return `FORBIDDEN_SCOPE` without leaking existence.

Field groups and masking:

| Group                          | Fields                                                   | Who sees unmasked                                                 |
| ------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------- |
| Identity                       | full name, preferred name, DOB, gender, religion, photo  | HR, self, manager (name only)                                     |
| Contact                        | personal email, phone, address                           | HR, self                                                          |
| Family / emergency / education | marital status, dependants, emergency contact, education | HR, self                                                          |
| Administrative                 | employee code, org, position, employment status          | HR, manager (team), self                                          |
| Statutory                      | NIK, NPWP, BPJS Kesehatan, BPJS TK                       | token `hris.statutory.view`                                       |
| Bank                           | bank name, account number, holder                        | `hris.statutory.view` (HR with field scope, Payroll)              |
| Payroll                        | salary, compensation, payslip amounts                    | `hris.salary.view` or `hris.payroll.payslip.read` for own payslip |
| Assessment                     | ratings, reviewer comments                               | scope + visibility config                                         |

Masked values are returned as `null` with a parallel `maskedFields` array in
the detail response (or `••••` in list rows), never the real value. Export
applies the same masking.

## 6. Session and actor resolution

1. `getSession()` (Better Auth) resolves the session; inactive user status
   returns `UNAUTHORIZED` or `SESSION_REVOKED`.
2. `getActor()` loads tenant, active `UserRole`s, `AccessScope`s, and builds
   the permission set. Unknown role or missing assignment resolves to deny.
3. Cache the actor on a request-local memo (and a short TTL cache invalidated
   on role/assignment changes).
4. `requirePermission(ctx, token, resource?)` and `can(ctx, token, resource?)`
   are the only authorization entry points.

## 7. Identity administration

- Screen groups: users, roles and permissions, access scopes, audit log,
  impersonation, notifications.
- Internal accounts are provisioned by HR/identity admin actions
  (`createIdentityUserAction`, `assignUserRoleAction`, `createAccessScopeAction`) and by the built-in outbox consumers in
  `src/lib/platform/events/registry.ts`:
  - `employee.created` and `employment.started` -> `identity` provisioning
    (`src/lib/identity/provisioning.ts`). The consumer finds the employee
    within the event tenant, reuses a person's PASSWORD `IdentityLink`/user
    when one exists, or creates a user with the default `EMPLOYEE` role
    (`HRIS-ROLE-008`) and an `OWN` scope for the employment company. Email
    matches across tenants are never linked (`BR-002`): they write an audit
    and notify tenant admins instead.
  - `employment.assignment.changed` -> updates the linked user's active `OWN`
    scope to the employee's current employment company, closing the previous
    scope with `effectiveTo` so history is preserved.
  - `employment.status.changed` and `employee.terminated` -> revoke linked
    users when the employment moves to `TERMINATED`/`ARCHIVED` on an effective
    date that is now or in the past, or re-evaluate the activation gate and
    activate a `PENDING_ACTIVATION` account for `ACTIVE`/`PROBATION`.
- All consumers are idempotent on duplicate replays: they create or update
  rows only when state changes and write at most one audit per event/entity.
- The `identity.syncEmploymentStatus` background job scans linked users whose
  `Employee.status` is `TERMINATED`/`ARCHIVED` with `statusEffectiveAt <= now`
  and revokes access, then activates pending linked users whose activation
  gate passes. Admin status changes away from `ACTIVE` still delete sessions
  immediately (`setIdentityUserStatusAction`), and actor permissions/scopes
  are re-evaluated on each request.
- Controlled purge/anonymization (`hris.employee.purge`, HRD/authorized token
  holders only) runs from `POST /api/v1/employees/{employeeId}/purge` and
  `purgeEmployeeAction`. The request body must set `confirm: true` (missing or
  false returns `422 VALIDATION_FAILED` with a `confirm` field). It returns
  `409 PURGE_BLOCKED` when `Person.legalHold` is true, `Employee.status` is not
  `TERMINATED`/`ARCHIVED`, a linked `Document` has `legalHold = true`, or an
  open `WorkflowInstance` (`DRAFT`, `SUBMITTED`, `IN_REVIEW`, `RETURNED`)
  exists for the employee. In one transaction it clears Person PII, sets
  `Person.anonymizedAt`, revokes and anonymizes linked `User` accounts, deletes
  their sessions and factors, ends active roles/scopes, clears
  `IdentityLink.emailSnapshot`, preserves IDs/employee code/payroll/audit
  facts, and appends a sensitive `PURGE_EXECUTED` audit event with reason.
  Replays on an already anonymized Person return the prior result without a
  second audit event. The route requires `Idempotency-Key` or
  `client_request_id`.
- MFA factor administration reset (`hris.identity.mfa.admin`, plus recent
  password confirmation; absent confirmation returns `403 STEP_UP_REQUIRED`)
  runs from `POST /api/v1/users/{userId}/mfa-reset` and `resetUserMfaAction`.
  It deletes the target's `TwoFactor` rows and `Session` rows, sets
  `User.twoFactorEnabled = false` so the next login re-enrolls, enforces tenant
  and platform-admin targeting rules, and writes sensitive
  `IDENTITY_MFA_RESET` audit.
- Manual IdentityLink relink (`hris.identity.link.manage`) runs from
  `POST /api/v1/users/{userId}/relink` and `relinkIdentityLinkAction` with a
  required `employeeId` and `reason` and optional `provider` (default
  `PASSWORD`). It validates the user and employee inside the actor's tenant
  and employee scope, updates or creates the link, clears `revokedAt`, sets
  `emailSnapshot` to the account email without changing the email identity,
  and writes sensitive `IDENTITY_LINK_RELINKED` audit with the reason.
- Role assignment refuses self-escalation (`SELF_ESCALATION_FORBIDDEN`).
- Payroll SoD: verify, approve and finalize actors must differ
  (`SEPARATION_OF_DUTIES_VIOLATION`).
