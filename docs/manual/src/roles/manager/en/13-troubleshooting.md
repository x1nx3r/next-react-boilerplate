# Troubleshooting, errors and FAQ {#manager-troubleshooting}

Manager surfaces map permission denials and scope violations to `/403` or a form alert, and validation failures to inline field errors. Shared messages are documented in [Common errors](#common-errors); this chapter lists the messages a Manager can actually meet, the seeded empty states behind them, and frequent questions.

## Role-specific error codes {#manager-error-codes}

::: table {#tbl-manager-errors caption="Error codes shown or returned on Manager surfaces"}

| Code                         | Message shown to the user                                            | Where it appears and what to do                                                                      |
| ---------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `FORBIDDEN` / `forbidden`    | You do not have permission to do that.                               | A server action is called without its token; page-level denials redirect to `/403`                   |
| `FORBIDDEN_SCOPE`            | Your role or data scope does not cover this action.                  | Other employee in `/people/[id]`, non-own payslip, other assignee's task; only open in-scope records |
| `TENANT_SCOPE_VIOLATION`     | This record belongs to another tenant.                               | Record id from another tenant; use records from the STC tenant only                                  |
| `NOT_FOUND`                  | The requested record was not found.                                  | Unknown workflow, correction, payslip or report key renders the 404 page                             |
| `COMMENT_REQUIRED`           | A comment is required for this action.                               | Reject or return without a comment; add a comment before submitting                                  |
| `SELF_APPROVAL_FORBIDDEN`    | You cannot approve your own request.                                 | Deciding own leave, correction or plan; ask another authorised approver                              |
| `CONFLICT_STATE`             | This change conflicts with the current state. Refresh and try again. | Request already decided, workflow task no longer pending, or state changed                           |
| `VALIDATION_FAILED`          | Some fields are invalid. Check the highlighted inputs.               | Invalid form values, future correction date, unknown report filter value                             |
| `CORRECTION_WINDOW_EXPIRED`  | This date is outside the correction window.                          | Correction date older than the configured 7 days; choose a date within 7 days                        |
| `CORRECTION_ALREADY_EXISTS`  | A pending correction already exists for this date and type.          | A pending request exists for the same work date and correction type                                  |
| `NO_OPEN_CHECK_IN`           | There is no open check-in to check out from.                         | Check-out attempted before check-in; check in first                                                  |
| `OUTSIDE_GEOFENCE`           | The punch is outside the site geofence.                              | Punch outside the 150 m radius; use the correct site location or WFH if eligible                     |
| `GEOFENCE_NOT_CONFIGURED`    | The work site has no geofence configured.                            | Site missing coordinates; contact Attendance Admin                                                   |
| `CAMERA_PERMISSION_REQUIRED` | A photo is required for this punch.                                  | Attach an attendance photo before check-in or check-out                                              |
| `WFH_NOT_ELIGIBLE`           | Work from home is not available for this employee.                   | WFH disabled by policy or employment; choose At office (WFO)                                         |
| `WFH_QUOTA_EXCEEDED`         | The monthly work-from-home quota has been used.                      | Monthly WFH quota (seed: 4 days) exhausted; use WFO                                                  |
| `RANGE_TOO_LARGE`            | The requested date range is too large.                               | Report date range exceeds the report limit; narrow the range                                         |
| `FILTER_NOT_ALLOWED`         | One or more report filters are not allowed.                          | Filter key not supported by that report; remove it or use the report's fields                        |
| `REPORT_VIEW_CONFLICT`       | A saved view with this name already exists.                          | Duplicate saved-view name; choose another name                                                       |
| `WEIGHT_CONFIG_INVALID`      | Weights must add up to 100 for the selected configuration.           | Goal weights do not total 100; adjust weights                                                        |
| `ASSESSMENT_WINDOW_CLOSED`   | The assessment window is closed for this cycle.                      | Manager assessment when cycle is not `IN_PROGRESS`                                                   |
| `SCORE_OUT_OF_RANGE`         | Every score must be a whole number within the rating scale.          | Assessment score is outside the cycle rating scale                                                   |
| `IDEMPOTENCY_CONFLICT`       | This request was retried with different data. Reload and try again.  | Duplicate client request id with different payload; reload the screen                                |

:::

## Validation messages {#manager-validation-messages}

::: table {#tbl-manager-validation caption="Client-side validation messages on Manager forms"}

| Context                      | Message                                                         | Key                                         |
| ---------------------------- | --------------------------------------------------------------- | ------------------------------------------- |
| Required field               | This field is required.                                         | `validation.required`                       |
| Profile email                | Enter a valid email address.                                    | `validation.email`                          |
| Profile name                 | Name must be between 2 and 120 characters.                      | `validation.nameLength`                     |
| Password length              | Password must be between 8 and 128 characters.                  | `validation.passwordLength`                 |
| Password confirmation        | Passwords do not match.                                         | `validation.passwordMismatch`               |
| Max length fields            | This value is too long.                                         | `validation.maxLength`                      |
| Date-only fields             | Enter a valid date.                                             | `attendance.field.invalidDate`              |
| Leave date range             | The end date must be on or after the start date.                | `validation.dateRange`                      |
| Development plan target date | At least one development item needs a target date.              | `performance.validation.targetDateRequired` |
| Goal weights                 | Weights must add up to 100.                                     | `validation.weightsSum`                     |
| At least one goal or item    | Add at least one item.                                          | `validation.atLeastOne`                     |
| Assessment score             | Enter a value within the rating scale.                          | `validation.scoreRange`                     |
| Attendance coordinates       | Enter a valid latitude (-90 to 90) and longitude (-180 to 180). | `me.attendance.coordinatesError`            |
| Leave hours                  | Enter valid hours between 0 and 24.                             | `attendance.field.invalidHours`             |

:::

## Empty states in the seeded baseline {#manager-empty-states}

The seed creates no attendance events, leave requests, corrections, exceptions, performance cycles, goals, reviews, development plans, competency gaps, payslips, notifications, approval tasks or saved views. The following empty states are therefore expected; they are not errors.

::: table {#tbl-manager-empty-states caption="Empty states and seeded values on Manager screens"}

| Screen                 | Empty text and helper                                                                            | Seeded data shown instead                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Employee directory     | No employees found / Employees matching your filters will appear here.                           | One direct report row `STC-00008`                             |
| Attendance days        | No attendance days found.                                                                        | Filters only                                                  |
| Attendance exceptions  | No attendance exceptions found / Missing punch exceptions appear here when the job detects them. | Filters only                                                  |
| Attendance corrections | No correction requests found.                                                                    | Submission form                                               |
| My attendance history  | No attendance records yet / Your daily attendance appears here after your first punch.           | Today card and three leave-balance cards                      |
| My leave requests      | No leave requests yet / Submit a leave request to see it here.                                   | Three leave-balance cards                                     |
| My payslips            | No payslips yet / Your payslips will appear here after payroll is finalized.                     | Header only                                                   |
| Payslips               | No payslips yet / Payslips are generated when a payroll run is finalized.                        | Header only                                                   |
| Approvals              | No approvals to review / Tasks assigned to you appear here when a request needs your decision.   | Pending/Completed filter                                      |
| Notifications          | No notifications / You're all caught up. New alerts will appear here.                            | All/Unread only and disabled Mark all read                    |
| My performance         | No published cycles / Your performance cycle will appear here once HRD publishes it.             | Back to dashboard button                                      |
| Team reviews           | No published cycles / Your performance cycle will appear here once HRD publishes it.             | Header only                                                   |
| Competency gaps        | No competency gaps yet / Compute gaps after mapping competencies to positions.                   | Gap results tab and Compute gaps                              |
| Development plans      | No development plans yet / Create a development plan to track growth actions.                    | New plan                                                      |
| Career paths           | No career paths yet / Create a career path to show growth options.                               | Readiness card for `STC-00007`                                |
| Reports without rows   | No rows match these filters / Adjust the filters or clear them to see the scoped data again.     | `attendance.recap`, `leave.recap` and two performance reports |
| Saved views            | No saved views yet / Save the current filters to reuse them later.                               | Save view button                                              |
| Person timeline        | No timeline entries / Employment events will appear here after they are created.                 | Profile cards                                                 |

:::

## 403 and redirect cases {#manager-403-cases}

::: table {#tbl-manager-403 caption="Requests that redirect to /403 or render 404 for Manager"}

| Request                                                                                                                                 | Result   | Reason                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| `/exports`                                                                                                                              | `/403`   | Page requires `hris.report.view` AND (`hris.report.export` OR `hris.audit.read`)        |
| `/me/leave/new`                                                                                                                         | `/403`   | Requires `hris.leave.request`                                                           |
| `/people/<other-employee-id>` or `/people/<own-employee-id>`                                                                            | `/403`   | `FORBIDDEN_SCOPE`; only active PRIMARY direct reports are in scope                      |
| `/people/<direct-report>?tab=documents`                                                                                                 | `/403`   | Requires `hris.document.read`                                                           |
| `/people/<direct-report>?tab=onboarding`                                                                                                | `/403`   | Requires `hris.onboarding.read`                                                         |
| `/performance/my?tab=self` or `?tab=peers`                                                                                              | `/403`   | Requires self or peer assessment token, not granted                                     |
| `/performance/competency?tab=frameworks` or `?tab=mappings`                                                                             | `/403`   | Requires framework or mapping manage token, not granted                                 |
| `/reports/<out-of-scope-key>`                                                                                                           | `/403`   | Definition permission not held (payroll, hiring, identity, audit)                       |
| `/payroll/payslips/<non-own-id>` or `/payslips/<non-own-id>`                                                                            | `/403`   | Payslips allow own employee or company-wide scope; Manager has neither for team members |
| `/approvals/<other-user-task>` or deciding another task                                                                                 | `/403`   | Workflow task assignee ownership check                                                  |
| `/corrections/<other-tenant-id>/decision`                                                                                               | `/403`   | Tenant or scope violation                                                               |
| Unknown `/people/<id>`, `/approvals/<id>`, `/corrections/<id>/decision`, `/payroll/payslips/<id>`, `/payslips/<id>` or `/reports/<key>` | 404 page | Record or report key does not exist                                                     |

:::

## Frequently asked questions {#manager-faq}

**Why does the directory show only one employee?** The scope is `DIRECT_REPORTS`, which resolves active PRIMARY reporting assignments. The seed creates one: `STC-00008` Software Engineer reports to `STC-00007` Engineering Manager. Department and company expansion would require a different scope, which this role does not hold.
**Why is my own name missing from the directory?** The `DIRECT_REPORTS` scope does not include the signed-in employee. Use **Me → My profile**; `/people/<own-id>` redirects to `/403`.
**Why are phone, NIK, bank and education masked on my direct report's profile?** Manager visibility is limited to name fields in the identity group, administrative fields, and assessment fields where performance tokens allow; contact, family, statutory and bank groups require HR or self context. The masked alert lists every hidden field and values render as `••••`.
**Why can I not request leave?** Manager holds `hris.leave.read` but not `hris.leave.request`. The **Request leave** button is absent and `/me/leave/new` redirects to `/403`.
**Why can I submit an attendance correction but not see it in the team correction list?** The correction form submits for the signed-in manager's own employee record. `/me/attendance/corrections` lists own corrections; `/attendance/corrections` lists direct-report corrections in scope.
**Why is the Export button disabled and `/exports` forbidden?** Export requires `hris.report.export`; sensitive reports also require `hris.export`; the Exports page also accepts `hris.audit.read`. Manager holds none of these tokens.
**Why can I not see team payslips?** Payslip queries allow the actor's own employee or a company-wide (`COMPANY`, `TENANT`, `GROUP`) scope. Manager's `DIRECT_REPORTS` scope grants own payslips only, and salary/statutory unmasking tokens are absent. A direct-report payslip id returns `FORBIDDEN_SCOPE`.
**Why do Documents and Onboarding tabs redirect to 403?** The profile page renders the tab strip, but tab URLs require `hris.document.read` or `hris.onboarding.read`. Only **Profile** and **Timeline** are readable for this role.
**Why are performance and reports mostly empty?** The seed creates no cycles, goals, reviews, gaps, plans, leave requests or attendance days. The screens render their real empty states; once HRD publishes a cycle or employees submit requests, the same screens fill with direct-report data.
**Why does the dashboard show profile cards instead of user statistics?** The user-statistics dashboard requires `hris.identity.user.read`; without it the page intentionally renders a personal summary with settings shortcuts.
**Why does the Career page say "Descriptive only"?** Readiness is a descriptive calculation from performance rating, tenure and open plans; it never writes a promotion. Missing performance rating and competency gaps show **Insufficient data**.
**How do I change the interface language?** Use **Settings → Appearance → Language** (`English` or `Bahasa Indonesia`) or the top-bar language switcher; the choice is stored in the `locale` cookie and updates navigation and messages immediately.
