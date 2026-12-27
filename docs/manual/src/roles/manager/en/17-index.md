# Index {#manager-index}

This index lists the role-specific terms, screens, permission tokens and error codes documented in this manual. Shared terms are in the [shared glossary](#glossary); shared navigation rules are in [Navigation and permission model](#navigation-and-permissions).

## Chapters at a glance {#manager-index-chapters}

::: table {#tbl-manager-index-chapters caption="Manager manual chapters and anchors"}

| Chapter                          | Anchor                       | Contents                                                                         |
| -------------------------------- | ---------------------------- | -------------------------------------------------------------------------------- |
| Manager role overview            | `#manager-overview`          | Role facts, demo account, can and cannot do, scope at a glance                   |
| Pages, navigation and actions    | `#manager-pages-and-actions` | Sidebar map, permission matrix, coverage pages, actions, reports, forbidden list |
| Workflows and daily tasks        | `#manager-workflows`         | Ten routines with numbered steps, notifications, audit events and hand-offs      |
| Troubleshooting, errors and FAQ  | `#manager-troubleshooting`   | Error codes, validation messages, empty states, 403 cases and questions          |
| Manager role glossary            | `#manager-glossary`          | Role-specific vocabulary                                                         |
| Screen and field reference       | `#manager-screens`           | Field-by-field behaviour of every reachable screen and state                     |
| DIRECT_REPORTS scope and masking | `#manager-scope-masking`     | Scope resolution, visibility matrix, masked-field lists and boundary scenarios   |
| Index                            | `#manager-index`             | This index                                                                       |

:::

## Screen index {#manager-index-screens}

::: table {#tbl-manager-index-screens caption="Screen index with route and reference section"}

| Screen                    | Route                                      | Read                                                           |
| ------------------------- | ------------------------------------------ | -------------------------------------------------------------- |
| Approval detail           | `/approvals/[id]`                          | [Approval detail](#mgr-screen-approval-detail)                 |
| Approvals                 | `/approvals`                               | [Approvals](#mgr-screen-approvals)                             |
| Attendance administration | `/attendance`                              | [Attendance administration](#mgr-screen-attendance)            |
| Attendance corrections    | `/attendance/corrections`                  | [Attendance corrections](#mgr-screen-attendance-corrections)   |
| Attendance days           | `/attendance/days`                         | [Attendance days](#mgr-screen-attendance-days)                 |
| Attendance exceptions     | `/attendance/exceptions`                   | [Attendance exceptions](#mgr-screen-attendance-exceptions)     |
| Career                    | `/performance/career`                      | [Career](#mgr-screen-career)                                   |
| Competency                | `/performance/competency`                  | [Competency](#mgr-screen-competency)                           |
| Correction decision       | `/corrections/[correctionId]/decision`     | [Correction decision](#mgr-screen-correction-decision)         |
| Dashboard                 | `/dashboard`                               | [Dashboard](#mgr-screen-dashboard)                             |
| Development plans         | `/performance/development`                 | [Development plans](#mgr-screen-development)                   |
| Employee detail           | `/people/[id]`                             | [Employee detail](#mgr-screen-person)                          |
| Employee directory        | `/people`                                  | [Employee directory](#mgr-screen-directory)                    |
| Exports (forbidden)       | `/exports`                                 | [Exports](#mgr-screen-exports)                                 |
| My attendance             | `/me/attendance`                           | [My attendance](#mgr-screen-me-attendance)                     |
| My attendance corrections | `/me/attendance/corrections`               | [Coverage-omitted page](#mgr-screen-me-attendance-corrections) |
| My leave                  | `/me/leave`                                | [My leave](#mgr-screen-me-leave)                               |
| My payslips               | `/me/payslips`                             | [My payslips](#mgr-screen-me-payslips)                         |
| My performance            | `/performance/my`                          | [My performance](#mgr-screen-performance-my)                   |
| My profile                | `/me/profile`                              | [My profile](#mgr-screen-me-profile)                           |
| Notifications             | `/notifications`                           | [Notifications](#mgr-screen-notifications)                     |
| Payslip detail and print  | `/payroll/payslips/[id]`, `/payslips/[id]` | [Payslip detail](#mgr-screen-payslip-detail)                   |
| Payslips                  | `/payroll/payslips`                        | [Payslips](#mgr-screen-payroll-payslips)                       |
| Report detail             | `/reports/[key]`                           | [Report detail](#mgr-screen-report-detail)                     |
| Reports catalog           | `/reports`                                 | [Reports catalog](#mgr-screen-reports)                         |
| Settings appearance       | `/settings/appearance`                     | [Settings appearance](#mgr-screen-settings-appearance)         |
| Settings password         | `/settings/password`                       | [Settings password](#mgr-screen-settings-password)             |
| Settings profile          | `/settings/profile`                        | [Settings profile](#mgr-screen-settings-profile)               |
| Settings security         | `/settings/security`                       | [Settings security](#mgr-screen-settings-security)             |
| Team reviews              | `/performance/team`                        | [Team reviews](#mgr-screen-performance-team)                   |
| Access denied             | `/403`                                     | [Access denied page](#mgr-screen-403)                          |

:::

## Permission token index {#manager-index-permissions}

::: table {#tbl-manager-index-permissions caption="Permission tokens and where each is documented"}

| Token                                 | Documentation anchor                            |
| ------------------------------------- | ----------------------------------------------- |
| `hris.employee.read`                  | [Permission matrix](#manager-permission-matrix) |
| `hris.self.read`                      | [Permission matrix](#manager-permission-matrix) |
| `hris.self.update`                    | [Permission matrix](#manager-permission-matrix) |
| `hris.timeline.read`                  | [Permission matrix](#manager-permission-matrix) |
| `hris.attendance.read`                | [Permission matrix](#manager-permission-matrix) |
| `hris.attendance.correction.approve`  | [Permission matrix](#manager-permission-matrix) |
| `hris.leave.read`                     | [Permission matrix](#manager-permission-matrix) |
| `hris.leave.approve`                  | [Permission matrix](#manager-permission-matrix) |
| `hris.performance.cycle.read`         | [Permission matrix](#manager-permission-matrix) |
| `hris.performance.goal.manage`        | [Permission matrix](#manager-permission-matrix) |
| `hris.performance.assessment.manager` | [Permission matrix](#manager-permission-matrix) |
| `hris.competency.gap.read`            | [Permission matrix](#manager-permission-matrix) |
| `hris.developmentplan.manage`         | [Permission matrix](#manager-permission-matrix) |
| `hris.report.view`                    | [Permission matrix](#manager-permission-matrix) |
| `hris.payroll.payslip.read`           | [Permission matrix](#manager-permission-matrix) |

:::

## Error code index {#manager-index-errors}

::: table {#tbl-manager-index-errors caption="Error codes and remediation anchor"}

| Code                                                                                            | Read                                              |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `FORBIDDEN`, `FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`, `NOT_FOUND`                           | [Role-specific error codes](#manager-error-codes) |
| `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`                                 | [Role-specific error codes](#manager-error-codes) |
| `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`                   | [Role-specific error codes](#manager-error-codes) |
| `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED` | [Role-specific error codes](#manager-error-codes) |
| `RANGE_TOO_LARGE`, `FILTER_NOT_ALLOWED`, `REPORT_VIEW_CONFLICT`                                 | [Role-specific error codes](#manager-error-codes) |
| `WEIGHT_CONFIG_INVALID`, `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`                       | [Role-specific error codes](#manager-error-codes) |
| `IDEMPOTENCY_CONFLICT`                                                                          | [Role-specific error codes](#manager-error-codes) |

:::

## Topic index {#manager-index-topics}

::: table {#tbl-manager-index-topics caption="Alphabetical topic index"}

| Topic                            | Where to read                                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 403 cases                        | [403 and redirect cases](#manager-403-cases)                                                                         |
| Approvals and decisions          | [Routine 5](#mgr-flow-approvals), [Approvals](#mgr-screen-approvals), [Approval detail](#mgr-screen-approval-detail) |
| Attendance correction submission | [Routine 4](#mgr-flow-correction-submit), [Attendance corrections](#mgr-screen-attendance-corrections)               |
| Audit events                     | [Notifications, audit events and hand-offs](#mgr-flow-notifications-audit)                                           |
| Career readiness                 | [Routine 8](#mgr-flow-development), [Career](#mgr-screen-career)                                                     |
| Coverage gaps                    | [Coverage gaps and how to read them](#manager-coverage-gaps)                                                         |
| Dashboard                        | [Routine 1](#mgr-flow-dashboard), [Dashboard](#mgr-screen-dashboard)                                                 |
| Development plans                | [Development plans](#mgr-screen-development)                                                                         |
| Direct report profile            | [Routine 2](#mgr-flow-person), [Employee detail](#mgr-screen-person)                                                 |
| Empty states                     | [Empty states in the seeded baseline](#manager-empty-states)                                                         |
| Exports                          | [Exports (forbidden)](#mgr-screen-exports)                                                                           |
| FAQ                              | [Frequently asked questions](#manager-faq)                                                                           |
| Masking                          | [Masking groups and Manager visibility](#mgr-masking-groups)                                                         |
| Navigation map                   | [Sidebar map](#manager-sidebar-map)                                                                                  |
| Notifications                    | [Notifications](#mgr-screen-notifications)                                                                           |
| Own attendance punch             | [Routine 6](#mgr-flow-punch), [My attendance](#mgr-screen-me-attendance)                                             |
| Payslips                         | [Payslips](#mgr-screen-payroll-payslips), [Payslip detail](#mgr-screen-payslip-detail)                               |
| Permission matrix                | [Permission matrix](#manager-permission-matrix)                                                                      |
| Reports                          | [Routine 9](#mgr-flow-reports), [Report detail](#mgr-screen-report-detail)                                           |
| Scope resolution                 | [How the scope resolves](#mgr-scope-resolution)                                                                      |
| Self-service settings            | [Routine 10](#mgr-flow-self-service), [Settings security](#mgr-screen-settings-security)                             |
| Server actions                   | [Reachable server actions](#manager-server-actions)                                                                  |
| Validation messages              | [Validation messages](#manager-validation-messages)                                                                  |

:::

| Return to the [Manager role overview](#manager-overview) or the shared [How to use this manual](#how-to-use) for the reading order. |
