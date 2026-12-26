# Screen reference {#platform-admin-screens}

This chapter is the field-by-field tour of every screen the Platform Admin can reach. Each section gives the route, the guard, the fields in reading order, the actions with their permission tokens, and the loading, empty, error, disabled and 403 states. Shared navigation rules are in [Navigation and permission model](#navigation-and-permissions).

## Dashboard {#platform-admin-screen-dashboard}

**Route** `/dashboard` · **Guard** admin view when `hris.identity.user.read`; otherwise a personal profile view · **Navigation** Home → Dashboard.

**Fields.** Four statistic cards: **Total users** (12 in seed), **Active users** (12), **Pending approval** (0), **Roles** (12). Two charts: **Users by role** (accounts grouped by role) and **User growth (30 days)** (accounts created in the last 30 days; empty text **No data yet.**). **Recent users** table with **Name**, **Role**, **Status**, **Created**, plus **View all users**. Without `hris.identity.user.read` the page shows the signed-in profile card (name, email, role, status, job title, phone) and three summary cards.

**States.** Loading: the route loading skeleton from `src/app/(app)/loading.tsx`, then server-rendered cards. Empty: **No users yet.** for recent users; **No data yet.** in charts. Error: the segment error boundary shows **Something went wrong** with **Try again**. Disabled: no mutating controls on this screen. 403: the dashboard itself does not redirect; it falls back to the personal view when the token is absent.

## Users {#platform-admin-screen-users}

**Route** `/admin/users` · **Guard** `hris.identity.user.read` · **Navigation** Administration → Users.

**Fields.** Header actions **Create user** (`hris.identity.user.manage`) and **Refresh** (`hris.identity.user.read`). Filter panel **Search users**, **Status** (All statuses, Active, Pending activation, Suspended, Revoked), **Account type** (all seeded account types), **Apply filters**, **Clear**. Table columns **Email**, **Name** (with job title), **Account type**, **Status**, **Roles** (role codes, including effective assignments), **Employee** (employee code or masked `••••••`), **Actions** row menu. Active governance card **Active impersonation sessions** (shown to admin account types) with columns **Actor**, **Target**, **Started**, **Expires**, **Mode** and **Stop**.

Create dialog fields: **Employee** (optional link; fills name and email), **Name**, **Email**, **Account type**, **Companies** (checkbox list), **Roles** (checkbox list; empty assigns Employee), **Initial password** (optional, minimum 8). Edit dialog: **Name**, **Email**, **Account type**, **Job title**. Assign role dialog: **Role**, **Company** (optional), **Effective from**, **Effective to**. Revoke role dialog: **Assignment**. Impersonate dialog: **Reason** (5–500), **Duration (minutes)** (1–60, default 30), **Mode** (`READ_ONLY` default, `READ_WRITE`).

**Actions.** Row menu: Edit user, Activate/Suspend/Revoke, Assign role, Revoke role, Impersonate. Suspend and Revoke use confirmation AlertDialogs and delete the target's sessions immediately.

**States.** Loading: `src/app/(app)/admin/loading.tsx` skeleton. Empty: **No users match your filters.** with **Clear** guidance; with no rows at all, **Create the first user to get started.** Error: `admin/error.tsx` boundary; failed actions show a toast or `FormAlert` with the coded message. Disabled: **Revoke role** is disabled when the user has no open assignment; Activate/Suspend/Revoke are hidden for self and for the current status; Impersonate is shown only for an admin account type, an ACTIVE target and not self; **Refresh** disables while pending. 403: missing `hris.identity.user.read` redirects to `/403`.

## Roles {#platform-admin-screen-roles}

**Route** `/admin/roles` · **Guard** `hris.identity.role.read` · **Navigation** Administration → Roles.

**Fields.** Header **Create role** (only when the actor holds `hris.identity.role.manage` and `hris.identity.permission.read`). Table columns **Name** (link to detail), **Code**, **Kind** (System / Tenant), **Description**, **Permissions** (count), **Users** (assignment count), **Actions** (**View role**, **Edit role**, **Delete role**). Create/edit dialog: **Name**, **Label**, **Description**, **Code** (`CUSTOM_…`, read-only after creation), **Permissions** picker with search, selected count and at least one required. Delete dialog confirms the role name.

**States.** Loading: `admin/loading.tsx`. Empty: **No roles yet.** Error: boundary or toast (`roleInUse`, `ROLE_CODE_IN_USE`, `defaultRole`, `immutableRole`). Disabled/hidden: system roles show no Edit or Delete; the seeded tenant role `LEAVE_HR_HEAD` shows Edit and Delete; Delete is disabled or refused when the role is in use. 403: missing `hris.identity.role.read` redirects to `/403`; the Create button is hidden without the manage+permission pair.

## Role detail {#platform-admin-screen-role-detail}

**Route** `/admin/roles/[id]` · **Guard** `hris.identity.role.read` · **Reached from** a role name or **View role**.

**Fields.** Header shows role **name** and **description** or code, **Back to roles**, and for an editable tenant role **Edit role** and **Delete role**. Summary card: **Code**, **Kind**, **Permissions** count (`N permissions`), **Assignments** count (`N users`). **Permissions by module** groups each permission key and label. System roles show the read-only notice **System roles are shared across every tenant and cannot be edited or deleted.** An empty mapping shows **This role has no permissions.**

**States.** Loading: `admin/loading.tsx`. Empty: permission list empty text. Error: unknown id renders the 404 card (`notFound()`); failed mutations toast. Disabled: Edit/Delete hidden for system roles and for read-only operators; Delete refused when in use. 403: missing `hris.identity.role.read` redirects to `/403`.

## Access scopes {#platform-admin-screen-access}

**Route** `/admin/access` · **Guard** `hris.identity.access.manage` · **Navigation** Administration → Access scopes.

**Fields.** Header **New access grant**. Table columns **User** (name and email), **Scope** (scope type label), **Target** (organization unit and company labels, or **Whole boundary**), **Effective from**, **Effective to** (`—` when open), **Status** (`Effective`, `Scheduled`, `Expired`), **Actions** (**Edit**). Grant dialog: **User**, **Scope type** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`), **Company** (optional, placeholder **All tenant companies**), **Organization unit** (required for department), **Effective from**, **Effective to** (blank for no end date). Update dialog edits the same fields except the user.

**States.** Loading: `admin/loading.tsx`. Empty: **No access scopes yet.** with **Create the first access grant.** Error: boundary or toast; invalid target `validation.scopeTarget`, inverted window `validation.effectiveWindow`, invalid company/org unit `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`. Disabled: no edit control for scopes outside the resolved boundary (they are not listed). 403: missing `hris.identity.access.manage` redirects to `/403`.

## Audit log {#platform-admin-screen-audit}

**Route** `/admin/audit` · **Guard** `hris.audit.read` · **Navigation** Administration → Audit log.

**Fields.** Notice **Audit records are append-only and cannot be edited or deleted.** Filters: **Actor** (people picker), **Action** (placeholder `e.g. IDENTITY_USER_CREATED`), **Entity type** (placeholder `e.g. User`), **Entity ID** (placeholder `Record ID`), **From**, **To**, **Apply filters**, **Clear**. Table columns **Occurred**, **Actor** (name · email or id), **Action**, **Entity** (`type · id`), **Details** (**Show details** / **Hide details**). Expanded row: **Before**, **After**, **Reason**, **Request ID**, **IP address**, **Sensitive** (**Yes**/`No`), or **No snapshot**. Pagination **Previous** / **Next**; event count label.

**States.** Loading: `admin/loading.tsx`. Empty: **No audit events match these filters.** with **Adjust or clear the filters.** Error: invalid or expired cursor shows the alert **The pagination cursor expired; showing the first page.** and reloads from the first page; boundary for server errors. Disabled: no edit or delete control exists by design. 403: missing `hris.audit.read` redirects to `/403`; audit data is home-tenant scoped.

## Settings — Profile {#platform-admin-screen-settings-profile}

**Route** `/settings/profile` · **Guard** active session (no permission token) · **Reached from** the account/settings menu or `/settings`.

**Fields.** **Name** (2–120 characters), **Email** (valid address; hint that changing it may require verification), **Phone**, **Job title**, **Save profile**. The form is validated with Zod and submits `updateProfileAction` for the signed-in actor.

**States.** Loading: pending submit shows a spinner and disables the button. Empty: fields may be blank except name and email. Error: field errors from `validation.*`; `FormAlert` shows the coded server message (for example `errors.emailInUse`). Disabled: button disabled while saving. 403: no permission token; an expired session redirects to `/login`.

::: figure {#fig-pa-screen-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Settings profile form with Name, Email, Phone and Job title fields and a Save profile button" caption="Profile settings form"}
:::

## Settings — Password {#platform-admin-screen-settings-password}

**Route** `/settings/password` · **Guard** active session.

**Fields.** **Current password**, **New password**, **Confirm new password**, **Update password**. The new password must be 8–128 characters and match the confirmation.

**States.** Loading: submitting spinner. Empty: all three required. Error: mismatch `validation.passwordMismatch`, length `validation.passwordLength`, wrong current password `errors.incorrectPassword`. Disabled: submit disabled while pending. 403: session redirect to `/login`.

::: figure {#fig-pa-screen-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Settings password form with current, new and confirm password fields" caption="Password settings form"}
:::

## Settings — Appearance {#platform-admin-screen-settings-appearance}

**Route** `/settings/appearance` · **Guard** active session.

**Fields.** **Theme** (`Light`, `Dark`, `System`), **Language** (`EN`, `ID`), **Color theme** (generated palette; default is the Stripe-inspired palette) with description.

**States.** Loading: preference controls reflect the current cookies. Empty: not applicable. Error: invalid theme values are ignored; locale writes return `ok: false` without changing the cookie. Disabled: not applicable. 403: session redirect to `/login`.

::: figure {#fig-pa-screen-appearance src="assets/screenshots/en/desktop/settings-appearance.webp" alt="Settings appearance page with theme, language and colour theme controls" caption="Appearance settings page"}
:::

## Settings — Security (2FA) {#platform-admin-screen-settings-security}

**Route** `/settings/security` · **Guard** active session.

**Fields.** Card **Security** with **Two-factor authentication** status badge (**Enabled** or **Disabled**) and **Enable 2FA** or **Disable 2FA**. Enable dialog step 1 asks **Confirm your password.**; step 2 shows the QR code, the manual secret, **6-digit code** input and **Verify code**; backup codes are listed with the warning that each works once. Disable dialog asks for the current password.

**States.** Loading: dialog buttons show a spinner while Better Auth responds. Empty: not applicable. Error: wrong password **Your password is incorrect.**; invalid code **That code is invalid.**; `twoFactorNotEnabled` when disabling an account without 2FA. Disabled: 2FA is **Disabled** in the clean seed; the enable button is active. 403: session redirect to `/login`.

## Organization {#platform-admin-screen-organization}

**Route** `/organization` · **Guard** `hris.org.read`; the Positions tab also needs `hris.position.read` and the Master data tab `hris.master.read` · **Navigation** People → Organization.

**Fields.** Tabs **Organization tree**, **Positions**, **Master data**. Tree tab: **New unit** (`hris.org.manage`), cards with unit name, code, type badge (Division/Department/Team), occupancy (`N employees`), **Edit**, **Archive**. Unit dialog: **Company**, **Type**, **Code**, **Name**, **Parent unit** (or **No parent (root)**). Positions tab: **New position**, table columns **Title**, **Organization unit**, **Job family**, **Level**, **Grade**, **Status**, **Occupancy**; dialog fields **Title**, **Organization unit**, **Job family**, **Level**, **Grade**, **Status**. Master data tab: **Type** filter, **New value**, table **Code**, **Name**, **Rank**, **Parent**, **Description**, **Status**; dialog **Code**, **Name**, **Rank**, **Description**, **Parent value**, **Active**. Archive opens a confirmation dialog.

**States.** Loading: `src/app/(app)/organization/loading.tsx`. Empty: **No organization units yet**, **No positions yet**, **No master values for this type**, each with a helper line. Error: boundary or toast; `ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`, `MASTER_IN_USE`, `NOT_FOUND`, `VALIDATION_FAILED`. Disabled: write controls (`New unit`, **New position**, **New value**, **Edit**, **Archive**) are hidden without the matching manage token; Archive needs confirmation. 403: missing `hris.org.read`, or opening a tab without its read token, redirects to `/403`.

::: figure {#fig-pa-screen-positions src="assets/screenshots/en/desktop/organization-positions.webp" alt="Organization positions tab with the positions table and a New position button" caption="Organization positions tab"}
:::

::: figure {#fig-pa-screen-masters src="assets/screenshots/en/desktop/organization-masters.webp" alt="Organization master data tab with a type filter and a master values table" caption="Organization master data tab"}
:::

## Reports catalog {#platform-admin-screen-reports}

**Route** `/reports` · **Guard** `hris.report.view` · **Navigation** Reports → Reports.

**Fields.** Sections grouped by module with headings **People**, **Attendance & leave**, **Payroll**, **Hiring**, **Performance**, **Identity**, **Audit**. Each card shows report title, dotted report key (for example `employee.directory`), filter count (`N filters`) and **Open report**. The 13 seeded definitions are all visible to this role.

**States.** Loading: `src/app/(app)/reports/loading.tsx`. Empty: **No reports available** with **Your role does not currently include any report you may view.** Error: `reports/error.tsx` boundary. Disabled: not applicable. 403: missing `hris.report.view` redirects to `/403`.

## Report detail {#platform-admin-screen-report-detail}

**Route** `/reports/[key]` · **Guard** `hris.report.view` plus the definition's own permission · **Reached from** **Open report**.

**Fields.** Header report title, **Back to reports**, **Save view** (`hris.report.view`), **Export** (`hris.report.export`; sensitive reports also need `hris.export`). **Filters** card with only the report's supported filters (for `employee.directory`: **Search**, **Organization unit ID**, **Status**, **Employment type ID**), **Apply filters**, **Reset**. Result line: row count (`N rows`) and **As of {time}**. **Some fields are masked for your role** alert lists omitted fields. **Saved views** card: each view shows its name, **Private** / **Shared** / **Shared by another user**, updated time, **Apply**, **Edit**, **Delete**; header **Save view** opens a dialog with **View name** and **Visibility** (private/shared; sharing needs `hris.report.catalog.manage`). Results table with per-report columns and caption `{report} results`. Export dialog: **Report**, **Format** (`CSV`, `HTML`), **Request export**.

**States.** Loading: `reports/[key]/loading.tsx`. Empty: **No rows match these filters** with **Clear filters**; **No saved views yet**. Error: unknown key renders 404; filter errors show **Filters were not accepted** (`FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`); boundary or reporting redirect for other errors. Disabled: **Export** is disabled with a reason when the report is unavailable for the filters, the export token is missing, or a sensitive report needs `hris.export`. 403: missing `hris.report.view` or the report definition permission redirects to `/403`.

## Exports {#platform-admin-screen-exports}

**Route** `/exports` · **Guard** `hris.report.view` AND (`hris.report.export` OR `hris.audit.read`) · **Navigation** Reports → Exports.

**Fields.** Header **Back to reports** and **Request export** (disabled without `hris.report.export` or when no exportable report exists, with the reason shown). Table columns **Report**, **Format**, **Status** (`Queued`, `Running`, `Ready`, `Failed`, `Expired`), **Rows**, **Requested**, **Expires**, **Actions** (**Download**). Paging buttons **Newer jobs** / **Older jobs** and job count.

**States.** Loading: `exports/loading.tsx`. Empty: **No export jobs yet** with **Request an export from a report or from this page.** and **Browse reports**. Error: boundary; download errors show **This export artifact has expired.** (`EXPORT_EXPIRED`) or **The export artifact is not ready yet.** (`EXPORT_NOT_READY`). Disabled: **Request export** disabled with `requiresExportPermission` or `noReportsAvailable`; **Download** only for `Ready` jobs. 403: missing `hris.report.view`, or missing both export and audit tokens, redirects to `/403`.

## Notifications {#platform-admin-screen-notifications}

**Route** `/notifications` · **Guard** active session (no permission token) · **Navigation** Work → Notifications and the top-bar bell.

**Fields.** Filter toggle **All** / **Unread only**, **Mark all read** (disabled when unread count is 0). Each row: unread accent bar, subject (or **Notification**), body (or **No message content.**), timestamp, status badge and **Mark read**. Pagination for older notifications.

**States.** Loading: `notifications/loading.tsx`. Empty: **No notifications** with **You're all caught up. New alerts will appear here.** and **Back to dashboard**; in unread-only mode **No unread notifications** with **Show all notifications**. Error: `notifications/error.tsx` shows **Could not load notifications** with **Try again**; a stale mark-read action returns `conflictState` (this notification is no longer unread). Disabled: **Mark all read** disabled at zero unread. 403: session redirect to `/login`; a user only sees their own notifications.

## Approvals {#platform-admin-screen-approvals}

**Route** `/approvals` · **Guard** active session; the Work → Approvals link requires any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` (the Platform Admin holds all four) · **Navigation** Work → Approvals.

**Fields.** Filter **Approval status** (`Pending`, `Completed`). Each item shows a request type badge (**Leave request** or **Attendance correction**), type-specific fields (leave type, dates, days, status, reason; or work date, correction type, proposed time, status), due date, created time and **Review**. Only tasks assigned to the actor are listed.

**States.** Loading: `approvals/loading.tsx`. Empty: **No approvals to review** with **Tasks assigned to you appear here when a request needs your decision.** Error: `approvals/error.tsx` boundary. Disabled: **Review** only for tasks with a pending decision for the actor; completed tasks open read-only detail. 403: session redirect to `/login`; tasks for other assignees never appear.

## Approval detail {#platform-admin-screen-approval-detail}

**Route** `/approvals/[id]` · **Guard** `hris.leave.approve` at the page gate; the decision command re-checks the task type and ownership · **Reached from** **Review**.

**Fields.** Header **Approval detail** with workflow id, **Back to approvals**. **Workflow** summary: **Request type**, **Status**, **Current step**, **Requested by**, **Started at**, **Completed at**, **Cancelled at**. **Request details** for the linked leave or correction, or **Linked request details are not available to your role.** **Timeline**, **Approval tasks** (**Assignee**, **Due**, status), **Decision history**. **Decision** form: **Comment** (hint **Required for reject or return.**), **Approve**, **Reject**, **Return**.

**States.** Loading: `approvals/[id]/loading.tsx`. Empty: **No workflow activity yet.**; if you have no pending task, **No pending task is assigned to you for this request.** and the decision form is hidden. Error: reject/return without a comment shows **A comment is required for reject or return.** (`COMMENT_REQUIRED`); self-approval shows `SELF_APPROVAL_FORBIDDEN`; stale state shows `CONFLICT_STATE`; unknown id renders 404. Disabled: buttons disabled while submitting; decision form hidden when no pending task. 403: session redirect to `/login`; another user's task cannot be decided.

## People directory {#platform-admin-screen-people}

**Route** `/people` · **Guard** `hris.employee.read` · **Navigation** People → Directory.

**Fields.** Search box (placeholder **Code, name or email**), **New employee** (`hris.employee.create`), masked-fields hint when applicable, result counter (`Showing from-to of total`), table columns **Employee code**, **Legal name**, **Organization unit**, **Position**, **Status**. Each row opens `/people/[id]`. An invalid cursor shows a notice and returns to the first page.

**States.** Loading: `people/loading.tsx`. Empty: **No employees found** with **Create the first employee to get started.** Error: `people/error.tsx` boundary. Disabled: **New employee** hidden without `hris.employee.create`. 403: missing `hris.employee.read` redirects to `/403`.

::: figure {#fig-pa-screen-people src="assets/screenshots/en/desktop/people-directory.webp" alt="Employee directory table with seeded employee codes, names, organization units, positions and statuses" caption="Employee directory list"}
:::

## Employee record and new employee {#platform-admin-screen-people-detail}

**Routes** `/people/[id]` (dynamic) and `/people/new` · **Guards** `hris.employee.read` and `hris.employee.create` · **Reached from** a directory row and **New employee**.

**Fields.** `/people/new` shows **New employee** with **Back to directory** and sections for person identity, employee record and preboarding employment; submit **Create employee** (`hris.employee.create`) with pending label. `/people/[id]` shows the employee header (code, legal name, status badges) and sections for profile details, employment, effective-dated employment events (create/cancel with `hris.event.create`), reporting assignment, documents, onboarding tasks (generate/complete/waive) and timeline. Editable HR fields need `hris.employee.update`; masked fields show the masked hint.

**States.** Loading: `people/[id]/loading.tsx`. Empty: onboarding or events sections show their empty helpers. Error: `people/[id]/error.tsx`; duplicate contact `EMPLOYEE_DUPLICATE`, code conflict `EMPLOYEE_CODE_CONFLICT`, template missing `EMPLOYEE_CODE_TEMPLATE_MISSING`, document-required `EVENT_DOCUMENT_REQUIRED`, effective date `EFFECTIVE_DATE_INVALID`. Disabled: edit/create/waive controls hidden without their tokens. 403: missing token redirects to `/403`.

## Attendance administration {#platform-admin-screen-attendance}

**Route** `/attendance` · **Guard** `hris.attendance.read` (and the matching manage token for each tab) · **Navigation** People → Attendance.

**Fields.** Tabs **Sites**, **Shifts**, **Schedules**; links to **Attendance days**, **Corrections**, and **Exceptions**. Sites tab columns **Name**, **Company**, **Address**, **Timezone**, **Geofence** (or **No geofence**), **Status**; dialog fields **Company**, **Name**, **Address**, **Timezone**, **Radius (m)**, **Latitude**, **Longitude**, **Active**. Shifts tab columns **Code**, **Name**, **Company**, **Time**, **Break**, **Late tolerance**, **Status** plus **Crosses midnight**; dialog fields **Code**, **Name**, **Company**, **Start time**, **End time**, **Crosses midnight**, **Break minutes**, **Late tolerance minutes**, **Active**. Schedules tab columns **Employee**, **Shift**, **Effective from**, **Effective to**, **Work days**, **Status**; dialog fields **Employee**, **Shift** (or none), **Effective from**, **Effective to**, **Work days**, **Active**. Each row has **Edit** and **Archive** (confirmation dialog).

**States.** Loading: `attendance/loading.tsx`. Empty: **No sites/shifts/schedules yet** with helper text. Error: boundary or toast; `SITE_IN_USE`, `SHIFT_IN_USE`, `SHIFT_CODE_CONFLICT`, `SCHEDULE_OVERLAP`, field errors (invalid number, coordinates, radius, time, time window, cross-midnight, date, effective period, work days required). Disabled: write controls hidden without `hris.attendance.site.manage`, `hris.attendance.schedule.manage`; Archive needs confirmation. 403: missing read or tab token redirects to `/403`.

::: figure {#fig-pa-screen-attendance src="assets/screenshots/en/desktop/attendance-overview.webp" alt="Attendance administration page with Sites, Shifts and Schedules tabs and administration links" caption="Attendance administration page"}
:::

## Attendance days, corrections, bulk and exceptions {#platform-admin-screen-attendance-detail}

**Routes** `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk` · **Guards** `hris.attendance.read`, `hris.attendance.correction.approve`, `hris.attendance.correction.admin`.

**Fields.** Days: filters **Employee ID**, **Status**, **From**, **To**, **Apply**; columns **Work date**, **Employee**, **Clock in**, **Clock out**, **Worked**, **Late**, **Status**; links to **Open corrections**. Corrections: request card **Work date**, **Correction type** (missing check-in, missing check-out, wrong time), **Proposed time**, **Reason**, **Submit**; list columns **Work date**, **Type**, **Employee**, **Reason**, **Status**, **Actions** (**Decide**); link to bulk. Decision: summary, **Action** approve/reject/return, **Comment** (hint required for reject/return). Bulk: **Reason**, JSON/rows input, **Dry run**, **Submit**, result summary. Exceptions: filters **Employee ID**, **Work date**, **Status**, **Apply**; columns **Work date**, **Employee**, **Type**, **Detected at**, **Status**, **Corrections** link.

**States.** Loading: matching `loading.tsx` files (`attendance/exceptions/loading.tsx`, `corrections/bulk/loading.tsx`, `corrections/[correctionId]/decision/loading.tsx`). Empty: page-specific empty text. Error: boundary; `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `BATCH_LIMIT_EXCEEDED`, `REASON_REQUIRED`, `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`. Disabled: Decide only for pending corrections; bulk requires admin token. 403: missing token redirects to `/403`.

## Self-service pages (Me) {#platform-admin-screen-me}

**Routes** `/me/profile`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/leave/new`, `/me/payslips` · **Guards** `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.leave.request`, `hris.payroll.payslip.read` (some routes are session-only).

**Fields.** My profile: read-only identity and employment summary, editable self-service fields enabled by `self_service_fields` (phone, address, emergency contact, education), **Save changes**; photo read-only. My attendance: **Today** card (status, **Check-in**, **Check-out**, **Worked**, **Late**, **Work mode**, **Attendance photo**), optional coordinates **Latitude**/**Longitude**, attendance history table, leave quota card, links to corrections and leave. My corrections: **Work date**, **Correction type**, **Proposed punch time**, **Reason**, **Submit correction**, list columns **Work date**, **Type**, **Status**, **Reason**. My leave: balances (Available, Entitlement, Used, Pending, Carried forward, Expiring), requests list with status and **Cancel request**, link to **Request leave**. New leave: **Leave type**, **Start date**, **End date**, **Half day**, **Hours**, **Reason**, **Attachment** (when required), quota preview, **Submit request**. My payslips: own payslip list and detail links.

**States.** Loading: each route has its own `loading.tsx`. Empty: **No employee record linked** when the account has no employee match; **No attendance records yet**, **No leave balances available**, **No leave requests yet**, **No correction requests yet**. Error: route `error.tsx` boundaries; `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED`, `CORRECTION_WINDOW_EXPIRED`, `INSUFFICIENT_LEAVE_BALANCE`, `LEAVE_OVERLAP`, `ATTACHMENT_REQUIRED`, `NO_WORKING_DAYS`, `BACKDATING_NOT_ALLOWED`. Disabled: check-in/out and submit buttons disable while pending; self-service edits hidden when the role lacks `hris.self.update` or no fields are enabled. 403: missing read token redirects to `/403`; session-only routes redirect to `/login` without a session.

::: figure {#fig-pa-screen-me-profile src="assets/screenshots/en/desktop/me-profile.webp" alt="My profile page showing read-only identity summary and editable self-service fields" caption="My profile self-service page"}
:::

::: figure {#fig-pa-screen-me-payslips src="assets/screenshots/en/desktop/me-payslips.webp" alt="My payslips page showing the signed-in user's payslip history" caption="My payslips page"}
:::

## Payroll periods and runs {#platform-admin-screen-payroll}

**Route** `/payroll` · **Guard** `hris.payroll.period.read` or `hris.payroll.run.read` · **Navigation** Payroll → Periods & runs.

**Fields.** Sections **Payroll periods** and **Payroll runs**. Periods table columns **Period month**, **Company**, **Cut-off date**, **Status**, **Closed at**; action to open/close a period (`hris.payroll.period.manage`) with dialog fields. Runs table columns **Period**, **Company**, **Type**, **Version**, **Status**, **Employees**, **Gross**, **Net**; **View run** action; create-run dialog (`hris.payroll.run.execute`).

**States.** Loading: `payroll/loading.tsx`. Empty: **No payroll periods yet** / **No payroll runs yet** with helper text; the clean seed has no periods or runs. Error: `payroll/error.tsx`; period/run errors such as `CONFLICT_STATE`, `INPUT_DATA_MISSING`, `FINANCE_APPROVAL_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `AMOUNT_MISMATCH`. Disabled: create/open/close controls hidden without their tokens; actions shown by run status. 403: missing read token redirects to `/403`.

::: figure {#fig-pa-screen-payroll src="assets/screenshots/en/desktop/payroll-periods.webp" alt="Payroll page with empty Payroll periods and Payroll runs sections" caption="Payroll periods and runs page"}
:::

## Payroll run detail, adjustments and payslips {#platform-admin-screen-payroll-detail}

**Routes** `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]` · **Guards** `hris.payroll.run.read`, `hris.payroll.adjustment.read`, `hris.payroll.payslip.read`.

**Fields.** Run detail: **Back to runs**, run summary (**Version**, **Status**), **Steps** (create → calculate → verify → approve → finance sign-off → finalize → record payout), **Population** table (**Employee**, **Eligibility**, **Snapshot at**), **Review** table (**Employee**, **Components**, **Deductions**, **Employer cost**, **Gross**, **Net**, **Eligibility**; masked fields notice), **Variance**, **Monthly**, **Adjustments** table (**Employee**, **Type**, **Amount**, **Reason**, **Status**, **Created at**). Adjustments page: table columns **Employee**, **Run**, **Type**, **Amount**, **Reason**, **Status**, **Created at**, **Applied at**; create dialog (`hris.payroll.adjust`). Payslips list: employee payslips in scope (`hris.payroll.payslip.read`); detail and printable routes render the payslip. Step actions: `calculateRunAction`, `verifyRunAction`, `approveRunAction`, `financeSignOffAction`, `finalizeRunAction`, `recordPayoutAction`.

**States.** Loading: `payroll/runs/[id]/loading.tsx`. Empty: population/review/adjustments empty text; adjustments page shows **No payroll runs yet** when none exist. Error: boundary; `INPUT_DATA_MISSING`, `FINANCE_APPROVAL_REQUIRED`, `AMOUNT_MISMATCH`, `SELF_APPROVAL_FORBIDDEN`, `ADJUSTMENT_ALREADY_EXISTS`, `CONFLICT_STATE`. Disabled: step buttons hidden without their tokens and when the run state does not allow the step; masked review fields when salary/statutory tokens are absent (this role holds both). 403: missing read token redirects to `/403`.

## Hiring vacancies and detail {#platform-admin-screen-hiring}

**Route** `/hiring/vacancies` and `/hiring/vacancies/[id]` · **Guards** `hris.hiring.vacancy.read` (write actions `hris.hiring.vacancy.edit`) · **Navigation** Hiring → Vacancies.

**Fields.** List: **Search vacancies** (title or description), status filter, **New vacancy**, table/cards with title, status, company, and actions **View details**, **Publish**, **Hold**, **Close**, **Archive**. Create/edit dialog: role details and hiring configuration; publish confirmation warns the pipeline must include APPLIED and HIRED stages and scorecard criteria. Detail: **Back**, summary fields **Company**, **Employment type**, **Headcount**, **Hiring manager**, **Org unit**, **Position**, **Status**, **Published at**; **Pipeline** table (**Order**, **Stage key**, **Stage label**, **Terminal**) with **Open pipeline**; **Scorecard** table (**Order**, **Criterion key**, **Criterion label**, **Weight**, **Max score**, **Allow skip**); **Requirements**.

**States.** Loading: `hiring/loading.tsx` and `hiring/vacancies/[id]/loading.tsx`. Empty: **No vacancies yet** with helper text; the clean seed has no vacancies. Error: boundary; `PIPELINE_CONFIG_INVALID`, `VALIDATION_FAILED`, invalid cursor notice. Disabled: create/edit/publish/hold/close/archive actions hidden without `hris.hiring.vacancy.edit`. 403: missing `hris.hiring.vacancy.read` redirects to `/403`.

::: figure {#fig-pa-screen-hiring src="assets/screenshots/en/desktop/hiring-vacancies.webp" alt="Vacancies page with search, status filter and an empty vacancy list" caption="Hiring vacancies page"}
:::

## Hiring pipeline, candidates, interviews and offers {#platform-admin-screen-hiring-detail}

**Routes** `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` · **Guards** `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.offer.manage`.

**Fields.** Pipeline board: **Vacancy** selector, summary line, stage columns with **Move** (`hris.hiring.application.manage`). Candidates: search/filters, table columns **Name**, **Email**, **Phone**, **Source**, **Applications**, **Applied at**, **View detail**; detail shows applications, current stage, interviews and scorecards, with convert action (`hris.hiring.convert`). Interviews: **All interviews** / **Upcoming only**, status filter, columns **Candidate**, **Vacancy**, **Scheduled at**, **Duration**, **Mode**, **Interviewers**, **Status**; schedule/update/cancel actions and scorecard submit (`hris.hiring.scorecard.submit`). Offers: status filter, table columns **Candidate**, **Vacancy**, **Status**, **Salary** (masked hint without salary view), **Start date**, **Expiry date**, **Sent at**, **Channel**; create/send offer actions (`hris.hiring.offer.manage`); **Offer templates** section columns **Name**, **Active**, **Updated at** with create/edit template.

**States.** Loading: matching `hiring/**` loading files (`hiring/candidates/[id]/loading.tsx`). Empty: **No vacancies to show**, **No candidates yet**, **No interviews yet**, **No offers yet**, **No templates yet** with helper text; the clean seed has no candidates, interviews or offers. Error: boundary; `DUPLICATE_APPLICATION`, `STAGE_TRANSITION_INVALID`, `SCORECARD_INCOMPLETE`, `VACANCY_CLOSED`, `TEMPLATE_NOT_FOUND`, `CHANNEL_DISABLED`, `IDENTITY_AMBIGUOUS`. Disabled: actions hidden without the matching manage tokens; send offer disabled while pending. 403: missing read token redirects to `/403`.

## Performance cycles and detail {#platform-admin-screen-performance}

**Route** `/performance` and `/performance/cycles/[id]` · **Guards** `hris.performance.cycle.manage` or `hris.performance.calibrate` (plus `hris.performance.cycle.read` for the navigation group) · **Navigation** Performance → Cycles.

**Fields.** List: status filter, **New cycle**, table columns **Company**, **Name**, **Period**, **Frequency**, **Scale**, **Calibration**, **Status**, **View detail**. Create/edit dialog: **Cycle name**, **Company**, **Period start**, **Period end**, **Frequency**, **Rating scale**, KPI/competency weights, **Enable calibration**, **Enable 360**; edit is allowed only for draft cycles. Cycle detail: **Back**, summary, **Participants**, **Goals** (**Goal versions**), **Reviews**, **Distribution**; actions publish, close, aggregate review (`hris.performance.cycle.manage`) and calibrate (`hris.performance.calibrate`).

**States.** Loading: `performance/loading.tsx`. Empty: **No performance cycles yet** with helper text; the clean seed has no cycles. Error: boundary; `WEIGHT_CONFIG_INVALID`, `SCORE_OUT_OF_RANGE`, `ASSESSMENT_WINDOW_CLOSED`, `CALIBRATION_NOT_ENABLED`, `CONFLICT_STATE`. Disabled: create/edit hidden without cycle.manage; calibrate hidden without calibrate token; buttons reflect cycle status. 403: missing guard token redirects to `/403`.

::: figure {#fig-pa-screen-performance src="assets/screenshots/en/desktop/performance-cycles.webp" alt="Performance cycles page with a status filter and an empty cycles list" caption="Performance cycles page"}
:::

## Performance my, team, competency, development and career {#platform-admin-screen-performance-detail}

**Routes** `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` · **Guards** `hris.performance.cycle.read`, `hris.performance.assessment.manager` or `hris.performance.goal.manage`, `hris.competency.gap.read`/`framework.manage`/`mapping.manage`, `hris.developmentplan.manage`, `hris.careerpath.manage`.

**Fields.** My performance: **Select a cycle**, tabs **Goals**, **Self assessment**, **Peer reviews**, **Result**, **Open team reviews**. Team reviews: team report list with **Goals**, **Self**, **Manager**, **Peers**, **Assess**; goal set/change and manager assessment. Competency: tabs for gap analysis, mappings, frameworks and competencies; **Compute gaps** and **Upsert** dialogs (framework, competency, mapping). Development: plan list, **New plan** with items (**Item type**, **Target date**, **Success measure**, **Competency**), **Submit**, **Close** with **Evaluation note**. Career: **Employee** selector, readiness summary, criteria, competency gaps, next roles, career paths; **New career path** with **Role**, **From position**, **Job family**, **Notes**, **Active**.

**States.** Loading: `performance/loading.tsx`. Empty: **No published cycles**, **No team members in scope**, empty gap/mapping/framework/path lists with helpers. Error: boundary; `ASSESSMENT_WINDOW_CLOSED`, `SCORE_OUT_OF_RANGE`, `WEIGHT_CONFIG_INVALID`, `VALIDATION_FAILED`. Disabled: assessment forms disabled outside the assessment window or without the matching assessment token; submit/close buttons hidden without manage token. 403: missing guard token redirects to `/403`.

## Error and status pages {#platform-admin-screen-errors}

**Routes** `/403`, the 404 not-found page, and segment error boundaries · **Reached when** a guard fails, a record is missing, or a server error is thrown.

**Fields.** `/403`: large **403**, title **Access denied**, description **You do not have permission to view this page.**, button **Back to dashboard** (`/dashboard`). 404: **404**, title **Page not found**, description **The page you are looking for does not exist.**, button **Back to home** (`/`). Error boundary: title **Something went wrong**, description **An unexpected error occurred. Try again.**, button **Try again**. Loading: route skeletons such as `admin/loading.tsx`, `reports/loading.tsx`, `notifications/loading.tsx`.

**States.** `/403` is itself public in `proxy.ts` so it renders without a session. A page guard redirects to `/403`; `requireActor` redirects to `/login` when there is no session; unknown `/admin/roles/[id]` and `/reports/[key]` render 404. 500-class failures render the boundary with **Try again** and are logged with the request id.
