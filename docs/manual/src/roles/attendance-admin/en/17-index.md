# Index and quick reference {#attendance-admin-index}

This chapter is the lookup index for the Attendance Admin manual: a document
map, the route index, every permission token held by the role, an error-code
quick index and the screenshot manifest.

## Document map {#attendance-admin-doc-map}

::: table {#tbl-adm-docmap caption="Document map"}

| Chapter                                 | Anchor                              | Contents                                                                                                        |
| --------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Role overview                           | `#attendance-admin-overview`        | Role facts, capabilities, cannot-do list, scope                                                                 |
| Reachable pages and actions             | `#attendance-admin-pages`           | Navigation map, permission matrix, pages, actions, API, coverage, boundaries                                    |
| Daily workflows                         | `#attendance-admin-workflows`       | Step-by-step tasks with figures                                                                                 |
| Troubleshooting                         | `#attendance-admin-troubleshooting` | 403s, empty states, validation, error codes, FAQ                                                                |
| Role glossary                           | `#attendance-admin-glossary`        | Role-specific vocabulary                                                                                        |
| Screen reference                        | `#attendance-admin-screens`         | Field-by-field tour and states for every screen                                                                 |
| Attendance rules and computation        | `#attendance-admin-rules`           | Timezone/day boundary, overnight shifts, recompute priority, geofence/WFH, corrections, bulk, exceptions, audit |
| Shared: Logging in                      | `#login`                            | Accounts, sign-in, session safety                                                                               |
| Shared: Navigation and permission model | `#navigation-and-permissions`       | Sidebar groups, roles, scopes, 403                                                                              |
| Shared: Common errors                   | `#common-errors`                    | Generic HTTP and form errors                                                                                    |
| Shared: Glossary                        | `#glossary`                         | Shared vocabulary                                                                                               |
| Shared: Screenshot conventions          | `#screenshot-conventions`           | Capture harness, viewports, annotations                                                                         |

:::

## Route index {#attendance-admin-route-index}

::: table {#tbl-adm-route-index caption="Route index"}

| Route                        | Purpose                                                    | Reachability                       |
| ---------------------------- | ---------------------------------------------------------- | ---------------------------------- |
| `/attendance`                | Sites, shifts and schedules tabs                           | nav + guard (`attendance.read`)    |
| `/attendance?tab=sites`      | Sites tab (default)                                        | nav + guard                        |
| `/attendance?tab=shifts`     | Shifts tab                                                 | nav + guard                        |
| `/attendance?tab=schedules`  | Schedules tab                                              | nav + guard                        |
| `/attendance/days`           | Computed attendance days                                   | guard only                         |
| `/attendance/corrections`    | Correction request form and list                           | guard only                         |
| `/attendance/exceptions`     | Missing-punch exceptions                                   | guard only                         |
| `/corrections/bulk`          | Bulk admin corrections                                     | guard only (`correction.admin`)    |
| `/dashboard`                 | Personal profile dashboard variant                         | nav                                |
| `/exports`                   | Export jobs and downloads                                  | nav + guard (`report.view`)        |
| `/me/attendance`             | Own punch card, history and quota                          | nav + guard (`attendance.read`)    |
| `/me/leave`                  | Own leave balances and requests                            | nav + guard (`leave.read`)         |
| `/me/attendance/corrections` | Own correction form and list (coverage-omitted, unguarded) | session only, documented textually |
| `/notifications`             | Notification list and read state                           | nav                                |
| `/people`                    | Employee directory                                         | nav + guard (`employee.read`)      |
| `/people/[id]`               | Employee record with masking                               | guard only                         |
| `/reports`                   | Report catalog                                             | nav + guard (`report.view`)        |
| `/reports/[key]`             | Report detail, filters, saved views                        | guard only                         |
| `/settings/profile`          | Profile form                                               | settings menu / session            |
| `/settings/password`         | Password form                                              | settings menu / session            |
| `/settings/appearance`       | Theme, language, colour theme                              | settings menu / session            |
| `/settings/security`         | Two-factor authentication                                  | settings menu / session            |
| `/403`                       | Access denied page                                         | redirect target                    |

:::

## Permission token index {#attendance-admin-permission-index}

::: table {#tbl-adm-permission-index caption="Permission token index"}

| Token                                             | Granted | Surfaces that check it                                                         |
| ------------------------------------------------- | ------- | ------------------------------------------------------------------------------ |
| `hris.attendance.read`                            | yes     | Attendance screens, days, corrections, exceptions, `/me/attendance`, read APIs |
| `hris.attendance.schedule.manage`                 | yes     | Shift and schedule dialogs, archive actions, schedules/shifts API              |
| `hris.attendance.site.manage`                     | yes     | Site dialog, archive action, geofence API                                      |
| `hris.attendance.policy.manage`                   | yes     | No guarded screen/API in this build                                            |
| `hris.attendance.correction.admin`                | yes     | `/corrections/bulk`, admin correction for others, manual event API             |
| `hris.attendance.event.ingest`                    | yes     | `POST /api/v1/attendance/events`                                               |
| `hris.employee.read`                              | yes     | `/people`, `/people/[id]`, employee reports                                    |
| `hris.report.view`                                | yes     | `/reports`, `/reports/[key]`, `/exports`, saved views                          |
| `hris.report.export`                              | yes     | `/exports`, export dialog, `requestExportAction`                               |
| `hris.leave.read`                                 | yes     | `/me/leave`, leave balances/recap reports                                      |
| `hris.attendance.correction.approve`              | no      | Decision route/API (returns 403)                                               |
| `hris.leave.approve`                              | no      | `/approvals` (returns 403)                                                     |
| `hris.leave.request`                              | no      | `/me/leave/new` (returns 403)                                                  |
| `hris.leave.override`                             | no      | Leave cancellation/override                                                    |
| `hris.employee.create` / `.update`                | no      | New employee and editing                                                       |
| `hris.statutory.view` / `hris.salary.view`        | no      | Statutory, bank and salary fields stay masked                                  |
| `hris.export`                                     | no      | Sensitive report export                                                        |
| `hris.identity.*` / `hris.audit.read`             | no      | Administration screens                                                         |
| `hris.config.manage`                              | no      | `/api/v1/config` policy changes                                                |
| `hris.org.read`, payroll/hiring/performance reads | no      | Their modules                                                                  |

:::

## Error code index {#attendance-admin-code-index}

::: table {#tbl-adm-code-index caption="Error code index"}

| Code                         | Message key                                    | Typical screen or API                    |
| ---------------------------- | ---------------------------------------------- | ---------------------------------------- |
| `VALIDATION_FAILED`          | `attendance.errors.VALIDATION_FAILED`          | All forms and write endpoints            |
| `NOT_FOUND`                  | `attendance.errors.NOT_FOUND`                  | Missing record ids                       |
| `UNAUTHORIZED`               | `attendance.errors.UNAUTHORIZED`               | Missing session                          |
| `FORBIDDEN_SCOPE`            | `attendance.errors.FORBIDDEN_SCOPE`            | Out-of-scope or read-only impersonation  |
| `TENANT_SCOPE_VIOLATION`     | `attendance.errors.TENANT_SCOPE_VIOLATION`     | Cross-tenant company/record              |
| `CONFLICT_STATE`             | `attendance.errors.CONFLICT_STATE`             | Non-pending decision, duplicate punch    |
| `IDEMPOTENCY_CONFLICT`       | `attendance.errors.IDEMPOTENCY_CONFLICT`       | Same key, different payload              |
| `SITE_IN_USE`                | `attendance.errors.SITE_IN_USE`                | Archive/update site in use               |
| `SHIFT_IN_USE`               | `attendance.errors.SHIFT_IN_USE`               | Archive shift used by active schedule    |
| `SHIFT_CODE_CONFLICT`        | `attendance.errors.SHIFT_CODE_CONFLICT`        | Duplicate shift code                     |
| `SCHEDULE_OVERLAP`           | `attendance.errors.SCHEDULE_OVERLAP`           | Overlapping active schedule              |
| `CORRECTION_WINDOW_EXPIRED`  | `attendance.errors.CORRECTION_WINDOW_EXPIRED`  | Correction older than window             |
| `CORRECTION_ALREADY_EXISTS`  | `attendance.errors.CORRECTION_ALREADY_EXISTS`  | Duplicate pending correction             |
| `BATCH_LIMIT_EXCEEDED`       | `attendance.errors.BATCH_LIMIT_EXCEEDED`       | Bulk batch over 200 rows                 |
| `SELF_APPROVAL_FORBIDDEN`    | `attendance.errors.SELF_APPROVAL_FORBIDDEN`    | Approving own correction                 |
| `COMMENT_REQUIRED`           | `attendance.errors.COMMENT_REQUIRED`           | Reject/return without comment            |
| `REASON_REQUIRED`            | `attendance.errors.REASON_REQUIRED`            | Bulk batch without reason                |
| `RANGE_TOO_LARGE`            | `attendance.errors.RANGE_TOO_LARGE`            | Date range over 366 days                 |
| `EMPLOYMENT_INACTIVE`        | `attendance.errors.EMPLOYMENT_INACTIVE`        | Punch by inactive employee               |
| `GEOFENCE_NOT_CONFIGURED`    | `attendance.errors.GEOFENCE_NOT_CONFIGURED`    | WFO punch with no site geofence          |
| `OUTSIDE_GEOFENCE`           | `attendance.errors.OUTSIDE_GEOFENCE`           | WFO punch outside radius + accuracy      |
| `WFH_NOT_ELIGIBLE`           | `attendance.errors.WFH_NOT_ELIGIBLE`           | WFH disabled                             |
| `WFH_QUOTA_EXCEEDED`         | `attendance.errors.WFH_QUOTA_EXCEEDED`         | Monthly WFH quota reached                |
| `CAMERA_PERMISSION_REQUIRED` | `attendance.errors.CAMERA_PERMISSION_REQUIRED` | Photo required but missing               |
| `NO_OPEN_CHECK_IN`           | `attendance.errors.NO_OPEN_CHECK_IN`           | Check-out without open check-in          |
| `INSUFFICIENT_LEAVE_BALANCE` | `attendance.errors.INSUFFICIENT_LEAVE_BALANCE` | Leave request over balance (leave forms) |
| `LEAVE_OVERLAP`              | `attendance.errors.LEAVE_OVERLAP`              | Overlapping leave request                |
| `OVERRIDE_FORBIDDEN`         | `attendance.errors.OVERRIDE_FORBIDDEN`         | Leave override without permission/reason |
| `ATTACHMENT_REQUIRED`        | `attendance.errors.ATTACHMENT_REQUIRED`        | Leave attachment required                |
| `LEAVE_TYPE_INACTIVE`        | `attendance.errors.LEAVE_TYPE_INACTIVE`        | Inactive leave type                      |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | `attendance.errors.LEAVE_TYPE_NOT_ELIGIBLE`    | Ineligible leave type                    |
| `NO_WORKING_DAYS`            | `attendance.errors.NO_WORKING_DAYS`            | Leave range with no working days         |
| `BACKDATING_NOT_ALLOWED`     | `attendance.errors.BACKDATING_NOT_ALLOWED`     | Backdated leave disallowed               |
| `DUPLICATE_LEAVE_TYPE`       | `attendance.errors.DUPLICATE_LEAVE_TYPE`       | Duplicate leave type code                |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | `attendance.errors.DOCUMENT_TYPE_NOT_ALLOWED`  | Attachment document type not configured  |
| `REPORT_NOT_FOUND`           | `errors.REPORT_NOT_FOUND`                      | Unknown report key in export/report API  |
| `FILTER_NOT_ALLOWED`         | `errors.FILTER_NOT_ALLOWED`                    | Unsupported report filter                |
| `REPORT_VIEW_CONFLICT`       | `errors.REPORT_VIEW_CONFLICT`                  | Saved view name conflict                 |
| `EXPORT_FORMAT_UNSUPPORTED`  | `errors.EXPORT_FORMAT_UNSUPPORTED`             | Unsupported export format                |
| `EXPORT_NOT_READY`           | `errors.EXPORT_NOT_READY`                      | Download before export completes         |
| `URL_EXPIRED`                | `errors.URL_EXPIRED`                           | Expired download token                   |

:::

## Screenshot manifest {#attendance-admin-index-shots}

The committed WebP assets live under
`docs/manual/src/roles/attendance-admin/assets/screenshots/<locale>/<viewport>/`
and are referenced from chapters 12 and 15. Every plain shot is captured in
desktop 1440×900 and mobile 390×844, in EN and ID; annotated shots are desktop
EN and ID. Coverage-omitted page `/me/attendance/corrections` has no shot.

::: table {#tbl-adm-shot-manifest-1 caption="Screenshot manifest — plain shots"}

| Shot name                   | Route                                     | Viewports       | Locales |
| --------------------------- | ----------------------------------------- | --------------- | ------- |
| `dashboard`                 | `/dashboard`                              | desktop, mobile | EN, ID  |
| `people-directory`          | `/people`                                 | desktop, mobile | EN, ID  |
| `people-profile-self`       | `/people/[id]` (own employee `STC-00010`) | desktop, mobile | EN, ID  |
| `people-profile-masked`     | `/people/[id]` (other seeded employee)    | desktop, mobile | EN, ID  |
| `attendance-sites`          | `/attendance`                             | desktop, mobile | EN, ID  |
| `attendance-shifts`         | `/attendance?tab=shifts`                  | desktop, mobile | EN, ID  |
| `attendance-schedules`      | `/attendance?tab=schedules`               | desktop, mobile | EN, ID  |
| `attendance-days`           | `/attendance/days`                        | desktop, mobile | EN, ID  |
| `attendance-corrections`    | `/attendance/corrections`                 | desktop, mobile | EN, ID  |
| `attendance-exceptions`     | `/attendance/exceptions`                  | desktop, mobile | EN, ID  |
| `corrections-bulk`          | `/corrections/bulk`                       | desktop, mobile | EN, ID  |
| `me-attendance`             | `/me/attendance`                          | desktop, mobile | EN, ID  |
| `me-leave`                  | `/me/leave`                               | desktop, mobile | EN, ID  |
| `notifications`             | `/notifications`                          | desktop, mobile | EN, ID  |
| `reports-catalog`           | `/reports`                                | desktop, mobile | EN, ID  |
| `report-attendance-recap`   | `/reports/attendance.recap`               | desktop, mobile | EN, ID  |
| `report-employee-directory` | `/reports/employee.directory`             | desktop, mobile | EN, ID  |
| `exports`                   | `/exports`                                | desktop, mobile | EN, ID  |
| `settings-profile`          | `/settings/profile`                       | desktop, mobile | EN, ID  |
| `settings-password`         | `/settings/password`                      | desktop, mobile | EN, ID  |
| `settings-appearance`       | `/settings/appearance`                    | desktop, mobile | EN, ID  |
| `settings-security`         | `/settings/security`                      | desktop, mobile | EN, ID  |

:::

::: table {#tbl-adm-shot-manifest-2 caption="Screenshot manifest — annotated desktop shots"}

| Shot name                          | Route                       | Viewports | Locales | Figure use                        |
| ---------------------------------- | --------------------------- | --------- | ------- | --------------------------------- |
| `attendance-sites-annotated`       | `/attendance`               | desktop   | EN, ID  | Sites tab annotated figure        |
| `attendance-shifts-annotated`      | `/attendance?tab=shifts`    | desktop   | EN, ID  | Shifts tab annotated figure       |
| `attendance-schedules-annotated`   | `/attendance?tab=schedules` | desktop   | EN, ID  | Schedules tab annotated figure    |
| `attendance-days-annotated`        | `/attendance/days`          | desktop   | EN, ID  | Attendance days annotated figure  |
| `attendance-corrections-annotated` | `/attendance/corrections`   | desktop   | EN, ID  | Corrections annotated figure      |
| `corrections-bulk-annotated`       | `/corrections/bulk`         | desktop   | EN, ID  | Bulk corrections annotated figure |
| `me-attendance-annotated`          | `/me/attendance`            | desktop   | EN, ID  | My attendance annotated figure    |
| `report-detail-annotated`          | `/reports/attendance.recap` | desktop   | EN, ID  | Report detail annotated figure    |

:::
