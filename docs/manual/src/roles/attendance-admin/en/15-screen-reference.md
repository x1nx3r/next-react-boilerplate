# Screen reference {#attendance-admin-screens}

This chapter is the field-by-field tour of every screen the Attendance Admin
can reach. Each section gives the route, the guard, the fields in reading
order, the actions with their permission tokens, and the loading, empty, error,
disabled and 403 states. Shared navigation rules are in
[Navigation and permission model](#navigation-and-permissions).

## Dashboard {#attendance-admin-screen-dashboard}

**Route** `/dashboard` · **Guard** none; renders the admin statistics view only
with `hris.identity.user.read`, otherwise the personal profile view ·
**Navigation** Home → Dashboard.
**Fields (this role).** Profile card: avatar initials **AA**, name
**Attendance Admin**, email `attendance@example.com`, role badge
**Attendance Admin**, status **Active**, **Job title** **Attendance
Administrator**, **Phone** **—**. Three summary cards: **Role** (Attendance
Admin), **Status** (Active), **Security** (Disabled). Buttons **Profile**,
**Password**, **Security**. The admin statistics cards, role chart, user growth
chart and recent users table are not rendered because the role lacks
`hris.identity.user.read`.
**States.** Loading: `src/app/(app)/loading.tsx` skeleton. Empty: not
applicable. Error: the segment error boundary shows **Something went wrong**
with **Try again**. Disabled: no mutating control. 403: none; the page falls
back to the personal view.

## Employee directory {#attendance-admin-screen-people}

**Route** `/people` · **Guard** `hris.employee.read` · **Navigation** People →
Directory.
**Fields.** Header **Employee directory** with **Search and browse employees
within your access scope.** Filters: **Search** (placeholder `Code, name or
email`), **Organization unit** (All organization units, `ENG · Engineering`,
`PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`,
`PRODUCT_TEAM · Product Team`), **Status** (All statuses, Preboarding,
Probation, Active, Notice period, Terminated, Archived), **Apply** and **Clear**.
Hint **Some columns are masked for your role.** Table columns **Employee code**,
**Legal name**, **Organization unit**, **Position**, **Status**. Pagination
**Previous / Next** and **Showing 12 rows** in the seeded baseline.
**Masking.** Only the actor's own row (`STC-00010 Attendance Admin`, org unit
`ENG · Engineering`, status **Active**) is unmasked; the other 11 rows show
`••••` in every column. **New employee** is hidden because the role lacks
`hris.employee.create`.
**States.** Loading: route loading skeleton. Empty: **No employees found** /
**Employees matching your filters will appear here.** Invalid cursor alert:
**The page cursor was invalid. Showing the first page instead.** Error: segment
boundary or a coded toast for scope failures. 403: missing
`hris.employee.read` redirects to `/403`.

