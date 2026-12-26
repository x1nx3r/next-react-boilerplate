# Troubleshooting, FAQ and error reference {#employee-troubleshooting}

Use this chapter when a screen shows an error alert, a field validation
message or an unexpected redirect. The shared
[Common errors](#common-errors) chapter covers general HTTP and form behaviour;
this chapter lists every error code and message the Employee role can meet,
with the remediation for each.

## Attendance punch errors {#employee-error-attendance-punch}

Punch errors are returned by `POST /api/v1/attendance/check-in` and
`/check-out` and displayed in the form alert via `attendance.errors.<CODE>`.

::: table {#employee-punch-error-table caption="Attendance punch error codes and remediation"}

| Code                         | Message shown                                                       | Cause                                                                             | Remediation                                                                                         |
| ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `UNAUTHORIZED`               | Sign in to continue.                                                | No session or expired session                                                     | Sign in again at `/login`                                                                           |
| `EMPLOYMENT_INACTIVE`        | The employee is not active.                                         | Employee or employment status not `ACTIVE`, `PROBATION` or `NOTICE_PERIOD`        | Ask HR to check your employment status                                                              |
| `GEOFENCE_NOT_CONFIGURED`    | The work site has no geofence configured.                           | WFO site lacks latitude/longitude                                                 | Ask Attendance Admin to configure the site geofence; use WFH only if eligible                       |
| `OUTSIDE_GEOFENCE`           | The punch is outside the site geofence.                             | Distance exceeds `radiusM + accuracyM`                                            | Move closer to the site, improve GPS accuracy, or use manual coordinates only if physically on site |
| `CAMERA_PERMISSION_REQUIRED` | A photo is required for this punch.                                 | `photo_required` is true and no photo was sent                                    | Attach a JPEG/PNG photo before punching                                                             |
| `VALIDATION_FAILED`          | Check the entered values and try again.                             | Missing/invalid coordinates, wrong photo type, photo too large, invalid form data | Attach JPEG/PNG ≤ 10 MB, enter valid coordinates, retry                                             |
| `WFH_NOT_ELIGIBLE`           | Work from home is not available for this employee.                  | `ATTENDANCE.wfh_enabled` is not `true`                                            | Use WFO; ask HR/Attendance Admin about WFH policy                                                   |
| `WFH_QUOTA_EXCEEDED`         | The monthly work-from-home quota has been used.                     | Distinct WFH days this month reached `wfh_monthly_quota_days` (4)                 | Use WFO for the rest of the month or ask Attendance Admin                                           |
| `NO_OPEN_CHECK_IN`           | There is no open check-in to check out from.                        | Check-out attempted without a check-in on the work date                           | Check in first; if the check-in is missing use an attendance correction                             |
| `CONFLICT_STATE`             | The record is not in a state that allows this action.               | Duplicate punch for the same type and instant                                     | Wait and retry; do not double-tap (same `Idempotency-Key` replays safely)                           |
| `IDEMPOTENCY_CONFLICT`       | This request was retried with different data. Reload and try again. | Same key reused with changed payload                                              | Reload the page and submit again                                                                    |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | The attachment document type is not configured.                     | `ATTENDANCE_PHOTO` document type missing/inactive                                 | Ask HR/Platform Admin to restore the document type                                                  |
| `NOT_FOUND`                  | The record was not found.                                           | No employee record linked or site not found                                       | Ask HR to link your employee record / check site configuration                                      |
| `FORBIDDEN_SCOPE`            | Your role or scope does not cover this record.                      | Actorpunching outside own scope                                                   | Use your own account                                                                                |

:::

Client-side checks before the request: missing photo shows **Take or choose a
photo before punching.**; invalid manual coordinates show **Enter a valid
latitude (-90 to 90) and longitude (-180 to 180).**; a denied geolocation
prompt shows **Could not get your location. Allow location access and try
again.** Clearing the location prompt or typing both coordinates resolves it.

## Attendance correction errors {#employee-error-correction}

::: table {#employee-correction-error-table caption="Attendance correction errors and remediation"}

| Code                        | Message                                                             | Cause                                                           | Remediation                                                       |
| --------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| `CORRECTION_WINDOW_EXPIRED` | This date is outside the correction window.                         | Work date older than `ATTENDANCE.correction_window_days` (7)    | Ask an Attendance Admin to correct older dates                    |
| `CORRECTION_ALREADY_EXISTS` | A pending correction already exists for this date and type.         | Pending correction for same work date + type                    | Wait for the existing request to be decided or modify the request |
| `VALIDATION_FAILED`         | Check the entered values and try again.                             | Future work date, bad date, empty reason, invalid proposed time | Choose a past date within 7 days, fill reason, provide a time     |
| `NOT_FOUND`                 | The record was not found.                                           | No employee record linked                                       | Ask HR to link your employee record                               |
| `FORBIDDEN_SCOPE`           | Your role or scope does not cover this record.                      | Requesting another employee's correction                        | Use your own account                                              |
| `IDEMPOTENCY_CONFLICT`      | This request was retried with different data. Reload and try again. | Same request id with a different payload                        | Reload and resubmit                                               |
| `errors.forbidden`          | You do not have permission to do that.                              | Permission check failed                                         | Verify you are signed in as `employee@example.com`                |
| `errors.unexpected`         | Something went wrong. Try again.                                    | Unknown server failure                                          | Retry; report with base version and time                          |

:::

## Leave request errors {#employee-error-leave}

::: table {#employee-leave-error-table caption="Leave request and attachment errors and remediation"}

| Code                         | Message                                                             | Cause                                                                                                                                | Remediation                                                            |
| ---------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `NO_WORKING_DAYS`            | The selected range contains no working days.                        | Range only covers weekends/holidays                                                                                                  | Extend the range to include Monday–Friday working days                 |
| `INSUFFICIENT_LEAVE_BALANCE` | Available leave balance is insufficient.                            | Requested days exceed available Annual Leave balance                                                                                 | Choose shorter dates or another leave type (SICK/UNPAID have no quota) |
| `LEAVE_OVERLAP`              | An existing leave request overlaps these dates.                     | Overlaps a `SUBMITTED`, `IN_REVIEW`, `RETURNED`, `APPROVED` or `COMPLETED` request                                                   | Cancel or adjust the existing request first                            |
| `ATTACHMENT_REQUIRED`        | An attachment is required for this leave request.                   | SICK request longer than 2 days without attachment                                                                                   | Attach a PDF/image/DOCX/XLSX/TXT file (≤ 10 MB)                        |
| `LEAVE_TYPE_INACTIVE`        | The leave type is inactive.                                         | Leave type deactivated                                                                                                               | Pick an active type; ask HR if it should be active                     |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | The leave type is not eligible for the employment type.             | Type restricted by `eligibleEmploymentTypes` (seed FULL_TIME/CONTRACT)                                                               | Ask HR about eligibility for your employment type                      |
| `BACKDATING_NOT_ALLOWED`     | Backdated leave requests are not allowed.                           | Start date before today with `LEAVE.allow_backdated = false`                                                                         | Pick a start date today or later                                       |
| `REASON_REQUIRED`            | A reason is required.                                               | Cancelling an `APPROVED`/`COMPLETED` request without a reason                                                                        | Enter a reason in the cancel dialog                                    |
| `OVERRIDE_FORBIDDEN`         | Leave override permission and a reason are required.                | Trying to submit/cancel for another employee                                                                                         | Use only your own request                                              |
| `FORBIDDEN_SCOPE`            | Your role or scope does not cover this record.                      | Another employee's leave request                                                                                                     | Use your own account                                                   |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | The attachment document type is not configured.                     | `OTHER` document type missing                                                                                                        | Ask HR/Platform Admin to restore it                                    |
| `VALIDATION_FAILED`          | Some fields are invalid. Check the highlighted inputs.              | Missing dates/reason, end before start, > 366 days, half-day on multi-day, hours on DAY type, empty/oversized/unsupported attachment | Fix highlighted fields; see field validation table                     |
| `IDEMPOTENCY_CONFLICT`       | This request was retried with different data. Reload and try again. | Same request key reused with changed payload                                                                                         | Reload and submit again                                                |

:::

Field-level translations used by the form: `validation.required` ("This field
is required."), `validation.maxLength` ("This value is too long."),
`validation.dateRange` ("The end date must be on or after the start date."),
`validation.date` ("Enter a valid date."),
`attendance.field.invalidHours` ("Enter valid hours between 0 and 24.").

## Profile and settings errors {#employee-error-profile-settings}

::: table {#employee-profile-settings-error-table caption="My profile, account settings and 2FA errors"}

| Code / message                                  | Where                             | Cause                                                                       | Remediation                                                                      |
| ----------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `FIELD_RESTRICTED`                              | `/me/profile` save                | Field outside `EMPLOYMENT.self_service_fields`                              | Only edit phone, address, emergency contact, education; ask HR for other changes |
| `VALIDATION_FAILED` / `errors.validationFailed` | `/me/profile`                     | Invalid field value                                                         | Correct highlighted field                                                        |
| `CONFLICT_STATE`                                | `/me/profile`                     | Employment-controlled field attempted                                       | Use the allowed self-service fields                                              |
| `errors.emailInUse`                             | `/settings/profile`               | Email already held by another account                                       | Use a different email                                                            |
| `errors.unauthorized`                           | `/settings/profile`               | Session expired                                                             | Sign in again                                                                    |
| `validation.nameLength`                         | `/settings/profile` name          | Name outside 2–120 characters                                               | Shorten/extend name                                                              |
| `validation.email`                              | `/settings/profile` email         | Invalid email format                                                        | Enter a valid address                                                            |
| `Your password is incorrect.`                   | `/settings/password`, 2FA dialogs | Wrong current password                                                      | Retype the current password                                                      |
| `validation.passwordLength`                     | `/settings/password`              | New password outside 8–128 characters                                       | Use 8–128 characters                                                             |
| `validation.passwordMismatch`                   | `/settings/password`              | Confirmation does not match                                                 | Retype matching passwords                                                        |
| `That code is invalid.` / server code error     | 2FA verify                        | Wrong or expired TOTP code                                                  | Enter the current 6-digit code or a backup code                                  |
| `errors.twoFactorNotEnabled`                    | 2FA disable                       | 2FA already disabled                                                        | Refresh `/settings/security`                                                     |
| `errors.forbidden`                              | notifications actions             | Attempting to modify another user's notification or read-only impersonation | Refresh and act on your own notifications                                        |

:::

## Performance errors {#employee-error-performance}

::: table {#employee-performance-error-table caption="Performance, development and career errors"}

| Code                       | Where                          | Cause                                                           | Remediation                                                 |
| -------------------------- | ------------------------------ | --------------------------------------------------------------- | ----------------------------------------------------------- |
| `ASSESSMENT_WINDOW_CLOSED` | Self/peer assessment submit    | Cycle status is not `IN_PROGRESS`                               | Wait for the assessment window to open                      |
| `SCORE_OUT_OF_RANGE`       | Assessment dialog              | Score outside `1..ratingScale` or not an integer                | Enter a whole number within the cycle rating scale          |
| `WEIGHT_CONFIG_INVALID`    | Assessment submit              | Goal weights do not total 100                                   | Ask HRD/manager to fix goal weights                         |
| `CONFLICT_STATE`           | Assessment submit              | Submitted scores cannot be overwritten; invalid plan status     | Reload; only identical resubmission replays                 |
| `FORBIDDEN_SCOPE`          | Peer review / development plan | Not assigned as peer reviewer; plan belongs to another employee | Only act on assigned peer reviews and own plans             |
| `VALIDATION_FAILED`        | Development plan               | Missing item target date, unknown competency, invalid cycle     | Fill each item's target date; pick a valid competency/cycle |
| `TENANT_SCOPE_VIOLATION`   | Development/competency         | Record belongs to another tenant                                | Use your own tenant records                                 |
| `NOT_FOUND`                | Career/cycle/plan              | Unknown id                                                      | Reload the page from the sidebar                            |
| Redirect to `/403`         | `/performance/my?cycleId=…`    | Unknown or unpublished cycle id                                 | Open `/performance/my` without the query parameter          |

:::

## Payslip, notification and session errors {#employee-error-payroll-auth}

::: table {#employee-payroll-auth-error-table caption="Payslip, notification and session errors"}

| Situation                  | Message / result                                              | Cause                                               | Remediation                                                                    |
| -------------------------- | ------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| Payslip list empty         | **No payslips yet**                                           | No finalized payroll run for your employee          | Wait for payroll finalization and the `payroll.payslip_available` notification |
| Unknown payslip id         | 404 **Page not found**                                        | Id does not exist                                   | Return to `/me/payslips`                                                       |
| Another employee's payslip | `/403` **Access denied**                                      | `FORBIDDEN_SCOPE` in `getPayslip`                   | Only your own payslips are visible                                             |
| Payslip masked             | **Payslip amounts are masked for your role.**                 | Role without personal payslip scope                 | For Employee own payslips are unmasked; contact HR if unexpected               |
| Notification already read  | **This notification is no longer unread.** (`CONFLICT_STATE`) | Another session or tab read it first                | Refresh the list                                                               |
| Notification not found     | `errors.notFound` toast                                       | Notification belongs to another user or was removed | Refresh; only your own messages are listed                                     |
| Session expired            | Redirect to `/login`                                          | Session expired or account disabled                 | Sign in again with `employee@example.com`                                      |
| Account pending/suspended  | Sign-in refused with account message                          | Account status not `ACTIVE`                         | Ask an administrator to activate the account                                   |
| Rate limited               | **Too many attempts. Try again later.**                       | Repeated failed attempts                            | Wait before retrying                                                           |

:::

## Field validation reference {#employee-validation-reference}

::: table {#employee-validation-table caption="Validation messages shown on Employee forms"}

| Key                             | English message                                  | Appears on                                                                                          |
| ------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `validation.required`           | This field is required.                          | Correction work date/reason/proposed time, leave type/dates/reason, password fields, 2FA code field |
| `validation.date`               | Enter a valid date.                              | Correction proposed time fallback, leave dates                                                      |
| `validation.dateRange`          | The end date must be on or after the start date. | Leave start/end dates                                                                               |
| `validation.maxLength`          | This value is too long.                          | Correction reason (2000), leave reason (1000), self profile fields                                  |
| `validation.email`              | Enter a valid email address.                     | Settings profile email                                                                              |
| `validation.nameLength`         | Name must be between 2 and 120 characters.       | Settings profile name                                                                               |
| `validation.passwordLength`     | Password must be between 8 and 128 characters.   | Settings password new password                                                                      |
| `validation.passwordMismatch`   | Passwords do not match.                          | Settings password confirm                                                                           |
| `validation.invalid`            | Choose a valid value.                            | Correction type, development items                                                                  |
| `attendance.field.invalidHours` | Enter valid hours between 0 and 24.              | Leave HOUR requests                                                                                 |

:::

## FAQ {#employee-faq}

**Why does the dashboard show my profile instead of charts?**
The Dashboard page checks `hris.identity.user.read`. Employee does not hold
that token, so it renders the personal fallback card with your identity, role,
status and security summary. This is intentional.

**Why is my attendance history or leave request list empty?**
The seed does not create attendance events, leave requests, payslips,
performance cycles or notifications. Lists start empty until you punch, submit
or receive records (or HRD/payroll produces them). Seeded leave balances are
Annual Leave 12, Sick Leave 0, Unpaid Leave 0.

**Why do I get 403 on `/people/[id]`, `/approvals` or `/reports`?**
Those routes require tokens your role does not hold (for example
`hris.employee.read`, `hris.leave.approve`, `hris.report.view`). The sidebar
hides them for the same reason. See [the 403 route list](#employee-403-reference).

**Where are my documents and employment timeline?**
There is no employee self-service documents/timeline screen. `/people/[id]`
tabs (timeline, documents, onboarding) require `hris.employee.read` (and
`hris.document.read` for documents), so the Employee sees `/403`. Your leave
attachments and attendance photos are stored as documents behind the scenes.

**Why does the SICK leave form ask for an attachment only for longer dates?**
`SICK` has `attachmentRequiredOverDays = 2`; an attachment is required only
when the computed working days exceed 2. A 1- or 2-day SICK request does not
require one.

**Why can't I select WFH?**
Either `ATTENDANCE.wfh_enabled` is `false` (the select option is disabled) or
the monthly quota (`wfh_monthly_quota_days`, seed 4 distinct days) is already
used. WFH errors are `WFH_NOT_ELIGIBLE` and `WFH_QUOTA_EXCEEDED`.

**Why does my check-in fail with "outside the site geofence"?**
WFO punches must be within the site radius plus device accuracy (seed site
`STC HQ`, radius 150 m). Improve GPS accuracy, move closer, or check the site
coordinates with Attendance Admin. Manual coordinates are still distance-checked
on the server.

**Why is a photo required for every punch?**
`ATTENDANCE.photo_required` is `true` in the seed. The punch card shows the
photo field and blocks submission without a JPEG/PNG image.

**Why is the time shown a different date than my phone?**
Attendance uses the site timezone, then company timezone, then tenant default
(seed `Asia/Jakarta`). Overnight shifts attribute early-morning punches to the
previous work date. The Today card shows the resolved timezone.

**Why can't I cancel an approved leave without a reason?**
Approved or completed leave has already affected balances and attendance days;
the cancel dialog therefore requires a reason (`REASON_REQUIRED`) and writes
audit `LEAVE_CANCELLED`.

**Why do I see masked fields like NIK, NPWP and bank details?**
Those fields are HR-owned and masked for the Employee role. You can edit only
the self-service whitelist (seed: phone, address, emergency contact,
education). Attempting other fields returns `FIELD_RESTRICTED`.

**Why is the payslip "Download document" button missing?**
The button requires `hris.document.read` in addition to an attached document;
Employee does not hold that token. Use **Printable view** and the browser's
print dialog instead.

**Why is my performance page empty?**
No performance cycles are seeded. HRD must publish a cycle; it then appears in
the cycle selector with Goals, Self assessment, Peer reviews and Result tabs.

**Why can't I see `/performance/team` or `/performance`?**
Those pages require manager/HRD tokens (`assessment.manager`, `goal.manage`,
`cycle.manage` or `calibrate`). The static coverage tool list them because they
mention `cycle.read`, but the runtime guard renders `/403`.

**Why does my next sign-in ask for a code?**
You enabled two-factor authentication at `/settings/security`. Enter the
6-digit TOTP code or one of your 10 backup codes at `/two-factor`. Disable 2FA
from the same page if you need to reset it.

**Why did changing my email sign me out or stop email delivery?**
Changing the email in `/settings/profile` sets it unverified and sends a
verification email through the configured mail transport; use `/verify-email`
to confirm. If mail is not configured in your environment the verification mail
may not arrive.

**Why does the language or theme reset on another device/browser?**
Theme, colour theme and language are stored in browser cookies/local storage,
so they follow the browser profile, not the server account.

**Why is there no "Delete account" button?**
The Employee security page exposes only two-factor controls. Account deletion
is not part of the Employee role surface in this build.

## Empty-state reference {#employee-empty-states}

::: table {#employee-empty-state-table caption="Empty states visible to the Employee demo account"}

| Screen                        | Empty state                    | Helper / action                                                                    |
| ----------------------------- | ------------------------------ | ---------------------------------------------------------------------------------- |
| Attendance history            | No attendance records yet      | Your daily attendance appears here after your first punch.                         |
| Leave quota                   | No leave balances available.   | —                                                                                  |
| Leave requests                | No leave requests yet          | Submit a leave request to see it here. + Request leave                             |
| Correction requests           | No correction requests yet.    | —                                                                                  |
| My payslips / Payslips        | No payslips yet                | Your payslips will appear here after payroll is finalized.                         |
| Notifications                 | No notifications               | You're all caught up. New alerts will appear here. + Back to dashboard             |
| Notifications (unread filter) | No unread notifications        | You have read every notification. + Show all notifications                         |
| My performance                | No published cycles            | Your performance cycle will appear here once HRD publishes it. + Back to dashboard |
| Competency gaps               | No competency gaps yet         | Compute gaps after mapping competencies to positions.                              |
| Development plans             | No development plans yet       | Create a development plan to track growth actions. + New plan                      |
| Career paths                  | No career paths yet            | Create a career path to show growth options.                                       |
| Attendance days               | No attendance days found.      | —                                                                                  |
| Attendance exceptions         | No attendance exceptions found | Missing punch exceptions appear here when the job detects them.                    |
| No employee linked            | No employee record linked      | Contact HR to link your employee record.                                           |

:::

## 403 and out-of-scope reference {#employee-403-reference}

::: table {#employee-403-reference-table caption="403 / 404 outcomes for Employee requests"}

| Request                                                                              | Outcome  | Reason                                             |
| ------------------------------------------------------------------------------------ | -------- | -------------------------------------------------- |
| `/people`, `/people/new`, `/people/[id]` (any tab)                                   | `/403`   | `hris.employee.read` missing                       |
| `/organization`                                                                      | `/403`   | `hris.org.read` missing                            |
| `/approvals`, `/approvals/[id]`, `/corrections/**`                                   | `/403`   | Approval tokens missing                            |
| `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                             | `/403`   | Payroll admin tokens missing                       |
| `/hiring/**`                                                                         | `/403`   | Hiring tokens missing                              |
| `/reports`, `/reports/[key]`, `/exports`                                             | `/403`   | Reporting tokens missing                           |
| `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit` | `/403`   | Identity/audit tokens missing                      |
| `/performance`, `/performance/team`, `/performance/cycles/[id]`                      | `/403`   | Cycle manage/calibrate/manager/goal tokens missing |
| `/performance/my?cycleId=<unknown>`                                                  | `/403`   | Cycle not in published list                        |
| `/payroll/payslips/<other-id>`, `/payslips/<other-id>`                               | `/403`   | `FORBIDDEN_SCOPE` own-scope check                  |
| `/payroll/payslips/<unknown>`, `/payslips/<unknown>`                                 | 404 page | `NOT_FOUND`                                        |
| `/settings/unknown`                                                                  | 404 page | Route missing                                      |

:::

## Reporting a problem {#employee-escalation}

When an error cannot be resolved from this chapter, note: the page path, the
exact message or error code, the time (with timezone), the base version on the
cover (`W9.0`), and that you signed in as `employee@example.com`. Contact your
manager for approvals and scheduling, HR for master data and leave policy,
Attendance Admin for sites/geofences/schedules and correction windows, and
Payroll Officer for missing payslips. Never share your password, session cookie
or backup codes.
