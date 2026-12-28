# Troubleshooting, validation and errors {#hr-head-troubleshooting}

Use this chapter when a page redirects, a list is empty, a form refuses a value or a workflow decision fails. Shared page-level errors are also documented in [Common errors](#common-errors); shared terms are in the [Glossary](#glossary).

## First checks {#hr-head-troubleshooting-first-checks}

1. Confirm the account is `hr.head@example.com` and the role badge reads `HRD / HR Admin` (the primary system role label; the account is HR Head / `HRIS-ROLE-003` + `LEAVE_HR_HEAD`).
2. Confirm the base version printed on the cover/header is `W9.0`; routes and tokens may differ in another build.
3. Check the URL against the [reachable pages table](#hr-head-reachable-pages). Pages outside the table intentionally redirect to `/403` or not found.
4. Re-read the error code from the form alert or query string (`?error=CODE`) and find it in the [error code reference](#hr-head-error-codes).
5. If a list is empty, check the [empty states table](#hr-head-troubleshooting-empty-states) before assuming a bug.

## Role-specific 403, 404 and access boundaries {#hr-head-403-and-404}

::: table {#hr-head-403-table caption="Common 403 and 404 situations for HR Head"}

| Symptom                 | Route or action                                                                                               | Cause                                                                           | Remedy                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Redirect to `/403`      | `/admin/users`, `/admin/roles`, `/admin/access`                                                               | Missing `hris.identity.*` permissions                                           | Use a Tenant/Platform Admin for identity administration                         |
| Redirect to `/403`      | `/hiring/*`                                                                                                   | Missing `hris.hiring.vacancy.read` / `candidate.read`                           | Recruiter/Hiring Manager owns hiring screens                                    |
| Redirect to `/403`      | `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                                                      | Missing `hris.payroll.period/run/adjustment` permissions                        | Payroll Officer owns runs; HR Head reads payslips only                          |
| Redirect to `/403`      | `/me/leave/new`                                                                                               | Missing `hris.leave.request`                                                    | HR Head cannot submit new leave requests; existing requests remain visible      |
| Redirect to `/403`      | `/reports/payroll.summary`, `/reports/hiring.pipeline`, etc.                                                  | Report view permission not held                                                 | Use a report listed in [reports](#hr-head-reports)                              |
| Redirect to `/403`      | `/reports/[key]` for unknown-to-role report                                                                   | `canViewReport` fails                                                           | Pick from the catalog; unknown keys render not found                            |
| Redirect to `/403`      | `/people/[id]`, `/payslips/[id]`, `/approvals/[id]`, `/performance/cycles/[id]`, `/corrections/[id]/decision` | Out-of-company/tenant record, missing tab permission, or workflow access denied | Verify the record belongs to the `COMPANY` scope and the tab permission is held |
| Not found (404)         | Any dynamic route with a missing or wrong ID                                                                  | Record does not exist or wrong route key                                        | Return to the list and open the record from its row                             |
| Redirect to `/login`    | Any app route                                                                                                 | Session expired or signed out                                                   | Sign in again; pending/suspended accounts cannot create sessions                |
| Empty report table      | `/reports/[key]`                                                                                              | Filters match no rows or seeded data lacks records                              | Clear filters; see empty states                                                 |
| Capture fails on `/403` | Screenshot harness                                                                                            | Harness rejects redirects to `/403` by design                                   | Screenshot a reachable page; document boundaries in text                        |

:::

## Validation rules {#hr-head-validation-rules}

::: table {#hr-head-validation-table caption="Client and server validation rules met in HR Head forms"}

| Area                 | Rule                                                                                   | Message / key                                                                  |
| -------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Required fields      | Must not be empty after trim                                                           | `validation.required` (_This field is required._)                              |
| Email                | Valid address shape                                                                    | `validation.email` (_Enter a valid email address._)                            |
| Date                 | Valid calendar date, usually `YYYY-MM-DD`                                              | `validation.date` (_Enter a valid date._)                                      |
| Date range           | End date on or after start date; schedule effectiveTo >= effectiveFrom                 | `validation.dateRange`, `attendance.field.effectivePeriod`                     |
| Max length           | Field-specific limits                                                                  | `validation.max` / `validation.maxLength`                                      |
| NIK                  | Exactly 16 digits                                                                      | `validation.nik`                                                               |
| NPWP                 | 15–16 digits or `00.000.000.0-000.000` format                                          | `validation.npwp`                                                              |
| Bank account         | Digits only, max 34                                                                    | `validation.bankAccountNumber`                                                 |
| Password             | 8–128 characters; confirmation must match                                              | `validation.passwordLength`, `validation.passwordMismatch`                     |
| Reason fields        | Required where stated; max 1000/2000 as field allows                                   | `validation.required`, `validation.max`, `COMMENT_REQUIRED`, `REASON_REQUIRED` |
| Work weights         | KPI + competency weights (and goal weights) must total 100                             | `validation.weightsSum`, `WEIGHT_CONFIG_INVALID`                               |
| Scores               | Whole number within the cycle rating scale                                             | `SCORE_OUT_OF_RANGE`, `validation.scoreRange`                                  |
| Effective date       | Cannot be more than 30 days in the past                                                | `EFFECTIVE_DATE_INVALID`                                                       |
| Employee codes       | Allocated from the active code template; conflicts retryable                           | `EMPLOYEE_CODE_CONFLICT`, `EMPLOYEE_CODE_TEMPLATE_MISSING`                     |
| Site coordinates     | Latitude -90..90 and longitude -180..180, supplied together                            | `attendance.field.invalidCoordinates`                                          |
| Site radius          | Positive whole number                                                                  | `attendance.field.invalidRadius`                                               |
| Shift time           | `HH:MM`; end after start unless crosses midnight; crossing shift ends before it starts | `attendance.field.invalidTime`, `invalidTimeWindow`, `invalidCrossMidnight`    |
| Schedule work days   | At least one day selected from 1–7                                                     | `attendance.field.workDaysRequired`                                            |
| Correction/bulk rows | Correction date, type, proposed time and reason required; JSON array; max 200 rows     | `validation.required`, `BATCH_LIMIT_EXCEEDED`                                  |
| Bulk JSON            | Must parse as JSON array of rows                                                       | `VALIDATION_FAILED` / `validation.json`                                        |
| Career criteria      | Numeric criteria only; blank ignored                                                   | `validation.number` / `validation.integer`                                     |

:::

## Error code reference {#hr-head-error-codes}

Every code below can surface from a page action, API call or query-string redirect. The translated message lives under `errors.*`, `attendance.errors.*`, `organization.errors.*` or `reports.*` as appropriate; the code itself is the stable identifier.

### Common, auth, workflow and scope codes {#hr-head-error-codes-common}

::: table {#hr-head-errors-common-table caption="Common, authentication, workflow and scope error codes"}

| Code                                                                                 | Meaning                                           | Remediation                                                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`                                                                  | One or more fields invalid                        | Fix highlighted inputs; check the validation rules table                        |
| `NOT_FOUND` / `REPORT_NOT_FOUND`                                                     | Record or report absent                           | Reload the list and open an existing record/key                                 |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION`                                         | Outside role scope or tenant                      | Stop; record belongs to another scope. Use the correct company account or admin |
| `UNAUTHORIZED` / `unauthorized`                                                      | Session missing/expired                           | Sign in again                                                                   |
| `forbidden` / `FIELD_RESTRICTED`                                                     | Action or field not allowed for this role         | Remove restricted field or request permission change                            |
| `CONFLICT_STATE` / `conflictState`                                                   | Record changed or state does not allow the action | Refresh and re-read current state; do not retry blindly                         |
| `IDEMPOTENCY_CONFLICT`                                                               | Retried request with different payload            | Reload, confirm inputs and submit once                                          |
| `RATE_LIMITED` / `tooManyRequests`                                                   | Too many attempts                                 | Wait before retrying                                                            |
| `SESSION_REVOKED`                                                                    | Session invalidated                               | Sign in again                                                                   |
| `INTERNAL_ERROR` / `unexpected`                                                      | Unexpected server failure                         | Retry once; capture page path, role and time for support                        |
| `SELF_APPROVAL_FORBIDDEN`                                                            | Approver is the requester or already acted on run | Use a distinct approver                                                         |
| `SEPARATION_OF_DUTIES_VIOLATION`                                                     | Same actor performed another separated step       | Use a different actor for the next step                                         |
| `COMMENT_REQUIRED`                                                                   | Reject/return/decision needs a comment            | Add a comment                                                                   |
| `REASON_REQUIRED`                                                                    | Reason missing                                    | Add the required reason                                                         |
| `WORKFLOW_TYPE_UNDEFINED`                                                            | No active workflow definition for the type        | Administrator must configure the workflow definition                            |
| `DELEGATION_CONFLICT`                                                                | Delegation window overlaps an active delegation   | Adjust dates or cancel the existing delegation                                  |
| `TEMPLATE_NOT_FOUND`                                                                 | Notification/offer template missing               | Seed or configure the template                                                  |
| `AUDIT_UNAVAILABLE`                                                                  | Audit write failed                                | Retry; do not bypass auditing                                                   |
| `EMAIL_IN_USE` / `emailInUse`                                                        | Email already belongs to another account          | Use another email or locate the existing account                                |
| `INVALID_CREDENTIALS` / `invalidCredentials`                                         | Wrong email/password                              | Re-enter credentials; reset password if needed                                  |
| `incorrectPassword` / `wrongPassword` / `passwordRequired`                           | Password confirmation failed                      | Re-enter the current password                                                   |
| `confirmPasswordRequired` / `wrongPassword`                                          | Sensitive flow needs recent password confirmation | Complete `/confirm-password` or the confirmation dialog                         |
| `INVALID_TOKEN` / `invalidToken`                                                     | Link or token expired                             | Request a new link/token                                                        |
| `SMTP_NOT_CONFIGURED` / `smtpNotConfigured`                                          | Mail transport unavailable                        | Configure SMTP; check in-app notifications                                      |
| `invalidCode` / `invalidToken`                                                       | 2FA/link code invalid or expired                  | Re-enter current code or restart the flow                                       |
| `twoFactorNotEnabled`                                                                | Tried to disable 2FA when not enabled             | Refresh Security settings                                                       |
| `USER_NOT_FOUND` / `userNotFound`                                                    | User lookup failed                                | Confirm account exists                                                          |
| `ROLE_NOT_FOUND` / `roleNotFound`                                                    | Role lookup failed                                | Refresh role list                                                               |
| `CANNOT_MODIFY_SELF` / `cannotDeleteSelf`                                            | Self-protection rule                              | Another administrator must perform the action                                   |
| `LAST_SUPERADMIN` / `lastSuperadmin`                                                 | Last superadmin protected                         | Assign another superadmin first                                                 |
| `PROTECTED_USER` / `IMMUTABLE_ROLE` / `DEFAULT_ROLE` / `ROLE_IN_USE`                 | Identity protection rules                         | Use an admin role with the required rights; do not modify protected records     |
| `SELF_ESCALATION_FORBIDDEN`                                                          | User tried to grant themselves roles/permissions  | Another authorised actor must grant                                             |
| `ROLE_CODE_IN_USE` / `ROLE_ALREADY_ASSIGNED` / `ROLE_ALREADY_REVOKED`                | Identity role conflicts                           | Refresh; pick a unique code or current assignment                               |
| `CANNOT_IMPERSONATE_SELF` / `IMPERSONATION_ACTIVE` / `IMPERSONATION_INACTIVE_TARGET` | Impersonation rules                               | Use another target or end the existing session                                  |
| `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`                                   | Scope target not in tenant                        | Choose a valid company/unit                                                     |
| `INVALID_CURSOR`                                                                     | Pagination cursor malformed/expired               | Page falls back to first page; reload list                                      |

:::

### People, documents, onboarding and organisation codes {#hr-head-error-codes-people}

::: table {#hr-head-errors-people-table caption="People, document, onboarding and organisation error codes"}

| Code                                  | Meaning                                          | Remediation                                                                     |
| ------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `EMPLOYEE_DUPLICATE`                  | Contact/email already linked to an employee      | Search directory for the existing person; do not duplicate                      |
| `IDENTITY_ALREADY_REGISTERED`         | Identity already exists                          | Link/use existing identity; ask identity admin if needed                        |
| `EMPLOYEE_CODE_CONFLICT`              | Code allocation collision                        | Retry; check active code template if repeated                                   |
| `EMPLOYEE_CODE_TEMPLATE_MISSING`      | No active employee code template                 | Administrator must activate a template                                          |
| `EVENT_DOCUMENT_REQUIRED`             | Promotion/Transfer/Company change lacks document | Upload document in Documents tab and attach it                                  |
| `EFFECTIVE_DATE_INVALID`              | Event date older than 30 days or invalid         | Choose today/future or within 30-day backdate window                            |
| `ONBOARDING_INCOMPLETE`               | Required onboarding tasks remain                 | Complete or waive required tasks; check activation gate                         |
| `APPROVAL_REQUIRED`                   | Action needs onboarding waiver approval          | Route through waiver permission/approval                                        |
| `DOCUMENT_TYPE_NOT_ALLOWED`           | Upload type not configured                       | Choose an allowed document type or configure it                                 |
| `ACTIVE_EMPLOYMENT_EXISTS`            | Employee already has active employment           | Use timeline/status event instead of rehire/duplicate creation                  |
| `EMPLOYMENT_INACTIVE`                 | Employment not active                            | Check employee status; only active employment can perform the action            |
| `INVALID_COMPANY`                     | Company not valid in tenant                      | Choose company in scope                                                         |
| `ASSIGNMENT_CONFLICT`                 | Conflicting reporting assignment                 | End/change existing assignment first                                            |
| `MANAGER_INACTIVE`                    | Selected manager not active                      | Choose an active manager                                                        |
| `SELF_MANAGER_INVALID`                | Employee selected as own manager                 | Choose another manager                                                          |
| `ORG_CYCLE_DETECTED`                  | Unit would become its own ancestor               | Pick a parent outside the unit's descendants                                    |
| `ORG_DEPTH_EXCEEDED`                  | Tree exceeds max depth                           | Flatten the hierarchy or choose a shallower parent                              |
| `ORG_UNIT_CODE_CONFLICT`              | Unit code duplicated in company                  | Use a unique code                                                               |
| `MASTER_IN_USE`                       | Master value referenced by records               | Deactivate/remove references first or keep value active/archived as appropriate |
| `IMPORT_FORMAT_UNSUPPORTED`           | Import file format invalid                       | Use supported CSV/format (bulk import not granted to HR Head)                   |
| `EVENT_DOCUMENT_REQUIRED`             | Missing supporting document                      | Attach document                                                                 |
| `VALIDATION_FAILED` in organisation   | Invalid unit/position/master field               | Check code/name/rank/ranges; rank must be whole number                          |
| `FIELD_RESTRICTED`                    | Field outside allowed scope                      | Submit only editable fields                                                     |
| `NOT_FOUND`                           | Employee/document/unit missing                   | Refresh and pick an existing record                                             |
| `EFFECTIVE_DATE_INVALID` (org/policy) | Effective date outside allowable window          | Correct date                                                                    |

:::

### Attendance and leave codes {#hr-head-error-codes-attendance}

::: table {#hr-head-errors-attendance-table caption="Attendance, correction and leave error codes"}

| Code                                         | Meaning                                       | Remediation                                                                |
| -------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| `SITE_IN_USE`                                | Site referenced by attendance records         | Do not archive; deactivate/keep history                                    |
| `SHIFT_IN_USE`                               | Shift used by active schedule                 | Reassign/archive schedule before deactivating shift                        |
| `SHIFT_CODE_CONFLICT`                        | Shift code already exists                     | Use a unique code                                                          |
| `SCHEDULE_OVERLAP`                           | Employee has overlapping effective schedule   | Adjust effective dates to avoid overlap                                    |
| `CORRECTION_ALREADY_EXISTS`                  | Pending correction exists for same date/type  | Review existing request instead of duplicating                             |
| `CORRECTION_WINDOW_EXPIRED`                  | Date outside correction window                | Request/approve outside system window per policy, or choose in-window date |
| `BATCH_LIMIT_EXCEEDED`                       | Bulk batch > 200 rows                         | Split into batches of 200 or fewer                                         |
| `GEOFENCE_NOT_CONFIGURED`                    | Site has no geofence for WFO punch            | Configure lat/long/radius on site or use WFH if eligible                   |
| `OUTSIDE_GEOFENCE`                           | Punch coordinates outside radius              | Move inside site radius or correct location; contact admin                 |
| `CAMERA_PERMISSION_REQUIRED`                 | Photo required but missing                    | Allow camera and attach JPEG/PNG                                           |
| `NO_OPEN_CHECK_IN`                           | Check-out without open check-in               | Check-in first; correct missing check-in via correction request            |
| `WFH_NOT_ELIGIBLE`                           | Employee/company disallows WFH                | Use WFO or update config/eligibility                                       |
| `WFH_QUOTA_EXCEEDED`                         | Monthly WFH quota exhausted                   | Use WFO or adjust policy with HR/attendance admin                          |
| `NO_WORKING_DAYS`                            | Leave range contains no working days          | Choose dates containing scheduled working days                             |
| `BACKDATING_NOT_ALLOWED`                     | Leave request starts too far in the past      | Choose allowed dates or use override policy                                |
| `INSUFFICIENT_LEAVE_BALANCE`                 | Requested days exceed available balance       | Reduce days, adjust balance (API permission), or choose another leave type |
| `LEAVE_OVERLAP`                              | Existing leave overlaps dates                 | Adjust dates or cancel overlapping request                                 |
| `OVERRIDE_FORBIDDEN`                         | Override needs permission and reason          | Provide reason and use an authorised override actor                        |
| `ATTACHMENT_REQUIRED`                        | Leave type/policy requires attachment         | Attach supporting document in allowed format                               |
| `LEAVE_TYPE_INACTIVE`                        | Leave type inactive                           | Choose active leave type                                                   |
| `LEAVE_TYPE_NOT_ELIGIBLE`                    | Employment type not eligible for leave type   | Choose an eligible leave type or adjust employment/type config             |
| `DUPLICATE_LEAVE_TYPE`                       | Leave type code already exists                | Use a unique code                                                          |
| `DOCUMENT_TYPE_NOT_ALLOWED`                  | Attachment type not configured                | Upload allowed document type or configure mapping                          |
| `RANGE_TOO_LARGE`                            | Date range too large for query/export         | Narrow from/to dates                                                       |
| `EMPLOYMENT_INACTIVE`                        | Employee not active for attendance/leave      | Verify employment status                                                   |
| `VALIDATION_FAILED`                          | Date/status/filter invalid                    | Use `YYYY-MM-DD`; choose valid status from dropdown                        |
| `REASON_REQUIRED`                            | Cancellation/decision/override reason missing | Enter the reason                                                           |
| `SELF_APPROVAL_FORBIDDEN`                    | Approving own request/correction              | Use another approver                                                       |
| `COMMENT_REQUIRED`                           | Reject/return lacks comment                   | Add comment                                                                |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION` | Record outside scope/tenant                   | Use correct company account                                                |
| `CONFLICT_STATE`                             | Record not in a state allowing the action     | Refresh and check status                                                   |
| `IDEMPOTENCY_CONFLICT`                       | Retry payload differs                         | Reload and resubmit once                                                   |
| `INTERNAL_ERROR`                             | Server failure                                | Retry once; capture request ID/time                                        |
| `UNAUTHORIZED`                               | Session expired                               | Sign in again                                                              |

:::

### Performance, reporting, export and notification codes {#hr-head-error-codes-performance}

::: table {#hr-head-errors-performance-table caption="Performance, reporting, export and notification error codes"}

| Code                                         | Meaning                                                                         | Remediation                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `WEIGHT_CONFIG_INVALID`                      | Cycle/goal weights do not total 100                                             | Adjust weights to sum 100                                            |
| `ASSESSMENT_WINDOW_CLOSED`                   | Cycle not open for assessment                                                   | Wait for open cycle or check cycle status                            |
| `SCORE_OUT_OF_RANGE`                         | Score not whole number within rating scale                                      | Enter score between 1 and rating scale                               |
| `CALIBRATION_NOT_ENABLED`                    | Calibration attempted when disabled                                             | Enable calibration on the cycle or use aggregate only                |
| `VALIDATION_FAILED` (performance)            | Missing goal title/target/date, malformed levels JSON, missing item target date | Fix fields; levels JSON must be valid; at least one item target date |
| `SELF_APPROVAL_FORBIDDEN` (development plan) | Same actor cannot approve own plan                                              | Use another approver                                                 |
| `CONFLICT_STATE` (performance)               | Review/plan already submitted/closed or invalid transition                      | Refresh; act only on allowed status                                  |
| `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION` | Performance record outside scope                                                | Use correct account/record                                           |
| `NOT_FOUND`                                  | Cycle/review/goal/framework missing                                             | Refresh list and pick valid record                                   |
| `FILTER_NOT_ALLOWED`                         | Report filter not supported by report                                           | Remove unsupported query parameter                                   |
| `RANGE_TOO_LARGE`                            | Report/export date range too wide                                               | Narrow date range                                                    |
| `REPORT_VIEW_CONFLICT`                       | Saved view name already exists                                                  | Choose another name or edit existing view                            |
| `REPORT_NOT_FOUND`                           | Unknown report key                                                              | Open report from `/reports` catalog                                  |
| `EXPORT_FORMAT_UNSUPPORTED`                  | Format not allowed                                                              | Choose CSV or HTML                                                   |
| `EXPORT_NOT_READY`                           | Download before artifact ready                                                  | Wait for status Ready; refresh `/exports`                            |
| `EXPORT_EXPIRED` / `URL_EXPIRED`             | Artifact or signed URL expired                                                  | Request a new export                                                 |
| `IDEMPOTENCY_CONFLICT` (reporting)           | Retry differs                                                                   | Reload and submit once                                               |
| `conflictState` (notifications)              | Notification already read                                                       | Refresh inbox; no action needed                                      |
| `VALIDATION_FAILED` (reporting saved view)   | Missing name/invalid visibility/filters                                         | Fix name/visibility and filter values                                |
| `VALIDATION_FAILED` (export)                 | Invalid report key/filters/format                                               | Pick a report from dialog and allowed format                         |
| `EXPORT_NOT_READY` (download)                | Artifact not ready                                                              | Wait and retry                                                       |
| `RATE_LIMITED`                               | Too many export/report requests                                                 | Wait before retrying                                                 |
| `INTERNAL_ERROR`                             | Unexpected reporting failure                                                    | Retry; capture filters and time                                      |

:::

## Empty lists and initial states {#hr-head-troubleshooting-empty-states}

::: table {#hr-head-empty-states-table caption="Empty-state screens with seeded demo data and how to populate them"}

| Screen                                 | Empty text                                          | Why in seeded data                                                      | How to populate                                                 |
| -------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- |
| `/people`                              | _No employees found_                                | Filters match no employees                                              | Clear filters/search; 12 seeded employees exist                 |
| `/people/[id]` Timeline                | _No timeline entries_                               | Seed creates initial employment but no additional events                | Create an employment event (WF-02)                              |
| `/people/[id]` Documents               | _No documents_                                      | Seed creates no employee documents                                      | Upload a document in Documents tab                              |
| `/people/[id]` Onboarding              | _No onboarding tasks_                               | No tasks generated for seeded employee                                  | Press **Generate tasks** if an active template exists           |
| `/organization` tabs                   | _No organization units / positions / master values_ | Only when filters/seed absent seed has 5 units, 5 positions, 18 masters | Check master type filter; seeded data exists                    |
| `/attendance` sites/shifts/schedules   | _No work sites / shifts / schedules_                | Seed creates STC HQ, Day/Night shifts and one employee schedule         | Verify company/scope; create via dialogs                        |
| `/attendance/days`                     | _No attendance days found._                         | No computed days in seed                                                | Employees punch in; daily computation writes days               |
| `/attendance/exceptions`               | _No attendance exceptions found_                    | No missing-punch job output in seed                                     | Job creates exceptions after attendance events                  |
| `/attendance/corrections`              | _No correction requests found._                     | No correction rows in seed                                              | Submit an inline correction request                             |
| `/me/attendance`                       | _No attendance records yet_                         | No punches for HR Head in seed                                          | Use punch card or correction request                            |
| `/me/attendance/corrections`           | _No correction requests yet._                       | None in seed                                                            | Submit a correction                                             |
| `/me/leave` requests                   | _No leave requests yet_                             | None in seed                                                            | Another role/API can create; HR Head lacks `hris.leave.request` |
| `/me/payslips`, `/payroll/payslips`    | _No payslips yet_                                   | No payroll periods/runs/finalized payslips in seed                      | Payroll Officer finalizes a run                                 |
| `/approvals`                           | _No approvals to review_                            | No workflow instances in seed                                           | Submit leave/correction requests, then assign tasks             |
| `/notifications`                       | _No notifications_                                  | Seed seeds templates, not notification rows                             | Trigger notifications via actions/jobs                          |
| `/performance`                         | _No performance cycles yet_                         | Seed creates no cycles                                                  | Create a cycle (WF-07)                                          |
| `/performance/my`, `/performance/team` | _No published cycles_                               | No published cycle in seed                                              | Publish a cycle                                                 |
| `/performance/competency` tabs         | _No competency gaps / frameworks / mappings_        | No frameworks/mappings in seed                                          | Create framework/competency/mapping, compute gaps               |
| `/performance/development`             | _No development plans yet_                          | None in seed                                                            | Create a plan                                                   |
| `/performance/career` paths            | _No career paths yet_                               | None in seed                                                            | Create a career path                                            |
| `/reports/[key]`                       | _No rows match these filters_                       | Empty result for filters                                                | Clear filters or adjust dates/status                            |
| `/exports`                             | _No export jobs yet_                                | No export jobs in seed                                                  | Request an export (WF-10)                                       |
| `/admin/audit`                         | _No audit events match these filters_               | Audit events are created by mutations; fresh seed has none              | Perform a mutation or clear filters                             |

:::

## Frequently asked questions {#hr-head-faq}

**Why does the dashboard not show user totals or charts?**  
The statistics dashboard requires `hris.identity.user.read`, which HR Head does not hold. The personal fallback shows your account, role, status and security summary instead. Use a Tenant/Platform Admin for user statistics.

**Why is Hiring missing from the sidebar?**  
HR Head has no hiring read/manage tokens; the Hiring group is filtered out. Only `hris.hiring.convert` is held, and the conversion endpoint remains API-only for this role.

**Why can I see a leave request but not the Request leave button?**  
Reading leave uses `hris.leave.read`; creating a request requires `hris.leave.request`. HR Head has read/approve/override/policy/balance permissions but not request-creation permission. `/me/leave/new` redirects to `/403`.

**Why did a leave cancel ask for a reason?**  
Cancelling an Approved or Completed request requires a reason and uses `hris.leave.override`. Pending requests can be cancelled without a mandatory reason. The dialog states the requirement.

**Why can't I archive this site/shift/master value?**  
It is in use. `SITE_IN_USE`, `SHIFT_IN_USE` and `MASTER_IN_USE` protect historical references. Reassign or remove dependencies first, or leave the record archived/inactive per policy.

**Why is a report missing from `/reports`?**  
Only reports whose view permission you hold are listed. Payroll and hiring reports require payroll run/hiring read tokens that HR Head lacks. Opening their URLs directly redirects to `/403`.

**Why is Export disabled on a report?**  
The report has no valid result, `hris.report.export` is absent, or the report is sensitive and `hris.export` is absent. HR Head holds both export tokens but the dialog can still be disabled for invalid filters (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).

**Why can I not share a saved view?**  
Sharing requires `hris.report.catalog.manage`, which is not in `HRIS-ROLE-003` or `LEAVE_HR_HEAD`. You can create private views, apply shared views from others and edit/delete your own views.

**Why is the approval detail page showing "No pending task is assigned to you"?**  
You can read the workflow history but the current step belongs to another approver, or you already decided it. Only the assignee with the matching approval permission sees the decision form.

**Why can't I see performance data?**  
The seeded database has no cycles, goals or reviews. Create and publish a cycle, set goals, submit assessments and aggregate; the screens will populate. The role has all performance permissions needed for this.

**Why is `/me/profile` read-only or missing fields?**  
Self-service fields are controlled by the tenant configuration `EMPLOYMENT.self_service_fields`. If no fields are configured, the form shows _No self-service fields are editable for your account right now._ The role has `hris.self.update`, but configuration decides which fields appear.

**Why does the capture harness fail with "redirected to /403"?**  
The harness intentionally refuses shots that land on `/403` or `/login`. Pick a route from [reachable pages](#hr-head-reachable-pages); `/403` itself is documented textually and cannot be captured with the harness.

**Why is the database baseline check failing after capture?**  
The harness deletes the auth session rows it created and compares every public table. If any row changed, another write occurred during capture or the app is connected to a different database. Stop mutating jobs, confirm `DATABASE_URL` matches the seeded dev DB and rerun capture without changing seed data between runs.

**How do I report a defect?**  
Record the route, the signed-in account (`hr.head@example.com`), the base version (`W9.0`), the error code or query-string `?error=`, the screenshot/step and the time. Include the audit event or request ID when available from `/admin/audit`.

**Why does the role badge say HRD / HR Admin instead of HR Head?**  
The demo account holds two roles: the system role `HRIS-ROLE-003` (seeded name `HRD / HR Admin`) and the tenant role `LEAVE_HR_HEAD` (`Leave HR Head`). The shell and dashboard show the first active role label, which is `HRD / HR Admin`; the user name and avatar show `HR Head` / `HH`. The effective permission set is the 55-token union and matches HR Admin.
**Can the seeded HR Head decide attendance corrections?**  
Yes. `hr.head@example.com` holds `HRIS-ROLE-003`, which includes `hris.attendance.correction.approve` and `hris.attendance.correction.admin`, plus `LEAVE_HR_HEAD` (`hris.leave.approve`). Live checks return HTTP 200 for `/attendance/corrections` and `/corrections/bulk`; pending rows show **Review** to `/corrections/[correctionId]/decision`. Only a separately provisioned user whose sole role is `LEAVE_HR_HEAD` (1 token) would be unable to decide corrections; the seeded HR Head can decide them.
**How do leave requests reach the HR Head approval tier?**  
The seeded default `LEAVE.approval_tiers` is `["MANAGER", "HRD"]`, so the seeded definition has `manager` and `hrd` steps. Add `"HR_HEAD"` through `POST /api/v1/config` (requires `hris.config.manage`, held by Tenant Admin/Platform Admin, not HR Head); the next leave submission synchronises the active `LEAVE_REQUEST` definition with a `hr_head` step resolving role code `LEAVE_HR_HEAD`. The HR Head already resolves the `hrd` step too because it holds `HRIS-ROLE-003`; self-approval is blocked (`SELF_APPROVAL_FORBIDDEN`).
**Why can't I create a delegation as HR Head?**  
`hris.workflow.delegate` is not in the 55-token set, so `POST/DELETE /api/v1/delegations*` returns `/403`. HR Head can still act as the **delegate**: an approver with the delegate permission can create an active delegation to the HR Head user; delegated tasks appear in `/approvals`, are visible on `/approvals/[id]`, and decisions record `delegatedFromUserId`. Ambiguous multiple delegated pending leave tasks return `CONFLICT_STATE` (`taskId: "ambiguous"`).
**Why can't I approve payroll runs or cancel non-leave workflows?**  
HR Head lacks `hris.payroll.run.approve`, `hris.workflow.cancel` and `hris.workflow.force_close`. Payroll-run approval tasks are not rendered in `/approvals`; non-leave workflows cannot be cancelled unless the HR Head is the requester. Leave requests and leave workflows can still be cancelled with `hris.leave.override` (or as requester) with a reason.

## Troubleshooting checklist {#hr-head-troubleshooting-checklist}

- **A button is missing** — confirm the permission in [the permission matrix](#hr-head-permission-matrix); missing permissions hide actions, they are not errors.
- **A page redirects to `/403`** — confirm the route is in [reachable pages](#hr-head-reachable-pages); if yes, confirm the record belongs to `COMPANY` scope.
- **A form error persists** — inspect the field-level message and the validation rules table; clear invalid dates/JSON before resubmitting.
- **A list is empty** — check filters first, then the [empty states table](#hr-head-troubleshooting-empty-states); seeded demo data intentionally lacks some modules.
- **A workflow decision fails** — refresh the approval/task; confirm you are the assignee, the workflow is `IN_REVIEW`, and you supplied a comment for Reject/Return.
- **An export is stuck** — check `/exports` status; queued/running jobs need the background worker; failed jobs show the translated error and can be retried with a new request.
- **A capture changes the DB** — run the harness from the same `DATABASE_URL` as the app, let the `finally` cleanup delete sessions, and inspect the before/after digest printed in the log.
