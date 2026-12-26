# Index and quick reference {#platform-admin-index}

This chapter is the lookup index for the Platform Admin manual: a document map, the full route index, every permission token held by the role, an error-code quick index and the screenshot manifest.

## Document map {#platform-admin-doc-map}

::: table {#tbl-pa-docmap caption="Document map"}

| Chapter                                 | Anchor                            | Contents                                                                         |
| --------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------- |
| Role overview                           | `#platform-admin-overview`        | Role facts, capabilities, cannot-do list, scope                                  |
| Reachable pages and actions             | `#platform-admin-pages`           | Navigation map, permission matrix, pages, actions, APIs, coverage                |
| Daily workflows                         | `#platform-admin-workflows`       | Step-by-step tasks with figures                                                  |
| Troubleshooting                         | `#platform-admin-troubleshooting` | 403s, empty states, validation, error codes, FAQ                                 |
| Role glossary                           | `#platform-admin-glossary`        | Role-specific vocabulary                                                         |
| Screen reference                        | `#platform-admin-screens`         | Field-by-field tour and states for every screen                                  |
| Platform capabilities                   | `#platform-admin-platform`        | Tenancy, configuration, workflow, numbering, service-only surfaces               |
| Public career portal                    | `#platform-admin-public-careers`  | Public careers pages and `/api/v1/public` endpoints, sessions, responses, errors |
| Shared: Logging in                      | `#login`                          | Accounts, sign-in, session safety                                                |
| Shared: Navigation and permission model | `#navigation-and-permissions`     | Sidebar groups, roles, scopes, 403                                               |
| Shared: Common errors                   | `#common-errors`                  | Generic HTTP and form errors                                                     |
| Shared: Glossary                        | `#glossary`                       | Shared vocabulary                                                                |

:::

## Route index {#platform-admin-route-index}

::: table {#tbl-pa-route-index-1 caption="Route index A–M"}

| Route                                  | Purpose                               |
| -------------------------------------- | ------------------------------------- |
| `/admin/access`                        | Access scope grants and updates       |
| `/admin/audit`                         | Audit trail search and details        |
| `/admin/roles`                         | System and tenant roles               |
| `/admin/roles/[id]`                    | Role detail and permissions by module |
| `/admin/users`                         | User accounts, roles, impersonation   |
| `/approvals`                           | Assigned approval tasks               |
| `/approvals/[id]`                      | Approval detail and decision          |
| `/attendance`                          | Sites, shifts and schedules           |
| `/attendance/corrections`              | Correction queue                      |
| `/attendance/days`                     | Attendance days                       |
| `/attendance/exceptions`               | Attendance exceptions                 |
| `/corrections/[correctionId]/decision` | Correction decision                   |
| `/corrections/bulk`                    | Bulk corrections                      |
| `/dashboard`                           | Role dashboard                        |
| `/exports`                             | Export jobs and downloads             |
| `/hiring/candidates`                   | Candidate list                        |
| `/hiring/candidates/[id]`              | Candidate detail                      |
| `/hiring/interviews`                   | Interviews and scorecards             |
| `/hiring/offers`                       | Offers and templates                  |
| `/hiring/pipeline`                     | Pipeline board                        |
| `/hiring/vacancies`                    | Vacancies                             |
| `/hiring/vacancies/[id]`               | Vacancy detail and configuration      |
| `/me/attendance`                       | Own attendance and punches            |
| `/me/attendance/corrections`           | Own attendance corrections            |
| `/me/leave`                            | Own leave balances and requests       |
| `/me/leave/new`                        | Request leave                         |
| `/me/payslips`                         | Own payslips                          |

:::

::: table {#tbl-pa-route-index-2 caption="Route index N–Z"}

| Route                      | Purpose                               |
| -------------------------- | ------------------------------------- |
| `/me/profile`              | Own employee profile                  |
| `/notifications`           | Notifications list and read state     |
| `/organization`            | Org tree, positions and master data   |
| `/payroll`                 | Payroll periods and runs              |
| `/payroll/adjustments`     | Payroll adjustments                   |
| `/payroll/payslips`        | Payslips list                         |
| `/payroll/payslips/[id]`   | Payslip detail                        |
| `/payroll/runs/[id]`       | Run detail and lifecycle              |
| `/payslips/[id]`           | Printable payslip                     |
| `/people`                  | Employee directory                    |
| `/people/[id]`             | Employee record                       |
| `/people/new`              | New employee                          |
| `/performance`             | Performance cycles                    |
| `/performance/career`      | Career paths                          |
| `/performance/competency`  | Competency management                 |
| `/performance/cycles/[id]` | Cycle detail                          |
| `/performance/development` | Development plans                     |
| `/performance/my`          | My performance                        |
| `/performance/team`        | Team reviews                          |
| `/reports`                 | Report catalog                        |
| `/reports/[key]`           | Report detail, saved views and export |
| `/settings`                | Redirects to /settings/profile        |
| `/settings/appearance`     | Appearance and language               |
| `/settings/password`       | Password change                       |
| `/settings/profile`        | Own profile settings                  |
| `/settings/security`       | Two-factor authentication             |

:::

## Permission token index {#platform-admin-permission-index}

::: table {#tbl-pa-perm-index-1 caption="Permission tokens (1 of 4)"}

| Token                                | Family                  |
| ------------------------------------ | ----------------------- |
| `hris.assignment.manage`             | People and organization |
| `hris.attendance.correction.admin`   | Attendance and leave    |
| `hris.attendance.correction.approve` | Attendance and leave    |
| `hris.attendance.event.ingest`       | Attendance and leave    |
| `hris.attendance.policy.manage`      | Attendance and leave    |
| `hris.attendance.read`               | Attendance and leave    |
| `hris.attendance.schedule.manage`    | Attendance and leave    |
| `hris.attendance.site.manage`        | Attendance and leave    |
| `hris.audit.read`                    | Identity and platform   |
| `hris.bulk.export`                   | People and organization |
| `hris.bulk.import`                   | People and organization |
| `hris.careerpath.manage`             | Performance             |
| `hris.competency.framework.manage`   | Performance             |
| `hris.competency.gap.read`           | Performance             |
| `hris.competency.mapping.manage`     | Performance             |
| `hris.config.manage`                 | Identity and platform   |
| `hris.developmentplan.approve`       | Performance             |
| `hris.developmentplan.manage`        | Performance             |
| `hris.document.manage`               | Identity and platform   |
| `hris.document.read`                 | Identity and platform   |
| `hris.document.upload`               | Identity and platform   |
| `hris.employee.create`               | People and organization |
| `hris.employee.purge`                | People and organization |
| `hris.employee.read`                 | People and organization |
| `hris.employee.update`               | People and organization |

:::

::: table {#tbl-pa-perm-index-2 caption="Permission tokens (2 of 4)"}

| Token                            | Family                  |
| -------------------------------- | ----------------------- |
| `hris.event.create`              | People and organization |
| `hris.export`                    | Identity and platform   |
| `hris.hiring.application.manage` | Hiring                  |
| `hris.hiring.candidate.read`     | Hiring                  |
| `hris.hiring.config.manage`      | Hiring                  |
| `hris.hiring.convert`            | Hiring                  |
| `hris.hiring.offer.manage`       | Hiring                  |
| `hris.hiring.portal.manage`      | Hiring                  |
| `hris.hiring.scorecard.submit`   | Hiring                  |
| `hris.hiring.vacancy.edit`       | Hiring                  |
| `hris.hiring.vacancy.read`       | Hiring                  |
| `hris.identity.access.manage`    | Identity and platform   |
| `hris.identity.impersonate`      | Identity and platform   |
| `hris.identity.link.manage`      | Identity and platform   |
| `hris.identity.mfa.admin`        | Identity and platform   |
| `hris.identity.permission.read`  | Identity and platform   |
| `hris.identity.role.manage`      | Identity and platform   |
| `hris.identity.role.read`        | Identity and platform   |
| `hris.identity.user.manage`      | Identity and platform   |
| `hris.identity.user.read`        | Identity and platform   |
| `hris.leave.approve`             | Attendance and leave    |
| `hris.leave.balance.adjust`      | Attendance and leave    |
| `hris.leave.override`            | Attendance and leave    |
| `hris.leave.policy.manage`       | Attendance and leave    |
| `hris.leave.read`                | Attendance and leave    |

:::

::: table {#tbl-pa-perm-index-3 caption="Permission tokens (3 of 4)"}

| Token                               | Family                  |
| ----------------------------------- | ----------------------- |
| `hris.leave.request`                | Attendance and leave    |
| `hris.master.manage`                | People and organization |
| `hris.master.read`                  | People and organization |
| `hris.notification.template.manage` | Identity and platform   |
| `hris.numbering.configure`          | Identity and platform   |
| `hris.onboarding.manage`            | People and organization |
| `hris.onboarding.read`              | People and organization |
| `hris.onboarding.waive`             | People and organization |
| `hris.org.manage`                   | People and organization |
| `hris.org.read`                     | People and organization |
| `hris.payroll.adjust`               | Payroll                 |
| `hris.payroll.adjustment.read`      | Payroll                 |
| `hris.payroll.compensation.manage`  | Payroll                 |
| `hris.payroll.compensation.read`    | Payroll                 |
| `hris.payroll.component.manage`     | Payroll                 |
| `hris.payroll.component.read`       | Payroll                 |
| `hris.payroll.finalize`             | Payroll                 |
| `hris.payroll.finance.signoff`      | Payroll                 |
| `hris.payroll.integration.manage`   | Payroll                 |
| `hris.payroll.monthlyvalue.read`    | Payroll                 |
| `hris.payroll.paid`                 | Payroll                 |
| `hris.payroll.payslip.read`         | Payroll                 |
| `hris.payroll.period.manage`        | Payroll                 |
| `hris.payroll.period.read`          | Payroll                 |
| `hris.payroll.run.approve`          | Payroll                 |

:::

::: table {#tbl-pa-perm-index-4 caption="Permission tokens (4 of 4)"}

| Token                                 | Family                  |
| ------------------------------------- | ----------------------- |
| `hris.payroll.run.execute`            | Payroll                 |
| `hris.payroll.run.read`               | Payroll                 |
| `hris.payroll.run.verify`             | Payroll                 |
| `hris.performance.assessment.manager` | Performance             |
| `hris.performance.assessment.peer`    | Performance             |
| `hris.performance.assessment.self`    | Performance             |
| `hris.performance.calibrate`          | Performance             |
| `hris.performance.cycle.manage`       | Performance             |
| `hris.performance.cycle.read`         | Performance             |
| `hris.performance.goal.manage`        | Performance             |
| `hris.position.manage`                | People and organization |
| `hris.position.read`                  | People and organization |
| `hris.report.catalog.manage`          | Identity and platform   |
| `hris.report.export`                  | Identity and platform   |
| `hris.report.view`                    | Identity and platform   |
| `hris.salary.view`                    | Payroll                 |
| `hris.self.read`                      | People and organization |
| `hris.self.update`                    | People and organization |
| `hris.statutory.view`                 | Payroll                 |
| `hris.talent.review`                  | Performance             |
| `hris.timeline.read`                  | People and organization |
| `hris.workflow.cancel`                | Identity and platform   |
| `hris.workflow.config`                | Identity and platform   |
| `hris.workflow.delegate`              | Identity and platform   |
| `hris.workflow.force_close`           | Identity and platform   |

:::

## Error code index {#platform-admin-code-index}

::: table {#tbl-pa-code-index-1 caption="Error codes (1 of 2)"}

| Code                             | Quick reference                 |
| -------------------------------- | ------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | See #platform-admin-error-codes |
| `SEPARATION_OF_DUTIES_VIOLATION` | See #platform-admin-error-codes |
| `CANNOT_MODIFY_SELF`             | See #platform-admin-error-codes |
| `CANNOT_IMPERSONATE_SELF`        | See #platform-admin-error-codes |
| `IMPERSONATION_ACTIVE`           | See #platform-admin-error-codes |
| `IMPERSONATION_INACTIVE_TARGET`  | See #platform-admin-error-codes |
| `ROLE_CODE_IN_USE`               | See #platform-admin-error-codes |
| `ROLE_ALREADY_ASSIGNED`          | See #platform-admin-error-codes |
| `ROLE_ALREADY_REVOKED`           | See #platform-admin-error-codes |
| `INVALID_COMPANY`                | See #platform-admin-error-codes |
| `INVALID_PERMISSION`             | See #platform-admin-error-codes |
| `INVALID_SCOPE_COMPANY`          | See #platform-admin-error-codes |
| `INVALID_SCOPE_ORG_UNIT`         | See #platform-admin-error-codes |
| `immutableRole`                  | See #platform-admin-error-codes |
| `defaultRole`                    | See #platform-admin-error-codes |
| `roleInUse`                      | See #platform-admin-error-codes |
| `lastSuperadmin`                 | See #platform-admin-error-codes |
| `VALIDATION_FAILED`              | See #platform-admin-error-codes |
| `NOT_FOUND`                      | See #platform-admin-error-codes |
| `IDENTITY_ALREADY_REGISTERED`    | See #platform-admin-error-codes |
| `IDENTITY_AMBIGUOUS`             | See #platform-admin-error-codes |
| `ORG_CYCLE_DETECTED`             | See #platform-admin-error-codes |
| `ORG_DEPTH_EXCEEDED`             | See #platform-admin-error-codes |
| `ORG_UNIT_CODE_CONFLICT`         | See #platform-admin-error-codes |
| `MASTER_IN_USE`                  | See #platform-admin-error-codes |
| `EMPLOYEE_CODE_CONFLICT`         | See #platform-admin-error-codes |

:::

::: table {#tbl-pa-code-index-2 caption="Error codes (2 of 2)"}

| Code                        | Quick reference                 |
| --------------------------- | ------------------------------- |
| `EMPLOYMENT_INACTIVE`       | See #platform-admin-error-codes |
| `WORKFLOW_TYPE_UNDEFINED`   | See #platform-admin-error-codes |
| `COMMENT_REQUIRED`          | See #platform-admin-error-codes |
| `SELF_APPROVAL_FORBIDDEN`   | See #platform-admin-error-codes |
| `DELEGATION_CONFLICT`       | See #platform-admin-error-codes |
| `CONFLICT_STATE`            | See #platform-admin-error-codes |
| `IDEMPOTENCY_CONFLICT`      | See #platform-admin-error-codes |
| `INVALID_CURSOR`            | See #platform-admin-error-codes |
| `REPORT_NOT_FOUND`          | See #platform-admin-error-codes |
| `FILTER_NOT_ALLOWED`        | See #platform-admin-error-codes |
| `RANGE_TOO_LARGE`           | See #platform-admin-error-codes |
| `REPORT_VIEW_CONFLICT`      | See #platform-admin-error-codes |
| `EXPORT_NOT_READY`          | See #platform-admin-error-codes |
| `EXPORT_EXPIRED`            | See #platform-admin-error-codes |
| `EXPORT_FORMAT_UNSUPPORTED` | See #platform-admin-error-codes |
| `URL_EXPIRED`               | See #platform-admin-error-codes |
| `DOCUMENT_TYPE_NOT_ALLOWED` | See #platform-admin-error-codes |
| `RATE_LIMITED`              | See #platform-admin-error-codes |
| `FORBIDDEN_SCOPE`           | See #platform-admin-error-codes |
| `TENANT_SCOPE_VIOLATION`    | See #platform-admin-error-codes |
| `UNAUTHORIZED`              | See #platform-admin-error-codes |
| `SESSION_REVOKED`           | See #platform-admin-error-codes |
| `errors.incorrectPassword`  | See #platform-admin-error-codes |
| `errors.invalidCode`        | See #platform-admin-error-codes |
| `errors.smtpNotConfigured`  | See #platform-admin-error-codes |
| `CONFIG_UPDATED`            | See #platform-admin-error-codes |

:::

## Screenshot manifest {#platform-admin-index-shots}

::: table {#tbl-pa-shots-1 caption="Screenshot manifest (1 of 2)"}

| Shot                   | Route                         | Variants                 | Annotated |
| ---------------------- | ----------------------------- | ------------------------ | --------- |
| dashboard              | `/dashboard`                  | desktop, mobile / en, id | —         |
| admin-users            | `/admin/users`                | desktop, mobile / en, id | —         |
| admin-roles            | `/admin/roles`                | desktop, mobile / en, id | —         |
| admin-access           | `/admin/access`               | desktop, mobile / en, id | —         |
| admin-audit            | `/admin/audit`                | desktop, mobile / en, id | —         |
| organization-tree      | `/organization`               | desktop, mobile / en, id | —         |
| organization-positions | `/organization?tab=positions` | desktop, mobile / en, id | —         |
| organization-masters   | `/organization?tab=masters`   | desktop, mobile / en, id | —         |
| reports-catalog        | `/reports`                    | desktop, mobile / en, id | —         |
| reports-detail         | `/reports/employee.directory` | desktop, mobile / en, id | —         |
| exports                | `/exports`                    | desktop, mobile / en, id | —         |
| notifications          | `/notifications`              | desktop, mobile / en, id | —         |
| approvals              | `/approvals`                  | desktop, mobile / en, id | —         |
| settings-profile       | `/settings/profile`           | desktop, mobile / en, id | —         |
| settings-security      | `/settings/security`          | desktop, mobile / en, id | —         |
| settings-password      | `/settings/password`          | desktop, mobile / en, id | —         |
| settings-appearance    | `/settings/appearance`        | desktop, mobile / en, id | —         |

:::

::: table {#tbl-pa-shots-2 caption="Screenshot manifest (2 of 2)"}

| Shot                        | Route                | Variants                 | Annotated |
| --------------------------- | -------------------- | ------------------------ | --------- |
| people-directory            | `/people`            | desktop, mobile / en, id | —         |
| attendance-overview         | `/attendance`        | desktop, mobile / en, id | —         |
| payroll-periods             | `/payroll`           | desktop, mobile / en, id | —         |
| hiring-vacancies            | `/hiring/vacancies`  | desktop, mobile / en, id | —         |
| performance-cycles          | `/performance`       | desktop, mobile / en, id | —         |
| me-profile                  | `/me/profile`        | desktop, mobile / en, id | —         |
| me-payslips                 | `/me/payslips`       | desktop, mobile / en, id | —         |
| dashboard-annotated         | `/dashboard`         | desktop / en, id         | yes       |
| admin-users-annotated       | `/admin/users`       | desktop / en, id         | yes       |
| admin-roles-annotated       | `/admin/roles`       | desktop / en, id         | yes       |
| admin-access-annotated      | `/admin/access`      | desktop / en, id         | yes       |
| admin-audit-annotated       | `/admin/audit`       | desktop / en, id         | yes       |
| organization-annotated      | `/organization`      | desktop / en, id         | yes       |
| reports-catalog-annotated   | `/reports`           | desktop / en, id         | yes       |
| settings-security-annotated | `/settings/security` | desktop / en, id         | yes       |
| notifications-annotated     | `/notifications`     | desktop / en, id         | yes       |
| exports-annotated           | `/exports`           | desktop / en, id         | yes       |

:::
