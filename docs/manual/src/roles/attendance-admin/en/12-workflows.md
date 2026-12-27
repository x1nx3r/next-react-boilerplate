# Daily workflows {#attendance-admin-workflows}

These tasks walk through the Attendance Admin's daily and weekly work in the
live seeded app. Each step names the screen, the permission token that gates
it, the exact controls and the expected result. Shared sign-in details are in
[Logging in](#login).

## Sign in and orient {#attendance-admin-daily}

1. Open `/login` and sign in as `attendance@example.com` with password
   `password`. The app redirects to `/dashboard`.
2. The dashboard shows the personal profile card (avatar initials **AA**,
   name **Attendance Admin**, email, role badge **Attendance Admin**, status
   **Active**, job title **Attendance Administrator**, phone **—**), three
   summary cards (**Role**, **Status**, **Security** = **Disabled**), and
   buttons **Profile**, **Password**, **Security**.
3. The sidebar lists Home, People (**Directory**, **Attendance**), Me
   (**My attendance**, **My leave**), Work (**Notifications**) and Reports
   (**Reports**, **Exports**); the settings menu holds Profile, Password,
   Appearance and Security.

::: figure {#fig-adm-dashboard src="assets/screenshots/en/desktop/dashboard.webp" alt="Attendance Admin dashboard showing the personal profile card, Role, Status and Security summary cards and settings buttons" caption="Attendance Admin dashboard"}

:::

## Manage work sites and geofences {#attendance-admin-site-tasks}

1. Open **People → Attendance** (`/attendance`). The **Sites** tab is
   selected by default and lists the seeded site `STC HQ` with company `STC`,
   address `Karawang`, timezone `Asia/Jakarta`, geofence `-6.30470, 107.30000 ·
150 m`, status **Active**, and row actions **Edit** and **Archive**.
2. Click **Create site**. Fill **Company** (required; only `STC` is in scope),
   **Name** (required, max 200), **Address** (optional, max 500), **Timezone**
   (required, max 100, must be an IANA zone such as `Asia/Jakarta`), **Radius
   (m)** (positive whole number, default 150), **Latitude** and **Longitude**
   (both blank for no geofence, or both filled within −90..90 and −180..180),
   and **Active**. Submit **Create site**.
3. On success the toast **Site created.** appears and the table refreshes.
   Editing opens the same dialog titled **Edit work site** with **Save site**
   and shows **Site updated.**
4. To remove a site from use, click **Archive** and confirm in the alert
   dialog **Archive this record?** / **Archive STC HQ? Historical references
   stay intact.** with **Cancel** or **Archive**. A site referenced by any
   attendance event cannot be archived; the toast shows **This site is in use
   by attendance records and cannot be archived.** (`SITE_IN_USE`). The seeded
   baseline has no attendance events, so archiving `STC HQ` succeeds until an
   event references it.

::: callout {type="warning" title="Geofence coordinates must be a complete pair"}

Entering latitude without longitude (or the reverse) fails validation with
**Enter valid latitude and longitude together.** Radius must be a positive
whole number (**Radius must be a positive whole number.**). The site timezone
drives the day boundary for every punch and computed day of employees assigned
to that company/site; confirm it is `Asia/Jakarta` for `STC`.

:::

## Manage shifts {#attendance-admin-shift-tasks}

1. On `/attendance`, select the **Shifts** tab (`?tab=shifts`). The seeded
   shifts are `DAY` (**Day Shift**, 08:00–17:00, break 60 min, late tolerance
   0 min) and `NIGHT` (**Night Shift**, 20:00–05:00 with the **crosses
   midnight** suffix, break 60 min, late tolerance 0 min), both active and
   attached to company `STC`.
2. Click **Create shift**. Fill **Code** (required, max 64, unique per
   tenant), **Name** (required, max 200), **Company** (choose `STC` or **No
   company (tenant-wide)**), **Start time** and **End time** as `HH:MM`,
   **Crosses midnight**, **Break (minutes)**, **Late tolerance (minutes)**,
   and **Active**. Submit **Create shift**.
3. For an overnight shift, tick **Crosses midnight** and enter an end time
   before the start time (for example 20:00 → 05:00). A normal shift must end
   after it starts. On success the toast **Shift created.** appears.
4. To archive, click **Archive**; a shift used by any active schedule cannot
   be archived and the toast shows **This shift is used by an active schedule
   and cannot be deactivated.** (`SHIFT_IN_USE`). In the seeded baseline only
   `DAY` is referenced by the `STC-00008` schedule, so `DAY` returns
   `SHIFT_IN_USE` while `NIGHT` archives.

::: figure {#fig-adm-shifts src="assets/screenshots/en/desktop/attendance-shifts.webp" alt="Attendance administration Shifts tab with Day Shift and Night Shift rows showing time ranges, breaks, late tolerance and Archive actions" caption="Shifts tab with seeded Day and Night shifts"}

:::

::: callout {type="note" title="Shift code conflicts"}

Shift codes are unique per tenant. Reusing an existing code returns
`SHIFT_CODE_CONFLICT` with the message **A shift with this code already
exists.** The late tolerance on the shift works together with the global
`late_tolerance_minutes` config; the shift value is what the day computation
uses.

:::

## Manage employee schedules {#attendance-admin-schedule-tasks}

1. On `/attendance`, select the **Schedules** tab (`?tab=schedules`). The
   seeded schedule assigns **STC-00008 — Software Engineer** to **DAY — Day
   Shift**, effective from `2026-01-01` with no end date, working days
   **Monday, Tuesday, Wednesday, Thursday, Friday**, status **Active**.
2. Click **Create schedule**. Fill **Employee** (required; the picker lists
   employees in the resolved scope as `code — name`), **Shift** (`DAY`,
   `NIGHT` or **No shift**), **Effective from** (required date), **Effective
   to** (optional; blank means open-ended), **Work days** (checkboxes Monday
   through Sunday, at least one), and **Active**. Submit **Create schedule**.
3. An overlapping active period for the same employee is rejected with
   **This employee already has an overlapping schedule period.**
   (`SCHEDULE_OVERLAP`). **Effective to** earlier than **Effective from**
   fails with **Effective to must be on or after effective from.**
4. Archive a schedule with **Archive** and confirm; the toast **Schedule
   archived.** appears. Archived schedules remain visible with the
   **Archived** badge and can be edited to set **Active** again.

::: figure {#fig-adm-schedules src="assets/screenshots/en/desktop/attendance-schedules.webp" alt="Attendance administration Schedules tab showing the STC-00008 schedule with Day Shift, effective dates and Monday to Friday work days" caption="Schedules tab with the seeded employee schedule"}

:::

::: callout {type="tip" title="Working days and the holiday list"}

When an employee has an active schedule, the schedule's work days decide
whether an empty day counts as **Holiday** (non-working) or **Absent**. Days
listed in the `ATTENDANCE.holidays` config are always **Holiday**. Without a
shift on the schedule, an employee with punches still computes an
**Exception** day.

:::

## Review attendance days and exceptions {#attendance-admin-day-tasks}

1. Open **Attendance days** from the `/attendance` header
   (`/attendance/days`). The filter card has **Employee ID**, **From**, **To**,
   **Status** (All statuses, Present, Late, Absent, Leave, Holiday, Exception,
   Pending) and **Filter**. With the seeded baseline and frozen clock the
   table is empty and shows **No attendance days found.**
2. Filter by an employee id, a date window and/or a status. The list is capped
   at 100 rows per load (maximum 200), ordered by work date descending. The
   default window is the last 30 days ending today in the company timezone;
   an explicit range can span at most 366 days (`RANGE_TOO_LARGE` when
   larger) and a reversed range fails validation.
3. Open **Attendance exceptions** (`/attendance/exceptions`) from the header
   or the exceptions button. Filters are **Employee ID**, **Work date**,
   **Status** (Open, Pending, Approved, Rejected, Cancelled) and **Filter**.
   The seeded baseline has no exceptions and shows **No attendance exceptions
   found** with the helper **Missing punch exceptions appear here when the job
   detects them.** This list has no default date window or 366-day cap: **Work
   date** filters one exact date, and an older exception is still returned when
   no date is supplied.

::: figure {#fig-adm-days src="assets/screenshots/en/desktop/attendance-days.webp" alt="Attendance days page with Employee ID, From, To and Status filters and an empty attendance days message" caption="Attendance days filter card and empty list"}

:::

::: figure {#fig-adm-exceptions src="assets/screenshots/en/desktop/attendance-exceptions.webp" alt="Attendance exceptions page with Employee ID, Work date and Status filters and an empty state message" caption="Attendance exceptions page"}

:::

## Submit and track correction requests {#attendance-admin-correction-tasks}

1. Open `/attendance/corrections` from the **Correction requests** button on
   `/attendance`. The page has a **Request a correction** card with **Work
   date**, **Correction type** (Missing check-in, Missing check-out, Wrong
   time), **Proposed punch time** (datetime-local), **Reason** and **Submit
   correction**.
2. Submit a correction for yourself (the actor's own employee `STC-00010`) or,
   because this role holds `hris.attendance.correction.admin`, for another
   employee through the API/service. The work date must not be in the future
   and must fall within the last `ATTENDANCE.correction_window_days` (default
   7 days); otherwise you get `VALIDATION_FAILED` or
   `CORRECTION_WINDOW_EXPIRED`.
3. A duplicate pending correction for the same employee, work date and type is
   rejected with `CORRECTION_ALREADY_EXISTS`. A successful submit redirects
   with **Correction request submitted.**
4. The lower card **Correction requests** lists corrections in the last 30
   days with columns **Employee**, **Work date**, **Type**, **Status**,
   **Reason**. Because this role lacks `hris.attendance.correction.approve`,
   the **Actions** column is not rendered and there is no **Review** link.
5. The separate **Bulk corrections** button is shown because the role holds
   `hris.attendance.correction.admin`; it opens `/corrections/bulk`.

::: figure {#fig-adm-corrections src="assets/screenshots/en/desktop/attendance-corrections.webp" alt="Attendance corrections page with the correction request form and the empty correction requests list" caption="Attendance corrections request form and list"}

:::

::: callout {type="warning" title="Self-approval and decisions"}

Corrections you submit start the `ATTENDANCE_CORRECTION` workflow with a
manager step and an HRD step. You cannot decide them: the decision route and
API require `hris.attendance.correction.approve`, which this role does not
hold, and a requester is also blocked by `SELF_APPROVAL_FORBIDDEN`. Use bulk
admin corrections only when you are deliberately applying corrections as the
attendance administrator.

:::

## Run bulk admin corrections {#attendance-admin-bulk-tasks}

1. Open `/corrections/bulk` (guard `hris.attendance.correction.admin`). The
   form has **Batch reason** (required, max 2000), **Rows (JSON)** with the
   placeholder `Array of '{' employeeId, workDate, correctionType,
proposedTime, reason? '}'.` and **Dry run only** (`dryRun`). Submit **Submit
   batch**.
2. Each row needs `employeeId`, `workDate` (`YYYY-MM-DD`), `correctionType`
   (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) and `proposedTime` (ISO
   datetime); `reason` is optional and falls back to the batch reason. The
   batch holds at most 200 rows (`BATCH_LIMIT_EXCEEDED`).
3. **Dry run only** validates each row without writing; the result banner reads
   **Dry run complete: {applied} valid, {failed} invalid.** A real batch
   applies each row inside its own savepoint and reports **Batch {batchId}:
   {applied} applied, {failed} failed.**
4. Applied rows are created as `PENDING` with `decidedBy` set to the actor and
   an audit event `ATTENDANCE_CORRECTION_BATCH` records the batch id, total,
   applied, failed and reason.

::: figure {#fig-adm-bulk src="assets/screenshots/en/desktop/corrections-bulk.webp" alt="Bulk attendance corrections page with Batch reason, Rows JSON textarea, Dry run checkbox and Submit batch button" caption="Bulk corrections form"}

:::

## Run reports and manage saved views {#attendance-admin-report-tasks}

1. Open **Reports → Reports** (`/reports`). Six cards are visible for this
   role: **Employee directory** (`employee.directory`, 4 filters), **Employee
   headcount** (`employee.headcount`, 9 filters), **Attendance recap**
   (`attendance.recap`, 9 filters), **Leave balances** (`leave.balances`, 6
   filters), **Leave recap** (`leave.recap`, 12 filters) and **Performance
   rating distribution** (`performance.rating_distribution`, 4 filters).
2. Open **Attendance recap**. The detail page shows **Back to reports**, **Save
   view**, **Export**, a **Filters** card with **Employee ID**, **Employee**,
   **From**, **To**, **Start date**, **End date**, **Date from**, **Date to**,
   **Status**, **Apply filters** and **Reset**, then the row count, **As of
   {time}**, the **Saved views** card and the results table.
3. Save the current filters with **Save view** (name, visibility Private or
   Shared; sharing needs `hris.report.catalog.manage`, which this role does
   not hold, so the shared option explains **Sharing a view requires the
   report catalog manager permission.**). Edit or delete your own views.
4. Masked values are named in an alert: on **Employee directory** the alert
   reads **Some fields are masked for your role** and lists Bank Account
   Holder, Bank Account Number, Bank Name, Base Salary, NIK, NPWP and BPJS
   numbers; on **Performance rating distribution** the masked field is
   **Rating**. Sensitive reports keep export disabled with **This sensitive
   report also requires the sensitive export permission.**

::: figure {#fig-adm-reports src="assets/screenshots/en/desktop/reports-catalog.webp" alt="Reports catalog with six report cards grouped under People, Attendance and leave, and Performance" caption="Reports catalog for the Attendance Admin"}

:::

::: figure {#fig-adm-report-detail src="assets/screenshots/en/desktop/report-attendance-recap.webp" alt="Attendance recap report detail with filters, saved views card and zero rows" caption="Attendance recap report detail"}

:::

## Request and download exports {#attendance-admin-export-tasks}

1. Open **Reports → Exports** (`/exports`). The header has **Back to reports**
   and **Request export**; the seeded baseline has no jobs and shows **No
   export jobs yet** with **Browse reports**.
2. From a report detail or from `/exports`, click **Export** / **Request
   export**, choose **Report** and **Format** (CSV or HTML) and submit
   **Request export**; the toast **Export requested. Track progress in
   Exports.** appears.
3. The Exports table lists **Report**, **Format**, **Status** (Queued,
   Running, Ready, Failed, Expired), **Rows**, **Requested**, **Expires** and
   **Actions** (**Download** when the artifact is ready). Expired artifacts
   show **This export artifact has expired.**

::: figure {#fig-adm-exports src="assets/screenshots/en/desktop/exports.webp" alt="Exports page with Back to reports and Request export buttons and the empty export jobs message" caption="Exports page with empty job list"}

:::

## Self-service: my attendance and my leave {#attendance-admin-self-tasks}

1. Open **Me → My attendance** (`/me/attendance`). The **Today** card shows
   the date and timezone (`2026-01-01 · Asia/Jakarta` under the frozen clock),
   **Not punched** badge with check-in/check-out times, **Worked** and **Late**
   minutes, **Work mode** (`At office (WFO)` or `Work from home (WFH)`),
   **Attendance photo** (required by default) and optional **Latitude** /
   **Longitude** fields, then **Check-in** and **Check-out** buttons. **Check-in**
   is disabled while a check-in is open; **Check-out** is disabled until a
   check-in exists.
2. Below, **Attendance history** lists your latest computed days (empty in
   the seeded baseline: **No attendance records yet**) and **Leave quota**
   cards show the 2026 balances (Annual Leave 12 available, Sick Leave 0, Unpaid
   Leave 0) with **Correction requests** and **My leave** links.
3. Open **Me → My leave** (`/me/leave`). Because the role lacks
   `hris.leave.request`, there is no **Request leave** button and no cancel
   control. Balances show **Available**, **Entitlement**, **Used** and
   **Pending** per leave type; **My leave requests** is empty (**No leave
   requests yet** with **Submit a leave request to see it here.**).

::: figure {#fig-adm-me-attendance src="assets/screenshots/en/desktop/me-attendance.webp" alt="My attendance page with the Today punch card, work mode, photo and coordinate fields, attendance history and leave quota" caption="My attendance punch card and quota"}

:::

::: figure {#fig-adm-me-leave src="assets/screenshots/en/desktop/me-leave.webp" alt="My leave page showing Annual Leave, Sick Leave and Unpaid Leave balance cards and an empty requests list" caption="My leave balances for the Attendance Admin"}

:::

## Read and clear notifications {#attendance-admin-notification-tasks}

1. Open **Work → Notifications** (`/notifications`). The seeded account has no
   notifications: the page shows **No notifications** with **You're all caught
   up. New alerts will appear here.**, a **Back to dashboard** button, the
   **All** / **Unread only** filter links and **Mark all read** (disabled when
   there is nothing unread).
2. When notifications exist, each row has a title, subject/body, read state,
   and **Mark read**; **Mark all read** marks every unread notification. Both
   actions are session-scoped to the signed-in user.

::: figure {#fig-adm-notifications src="assets/screenshots/en/desktop/notifications.webp" alt="Notifications page with All and Unread only filters, Mark all read button and an empty notifications state" caption="Notifications page in the seeded baseline"}

:::

## Update profile, password, appearance and two-factor authentication {#attendance-admin-settings-tasks}

1. **Profile** (`/settings/profile`): edit **Name** (2–120 characters),
   **Email** (valid address; hint **Changing your email may require
   verification.**), **Phone** and **Job title**, then **Save profile**. The
   toast reads **Profile updated.**
2. **Password** (`/settings/password`): enter **Current password**, **New
   password** (8–128 characters) and **Confirm new password**, then **Update
   password**. Mismatch shows **Passwords do not match.**
3. **Appearance** (`/settings/appearance`): choose **Theme** (Light, Dark,
   System), **Language** (`English` / `Bahasa Indonesia`) and a **Color theme**
   palette; the preference is stored in cookies.
4. **Security** (`/settings/security`): the page shows **Two-factor
   authentication** with the badge **Disabled** and **Enable 2FA**. Enabling
   asks **Confirm your password.**, then shows the QR code, manual secret,
   **6-digit code** input, **Verify code** and one-time backup codes.

::: figure {#fig-adm-settings-security src="assets/screenshots/en/desktop/settings-security.webp" alt="Security settings page showing Two-factor authentication Disabled and the Enable 2FA button" caption="Security settings with 2FA disabled"}

:::

## Cross-module handoffs {#attendance-admin-handoffs}

The Attendance Admin does not own every downstream outcome. The table below
makes the handoffs explicit so you know which screen or role takes over.

::: table {#tbl-adm-handoffs caption="Cross-module handoffs for the Attendance Admin"}

| You do this                               | This happens next                                                          | Who finishes it                                  |
| ----------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| Submit a correction request               | `ATTENDANCE_CORRECTION` workflow starts (manager step, HRD step)           | Manager/HR Admin with `correction.approve`       |
| Run a bulk admin correction               | Rows are applied immediately with `PENDING` + `decidedBy` and audit batch  | Done (no approval step)                          |
| Configure a site/shift/schedule           | Future recomputations use the new site timezone, shift window or work days | You, after the next punch/ingest/correction      |
| Employee punches WFO                      | Geofence check uses the active company site and radius + accuracy          | System, then computed day is recomputed          |
| Employee punches WFH                      | WFH config enabled check and monthly quota check                           | System, then computed day is recomputed          |
| Missing-punch job finds one-sided punches | Creates an OPEN exception and notifies employee + primary manager          | Employee submits a correction; approver decides  |
| Request an export                         | Export job is queued/processed; ready artifact can be downloaded           | You, from `/exports`                             |
| Leave balance changes                     | Leave balances report reflects opening/granted/used/pending/available      | HR Admin / payroll roles own leave configuration |