::: figure {#fig-adm-screen-people src="assets/screenshots/en/desktop/people-directory.webp" alt="Employee directory with search and filter controls, a masked-columns hint, and 12 rows where only the Attendance Admin row is unmasked" caption="Employee directory with masked rows"}

:::

## Employee record {#attendance-admin-screen-person}

**Route** `/people/[id]` · **Guard** `hris.employee.read` · **Reached from** a
directory row link.
**Fields.** Header shows the legal name (or `••••` for a masked non-self
record), meta `{code} · {status}`, and **Back to directory**. Masking alert
lists the masked field labels. Tabs: **Profile**, **Timeline**, **Documents**,
**Onboarding**. Profile tab cards: **Identity** (Legal name, Preferred name,
Date of birth, Gender, Photo document), **Contact and family** (Personal email,
Phone, Address, Marital status, Dependents, Emergency contact, Education),
**Statutory** (NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number),
**Bank** (Bank name, Bank account number, Bank account holder),
**Employment** (Employee code, Status, Organization unit, Position, Employment
type, Start date, End date, Contract end date, Probation end date), **Reporting
lines** (Manager, Type, From, To, Notes).
**Two live states for this role.** On the actor's own record (`STC-00010`) the
name/code/org unit/start date are visible and only the seven statutory and bank
fields are masked `••••`. On another seeded employee the header and every
identity, contact, administrative, statutory and bank field is `••••`, while
employment dates and reporting lines stay readable. **Timeline**, **Documents**
and **Onboarding** tabs render **Not available** / **You do not have permission
to view this tab.** because the role lacks `hris.timeline.read`,
`hris.document.read` and `hris.onboarding.read`.
**States.** Loading: segment loading skeleton. Empty: empty field values show
`—`. Error: unknown id renders the 404 card; scope failures redirect to
`/403`. Disabled: no edit, event or document controls exist for this role.

::: figure {#fig-adm-screen-person-self src="assets/screenshots/en/desktop/people-profile-self.webp" alt="Own employee profile for Attendance Admin with visible identity, contact and employment fields and masked statutory and bank fields" caption="Own employee record with statutory and bank fields masked"}

:::

::: figure {#fig-adm-screen-person-masked src="assets/screenshots/en/desktop/people-profile-masked.webp" alt="Another employee record fully masked with placeholder dots across identity, contact, administrative, statutory and bank fields" caption="Another employee record fully masked for this role"}

:::

## Attendance — Sites tab {#attendance-admin-screen-attendance-sites}

**Route** `/attendance` (default tab) · **Guard** `hris.attendance.read` ·
**Navigation** People → Attendance.
**Fields.** Header **Attendance administration** with description **Manage work
sites and geofences, shifts and employee schedules.** Header buttons **Attendance
days**, **Attendance corrections**, **Attendance exceptions**. Tabs **Sites**,
**Shifts**, **Schedules**. Table columns **Name**, **Company**, **Address**,
**Timezone**, **Geofence**, **Status**, **Actions**. Seeded row: `STC HQ`,
`STC`, `Karawang`, `Asia/Jakarta`, `-6.30470, 107.30000 · 150 m`, **Active**,
**Edit**, **Archive**. Rows without a geofence show **No geofence**.
**Site dialog.** Create/Edit fields: **Company** (placeholder **Choose a
company**), **Name**, **Address**, **Timezone** (defaults to `Asia/Jakarta`),
**Radius (m)** (default 150), **Latitude**, **Longitude**, **Active**; buttons
**Cancel**, **Create site** or **Save site**. Toasts: **Site created.**,
**Site updated.**, **Site archived.**
**States.** Loading: `/attendance/loading.tsx`. Empty: **No work sites yet** /
**Create a site with a geofence so attendance can be captured.** Error: toast
or form field errors; `SITE_IN_USE`, `TENANT_SCOPE_VIOLATION`,
`VALIDATION_FAILED`. Disabled: **Create/Edit/Archive** hidden without
`hris.attendance.site.manage`; **Archive** hidden on already archived rows.
403: missing `hris.attendance.read` redirects to `/403`.

::: figure {#fig-adm-screen-attendance-sites-annotated src="assets/screenshots/en/desktop/attendance-sites-annotated.annotated.webp" alt="Annotated Attendance administration Sites tab with the header actions, tabs, site table and Create site button" caption="Annotated Sites tab: header actions, tabs, site table and Create site"}

:::

## Attendance — Shifts tab {#attendance-admin-screen-attendance-shifts}

**Route** `/attendance?tab=shifts` · **Guard** `hris.attendance.read`.
**Fields.** Table columns **Code**, **Name**, **Company**, **Time**, **Break**,
**Late tolerance**, **Status**, **Actions**. Seeded rows: `DAY` / **Day
Shift** / `STC` / `08:00–17:00` / `60 min` / `0 min` / **Active**; `NIGHT` /
**Night Shift** / `STC` / `20:00–05:00 (crosses midnight)` / `60 min` /
`0 min` / **Active**. **Shift dialog** fields: **Code**, **Name**, **Company**
(placeholder **Choose a company**; **No company (tenant-wide)**), **Start
time**, **End time**, **Crosses midnight**, **Break (minutes)**, **Late
tolerance (minutes)**, **Active**; buttons **Create shift** / **Save shift**.
Toasts **Shift created.**, **Shift updated.**, **Shift archived.**
**States.** Loading: `/attendance/loading.tsx`. Empty: **No shifts yet** /
**Create a shift so schedules can reference working hours.** Error:
`SHIFT_CODE_CONFLICT`, `SHIFT_IN_USE`, `VALIDATION_FAILED` with time-window
messages. Disabled: write controls hidden without
`hris.attendance.schedule.manage`. 403: same as Sites.

::: figure {#fig-adm-screen-attendance-shifts-annotated src="assets/screenshots/en/desktop/attendance-shifts-annotated.annotated.webp" alt="Annotated Shifts tab showing the Create shift button, DAY and NIGHT rows with time ranges and per-row Edit and Archive actions" caption="Annotated Shifts tab"}

:::

## Attendance — Schedules tab {#attendance-admin-screen-attendance-schedules}

**Route** `/attendance?tab=schedules` · **Guard** `hris.attendance.read`.
**Fields.** Table columns **Employee**, **Shift**, **From**, **To**, **Work
days**, **Status**, **Actions**. Seeded row: `STC-00008 — Software Engineer`,
`DAY — Day Shift`, `2026-01-01`, `—`, **Monday, Tuesday, Wednesday, Thursday,
Friday**, **Active**, **Edit**, **Archive**. **Schedule dialog** fields:
**Employee** (placeholder **Choose an employee**), **Shift** (placeholder
**Choose a shift**; **No shift**), **Effective from**, **Effective to**, **Work
days** (seven checkboxes labelled Monday…Sunday), **Active**; buttons **Create
schedule** / **Save schedule**. Toasts **Schedule created.**, **Schedule
updated.**, **Schedule archived.**
**States.** Loading: `/attendance/loading.tsx`. Empty: **No schedules yet** /
**Assign a shift and working days to an employee.** Error: `SCHEDULE_OVERLAP`,
`VALIDATION_FAILED` (effective period, work days required). Disabled: write
controls hidden without `hris.attendance.schedule.manage`. 403: same as Sites.

::: figure {#fig-adm-screen-attendance-schedules-annotated src="assets/screenshots/en/desktop/attendance-schedules-annotated.annotated.webp" alt="Annotated Schedules tab showing the Create schedule button and the seeded employee schedule row with work days" caption="Annotated Schedules tab"}

:::

## Attendance days {#attendance-admin-screen-attendance-days}

**Route** `/attendance/days` · **Guard** `hris.attendance.read` · **Reached
from** the **Attendance days** header button.
**Fields.** Header **Attendance days**, description **Computed daily attendance
across employees in your scope.**, button **Correction requests**. Filter card
titled **Filter** with **Employee ID**, **From**, **To**, **Status** (All
statuses, Present, Late, Absent, Leave, Holiday, Exception, Pending) and
**Filter**. Table columns **Employee**, **Work date**, **Clock in**, **Clock
out**, **Worked (min)**, **Late (min)**, **Status**; clock times are formatted
in the employee's company timezone.
**States.** Loading: `/attendance/loading.tsx`. Empty: **No attendance days
found.** Error: a `FormAlert` **Could not load attendance days: {code}** for
invalid date ranges, reversed ranges, ranges over 366 days or scope errors.
Disabled: read-only. 403: missing `hris.attendance.read` redirects to `/403`.

::: figure {#fig-adm-screen-attendance-days-annotated src="assets/screenshots/en/desktop/attendance-days-annotated.annotated.webp" alt="Annotated Attendance days page with the Correction requests button, filter card and empty list message" caption="Annotated Attendance days page"}

:::

## Attendance corrections {#attendance-admin-screen-attendance-corrections}

**Route** `/attendance/corrections` · **Guard** `hris.attendance.read` ·
**Reached from** the **Correction requests** button.
**Fields.** Header **Attendance corrections**, description **Submit and track
attendance correction requests.**, button **Bulk corrections** (only with
`correction.admin`). Request card **Request a correction** with **Work date**,
**Correction type** (Missing check-in, Missing check-out, Wrong time),
**Proposed punch time**, **Reason**, **Submit correction**. List card
**Correction requests** with columns **Employee**, **Work date**, **Type**,
**Status**, **Reason** (and **Actions** only with `correction.approve`).
Completion banner **Correction request submitted.**; error banner **Could not
complete the action: {code}**.
**States.** Loading: route loading skeleton. Empty: **No correction requests
found.** Error codes from `createCorrection`: `VALIDATION_FAILED`,
`CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `FORBIDDEN_SCOPE`,
`NOT_FOUND`. Disabled: no Review/decide link because the role lacks
`correction.approve`. 403: missing `hris.attendance.read` redirects to `/403`.

::: figure {#fig-adm-screen-attendance-corrections-annotated src="assets/screenshots/en/desktop/attendance-corrections-annotated.annotated.webp" alt="Annotated Attendance corrections page with the Bulk corrections button, request form and correction requests list" caption="Annotated Attendance corrections page"}

:::

## Attendance exceptions {#attendance-admin-screen-attendance-exceptions}

**Route** `/attendance/exceptions` · **Guard** `hris.attendance.read` ·
**Reached from** the **Attendance exceptions** button.
**Fields.** Header **Attendance exceptions**, description **Missing punches
and attendance exceptions across employees in your scope.**, buttons **Back to
attendance** and **Correction requests**. Filter card **Filter**: **Employee
ID**, **Work date**, **Status** (All statuses, Open, Pending, Approved,
Rejected, Cancelled) and **Filter**. Table columns **Employee** (label
`code — name`), **Work date**, **Type** (Missing check-in, Missing check-out),
**Status**, **Detected at** (formatted in company timezone).
**States.** Loading: `/attendance/exceptions/loading.tsx`. Empty: **No
attendance exceptions found** / **Missing punch exceptions appear here when the
job detects them.** Error: invalid date or status yields the normalized error
message; scope/tenant errors redirect to `/403`. Disabled: read-only. 403:
missing `hris.attendance.read` redirects to `/403`.

## Bulk corrections {#attendance-admin-screen-corrections-bulk}

**Route** `/corrections/bulk` · **Guard** `hris.attendance.correction.admin` ·
**Reached from** the **Bulk corrections** button.
**Fields.** Header **Bulk attendance corrections**, description **Apply or
dry-run admin corrections in batches of up to 200 rows.**, button **Back to
corrections**. Form card fields: **Batch reason** (required), **Rows (JSON)**
(textarea, placeholder array hint), **Dry run only** checkbox, **Submit
batch**. Result banners: **Dry run complete: {applied} valid, {failed}
invalid.** or **Batch {batchId}: {applied} applied, {failed} failed.**; error
banner **Could not run batch: {code}**.
**States.** Loading: `/corrections/bulk/loading.tsx`. Empty: not applicable.
Error: `VALIDATION_FAILED` for malformed JSON/rows, `REASON_REQUIRED`,
`BATCH_LIMIT_EXCEEDED`, per-row `FAILED` results with error codes. Disabled:
not applicable; guard fails to `/403` without `correction.admin`.

::: figure {#fig-adm-screen-bulk-annotated src="assets/screenshots/en/desktop/corrections-bulk-annotated.annotated.webp" alt="Annotated Bulk attendance corrections page with Batch reason, Rows JSON, Dry run checkbox and Submit batch button" caption="Annotated Bulk corrections form"}

:::

## My attendance {#attendance-admin-screen-me-attendance}

**Route** `/me/attendance` · **Guard** nav requires `hris.attendance.read` or
`hris.self.read`; the page itself resolves the actor's employee context ·
**Navigation** Me → My attendance.
**Fields.** Header **My attendance**. **Today** card shows date and timezone
(`2026-01-01 · Asia/Jakarta` under the frozen clock), badge **Not punched** or
the day status, **Check-in**, **Check-out**, **Worked**, **Late**, **Work
mode** (`At office (WFO)` / `Work from home (WFH)`), **Attendance photo** (file
input, hint **A photo is required for this punch.**), optional **Latitude
(optional)** and **Longitude (optional)** with **Leave blank to use your
device location...**, and buttons **Check-in** / **Check-out**. **Attendance
history** section lists latest computed days (empty: **No attendance records
yet**). **Leave quota** section shows balance cards with **Period {year}**,
**Available**, **Entitlement**, **Used**, **Pending**; links **Correction
requests** and **My leave**.
**States.** Loading: `/me/attendance/loading.tsx`. Empty: no employee record
shows **No employee record linked**; no history or quota messages as above.
Error: toasts for `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`,
`WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`, `CAMERA_PERMISSION_REQUIRED`,
`NO_OPEN_CHECK_IN`, `EMPLOYMENT_INACTIVE`. Disabled: **Check-in** disabled
while a check-in is open; **Check-out** disabled without one; **WFH** option
disabled when `wfh_enabled` is false. 403: none on the route itself.

::: figure {#fig-adm-screen-me-attendance-annotated src="assets/screenshots/en/desktop/me-attendance-annotated.annotated.webp" alt="Annotated My attendance page with the Today punch card, work mode, photo and coordinate fields, history and quota sections" caption="Annotated My attendance page"}

:::

## My leave {#attendance-admin-screen-me-leave}

**Route** `/me/leave` · **Guard** `hris.leave.read` · **Navigation** Me → My
leave.
**Fields.** Header **My leave**, description **Review your leave balances,
submit requests and cancel when plans change.** No **Request leave** button
because `hris.leave.request` is not held. **Leave balances** cards per type:
Annual Leave (Period 2026, Available 12, Entitlement 12, Used 0, Pending 0),
Sick Leave (0/0/0/0), Unpaid Leave (0/0/0/0); optional **Carried forward** and
**Expiring** rows appear only when non-zero. **My leave requests** list shows
type, status badge, date range, days and reason; empty text **No leave
requests yet** / **Submit a leave request to see it here.**
**States.** Loading: `/me/leave/loading.tsx`. Empty: as above; no employee
record shows **No employee record linked**. Error: segment boundary. Disabled:
request and cancel controls hidden. 403: missing `hris.leave.read` redirects to
`/403`.

## Notifications {#attendance-admin-screen-notifications}

**Route** `/notifications` · **Guard** session only · **Navigation** Work →
Notifications.
**Fields.** Header **Notifications**, description **Updates and alerts for
your account.** Filter links **All** and **Unread only**, button **Mark all
read** (disabled when unread is 0), count label **{count} notifications**.
Each row shows title (or **Notification**), subject/body, read state, and
**Mark read**. Pagination **Previous / Next**.
**States.** Loading: route loading skeleton. Empty: **No notifications** /
**You're all caught up. New alerts will appear here.**, **Back to dashboard**;
unread-only empty: **No unread notifications** / **You have read every
notification.** Error: component error state **Could not load notifications**
with **Try again**. Disabled: **Mark all read** disabled at zero unread. 403:
none.

## Reports catalog {#attendance-admin-screen-reports}

**Route** `/reports` · **Guard** `hris.report.view` · **Navigation** Reports →
Reports.
**Fields.** Header **Reports**, description **Browse the report catalog grouped
by module. Only reports in your permission scope are listed.** Groups and cards
for this role: **People** — Employee directory (`employee.directory`, 4
filters), Employee headcount (`employee.headcount`, 9 filters); **Attendance &
leave** — Attendance recap (`attendance.recap`, 9 filters), Leave balances
(`leave.balances`, 6 filters), Leave recap (`leave.recap`, 12 filters);
**Performance** — Performance rating distribution
(`performance.rating_distribution`, 4 filters). Each card has **Open report**.
**States.** Loading: `/reports/loading.tsx`. Empty: **No reports available** /
**Your role does not currently include any report you may view.** Error:
segment boundary. Disabled: not applicable. 403: missing `hris.report.view`
redirects to `/403`.

## Report detail {#attendance-admin-screen-report-detail}

**Route** `/reports/[key]` · **Guard** `hris.report.view` plus the report's
own permission · **Reached from** a catalog card.
**Fields.** Header report title with **Back to reports**, **Save view**, and
**Export** (disabled for sensitive reports without `hris.export`, with the hint
under the header). **Filters** card renders only the filters the report
supports (for example Attendance recap: **Employee ID**, **Employee**, **From**,
**To**, **Start date**, **End date**, **Date from**, **Date to**, **Status**),
**Apply filters** and **Reset**. Summary line `{count} rows` and **As of
{time}** (frozen clock renders `As of Jan 1, 2026, 7:00 AM` in EN and `Per 1 Jan
2026, 07.00` in ID). Alert **Some
fields are masked for your role** lists omitted columns. **Saved views** card:
empty **No saved views yet** / **Save the current filters to reuse them
later.**; each view shows name, Private/Shared badge, **Updated {time}**,
**Apply**, and for the owner **Edit** / **Delete**. Results table with columns
from the definition; empty **No rows match these filters** / **Adjust the
filters or clear them to see the scoped data again.** with **Clear filters**.
**States.** Loading: `/reports/loading.tsx`. Empty: as above (seeded Attendance
recap, Leave recap and Performance rating distribution return 0 rows; Employee
directory returns 12, Leave balances 36, Employee headcount 1). Error: alert
**Filters were not accepted** with the mapped message for `VALIDATION_FAILED`,
`FILTER_NOT_ALLOWED` or `RANGE_TOO_LARGE`. Disabled: Export disabled for
sensitive reports on this role. 403: missing report permission redirects to
`/403`; unknown key renders 404.

::: figure {#fig-adm-screen-report-annotated src="assets/screenshots/en/desktop/report-detail-annotated.annotated.webp" alt="Annotated Attendance recap report detail with header actions, filters card, saved views and results area" caption="Annotated report detail page"}

:::

## Exports {#attendance-admin-screen-exports}

**Route** `/exports` · **Guard** `hris.report.view` and at least one of
`hris.report.export` or `hris.audit.read` · **Navigation** Reports → Exports.
**Fields.** Header **Exports**, description **Track export jobs, download ready
artifacts and see when they expire.** Buttons **Back to reports** and **Request
export** (dialog with **Report**, **Format** CSV/HTML, **Request export**).
Table: **Report** (title and key), **Format**, **Status** (Queued, Running,
Ready, Failed, Expired), **Rows**, **Requested**, **Expires**, **Actions**
(**Download**). Pagination **Showing {count} job(s)**, **Newer jobs**, **Older
jobs**.
**States.** Loading: route loading skeleton. Empty: **No export jobs yet** /
**Request an export from a report or from this page.**, **Browse reports**.
Error: `EXPORT_NOT_READY`, `EXPORT_EXPIRED`, `URL_EXPIRED`,
`EXPORT_FORMAT_UNSUPPORTED`. Disabled: **Download** disabled unless ready;
**Request export** disabled when no exportable reports. 403: guard redirects
to `/403`.

## Settings — Profile {#attendance-admin-screen-settings-profile}

**Route** `/settings/profile` · **Guard** active session · **Navigation**
settings menu.
**Fields.** Header **Settings** with **Manage your profile and preferences.**,
settings nav **Profile**, **Password**, **Appearance**, **Security**. Profile
card **Profile** / **Update your personal information.**: **Name** (2–120),
**Email** (valid, hint **Changing your email may require verification.**),
**Phone** (max 40), **Job title** (max 120), **Save profile**.
**States.** Loading: pending button spinner. Empty: phone/job title may be
blank. Error: `validation.nameLength`, `validation.email`, `errors.emailInUse`.
Disabled: submit disabled while saving. 403: session redirect to `/login`.

::: figure {#fig-adm-screen-settings-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Settings profile page with Name, Email, Phone and Job title fields and Save profile button" caption="Profile settings form"}

:::

## Settings — Password {#attendance-admin-screen-settings-password}

**Route** `/settings/password` · **Guard** active session.
**Fields.** Card **Password** / **Use a strong password you do not reuse.**:
**Current password**, **New password**, **Confirm new password**, **Update
password**.
**States.** Loading: pending spinner. Empty: all required. Error:
**Passwords do not match.**, **Password must be between 8 and 128
characters.**, wrong current password. Disabled: submit disabled while
pending. 403: session redirect to `/login`.

::: figure {#fig-adm-screen-settings-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Settings password page with current, new and confirm password fields and Update password button" caption="Password settings form"}

:::

## Settings — Appearance {#attendance-admin-screen-settings-appearance}

**Route** `/settings/appearance` · **Guard** active session.
**Fields.** Card **Appearance** / **Choose how the app looks.**: **Theme**
(Light, Dark, System), **Language** (`English`, `Bahasa Indonesia`), **Color
theme** palette selector with the description **Choose a palette for light and
dark mode. The default is the Stripe-inspired palette.**
**States.** Loading: controls reflect current cookies. Empty: not applicable.
Error: invalid theme values ignored; locale writes fail silently. Disabled: not
applicable. 403: session redirect to `/login`.

::: figure {#fig-adm-screen-settings-appearance src="assets/screenshots/en/desktop/settings-appearance.webp" alt="Settings appearance page with theme toggle, language select and colour theme palette list" caption="Appearance settings page"}

:::

## Settings — Security {#attendance-admin-screen-settings-security}

**Route** `/settings/security` · **Guard** active session.
**Fields.** Card **Security** / **Protect your account with two-factor
authentication.**: **Two-factor authentication** badge **Enabled** or
**Disabled**, button **Enable 2FA** or **Disable 2FA**. Enable flow asks
**Confirm your password.**, shows the QR code, **Or enter this secret
manually.**, **6-digit code** input, **Verify code**, then backup codes with
**Save these backup codes somewhere safe. Each code works once.** Disable flow
asks for the current password.
**States.** Loading: dialog spinner. Empty: not applicable. Error: **Your
password is incorrect.**, invalid code message, `twoFactorNotEnabled`. Disabled:
2FA is **Disabled** in the clean seed. 403: session redirect to `/login`.

## Error and status pages {#attendance-admin-screen-errors}

**403 Access denied.** Rendered at `/403` with title **Access denied**,
description **You do not have permission to view this page.** and **Back to
dashboard**. Guard redirects from the out-of-scope routes listed in
[Out-of-scope and 403 boundaries](#attendance-admin-boundaries).
**404 Page not found.** Rendered at unknown routes (for example an unknown
report key, unknown correction id or an unmatching `/approvals/[id]`) with
**Page not found** / **The page you were looking for does not exist.** and
**Back to home**.
**Segment error boundaries.** Attendance, exceptions, corrections and settings
segments have `error.tsx` boundaries showing **Something went wrong** and a
**Try again** action; loading skeletons come from the matching `loading.tsx`
files.
