# Screen reference {#tenant-admin-screens}

This chapter is the field-by-field tour of every screen the Tenant Admin can
reach. Each section gives the route, the guard, the fields in reading order,
the actions with their permission tokens, and the loading, empty, error,
disabled and 403 states. Shared navigation rules are in
[Navigation and permission model](#navigation-and-permissions).

## Dashboard {#tenant-admin-screen-dashboard}

**Route** `/dashboard` · **Guard** admin view when `hris.identity.user.read`
(held); otherwise a personal profile view · **Navigation** Home → Dashboard.
**Fields.** Four statistic cards: **Total users** (12 in seed), **Active users**
(12), **Pending approval** (0), **Roles** (12). Two charts: **Users by role**
(accounts grouped by role) and **User growth (30 days)** (accounts created in
the last 30 days; empty text **No data yet.**). **Recent users** table with
**Name**, **Role**, **Status**, **Created**, plus **View all users**. Without
`hris.identity.user.read` the page shows the signed-in profile card and three
summary cards.
**States.** Loading: `src/app/(app)/loading.tsx` skeleton, then server-rendered
cards. Empty: **No users yet.** for recent users; **No data yet.** in charts.
Error: segment error boundary shows **Something went wrong** with **Try
again**. Disabled: no mutating controls. 403: the dashboard itself does not
redirect; it falls back to the personal view when the token is absent.

## Users {#tenant-admin-screen-users}

**Route** `/admin/users` · **Guard** `hris.identity.user.read` · **Navigation**
Administration → Users.
**Fields.** Header actions **Create user** (`hris.identity.user.manage`) and
**Refresh** (`hris.identity.user.read`). Filter panel **Search users**
(placeholder **Search**, max 120), **Status** (**All statuses**, **Pending
activation**, **Active**, **Suspended**, **Revoked**), **Account type** (**All
account types** plus the 12 account types: Platform Admin, Tenant Admin, HRD /
HR Admin, Payroll, Recruiter, Hiring Manager, Manager, Employee, Finance,
Attendance Admin, Auditor, Candidate), **Apply filters**, **Clear**. Table
columns **Email**, **Name** (with job title), **Account type**, **Status**,
**Roles** (active role codes with effective window tooltip, including
`LEAVE_HR_HEAD` for HR Head), **Employee** (`STC-00002` for the signed-in
tenant admin; `••••` for every other linked employee), **Actions** row menu.
There is no **Active impersonation sessions** card for this role.
Create dialog **Create user** / **Provision an account and assign initial
roles and access.** fields: **Employee** (optional link; options list
`employeeCode · name`, masked for non-HR except self), **Name** (2–120),
**Email**, **Account type** select, **Initial password** (hint **Optional. At
least 8 characters; the account stays pending until activated.**), **Companies**
checkbox list with hint **Select the companies this account can access.**
(only `STC · STC`), **Roles** checkbox list with hint **Leave empty to assign
the default Employee role.** (12 roles), **Cancel**, **Create user**. Edit
dialog **Edit user** / **Update the account contact details and account type.**
fields: **Name**, **Email**, **Account type**, **Job title**, **Save changes**.
Assign role dialog: **Role** (placeholder **Select a role**; all 12 roles),
**Company** (placeholder **All tenant companies**), **Effective from**
(default today), **Effective to** (hint **Leave blank for no end date.**),
**Cancel**, **Assign role**. Revoke role dialog: **Assignment** (open
assignments, label `role code · starts date`), **Effective to** (default
today; hint), **Cancel**, **Revoke role**. Status dialogs: **Suspend {name}?**
with **The account can no longer sign in and its sessions are removed.** /
**Suspend account**; **Revoke {name}?** with **The account is permanently
revoked and its sessions are removed.** / **Revoke account**.
**Actions.** Row menu: **Edit**, **Activate** (when not ACTIVE), **Suspend**
(when not SUSPENDED), **Revoke** (when not REVOKED), **Assign role**, **Revoke
role** (disabled when no open assignment). Status actions are hidden for the
signed-in row; Edit and Assign role appear on self but self role assignment is
refused server-side with `SELF_ESCALATION_FORBIDDEN`. Every row menu for this
role has no Impersonate item.
**States.** Loading: `src/app/(app)/admin/loading.tsx` skeleton. Empty: **No
users match your filters.** with helper **Create the first user to get
started.** Error: `admin/error.tsx` boundary; failed actions toast or show
`FormAlert` with the coded message (`errors.emailInUse`,
`SELF_ESCALATION_FORBIDDEN`, `errors.forbidden`, `CANNOT_MODIFY_SELF`,
`ROLE_ALREADY_ASSIGNED`, `ROLE_ALREADY_REVOKED`, `validation.effectiveWindow`,
`errors.EMPLOYEE_EMAIL_MISMATCH`). Disabled: **Revoke role** disabled when the
user has no open assignment; **Refresh** disables while pending; status items
hidden for no-op states and self. 403: missing `hris.identity.user.read`
redirects to `/403`.

## Roles {#tenant-admin-screen-roles}

**Route** `/admin/roles` · **Guard** `hris.identity.role.read` (Create button
also needs `hris.identity.role.manage` + `hris.identity.permission.read`) ·
**Navigation** Administration → Roles.
**Fields.** Header **Create role**. Table columns **Name** (link to detail),
**Code**, **Kind** (**System** / **Tenant**), **Description**, **Permissions**
(count), **Users** (assignment count), **Actions** (**View role**; for the
tenant role also **Edit role** and **Delete role**). Seeded rows: 11 system
roles (`HRIS-ROLE-001` Platform / Super Admin 100 permissions / 1 user;
`HRIS-ROLE-002` Tenant Admin 23 / 1; `HRIS-ROLE-003` HRD / HR Admin 55 / 2;
`HRIS-ROLE-004` Payroll 21 / 1; `HRIS-ROLE-005` Recruiter 9 / 1;
`HRIS-ROLE-006` Hiring Manager 4 / 1; `HRIS-ROLE-007` Manager 15 / 1;
`HRIS-ROLE-008` Employee 12 / 1; `HRIS-ROLE-009` Finance 12 / 1;
`HRIS-ROLE-010` Attendance Admin 10 / 1; `HRIS-ROLE-011` Auditor 28 / 1) and
the tenant role `LEAVE_HR_HEAD` Leave HR Head 1 permission / 1 user.
Create dialog **Create tenant role** / **Create a tenant-local role with a
CUSTOM\_ code and select its permissions.** fields: **Code** (hint **Must start
with CUSTOM\_ and use uppercase letters, numbers or underscores.**), **Name**
(hint **Lowercase letters, numbers and underscores.**, 2–120), **Description**
(max 500), **Permissions** picker with search placeholder **Search
permissions...**, grouped checkboxes and **{count} selected** counter, hint
**Select at least one permission.**, **Cancel**, **Create role**. Edit dialog
**Edit tenant role** / **Update the role label, description and permissions.**
shows the code read-only with **Role codes cannot be changed after creation.**
and **Save changes**. Delete dialog **Delete role** / **Delete {name}? This
cannot be undone.** / **Delete role**; the trigger is disabled with title
**This role is assigned to users and cannot be deleted.** when in use.
**States.** Loading: `admin/loading.tsx`. Empty: **No roles yet.** Error:
boundary or toast (`roleInUse`, `ROLE_CODE_IN_USE`, `immutableRole`,
`defaultRole`, `SELF_ESCALATION_FORBIDDEN`, `INVALID_PERMISSION`). Disabled:
system roles show no Edit or Delete; `LEAVE_HR_HEAD` Delete is disabled
because it has one assignment; tenant role Edit/Delete require the manage
tokens. 403: missing `hris.identity.role.read` redirects to `/403`; Create is
hidden without manage + permission read.

## Role detail {#tenant-admin-screen-role-detail}

**Route** `/admin/roles/[id]` · **Guard** `hris.identity.role.read` ·
**Reached from** a role name or **View role**.
**Fields.** Header shows role **name**, description (`—` if absent), **Back to
roles**, and for an editable tenant role **Edit role** and **Delete role**.
Summary card: **Code**, **Kind**, **Permissions** (`N permissions`),
**Assignments** (`N users`). **Permissions by module** groups each permission
key and label in module cards (for `HRIS-ROLE-002`: AUDIT, CONFIG, DOCUMENT,
HIRING, IDENTITY, MASTER, NUMBERING, ORG, REPORT, WORKFLOW, PLATFORM / EXPORT
entries totalling 23). System roles show the footer **System roles are shared
across every tenant and cannot be edited or deleted.** `LEAVE_HR_HEAD` shows
**Edit role** and a disabled **Delete role** with the in-use title. An empty
mapping shows **This role has no permissions.**
**States.** Loading: `admin/loading.tsx`. Empty: permission list empty text.
Error: unknown id renders the 404 page (**Page not found** / **The page you
are looking for does not exist.** / **Back to home**); failed mutations toast.
Disabled: Edit/Delete hidden for system roles; Delete disabled when in use.
403: missing `hris.identity.role.read` redirects to `/403`.

## Access scopes {#tenant-admin-screen-access}

**Route** `/admin/access` · **Guard** `hris.identity.access.manage` ·
**Navigation** Administration → Access scopes.
**Fields.** Header **New access grant**. Table columns **User** (name and
email), **Scope** (scope type label), **Target** (organization unit and
company labels or **Whole boundary**), **Effective from**, **Effective to**
(`—` when open), **Status** (**Effective**, **Scheduled**, **Expired**),
**Actions** (**Edit**). Seeded rows include the Tenant Admin (`Tenant` /
`Whole boundary` / Jan 1, 2024 / Effective), Auditor (`Tenant`), Platform
Admin (`Group` / `Whole boundary`), company roles (`Company` / `STC · STC`),
Manager (`Direct reports` / `STC · STC`) and Employee (`Own` / `STC · STC`).
Grant dialog **Grant access scope** / **Add an effective-dated scope for the
selected user.** fields: **User** (placeholder **Select a user**), **Scope
type** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`),
**Company** (placeholder **All tenant companies**; hint **Optional for
company, own and department scopes.**; only `STC · STC`), **Organization unit**
(placeholder **Select an organization unit**; hint **Required for department
scopes.**), **Effective from**, **Effective to** (hint **Leave blank for no end
date.**), **Cancel**, **Grant scope**. Update dialog edits the same fields
except the user and ends with **Save changes**.
**States.** Loading: `admin/loading.tsx`. Empty: **No access scopes yet.** with
**Create the first access grant.** Error: boundary or toast; `validation.scopeTarget`,
`validation.effectiveWindow`, `INVALID_SCOPE_COMPANY`,
`INVALID_SCOPE_ORG_UNIT`, and `errors.forbidden` for `GROUP` or out-of-scope
actors. Disabled: scopes outside the resolved boundary are not listed; GROUP
selection is accepted by the UI then refused by the server. 403: missing
`hris.identity.access.manage` redirects to `/403`.

## Audit log {#tenant-admin-screen-audit}

**Route** `/admin/audit` · **Guard** `hris.audit.read` · **Navigation**
Administration → Audit log.
**Fields.** Notice **Audit records are append-only and cannot be edited or
deleted.** Filters: **Actor** (people picker of the 12 seeded users, `Name ·
email`; **All actors**), **Action** (placeholder `e.g.
IDENTITY_USER_CREATED`), **Entity type** (placeholder `e.g. User`), **Entity
ID** (placeholder `Record ID`), **From**, **To**, **Apply filters**, **Clear**.
Table columns **Occurred**, **Actor** (name · email or `—`), **Action**,
**Entity** (`type · id`), **Details** (**Show details** / **Hide details**).
Expanded row shows **Reason**, **Request ID**, **IP address**, **Sensitive**
(**Yes** / **No**), and **Before** / **After** JSON snapshots or **No
snapshot**. Pagination **Previous** / **Next** with page number and an event
count label.
**States.** Loading: `admin/loading.tsx`. Empty: **No audit events match these
filters.** with **Adjust or clear the filters.** Error: invalid/expired cursor
shows **The pagination cursor expired; showing the first page.**; boundary for
server errors. Disabled: no edit or delete controls by design. 403: missing
`hris.audit.read` redirects to `/403`; data stays on tenant `STC`.

::: figure {#fig-ta-screen-audit src="assets/screenshots/en/desktop/admin-audit.webp" alt="Audit log screen with the actor, action, entity and date filters and the empty audit table state" caption="Audit log filters with the append-only notice and clean-seed empty state"}
:::

## Organization tree and master data {#tenant-admin-screen-organization}

**Route** `/organization` · **Guard** `hris.org.read`; the Master data tab
also needs `hris.master.read`; the Positions tab needs `hris.position.read`
(not held, so the tab is hidden and `?tab=positions` redirects `/403`) ·
**Navigation** People → Organization.
**Fields.** Tabs **Organization tree** and **Master data** only. Tree tab:
**New unit** (`hris.org.manage`); cards with unit name, code badge, type badge
(Division / Department / Team), occupancy (`N employees`) and status badge when
not active, **Edit** and **Archive**. Seeded tree: Engineering (`ENG`, Division,
12 employees) → Platform (`PLATFORM`, Department, 0) → Platform Team
(`PLATFORM_TEAM`, Team, 0); Engineering → Product (`PRODUCT`, Department, 0) →
Product Team (`PRODUCT_TEAM`, Team, 0). Unit dialog **New organization unit** /
**Add a division, department or team to the organization tree.** fields:
**Company** (select `STC · STC`), **Type**, **Code**, **Name**, **Parent unit**
(**No parent (root)** option), **Cancel**, **Create unit**. Edit dialog
**Edit organization unit** / **Update the unit details or move it under
another parent.** ends with **Save changes**. Master data tab: **Type** filter
(default Job family), **New value**, table columns **Code**, **Name**, **Rank**,
**Parent**, **Description**, **Status** with **Edit** and **Archive**. Master
dialog **New master value** / **Add a value for the selected master type.**
fields: **Code** (hidden in edit), **Rank** (whole number), **Name**,
**Description** (max 1000), **Parent value** (**No parent**), **Active**
switch, **Cancel**, **Create value** / **Save changes**. Archive opens the
confirmation **Archive this record?** / **Archive {name}? Archived records stay
in history but are hidden from active selection.** / **Cancel** / **Archive**.
**States.** Loading: `src/app/(app)/organization/loading.tsx`. Empty: **No
organization units yet**, **No master values for this type** (for example
Role category), each with helper text. Error: boundary or toast;
`ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`,
`MASTER_IN_USE`, `NOT_FOUND`, `VALIDATION_FAILED`,
`organization.field.invalidRank`. Disabled: write controls are hidden without
the matching manage token; Archive needs confirmation; Positions tab absent.
403: missing `hris.org.read` or opening master data without
`hris.master.read` redirects to `/403`.

::: figure {#fig-ta-screen-org-masters src="assets/screenshots/en/desktop/organization-masters.webp" alt="Organization master data tab with the type filter, New value button and job family master values table" caption="Organization master data tab with the Job family type filter"}
:::

## Reports catalog {#tenant-admin-screen-reports}

**Route** `/reports` · **Guard** `hris.report.view` · **Navigation** Reports →
Reports.
**Fields.** Sections grouped by module with headings **People**,
**Performance**, **Identity**, **Audit**. Each card shows report title, dotted
report key, filter count (`N filters`) and **Open report**. The four visible
definitions are:

- **People → Employee headcount** (`employee.headcount`, 9 filters) — visible
  because it requires `hris.report.view`.
- **Performance → Performance rating distribution**
  (`performance.rating_distribution`, 4 filters) — visible because it requires
  `hris.report.view`; marked sensitive for export.
- **Identity → Identity access review** (`identity.access_review`, 6 filters) —
  visible through `hris.identity.user.read` or `hris.audit.read`.
- **Audit → Audit events** (`audit.events`, 11 filters) — visible through
  `hris.audit.read`; marked sensitive for export.
  **States.** Loading: `src/app/(app)/reports/loading.tsx`. Empty: **No reports
  available** with **Your role does not currently include any report you may
  view.** Error: `reports/error.tsx` boundary. Disabled: not applicable. 403:
  missing `hris.report.view` redirects to `/403`.

## Report detail {#tenant-admin-screen-report-detail}

**Route** `/reports/[key]` · **Guard** `hris.report.view` plus the definition's
own permission · **Reached from** **Open report**.
**Fields.** Header report title, **Back to reports**, **Save view**
(`hris.report.view`), **Export** (`hris.report.export`; sensitive reports also
need `hris.export`, held). **Filters** card with only the report's supported
filters, **Apply filters**, **Reset**. Result line: row count (`N rows`) and
**As of {time}**. When fields are masked, the alert **Some fields are masked
for your role** lists omitted columns (**Values your role cannot read are
omitted: …**). **Saved views** card explains **Private views are personal.
Shared views evaluate your own scope when applied.**, lists each view with
name, **Private** / **Shared** / **Shared by another user**, updated time,
**Apply**, **Edit**, **Delete** for the owner, or **No saved views yet** /
**Save the current filters to reuse them later.** **Save view** dialog fields:
**View name** (placeholder `e.g. Active Jakarta staff`), **Visibility**
(**Private** / **Shared**), **Cancel**, **Save view** / **Save changes**;
sharing needs `hris.report.catalog.manage`. Export dialog fields: **Report**
(fixed on detail, selectable on Exports), **Format** (`CSV`, `HTML`),
**Cancel**, **Request export**. Results table caption **{report} results** with
column labels from the report definition. Delete view confirmation **Delete
saved view?** / **Delete "{name}"? This cannot be undone.** / **Delete view**.
**Per-report fields (visible definitions).**

- `employee.headcount` — filters **Organization unit ID**, **Status**,
  **Employment type ID**, **Date**, **As of date**, **From**, **To**, **Year**,
  **Period year**; columns **Month**, **Org Unit Id**, **Org Unit Code**, **Org
  Unit Name**, **Status**, **Employment Type Id**, **Employment Type Code**,
  **Headcount**; seed returns 1 row `2026-12 · ENG · Engineering · ACTIVE ·
FULL_TIME · 12`.
- `performance.rating_distribution` — filters **Cycle ID**, **Cycle**,
  **Organization unit ID**, **Company ID**; columns **Cycle Id**, **Cycle
  Name**, **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Rating**
  (masked: needs `hris.performance.cycle.read`), **Count**; seed returns 0
  rows and lists **Rating** in the masked alert.
- `identity.access_review` — filters **View**, **Type**, **Kind**, **Company
  ID**, **Expiring within days**, **Within days**; columns **Record Type**,
  **User Id**, **Name**, **Email**, **Status**, **Account Type**, **Roles**,
  **Role codes**, **Scopes**, **Scope Types**, **Company Ids**, **Expiring**,
  **Expires At**; seed returns 12 rows (one per demo user, including the
  Platform Admin's `GROUP` row and the Tenant Admin's `TENANT` row).
- `audit.events` — filters **Actor user ID**, **Actor**, **Action**, **Entity
  type**, **Entity**, **Entity ID**, **From**, **To**, **Date from**, **Date
  to**, **Limit**; columns **Audit Event Id**, **Occurred At**, **Action**,
  **Entity Type**, **Entity Id**, **Actor User Id**, **Company Id**, **Request
  Id**, **Sensitive**, **Before**, **After**; seed returns 0 rows and shows
  the empty state.
  **States.** Loading: `reports/[key]/loading.tsx`. Empty: **No rows match these
  filters** with **Adjust the filters or clear them to see the scoped data
  again.** and **Clear filters** when filters are active; **No saved views yet**.
  Error: unknown key renders the 404 page; filter errors show **Filters were not
  accepted** (`FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`);
  definition permission refusal redirects `/403`. Disabled: **Export** is
  disabled with a reason when the report cannot run, export permission is
  missing, or a sensitive report lacks `hris.export`. 403: missing
  `hris.report.view` or definition permission redirects to `/403`.

::: figure {#fig-ta-screen-report-detail src="assets/screenshots/en/desktop/reports-detail.webp" alt="Identity access review report detail with filters, saved views empty state and a twelve-row user access table" caption="Identity access review report detail with filters, saved views and twelve seeded rows"}
:::

## Exports {#tenant-admin-screen-exports}

**Route** `/exports` · **Guard** `hris.report.view` AND (`hris.report.export`
OR `hris.audit.read`) · **Navigation** Reports → Exports.
**Fields.** Header **Back to reports** and **Request export** (enabled because
`hris.report.export` is held and 4 reports are exportable; disabled reason text
shown when unavailable). Table caption **Export jobs** with columns **Report**
(title plus dotted key), **Format**, **Status** (**Queued**, **Running**,
**Ready**, **Failed**, **Expired**), **Rows**, **Requested**, **Expires**,
**Actions** (**Download**). Paging **Newer jobs** / **Older jobs** and a
**Showing {count} job(s)** label. Request export dialog: **Report** (select of
4 exportable reports; placeholder **Choose a report**), **Format** (CSV/HTML),
**Cancel**, **Request export**.
**States.** Loading: `exports/loading.tsx`. Empty: **No export jobs yet** with
**Request an export from a report or from this page.** and **Browse reports**.
Error: boundary; download errors **This export artifact has expired.**
(`EXPORT_EXPIRED`) or **The export artifact is not ready yet.**
(`EXPORT_NOT_READY`). Disabled: **Request export** disabled with
**requiresExportPermission** or **noReportsAvailable**; **Download** only for
**Ready** jobs. 403: missing `hris.report.view`, or missing both export and
audit tokens, redirects to `/403`.

## Notifications {#tenant-admin-screen-notifications}

**Route** `/notifications` · **Guard** active session (no permission token) ·
**Navigation** Work → Notifications and the top-bar bell.
**Fields.** Filter toggle **All** / **Unread only**, **Mark all read**
(disabled when unread count is 0). Each row: unread accent bar, subject (or
**Notification**), body (or **No message content.**), timestamp, **Unread** /
**Read** badge and **Mark read** for unread items. Pagination for older
notifications with **Previous** / **Next** and **Showing {count} notifications**.
**States.** Loading: `notifications/loading.tsx`. Empty: **No notifications**
with **You're all caught up. New alerts will appear here.** and **Back to
dashboard**; unread-only shows **No unread notifications** with **You have read
every notification.** and **Show all notifications**. Error:
`notifications/error.tsx` shows **Could not load notifications** / **Try
again**; a stale mark-read returns `errors.conflictState`. Disabled: **Mark
all read** disabled at zero unread. 403: session redirect to `/login`; a user
only sees their own notifications.

## Settings — Profile {#tenant-admin-screen-settings-profile}

**Route** `/settings/profile` · **Guard** active session (no permission token)
· **Reached from** the account/settings menu or `/settings`.
**Fields.** Card **Profile** / **Update your personal information.** fields:
**Name** (2–120 characters), **Email** (valid address; hint **Changing your
email may require verification.**), **Phone** (max 40), **Job title** (max
120), **Save profile**. The form validates with Zod and submits
`updateProfileAction` for the signed-in actor.
**States.** Loading: pending submit shows a spinner and disables **Save
profile**. Empty: phone and job title may be blank; name and email required.
Error: field errors from `validation.*`; `FormAlert` shows the coded server
message (for example `errors.emailInUse`). Disabled: button disabled while
saving. 403: no permission token; an expired session redirects to `/login`.

::: figure {#fig-ta-screen-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Settings profile form with Name, Email, Phone and Job title fields and a Save profile button" caption="Profile settings form"}
:::

## Settings — Password {#tenant-admin-screen-settings-password}

**Route** `/settings/password` · **Guard** active session.
**Fields.** Card **Password** / **Use a strong password you do not reuse.**
fields: **Current password**, **New password**, **Confirm new password**,
**Update password**. The new password is 8–128 characters and must match the
confirmation.
**States.** Loading: submitting spinner. Empty: all three fields required.
Error: mismatch `validation.passwordMismatch`, length
`validation.passwordLength`, wrong current password `errors.incorrectPassword`.
Disabled: submit disabled while pending. 403: session redirect to `/login`.

::: figure {#fig-ta-screen-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Settings password form with current, new and confirm password fields and an Update password button" caption="Password settings form"}
:::

## Settings — Appearance {#tenant-admin-screen-settings-appearance}

**Route** `/settings/appearance` · **Guard** active session.
**Fields.** Card **Appearance** / **Choose how the app looks.** controls:
**Theme** (**Light**, **Dark**, **System**), **Language** (**English** /
**Bahasa Indonesia**), **Color theme** with description **Choose a palette for
light and dark mode. The default is the Stripe-inspired palette.** and 38
generated radio options (Stripe default first, AMOLED, Aura, Ayu, Carbonfox,
Catppuccin variants, Cobalt2, Cursor, Dracula, Everforest, Flexoki, GitHub,
Gruvbox, Kanagawa, Lucent Orng, Material, Matrix, Mercury, Monokai, Night Owl,
Nord, One Dark, …).
**States.** Loading: controls reflect the current cookies. Empty: not
applicable. Error: invalid theme values are ignored; locale writes return
`ok: false` without changing the cookie. Disabled: not applicable. 403:
session redirect to `/login`.

::: figure {#fig-ta-screen-appearance src="assets/screenshots/en/desktop/settings-appearance.webp" alt="Settings appearance page with theme, language and colour theme controls" caption="Appearance settings page with 38 color themes"}
:::

## Settings — Security (2FA) {#tenant-admin-screen-settings-security}

**Route** `/settings/security` · **Guard** active session.
**Fields.** Card **Security** / **Protect your account with two-factor
authentication.** with **Two-factor authentication** status badge (**Enabled**
or **Disabled**) and **Enable 2FA** or **Disable 2FA**. Enable dialog step 1
shows **Confirm your password.** and a password field; step 2 shows **Scan
this QR code with your authenticator app.**, the manual secret **Or enter this
secret manually.**, **6-digit code** input and **Verify code**; after
verification the dialog lists backup codes with **Save these backup codes
somewhere safe. Each code works once.** Disable dialog asks for the current
password.
**States.** Loading: dialog buttons show a spinner while Better Auth responds.
Empty: not applicable. Error: wrong password **Your password is incorrect.**;
invalid code **That code is invalid.**; `twoFactorNotEnabled` when disabling
an account without 2FA. Disabled: 2FA is **Disabled** in the clean seed; the
enable button is active. 403: session redirect to `/login`.

## Self-service attendance {#tenant-admin-screen-me-attendance}

**Route** `/me/attendance` · **Guard** session-only direct URL (no redirect;
linked employee `STC-00002`) · **Navigation** none for this role.
**Fields.** **My attendance** / **Check in and out, review your attendance
history and submit correction requests.** The **Today** card shows the local
date in the `Asia/Jakarta` timezone; on the manual's frozen capture clock it
reads `2026-01-01 · Asia/Jakarta`,
**Check-in —**, **Check-out —**, **Worked 0 min**, **Late 0 min**, **Work mode**
(**At office (WFO)**, **Work from home (WFH)**), **Attendance photo** (hint
**A photo is required for this punch.**), **Latitude (optional)** / **Longitude
(optional)** with hint **Leave blank to use your device location. If the
browser blocks location, enter coordinates manually.**, and **Check-in** /
**Check-out** buttons. **Attendance history** and **Leave quota** sections are
absent because `hris.attendance.read` and `hris.leave.read` are not held.
::: figure {#fig-ta-me-attendance-mobile src="assets/screenshots/en/mobile/me-attendance.webp" alt="Mobile view of My attendance with the Today card showing 2026-01-01 · Asia/Jakarta" caption="My attendance at the mobile viewport (390 × 844)"}
:::
**States.** Loading: `me/attendance/loading.tsx`. Empty: if the email link is
broken, **No employee record linked** with **Your account is not linked to an
employee record. Contact HR to link it.** Error: client checks **Take or choose
a photo before punching.** and **Enter a valid latitude (-90 to 90) and
longitude (-180 to 180).**; location denial **Could not get your location.
Allow location access and try again.**; API errors `CORRECTION_WINDOW_EXPIRED`,
`GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`,
`WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED`. Disabled:
buttons show **Checking in...** / **Checking out...** while pending. 403: not
applicable (the page renders for any session with a linked employee); the Me
sidebar item remains hidden.

## Attendance corrections {#tenant-admin-screen-me-attendance-corrections}

**Route** `/me/attendance/corrections` · **Guard** session-only direct URL ·
**Navigation** none for this role.
**Fields.** Header **Attendance corrections** with description **Submit a
correction for a missing or incorrect punch and track its status.** and
**Back to my attendance**. Card **Request a correction** / **Tell us which
punch needs fixing and when it should have been.** fields: **Work date**,
**Correction type** (**Missing check-in**, **Missing check-out**, **Wrong
time**), **Proposed punch time**, **Reason**, **Submit correction**. Card **My
correction requests** table columns **Work date**, **Type**, **Status**,
**Reason**; empty text **No correction requests yet.**
**States.** Loading: `me/attendance/corrections/loading.tsx`. Empty: **No
correction requests yet.**; no linked employee shows **No employee record
linked**. Error: toast/FormAlert from `createCorrectionAction`
(`CORRECTION_ALREADY_EXISTS`, `CORRECTION_WINDOW_EXPIRED`,
`VALIDATION_FAILED`, `errors.forbidden`); success toast **Correction request
submitted.** Disabled: submit shows **Submitting...** while pending. 403: not
applicable for the seeded linked employee.

## Public career pages {#tenant-admin-screen-public}

**Routes** `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`,
`/careers/[tenant]/me/profile` · **Access** public pages; `/me/profile`
requires a session and only a `CANDIDATE` of that tenant sees candidate data.
**Fields and states.** The Tenant Admin session sees **Open positions** with
**Candidate area** and the empty card **No open positions** on the seeded
`STC` tenant. `/careers/STC/me/profile` shows **Candidate profile** with the
card **Candidate account required** — **This area is only available to
candidate accounts of this career portal.** Anonymous `/careers/foo.bar`
redirects 307 to `/login?next=…`; unknown or non-OPEN vacancy renders the 404
page. Full field and API details are in
[Public career portal](#tenant-admin-public-careers).

## Error and status pages {#tenant-admin-screen-errors}

**Routes** `/403`, the 404 not-found page, and segment error boundaries ·
**Reached when** a guard fails, a record is missing, or a server error is
thrown.
**Fields.** `/403`: large **403**, title **Access denied**, description **You
do not have permission to view this page.**, button **Back to dashboard**
(`/dashboard`). 404: **404**, title **Page not found**, description **The page
you are looking for does not exist.**, button **Back to home** (`/`). Error
boundary: title **Something went wrong**, description **An unexpected error
occurred. Try again.**, button **Try again**. Loading: route skeletons such as
`admin/loading.tsx`, `reports/loading.tsx`, `exports/loading.tsx`,
`notifications/loading.tsx`, `organization/loading.tsx`.
**States.** `/403` is public in `proxy.ts` so it renders without a session. A
page guard redirects to `/403`; `requireActor` redirects to `/login` when there
is no session; unknown `/admin/roles/[id]` and `/reports/[key]` render 404.
500-class failures render the boundary with **Try again** and are logged with
the request id.
