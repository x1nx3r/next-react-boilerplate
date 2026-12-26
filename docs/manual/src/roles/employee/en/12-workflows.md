# Employee workflows {#employee-workflows}

Each workflow below is written against the seeded demo account
(`employee@example.com` / `password`) and the real guards, configurations and
error codes in the application. Steps that need data that is not seeded (a
payroll run, a published performance cycle) say so explicitly.

## Daily check-in at the office (WFO) {#employee-workflow-checkin-wfo}

1. Sign in with `employee@example.com` and open **Me → My attendance**
   (`/me/attendance`). The Today card shows your work date and timezone
   (`2026-12-26 · Asia/Jakarta` for the seed) and the badge **Not punched**.
2. Leave **Work mode** at **At office (WFO)**.
3. Upload an **Attendance photo** (JPEG or PNG). The photo is required because
   `ATTENDANCE.photo_required` is `true`; the input opens the camera on mobile.
4. Optionally enter **Latitude** and **Longitude**. Leave both blank to use the
   browser's device location; if the browser blocks location, enter both
   numbers manually.
5. Press **Check-in**. The button shows a spinner while the request is sent.
   The app posts multipart form data to `/api/v1/attendance/check-in` with an
   `Idempotency-Key` header.
6. The server verifies active employment, resolves the work site and timezone,
   checks the geofence (site radius `150 m` + reported accuracy), stores the
   photo as a `ATTENDANCE_PHOTO` document, writes the event and recomputes the
   attendance day. A success toast "Checked in." appears and the card refreshes
   to show the check-in time, status badge and disabled check-in button.
7. The event writes audit `ATTENDANCE_CHECKED_IN` (reason = `WFO`) and the
   photo writes `DOCUMENT_UPLOADED`.

::: callout {type="warning" title="Geofence failures"}
If the punch is outside the geofence, the form shows **The punch is outside the
site geofence.** (`OUTSIDE_GEOFENCE`), and the server response includes the
distance and allowed radius. If the site has no geofence coordinates the error
is **The work site has no geofence configured.** (`GEOFENCE_NOT_CONFIGURED`).
You cannot disable this check.
:::

