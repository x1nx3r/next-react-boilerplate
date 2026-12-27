# Index and quick reference {#tenant-admin-index}

This chapter is the lookup index for the Tenant Admin manual: a document map,
the route index, every permission token with its held status, an error-code
quick index and the screenshot manifest.

## Document map {#tenant-admin-doc-map}

::: table {#tbl-ta-docmap caption="Document map"}

| Chapter                                 | Anchor                          | Contents                                                                         |
| --------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------- |
| Role overview                           | `#tenant-admin-overview`        | Role facts, capabilities, cannot-do list, tenant scope                           |
| Reachable pages and actions             | `#tenant-admin-pages`           | Navigation map, permission matrix, pages, actions, APIs, coverage, boundaries    |
| Daily workflows                         | `#tenant-admin-workflows`       | Step-by-step tasks with figures and API examples                                 |
| Troubleshooting                         | `#tenant-admin-troubleshooting` | 403s, empty states, validation, error codes, FAQ                                 |
| Role glossary                           | `#tenant-admin-glossary`        | Role-specific vocabulary                                                         |
| Screen reference                        | `#tenant-admin-screens`         | Field-by-field tour and states for every screen                                  |
| Tenant capabilities                     | `#tenant-admin-capabilities`    | Tenant scope, config, workflow, hiring portal, org/master/docs, service-only     |
| Public career portal                    | `#tenant-admin-public-careers`  | Public careers pages and `/api/v1/public` endpoints, sessions, responses, errors |
| Shared: Logging in                      | `#login`                        | Accounts, sign-in, session safety                                                |
| Shared: Navigation and permission model | `#navigation-and-permissions`   | Sidebar groups, roles, scopes, 403                                               |
| Shared: Common errors                   | `#common-errors`                | Generic HTTP and form errors                                                     |
| Shared: Glossary                        | `#glossary`                     | Shared vocabulary                                                                |
| Shared: Screenshot conventions          | `#screenshot-conventions`       | Capture harness, annotations and privacy rules                                   |

:::

## Route index {#tenant-admin-route-index}

::: table {#tbl-ta-route-index-1 caption="Route index — internal Tenant Admin routes"}

| Route                        | Purpose                                              | Access                                  |
| ---------------------------- | ---------------------------------------------------- | --------------------------------------- |
| `/admin/access`              | Access scope grants and updates                      | `hris.identity.access.manage`           |
| `/admin/audit`               | Tenant audit trail search and details                | `hris.audit.read`                       |
| `/admin/roles`               | System and tenant roles                              | `hris.identity.role.read`               |
| `/admin/roles/[id]`          | Role detail and permissions by module                | `hris.identity.role.read`               |
| `/admin/users`               | Tenant users, status actions, role assignments       | `hris.identity.user.read`               |
| `/dashboard`                 | Role dashboard                                       | `hris.identity.user.read`               |
| `/exports`                   | Export jobs and downloads                            | `hris.report.view` + export/audit token |
| `/notifications`             | Own notifications                                    | session                                 |
| `/organization`              | Org tree and master data                             | `hris.org.read` + master read           |
| `/reports`                   | Report catalog (4 visible reports)                   | `hris.report.view`                      |
| `/reports/[key]`             | Report detail, saved views and export                | `hris.report.view` + definition token   |
| `/settings`                  | Redirects to `/settings/profile`                     | session                                 |
| `/settings/appearance`       | Appearance and language                              | session                                 |
| `/settings/password`         | Password change                                      | session                                 |
| `/settings/profile`          | Own profile settings                                 | session                                 |
| `/settings/security`         | Two-factor authentication                            | session                                 |
| `/me/attendance`             | Direct self-service punch card                       | session (linked employee)               |
| `/me/attendance/corrections` | Direct self-service correction request form and list | session (linked employee)               |
| `/403`                       | Access denied                                        | public route                            |

:::

::: table {#tbl-ta-route-index-2 caption="Route index — public career and auth routes"}

| Route                            | Purpose                            | Access                                     |
| -------------------------------- | ---------------------------------- | ------------------------------------------ |
| `/careers/[tenant]`              | Public open-positions list         | public                                     |
| `/careers/[tenant]/jobs/[id]`    | Public job detail and apply card   | public; apply form needs candidate session |
| `/careers/[tenant]/me/profile`   | Candidate profile and applications | session; CANDIDATE of same tenant          |
| `/login`                         | Sign in                            | public                                     |
| `/forgot-password`               | Request password reset             | public                                     |
| `/reset-password`                | Set a new password                 | public                                     |
| `/verify-email`                  | Verify email address               | public                                     |
| `/two-factor`                    | Second-factor challenge            | public                                     |
| `/api/health`                    | Health check                       | public                                     |
| `/api/v1/public/[tenantCode]/**` | Public career API (7 endpoints)    | public / CANDIDATE of same tenant          |

:::

## Permission token index {#tenant-admin-permission-index}

All 100 registered tokens with whether `HRIS-ROLE-002` holds them. The
granted 23 and not-granted 77 are described in
[Permission matrix](#tenant-admin-permissions).

::: table {#tbl-ta-perm-index-1 caption="Permission tokens and held status (1 of 4)"}

| Token                               | Held | Module       |
| ----------------------------------- | ---- | ------------ |
| `hris.identity.user.read`           | Yes  | identity     |
| `hris.identity.user.manage`         | Yes  | identity     |
| `hris.identity.role.read`           | Yes  | identity     |
| `hris.identity.role.manage`         | Yes  | identity     |
| `hris.identity.permission.read`     | Yes  | identity     |
| `hris.identity.link.manage`         | Yes  | identity     |
| `hris.identity.access.manage`       | Yes  | identity     |
| `hris.identity.impersonate`         | No   | identity     |
| `hris.identity.mfa.admin`           | No   | identity     |
| `hris.audit.read`                   | Yes  | audit        |
| `hris.config.manage`                | Yes  | config       |
| `hris.workflow.config`              | Yes  | workflow     |
| `hris.workflow.cancel`              | No   | workflow     |
| `hris.workflow.delegate`            | No   | workflow     |
| `hris.workflow.force_close`         | No   | workflow     |
| `hris.document.read`                | Yes  | document     |
| `hris.document.upload`              | Yes  | document     |
| `hris.document.manage`              | Yes  | document     |
| `hris.notification.template.manage` | No   | notification |
| `hris.report.view`                  | Yes  | report       |
| `hris.report.export`                | Yes  | report       |
| `hris.report.catalog.manage`        | Yes  | report       |
| `hris.export`                       | Yes  | platform     |
| `hris.employee.read`                | No   | employee     |
| `hris.employee.create`              | No   | employee     |

:::

::: table {#tbl-ta-perm-index-2 caption="Permission tokens and held status (2 of 4)"}

| Token                                | Held | Module     |
| ------------------------------------ | ---- | ---------- |
| `hris.employee.update`               | No   | employee   |
| `hris.employee.purge`                | No   | employee   |
| `hris.self.read`                     | No   | self       |
| `hris.self.update`                   | No   | self       |
| `hris.timeline.read`                 | No   | timeline   |
| `hris.org.read`                      | Yes  | org        |
| `hris.org.manage`                    | Yes  | org        |
| `hris.position.read`                 | No   | position   |
| `hris.position.manage`               | No   | position   |
| `hris.master.read`                   | Yes  | master     |
| `hris.master.manage`                 | Yes  | master     |
| `hris.assignment.manage`             | No   | assignment |
| `hris.event.create`                  | No   | event      |
| `hris.numbering.configure`           | Yes  | numbering  |
| `hris.bulk.import`                   | No   | bulk       |
| `hris.bulk.export`                   | No   | bulk       |
| `hris.onboarding.read`               | No   | onboarding |
| `hris.onboarding.manage`             | No   | onboarding |
| `hris.onboarding.waive`              | No   | onboarding |
| `hris.attendance.read`               | No   | attendance |
| `hris.attendance.schedule.manage`    | No   | attendance |
| `hris.attendance.site.manage`        | No   | attendance |
| `hris.attendance.policy.manage`      | No   | attendance |
| `hris.attendance.correction.approve` | No   | attendance |
| `hris.attendance.correction.admin`   | No   | attendance |

:::

::: table {#tbl-ta-perm-index-3 caption="Permission tokens and held status (3 of 4)"}

| Token                              | Held | Module     |
| ---------------------------------- | ---- | ---------- |
| `hris.attendance.event.ingest`     | No   | attendance |
| `hris.leave.read`                  | No   | leave      |
| `hris.leave.request`               | No   | leave      |
| `hris.leave.approve`               | No   | leave      |
| `hris.leave.override`              | No   | leave      |
| `hris.leave.policy.manage`         | No   | leave      |
| `hris.leave.balance.adjust`        | No   | leave      |
| `hris.payroll.period.read`         | No   | payroll    |
| `hris.payroll.period.manage`       | No   | payroll    |
| `hris.payroll.component.read`      | No   | payroll    |
| `hris.payroll.component.manage`    | No   | payroll    |
| `hris.payroll.compensation.read`   | No   | payroll    |
| `hris.payroll.compensation.manage` | No   | payroll    |
| `hris.payroll.run.read`            | No   | payroll    |
| `hris.payroll.run.execute`         | No   | payroll    |
| `hris.payroll.run.verify`          | No   | payroll    |
| `hris.payroll.run.approve`         | No   | payroll    |
| `hris.payroll.finance.signoff`     | No   | payroll    |
| `hris.payroll.finalize`            | No   | payroll    |
| `hris.payroll.paid`                | No   | payroll    |
| `hris.payroll.adjust`              | No   | payroll    |
| `hris.payroll.adjustment.read`     | No   | payroll    |
| `hris.payroll.payslip.read`        | No   | payroll    |
| `hris.payroll.monthlyvalue.read`   | No   | payroll    |
| `hris.payroll.integration.manage`  | No   | payroll    |

:::

::: table {#tbl-ta-perm-index-4 caption="Permission tokens and held status (4 of 4)"}

| Token                                 | Held | Module          |
| ------------------------------------- | ---- | --------------- |
| `hris.salary.view`                    | No   | salary          |
| `hris.statutory.view`                 | No   | statutory       |
| `hris.hiring.vacancy.read`            | No   | hiring          |
| `hris.hiring.vacancy.edit`            | No   | hiring          |
| `hris.hiring.config.manage`           | No   | hiring          |
| `hris.hiring.candidate.read`          | No   | hiring          |
| `hris.hiring.application.manage`      | No   | hiring          |
| `hris.hiring.scorecard.submit`        | No   | hiring          |
| `hris.hiring.offer.manage`            | No   | hiring          |
| `hris.hiring.convert`                 | No   | hiring          |
| `hris.hiring.portal.manage`           | Yes  | hiring          |
| `hris.performance.cycle.read`         | No   | performance     |
| `hris.performance.cycle.manage`       | No   | performance     |
| `hris.performance.goal.manage`        | No   | performance     |
| `hris.performance.assessment.self`    | No   | performance     |
| `hris.performance.assessment.manager` | No   | performance     |
| `hris.performance.assessment.peer`    | No   | performance     |
| `hris.performance.calibrate`          | No   | performance     |
| `hris.competency.framework.manage`    | No   | competency      |
| `hris.competency.mapping.manage`      | No   | competency      |
| `hris.competency.gap.read`            | No   | competency      |
| `hris.developmentplan.manage`         | No   | developmentplan |
| `hris.developmentplan.approve`        | No   | developmentplan |
| `hris.careerpath.manage`              | No   | careerpath      |
| `hris.talent.review`                  | No   | talent          |

:::

## Error code index {#tenant-admin-code-index}

::: table {#tbl-ta-code-index-1 caption="Error codes (1 of 3)"}

| Code                             | Quick reference                   |
| -------------------------------- | --------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | See #tenant-admin-errors-identity |
| `SEPARATION_OF_DUTIES_VIOLATION` | See #tenant-admin-errors-identity |
| `CANNOT_MODIFY_SELF`             | See #tenant-admin-errors-identity |
| `CANNOT_IMPERSONATE_SELF`        | See #tenant-admin-errors-identity |
| `IMPERSONATION_ACTIVE`           | See #tenant-admin-errors-identity |
| `IMPERSONATION_INACTIVE_TARGET`  | See #tenant-admin-errors-identity |
| `immutableRole`                  | See #tenant-admin-errors-identity |
| `defaultRole`                    | See #tenant-admin-errors-identity |
| `roleInUse`                      | See #tenant-admin-errors-identity |
| `ROLE_CODE_IN_USE`               | See #tenant-admin-errors-identity |
| `ROLE_ALREADY_ASSIGNED`          | See #tenant-admin-errors-identity |
| `ROLE_ALREADY_REVOKED`           | See #tenant-admin-errors-identity |
| `userNotFound`                   | See #tenant-admin-errors-identity |
| `roleNotFound`                   | See #tenant-admin-errors-identity |
| `INVALID_COMPANY`                | See #tenant-admin-errors-identity |
| `INVALID_PERMISSION`             | See #tenant-admin-errors-identity |
| `INVALID_SCOPE_COMPANY`          | See #tenant-admin-errors-identity |
| `INVALID_SCOPE_ORG_UNIT`         | See #tenant-admin-errors-identity |
| `UNAUTHORIZED`                   | See #tenant-admin-errors-identity |
| `SESSION_REVOKED`                | See #tenant-admin-errors-identity |
| `FORBIDDEN_SCOPE`                | See #tenant-admin-errors-identity |
| `TENANT_SCOPE_VIOLATION`         | See #tenant-admin-errors-identity |
| `IDEMPOTENCY_CONFLICT`           | See #tenant-admin-errors-identity |
| `CONFLICT_STATE`                 | See #tenant-admin-errors-identity |
| `VALIDATION_FAILED`              | See #tenant-admin-errors-identity |
| `NOT_FOUND`                      | See #tenant-admin-errors-identity |
| `RATE_LIMITED`                   | See #tenant-admin-errors-identity |

:::

::: table {#tbl-ta-code-index-2 caption="Error codes (2 of 3)"}

| Code                             | Quick reference                    |
| -------------------------------- | ---------------------------------- |
| `ORG_CYCLE_DETECTED`             | See #tenant-admin-errors-org       |
| `ORG_DEPTH_EXCEEDED`             | See #tenant-admin-errors-org       |
| `ORG_UNIT_CODE_CONFLICT`         | See #tenant-admin-errors-org       |
| `MASTER_IN_USE`                  | See #tenant-admin-errors-org       |
| `ASSIGNMENT_CONFLICT`            | See #tenant-admin-errors-org       |
| `EMPLOYEE_DUPLICATE`             | See #tenant-admin-errors-org       |
| `EMPLOYEE_CODE_CONFLICT`         | See #tenant-admin-errors-org       |
| `MANAGER_INACTIVE`               | See #tenant-admin-errors-org       |
| `SELF_MANAGER_INVALID`           | See #tenant-admin-errors-org       |
| `organization.field.invalidRank` | See #tenant-admin-errors-org       |
| `REPORT_NOT_FOUND`               | See #tenant-admin-errors-reporting |
| `FILTER_NOT_ALLOWED`             | See #tenant-admin-errors-reporting |
| `RANGE_TOO_LARGE`                | See #tenant-admin-errors-reporting |
| `REPORT_VIEW_CONFLICT`           | See #tenant-admin-errors-reporting |
| `EXPORT_NOT_READY`               | See #tenant-admin-errors-reporting |
| `EXPORT_EXPIRED`                 | See #tenant-admin-errors-reporting |
| `EXPORT_FORMAT_UNSUPPORTED`      | See #tenant-admin-errors-reporting |
| `URL_EXPIRED`                    | See #tenant-admin-errors-reporting |
| `DOCUMENT_TYPE_NOT_ALLOWED`      | See #tenant-admin-errors-reporting |
| `WORKFLOW_TYPE_UNDEFINED`        | See #tenant-admin-errors-identity  |
| `PIPELINE_CONFIG_INVALID`        | See #tenant-admin-errors-identity  |
| `INVALID_CURSOR`                 | See #tenant-admin-errors-identity  |

:::

::: table {#tbl-ta-code-index-3 caption="Error codes (3 of 3)"}

| Code                         | Quick reference                    |
| ---------------------------- | ---------------------------------- |
| `errors.incorrectPassword`   | See #tenant-admin-errors-reporting |
| `errors.emailInUse`          | See #tenant-admin-errors-reporting |
| `errors.invalidCode`         | See #tenant-admin-errors-reporting |
| `errors.twoFactorNotEnabled` | See #tenant-admin-errors-reporting |
| `errors.smtpNotConfigured`   | See #tenant-admin-errors-reporting |
| `errors.accountInactive`     | See #tenant-admin-errors-reporting |
| `errors.tooManyRequests`     | See #tenant-admin-errors-reporting |
| `CORRECTION_ALREADY_EXISTS`  | See #tenant-admin-errors-self      |
| `CORRECTION_WINDOW_EXPIRED`  | See #tenant-admin-errors-self      |
| `CAMERA_PERMISSION_REQUIRED` | See #tenant-admin-errors-self      |
| `GEOFENCE_NOT_CONFIGURED`    | See #tenant-admin-errors-self      |
| `OUTSIDE_GEOFENCE`           | See #tenant-admin-errors-self      |
| `WFH_NOT_ELIGIBLE`           | See #tenant-admin-errors-self      |
| `WFH_QUOTA_EXCEEDED`         | See #tenant-admin-errors-self      |
| `NO_OPEN_CHECK_IN`           | See #tenant-admin-errors-self      |
| `VACANCY_CLOSED`             | See #tenant-admin-errors-identity  |
| `DUPLICATE_APPLICATION`      | See #tenant-admin-errors-identity  |
| `STAGE_TRANSITION_INVALID`   | See #tenant-admin-errors-identity  |
| `SCORECARD_INCOMPLETE`       | See #tenant-admin-errors-identity  |
| `EXPORT_NOT_READY`           | See #tenant-admin-errors-reporting |

:::

## Screenshot manifest {#tenant-admin-index-shots}

The role ships **24 shots** in `screenshots.json` — 15 plain (desktop + mobile,
EN + ID = 60 WebP) and 9 annotated (desktop, EN + ID; each produces a plain and
an `.annotated.webp` file = 36 WebP) — **96 committed WebP files** under
`docs/manual/src/roles/tenant-admin/assets/screenshots/<locale>/<viewport>/`.
A supplementary manifest `screenshots-me-attendance.json` adds the session-only
direct page `/me/attendance` (desktop, mobile; EN, ID = **4 committed WebP
files**), for **100 committed WebP files** in total. All 96 manifest assets
reproduce byte-for-byte on the fixed seeded dev DB baseline (87 tables, rowsum
1010, digest `1a508b54496722b7`); the four supplementary `me-attendance` assets
reproduce byte-for-byte on the fixed baseline used for their recapture
(87 tables, rowsum 1029, digest `57d454a12df83942`) with the frozen clock
showing `2026-01-01 · Asia/Jakarta`.

::: table {#tbl-ta-shots-1 caption="Screenshot manifest — plain shots"}

| Shot                   | Route                             | Variants                 | Annotated |
| ---------------------- | --------------------------------- | ------------------------ | --------- |
| `dashboard`            | `/dashboard`                      | desktop, mobile / en, id | —         |
| `admin-users`          | `/admin/users`                    | desktop, mobile / en, id | —         |
| `admin-roles`          | `/admin/roles`                    | desktop, mobile / en, id | —         |
| `admin-access`         | `/admin/access`                   | desktop, mobile / en, id | —         |
| `admin-audit`          | `/admin/audit`                    | desktop, mobile / en, id | —         |
| `organization-tree`    | `/organization`                   | desktop, mobile / en, id | —         |
| `organization-masters` | `/organization?tab=masters`       | desktop, mobile / en, id | —         |
| `reports-catalog`      | `/reports`                        | desktop, mobile / en, id | —         |
| `reports-detail`       | `/reports/identity.access_review` | desktop, mobile / en, id | —         |
| `exports`              | `/exports`                        | desktop, mobile / en, id | —         |
| `notifications`        | `/notifications`                  | desktop, mobile / en, id | —         |
| `settings-profile`     | `/settings/profile`               | desktop, mobile / en, id | —         |
| `settings-security`    | `/settings/security`              | desktop, mobile / en, id | —         |
| `settings-password`    | `/settings/password`              | desktop, mobile / en, id | —         |
| `settings-appearance`  | `/settings/appearance`            | desktop, mobile / en, id | —         |

:::

::: table {#tbl-ta-shots-2 caption="Screenshot manifest — annotated shots"}

| Shot                          | Route                | Variants         | Annotated                       |
| ----------------------------- | -------------------- | ---------------- | ------------------------------- |
| `dashboard-annotated`         | `/dashboard`         | desktop / en, id | yes (plain + `.annotated.webp`) |
| `admin-users-annotated`       | `/admin/users`       | desktop / en, id | yes (plain + `.annotated.webp`) |
| `admin-roles-annotated`       | `/admin/roles`       | desktop / en, id | yes (plain + `.annotated.webp`) |
| `admin-access-annotated`      | `/admin/access`      | desktop / en, id | yes (plain + `.annotated.webp`) |
| `organization-annotated`      | `/organization`      | desktop / en, id | yes (plain + `.annotated.webp`) |
| `reports-catalog-annotated`   | `/reports`           | desktop / en, id | yes (plain + `.annotated.webp`) |
| `settings-security-annotated` | `/settings/security` | desktop / en, id | yes (plain + `.annotated.webp`) |
| `notifications-annotated`     | `/notifications`     | desktop / en, id | yes (plain + `.annotated.webp`) |
| `exports-annotated`           | `/exports`           | desktop / en, id | yes (plain + `.annotated.webp`) |

:::