::: figure {#fig-employee-workflow-checkin-en src="shot:employee/en/desktop/me-attendance" alt="My attendance screen ready for a WFO check-in with work mode At office, photo input, optional latitude and longitude inputs and the Check-in button" caption="Step 1-5: the WFO check-in form before submitting"}

:::

## Check-in from home (WFH) {#employee-workflow-checkin-wfh}

1. On `/me/attendance`, change **Work mode** to **Work from home (WFH)**. The
   option is disabled when `ATTENDANCE.wfh_enabled` is false; the seed enables
   it (`true`).
2. Attach the required photo (same rule as WFO). Latitude and longitude inputs
   disappear because WFH has no geofence.
3. Press **Check-in**. The server checks `wfh_enabled`, counts distinct WFH
   work dates in the current month for your employee record, and rejects the
   punch when the count is already at `ATTENDANCE.wfh_monthly_quota_days`
   (seed `4`).
4. On success the event stores `workMode = WFH`, `geofenceResult =
NOT_APPLICABLE`, no site id, writes audit `ATTENDANCE_CHECKED_IN` (reason
   `WFH`) and recomputes the day.

WFH errors: **Work from home is not available for this employee.**
(`WFH_NOT_ELIGIBLE`) and **The monthly work-from-home quota has been used.**
(`WFH_QUOTA_EXCEEDED`). The current work date is not counted against the
quota before the first WFH punch of that date.

## Check-out and missing punches {#employee-workflow-checkout-missing}

1. After checking in, the **Check-out** button becomes enabled. Upload a photo
   for the check-out punch as well (the photo rule applies to every punch).
2. Press **Check-out**. The server requires the latest punch of the work date
   to be a check-in; otherwise it returns **There is no open check-in to check
   out from.** (`NO_OPEN_CHECK_IN`). On success it shows "Checked out.", writes
   audit `ATTENDANCE_CHECKED_OUT`, and recomputes worked minutes and late
   minutes on the day.
3. If you forget one side, the daily missing-punch job (`attendance.missingPunch`
   via `/api/internal/jobs/run`) checks active schedules after shift end
   (`DAY` shift 08:00–17:00, work days Monday–Friday for the seed). When exactly
   one side is present it creates an **OPEN** attendance exception
   (`MISSING_IN` or `MISSING_OUT`), recomputes the day, writes audit
   `ATTENDANCE_EXCEPTION_CREATED`, and sends template
   `attendance.correction_required` to you and your primary manager
   (`manager@example.com`). Days with no punches are not flagged.
4. Fix the day with a correction request (next workflow). Approved corrections
   create a corrected event, recompute the day and write audit
   `ATTENDANCE_CORRECTED`.

::: callout {type="note" title="Overnight shifts"}
For a shift flagged `crossesMidnight` (seed `NIGHT`, 20:00–05:00), a punch at or
before the shift end minute is attributed to the previous work date. The Today
card and history always show the attributed work date in the site timezone.
:::

## Submit an attendance correction {#employee-workflow-correction}

1. From `/me/attendance` press **Correction requests** (or open
   `/me/attendance/corrections` directly).
2. Complete the form:
   - **Work date** — must not be in the future and must be within
     `ATTENDANCE.correction_window_days` (seed `7`);
   - **Correction type** — `MISSING_IN`, `MISSING_OUT` or `WRONG_TIME`;
   - **Proposed punch time** — the corrected instant;
   - **Reason** — required, up to 2000 characters.
3. Press **Submit correction**. The action `createCorrectionAction` sends a
   client request id, starts the `ATTENDANCE_CORRECTION` workflow, links an
   open missing-punch exception for the same date/type (moving it to `PENDING`)
   and writes audit `ATTENDANCE_CORRECTION_REQUESTED`.
4. The new request appears in **My correction requests** with status
   `PENDING`; a success toast "Correction request submitted." appears. Track
   status (`PENDING`, `APPROVED`, `REJECTED`, `RETURNED`, `CANCELLED`) in the
   list.
5. An approver with `hris.attendance.correction.approve` decides in
   `/approvals`; self-approval is forbidden. Approval applies the corrected
   event and recomputes the day.

Errors: outside the window → **This date is outside the correction window.**
(`CORRECTION_WINDOW_EXPIRED`); duplicate pending → **A pending correction
already exists for this date and type.** (`CORRECTION_ALREADY_EXISTS`); future
date → field error (`VALIDATION_FAILED`, `workDate` = `must_not_be_in_future`).

::: figure {#fig-employee-workflow-correction-en src="shot:employee/en/desktop/me-attendance-corrections" alt="Attendance corrections page with the correction request form above the empty My correction requests list" caption="Submit a correction with work date, correction type, proposed time and reason"}

:::

## Request leave {#employee-workflow-leave}

1. Open **Me → My leave** (`/me/leave`) and review your leave balances. The
   seeded 2026 balances are Annual Leave 12 available, Sick Leave 0 and Unpaid
   Leave 0.
2. Press **Request leave** to open `/me/leave/new`.
3. Choose a **Leave type** (`ANNUAL`, `SICK`, `UNPAID`), **Start date** and
   **End date**. The **Quota impact** panel previews estimated working days
   (Monday–Friday minus configured holidays) and the remaining balance for
   quota-enforced types (`ANNUAL`). Tick **Half day** only for a single working
   day (`DAY` unit).
4. Enter a **Reason** (required, max 1000 characters). If an attachment is
   required (see [SICK longer than two days](#employee-workflow-sick-attachment))
   attach the evidence file before submitting.
5. Press **Submit request**. `submitLeaveAction` validates the leave type,
   employment eligibility, dates, working days, overlap, balance and
   attachment; reserves pending balance; writes audit `LEAVE_REQUESTED`;
   starts the `LEAVE_REQUEST` workflow with the seeded tiers **MANAGER** then
   **HRD**; and sends template `leave.submitted` to you and the first-step
   approvers.
6. On success a toast "Leave request submitted." appears and you are returned
   to `/me/leave`, where the request shows status `SUBMITTED` (then `IN_REVIEW`
   after the manager decides, then `APPROVED`/`REJECTED`/`RETURNED`).
7. When approved, the request consumes reserved balance into used, projects
   `LEAVE` attendance days, writes audit `LEAVE_APPROVED`, and notifies you
   with `leave.approved`. A rejection writes `LEAVE_REJECTED` and sends
   `leave.rejected`.

Validation and rule errors: `NO_WORKING_DAYS`, `INSUFFICIENT_LEAVE_BALANCE`,
`LEAVE_OVERLAP`, `LEAVE_TYPE_INACTIVE`, `LEAVE_TYPE_NOT_ELIGIBLE`,
`BACKDATING_NOT_ALLOWED` (only when `LEAVE.allow_backdated` is `false`; the
seed allows backdating), `ATTACHMENT_REQUIRED` and
`VALIDATION_FAILED` (date range, half-day on a multi-day range, hours on a DAY
type).

## SICK leave longer than two days (attachment) {#employee-workflow-sick-attachment}

The seeded `SICK` leave type has `requiresAttachment = true` and
`expiryPolicy = { "attachmentRequiredOverDays": 2 }`. The policy overrides the
flag: an attachment is required only when the computed leave days are **greater
than 2**.

1. On `/me/leave/new` choose **Sick Leave (SICK)**.
2. Pick dates that compute to **3 or more working days**. The attachment hint
   under the file input changes to **This request requires an attachment for
   the selected dates.**
3. In **Attachment**, choose a supporting file. Accepted types: `.pdf`, PNG,
   JPEG, `.docx`, `.xlsx`, `.txt`. Maximum size is `DOCUMENTS.max_upload_mb`
   (seed 10 MB) and the file must not be empty.
4. Press **Submit request**. The form first uploads the file to
   `POST /api/v1/leave/attachments` with an `Idempotency-Key`; the response
   returns `documentId`, which is sent as `attachmentDocumentId` to
   `submitLeaveAction`. The upload stores a Document of type `OTHER` linked to
   your employee record and writes audit `DOCUMENT_UPLOADED`.
5. If the file is missing for a >2-day SICK request the server rejects with
   **An attachment is required for this leave request.**
   (`ATTACHMENT_REQUIRED`). Requests of 2 days or fewer do not require the
   attachment (the hint stays generic). Upload failures show
   `VALIDATION_FAILED` (empty file, file too large, unsupported MIME) or
   `DOCUMENT_TYPE_NOT_ALLOWED`.

::: figure {#fig-employee-workflow-leave-new-en src="shot:employee/en/desktop/me-leave-new" alt="Request leave form showing the leave type selector with Sick Leave available, date fields, attachment input and the quota impact preview" caption="Pick Sick Leave and dates longer than two working days to see the attachment requirement"}

:::

## Cancel a leave request {#employee-workflow-leave-cancel}

1. On `/me/leave`, locate a request whose status is not `CANCELLED` or
   `REJECTED`. Press **Cancel request**.
2. In the **Cancel this leave request?** dialog, enter a **Reason**. A reason is
   mandatory when the request is already `APPROVED` or `COMPLETED`; for
   `SUBMITTED`/`IN_REVIEW`/`RETURNED` it is optional.
3. Press **Cancel leave**. `cancelLeaveAction` confirms you are the requester
   with `hris.leave.request` (or hold `hris.leave.override`), cancels the
   workflow instance (or projects cancellation directly when no workflow
   exists), releases pending reservations or compensates an approved balance,
   writes audit `LEAVE_CANCELLED` and returns the updated request.
4. On success the toast "Leave request cancelled." appears and the row status
   becomes `CANCELLED`. Cancelling an already cancelled or rejected request is
   idempotent and returns the request unchanged. Without the reason on an
   approved request the dialog shows **A reason is required to cancel an
   approved leave request.** (`REASON_REQUIRED`); cancelling someone else's
   request returns `FORBIDDEN_SCOPE`.

## View and print a payslip {#employee-workflow-payslip}

1. Open **Me → My payslips** (`/me/payslips`) or **Payroll → Payslips**
   (`/payroll/payslips`). With no finalized payroll run the page shows **No
   payslips yet** with the helper "Your payslips will appear here after payroll
   is finalized."
2. When payslips exist, each row offers **View** (`/payroll/payslips/[id]`) and
   **Print** (`/payslips/[id]`). Your own amounts are unmasked because the
   `OWN` scope counts as personal payslip scope; the detail page records audit
   `PAYSLIP_ACCESSED`.
3. On the detail page review employee, period, payslip number, status, gross,
   net, deductions and timestamps. **Download document** is hidden because the
   role lacks `hris.document.read`.
4. Press **Printable view** or **Print**. The printable page renders a clean
   A4-style document; **Print** calls `window.print()` and print styles hide
   the action buttons and drop page margins.
5. Opening another employee's payslip id returns `/403` (`FORBIDDEN_SCOPE`);
   an unknown id returns the 404 page.

::: callout {type="note" title="Payslips are produced by payroll"}
The Employee manual documents reading and printing only. A Payroll Officer or
Finance Analyst finalizes a run to generate payslips and sends
`payroll.payslip_available`; until then the employee pages are empty.
:::

## Update your self-service profile {#employee-workflow-profile}

1. Open **Me → My profile** (`/me/profile`). Check the read-only summary
   (legal name, employee code `STC-00008`, status, organisation Engineering,
   position Software Engineer, employment type, start date) and the masked
   fields alert.
2. Under **Editable details**, change any whitelisted field: **phone**,
   **address** (line, city, province, postal code), **emergency contact**
   (name, phone) or **education** (school, level, year). **Photo** is read-only
   and states that HR manages photos.
3. Press **Save changes** (`updateSelfProfileAction`). Only changed fields are
   written; empty strings become null.
4. On success a toast "Profile updated." appears, the page refreshes and audit
   `EMPLOYEE_UPDATED` records the before/after diff (marked sensitive when a
   sensitive field changed).
5. Sending a field outside the whitelist (for example `nik`, `bankAccountNumber`
   or `legalName`) fails with `FIELD_RESTRICTED`. Validation failures highlight
   the field (for example invalid personal email format if that field were
   enabled).

## Account settings: profile, password, 2FA and appearance {#employee-workflow-settings}

### Account profile (`/settings/profile`) {#employee-workflow-settings-profile}

Edit **Name**, **Email**, **Phone** and **Job title**, then **Save profile**.
Changing the email sets it unverified and triggers a verification email; using
an email already held by another account fails with **That email is already in
use.** Name must be 2–120 characters and email must be valid.

### Password (`/settings/password`) {#employee-workflow-settings-password}

Enter **Current password**, **New password** (8–128 characters) and **Confirm
new password**, then **Update password**. Success toast "Password updated.";
all other sessions are revoked. A wrong current password shows **Your password
is incorrect.**

### Two-factor authentication (`/settings/security`) {#employee-workflow-settings-2fa}

1. Press **Enable 2FA**. Enter your password in **Confirm your password.** and
   continue.
2. Scan the QR code with an authenticator app (TOTP, 6 digits, 30-second
   period). Save the 10 backup codes shown (each is single-use).
3. Enter the 6-digit code and press **Verify code**. Toast "Two-factor
   authentication enabled." and the badge changes to **Enabled**.
4. On the next sign-in the app redirects to `/two-factor`; enter the TOTP code
   or a backup code. To turn it off, press **Disable 2FA**, confirm your
   password, and expect toast "Two-factor authentication disabled."

### Appearance (`/settings/appearance`) {#employee-workflow-settings-appearance}

Choose **Theme** (Light/Dark/System), **Language** (English / Bahasa Indonesia
— stored in the `locale` cookie and applied after refresh) and a **Color theme**
palette. Changes apply immediately; there is no save button.

## Notifications {#employee-workflow-notifications}

1. Open **Work → Notifications** (`/notifications`) or click the sidebar bell.
   The list shows your own messages newest first, 50 per page, with the unread
   badge counting `SENT` messages (capped at `99+`).
2. Use **All** / **Unread only** to filter; the active filter updates the
   query string. Use **Previous** / **Next** (cursor history) to page.
3. Press **Mark read** on an unread row (`markNotificationReadAction`) or
   **Mark all read** (`markAllNotificationsReadAction`). Success toasts:
   "Notification marked as read." / "All notifications marked as read."
4. Read rows keep the subject/body and show a **Read** badge; unread rows have
   a left accent border and muted background. The empty state reads **No
   notifications** / "You're all caught up. New alerts will appear here."
5. You can only touch your own messages; another user's id returns `NOT_FOUND`
   and a message that is not `SENT` returns `CONFLICT_STATE` ("This notification
   is no longer unread.").

## Performance self assessment and goals {#employee-workflow-performance}

1. Open **Performance → My performance** (`/performance/my`). With no
   published cycle the page shows **No published cycles**. Once HRD publishes a
   cycle (notification `performance.cycle.published`), select the cycle and
   open the tabs.
2. **Goals** lists your goals, weights, units and versions for the cycle. You
   cannot edit goals (no `hris.performance.goal.manage`).
3. Open **Self assessment** and press **Submit self assessment** (or **Continue
   self assessment**). Score each goal criterion within `1..ratingScale` and add
   optional comments. Submitting is only allowed while the cycle is
   `IN_PROGRESS` (`ASSESSMENT_WINDOW_CLOSED` otherwise). Scores outside the
   scale return `SCORE_OUT_OF_RANGE`; weights that do not sum to 100 return
   `WEIGHT_CONFIG_INVALID`.
4. Submit. Scores lock; an identical resubmission replays, a different one
   returns `CONFLICT_STATE` ("Submitted assessment scores cannot be
   overwritten."). Audit `SELF_ASSESSMENT_SUBMITTED` is written.
5. **Peer reviews** appears when you are assigned as a peer reviewer; submit
   with `submitPeerAssessmentAction` (otherwise `FORBIDDEN_SCOPE`). Audit
   `REVIEW_360_SUBMITTED`.
6. When self, manager and all assigned peers have submitted, the review
   auto-aggregates. **Result** shows the final/calibrated/weighted rating and
   band; manager scores stay hidden from you (**Manager scores are hidden from
   your view; the aggregate rating is shown.**). Until then it shows **Result
   not available yet**.

## Development plan {#employee-workflow-development}

1. Open **Performance → Development** (`/performance/development`). With no
   plans the empty state offers **New plan**.
2. Press **New plan**. Choose the employee (yourself; the OWN scope limits the
   list), an optional cycle (none seeded) and at least one item with **Action**,
   **Type**, **Target date** (required), optional **Success measure** and
   optional **Competency**. Submit to `createDevelopmentPlanAction`; a draft is
   created with status `DRAFT` and audit `DEVELOPMENT_PLAN_CREATED`.
3. Edit a draft with **Edit** (`updateDevelopmentPlanAction`, audit
   `DEVELOPMENT_PLAN_UPDATED`). You can also create and submit in one step with
   **Submit for approval**.
4. Press **Submit** and confirm **Submit plan** (`submitDevelopmentPlanAction`).
   Only `DRAFT` plans can be submitted (`CONFLICT_STATE` otherwise); a rejected
   or cancelled workflow may be resubmitted. The workflow `DEVELOPMENT_PLAN`
   starts, the plan shows **Pending approval**, you and your primary manager
   receive `development.plan.submitted`, and audit `DEVELOPMENT_PLAN_SUBMITTED`
   is written.
5. Once approved the plan becomes `ACTIVE` (notification
   `development.plan.approved`, audit `DEVELOPMENT_PLAN_APPROVED`). Press
   **Close plan**, enter an **Evaluation note** and confirm
   (`closeDevelopmentPlanAction`): `ACTIVE` → `COMPLETED` → `CLOSED`, audit
   `DEVELOPMENT_PLAN_CLOSED`, notification `development.plan.closed`.
6. Errors: `FORBIDDEN_SCOPE` for an employee outside your scope,
   `VALIDATION_FAILED` for missing target dates or unknown competencies,
   `CONFLICT_STATE` for invalid status transitions.

## Career readiness {#employee-workflow-career}

1. Open **Performance → Career** (`/performance/career`). The **Promotion
   readiness** card describes readiness for your own record and carries the
   disclaimer **Descriptive only — never triggers promotion.**
2. Review the fields: status badge (`Ready`, `Not ready`, `Insufficient data`),
   **Position**, **Performance rating**, **Tenure (years)**, **Open development
   plans**, and **Missing data**. With the seed there is no published cycle or
   competency gap, so readiness is **Insufficient data** and missing data lists
   **Performance rating** and **Competency gaps**.
3. The **Career paths** card lists configured paths; none are seeded and the
   role cannot create paths (`hris.careerpath.manage` missing), so it shows
   **No career paths yet**.

## Cross-module handoff summary {#employee-workflow-handoffs}

::: table {#employee-workflow-handoffs-table caption="Where each Employee workflow continues after submission"}

| Employee workflow     | Next actor                              | Where it continues                              | What the employee sees afterwards                                                                                                            |
| --------------------- | --------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Check-in / check-out  | Attendance day computation              | Attendance screens / admin views                | Day status, history row, worked/late minutes                                                                                                 |
| Missing punch         | Missing-punch job → manager             | `/approvals` / notification bell                | `attendance.correction_required` notification and open exception                                                                             |
| Attendance correction | Manager / Attendance Admin              | `/approvals`, `/attendance/corrections`         | Status `PENDING` → `APPROVED`/`REJECTED`/`RETURNED`                                                                                          |
| Leave request         | Manager, then HRD                       | `/approvals`                                    | Status `SUBMITTED` → `IN_REVIEW` → `APPROVED`/`REJECTED`/`RETURNED`; notification `leave.approved`/`leave.rejected`; attendance `LEAVE` days |
| Development plan      | Manager, HRD                            | `/approvals`                                    | `Pending approval` badge; notification `development.plan.approved`; status `ACTIVE`                                                          |
| Self assessment       | Manager and peers, then HRD calibration | `/performance/team`, `/performance/cycles/[id]` | Aggregated result on the **Result** tab once all assessors submit                                                                            |
| Profile / settings    | —                                       | HR master data / Better Auth                    | Audit `EMPLOYEE_UPDATED`; account changes apply immediately                                                                                  |
| Payslip               | —                                       | Payroll module                                  | Detail and printable view; audit `PAYSLIP_ACCESSED`                                                                                          |

:::
