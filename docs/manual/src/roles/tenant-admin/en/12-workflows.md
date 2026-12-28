# Daily workflows {#tenant-admin-workflows}

This chapter walks through the tasks a Tenant Admin performs day to day. Each
section lists the steps, the screen fields that matter, the permission token
behind the action and the states you can meet. Figures use the seeded `STC`
demo data captured for this edition by the frozen-clock harness.

## Sign in and orient {#tenant-admin-daily}

1. Open `/login` and sign in with `tenant.admin@example.com` and password
   `password`.
2. The app redirects to `/dashboard`. Confirm the four cards: **Total users**
   (12), **Active users** (12), **Pending approval** (0) and **Roles** (12).
3. Use the two charts — **Users by role** and **User growth (30 days)** — to
   orient on the seeded dataset; the recent-users table lists five accounts
   with **Name**, **Role**, **Status** and **Created**.
4. Open **Recent users** or **View all users** to jump to `/admin/users`.
5. The sidebar shows five groups for this role: **Home**, **People**
   (**Organization**), **Work** (**Notifications**), **Reports** (**Reports**,
   **Exports**) and **Administration** (**Users**, **Roles**, **Access
   scopes**, **Audit log**). The account menu holds **Profile**, **Password**,
   **Appearance** and **Security**.
6. Switch locale with the language control in the top bar; the choice is
   stored in the `locale` cookie and persists across pages.

::: figure {#fig-ta-dashboard src="assets/screenshots/en/desktop/dashboard-annotated.annotated.webp" alt="Dashboard with the four summary cards boxed as region 1, the sidebar boxed as region 2 and a label marking the recent users table" caption="Dashboard overview with summary cards (1), the tenant sidebar (2) and recent users"}
:::

::: callout {type="tip" title="Deterministic view"}
The manual screenshots fix `theme=light`, `color-theme=default` and the page
locale so figures are reproducible. Your own browser may show a different
colour theme from **Settings → Appearance**. The dashboard query in this build
aggregates the seeded dataset (all 12 seeded accounts belong to `STC`), so the
counters reflect the demo baseline.
:::

## Provision and maintain tenant user accounts {#tenant-admin-identity-tasks}

1. Open **Administration → Users** (`/admin/users`).
2. Filter with **Search users**, **Status** (`All statuses`, `Pending
activation`, `Active`, `Suspended`, `Revoked`) and **Account type** (all 12
   account types, including `Candidate`), then choose **Apply filters**;
   **Clear** resets them.
3. Choose **Create user**. Fill **Employee** (optional link; choosing the
   linked employee fills name and email), **Name** (2–120 characters),
   **Email** (valid address), **Account type**, **Companies** (checkbox list;
   only the `STC` company is offered), **Roles** (checkbox list; empty assigns
   the default Employee role) and **Initial password** (optional, 8–128
   characters; the account stays `PENDING_ACTIVATION` until activated).
4. On the row menu use **Edit** to change **Name**, **Email**, **Account type**
   and **Job title**; **Activate**, **Suspend** or **Revoke** to change status;
   **Assign role** and **Revoke role** for effective-dated role assignments.
   Suspend and Revoke open confirmation dialogs and delete the target's
   sessions immediately.
5. The **Employee** column shows `••••` for every linked employee except the
   signed-in account, whose own code `STC-00002` is visible. The row menu has
   no **Impersonate** action and the **Active impersonation sessions** card is
   absent because the role lacks `hris.identity.impersonate`.
6. Refusals to expect: editing, suspending or revoking a `PLATFORM_ADMIN`
   target returns `errors.forbidden`; assigning role `HRIS-ROLE-001` is
   refused; assigning a role to your own account returns
   `SELF_ESCALATION_FORBIDDEN`; status actions are hidden for self and
   changing own account type returns `CANNOT_MODIFY_SELF`.

::: table {#tbl-ta-user-actions caption="User row actions and guarding tokens"}

| Action                      | Shown when                                                        | Server action and token                        |
| --------------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| Edit user                   | `hris.identity.user.manage`                                       | `updateIdentityUserAction`                     |
| Activate / Suspend / Revoke | manage token and not self; current-state filters hide no-op items | `setIdentityUserStatusAction`                  |
| Assign role / Revoke role   | `hris.identity.role.manage`; Revoke disabled without open roles   | `assignUserRoleAction`, `revokeUserRoleAction` |
| Impersonate                 | Never for this role (missing `hris.identity.impersonate`)         | `startImpersonationAction` refused             |
| Refresh                     | `hris.identity.user.read`                                         | `refreshIdentityUsersAction`                   |

:::

::: figure {#fig-ta-users src="assets/screenshots/en/desktop/admin-users-annotated.annotated.webp" alt="Users screen with the filter panel boxed as 1, the user table boxed as 2 and an arrow to the Create user button" caption="Users list with filters (1), tenant account table (2) and Create user"}
:::

::: callout {type="warning" title="Masked employee links and protected accounts"}
The Tenant Admin holds no `hris.employee.update`, so employee labels in the
users table are masked (`••••`) except for the signed-in account's own
`STC-00002`. This is intentional field masking, not missing data. Platform
Admin accounts are protected from non-platform actors: the server refuses
updates, status changes and `HRIS-ROLE-001` assignments even if the control is
visible in the row menu.
:::

## Manage roles and permission mappings {#tenant-admin-rbac-tasks}

1. Open **Administration → Roles** (`/admin/roles`). The table lists **Name**,
   **Code**, **Kind** (`System` or `Tenant`), **Description**, **Permissions**
   count and **Users** assignment count across 12 roles: the 11 shared system
   roles (`HRIS-ROLE-001` … `HRIS-ROLE-011`) and the `STC` tenant role
   `LEAVE_HR_HEAD`.
2. Choose any role name or **View role** to open `/admin/roles/[id]`. The
   detail card shows **Code**, **Kind**, **Permissions** (`N permissions`) and
   **Assignments** (`N users`), followed by **Permissions by module** grouped
   and sorted by module and token key.
3. Create a tenant-local role with **Create role**: **Code** must match
   `CUSTOM_` plus 2–48 uppercase letters, numbers or underscores, **Name** is
   2–120 characters, **Description** is optional up to 500 characters, and the
   **Permissions** picker requires at least one permission (searchable list
   with a **N selected** counter). The button is shown only when the actor
   holds both `hris.identity.role.manage` and `hris.identity.permission.read`.
4. Edit or delete a tenant role from the list or detail page. A role assigned
   to at least one user shows **Delete role** disabled with the title **This
   role is assigned to users and cannot be deleted.** and the server returns
   `roleInUse`. The seeded `LEAVE_HR_HEAD` role has one user assignment
   (`hr.head@example.com`), so its Delete button is disabled.
5. System roles show no Edit or Delete control and the detail footer
   **System roles are shared across every tenant and cannot be edited or
   deleted.** The server returns `immutableRole` if the action is forced.
   Editing a tenant role the actor holds cannot add permissions the actor
   lacks: `SELF_ESCALATION_FORBIDDEN`.

::: figure {#fig-ta-roles src="assets/screenshots/en/desktop/admin-roles-annotated.annotated.webp" alt="Roles screen with the roles table boxed as 1 and an arrow to the Create role button" caption="Roles list with system and tenant roles and Create role"}
:::

::: figure {#fig-ta-roles-mobile src="assets/screenshots/en/mobile/admin-users.webp" alt="Mobile view of the Users screen with the hamburger menu, filter panel and stacked user table" caption="Users screen at the mobile viewport (390 × 844)"}
:::

## Grant and update access scopes {#tenant-admin-access-tasks}

1. Open **Administration → Access scopes** (`/admin/access`). The table shows
   **User**, **Scope**, **Target**, **Effective from**, **Effective to**,
   **Status** (`Effective`, `Scheduled`, `Expired`) and **Actions** (**Edit**)
   for 12 seeded scopes. The Tenant Admin row is `Tenant` / `Whole boundary`;
   other rows are `Company` (`STC · STC`), `Own` (`STC · STC`), `Direct
reports` (`STC · STC`) and the Platform Admin `Group` / `Whole boundary`.
2. Choose **New access grant**. Pick the **User** (12 users in tenant `STC`),
   **Scope type** (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`,
   `GROUP`), optional **Company** (placeholder **All tenant companies**;
   only the `STC` company is offered), optional **Organization unit**
   (**Required for department scopes.**), **Effective from** and optional
   **Effective to** (**Leave blank for no end date.**).
3. Scope targets follow the rules below; an invalid target returns
   `validation.scopeTarget`, an inverted or equal window returns
   `validation.effectiveWindow`, and an unknown company or unit returns
   `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT`.
4. The Tenant Admin can grant `OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`
   and `TENANT` scopes. Choosing `GROUP` is refused with `errors.forbidden`
   because the actor does not hold a `GROUP` scope; company and org-unit
   targets outside the actor's `STC` scope are also refused.
5. **Update access scope** edits the same fields except the user; effective
   from defaults to now when blank and the window is validated on the server.

::: table {#tbl-ta-scope-rules caption="Scope type target rules"}

| Scope type     | Target requirement                                                                       |
| -------------- | ---------------------------------------------------------------------------------------- |
| OWN            | `companyId` optional; no org unit; resolves to the actor's employee record               |
| DIRECT_REPORTS | `companyId` optional; resolves to active PRIMARY reports of the actor's employee record  |
| DEPARTMENT     | `orgUnitId` required and must belong to the user's tenant; company derived from the unit |
| COMPANY        | `companyId` optional; empty means all tenant companies                                   |
| TENANT         | Whole tenant boundary; no company or org unit target                                     |
| GROUP          | Whole group boundary; refused for this role (actor lacks GROUP scope)                    |

:::

::: figure {#fig-ta-access src="assets/screenshots/en/desktop/admin-access-annotated.annotated.webp" alt="Access scopes screen with the scopes table boxed as 1 and an arrow to the New access grant button" caption="Access scopes table with effective-dated tenant grants"}
:::

## Query the audit log {#tenant-admin-audit-tasks}

1. Open **Administration → Audit log** (`/admin/audit`). The notice reads
   **Audit records are append-only and cannot be edited or deleted.**
2. Filter with **Actor** (12 seeded users, displayed `Name · email`; **All
   actors** by default), **Action** (placeholder `e.g.
IDENTITY_USER_CREATED`), **Entity type** (`e.g. User`), **Entity ID**
   (`Record ID`), **From**, **To**, then **Apply filters**; **Clear** resets.
3. The clean seed has zero audit rows: the page shows **No audit events match
   these filters.** with **Adjust or clear the filters.** Actions you perform
   as Tenant Admin (for example create a user, assign a role, grant a scope,
   edit organization data or request an export) append audit events visible
   here on the next request.
4. Results show **Occurred**, **Actor**, **Action**, **Entity** and
   **Details**. **Show details** expands **Reason**, **Request ID**, **IP
   address**, **Sensitive** (`Yes` / `No`) and **Before** / **After** JSON
   snapshots (or **No snapshot**), with pagination **Previous** / **Next** and
   an event count label. An expired cursor shows **The pagination cursor
   expired; showing the first page.**
5. Audit reads are bound to tenant `STC`; events from `TCN` or `TCL` are
   never visible to this session.

## Maintain the organization tree and master data {#tenant-admin-org-tasks}

1. Open **People → Organization** (`/organization`). Only two tabs render for
   this role: **Organization tree** and **Master data** (the Positions tab
   needs `hris.position.read`, which is not held; `/organization?tab=positions`
   redirects to `/403`).
2. **Organization tree** shows the seeded hierarchy: **Engineering** (`ENG`,
   Division, 12 employees) → **Platform** (`PLATFORM`, Department) →
   **Platform Team** (`PLATFORM_TEAM`, Team) and **Product** (`PRODUCT`,
   Department) → **Product Team** (`PRODUCT_TEAM`, Team). **New unit** opens
   **New organization unit** with **Company**, **Type** (Division, Department,
   Team), **Code**, **Name** and **Parent unit** (**No parent (root)**). Each
   card has **Edit** and **Archive**; Archive opens the confirmation **Archive
   this record?** and archived records remain in history but leave active
   selection.
3. **Master data** shows a **Type** filter (Job family, Role category, Level,
   Grade, Employment type, Employment status), **New value**, and table
   columns **Code**, **Name**, **Rank**, **Parent**, **Description**, **Status**
   with **Edit** and **Archive**. The seeded type counts are 2 Job family,
   4 Level, 4 Grade, 2 Employment type, 6 Employment status; **Role category**
   has no seeded values and shows **No master values for this type**.
4. Error codes to expect: `ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED` (max depth
   config `ORGANIZATION.max_org_depth` = 5), `ORG_UNIT_CODE_CONFLICT`,
   `MASTER_IN_USE`, `NOT_FOUND`, `VALIDATION_FAILED`.

::: figure {#fig-ta-org src="assets/screenshots/en/desktop/organization-annotated.annotated.webp" alt="Organization page with the tabs boxed as 1, an arrow to the New unit button and a label marking the tree hierarchy" caption="Organization tree tab with New unit and the tenant hierarchy"}
:::

::: table {#tbl-ta-master-types caption="Seeded master value types and values"}

| Type filter label | Type code           | Seeded values                 |
| ----------------- | ------------------- | ----------------------------- |
| Job family        | `JOB_FAMILY`        | 2 (`ENGINEERING`, `PEOPLE`)   |
| Role category     | `ROLE_CATEGORY`     | 0 (empty state for this type) |
| Level             | `LEVEL`             | 4                             |
| Grade             | `GRADE`             | 4                             |
| Employment type   | `EMPLOYMENT_TYPE`   | 2                             |
| Employment status | `EMPLOYMENT_STATUS` | 6                             |

:::

## Browse reports, save views and request exports {#tenant-admin-report-tasks}

1. Open **Reports → Reports** (`/reports`). Four reports are visible in four
   module sections: **People → Employee headcount** (`employee.headcount`, 9
   filters), **Performance → Performance rating distribution**
   (`performance.rating_distribution`, 4 filters), **Identity → Identity access
   review** (`identity.access_review`, 6 filters) and **Audit → Audit events**
   (`audit.events`, 11 filters). **Open report** opens `/reports/[key]`.
2. On a report detail page, complete the **Filters** card (only that report's
   supported fields are rendered), choose **Apply filters** or **Reset**, and
   review the row count and **As of {time}**. The seeded baseline returns
   12 rows for Identity access review, 1 row for Employee headcount and 0 rows
   for Performance rating distribution and Audit events.
3. Choose **Save view** to store the current filter combination under **View
   name** and **Visibility** (**Private** or **Shared**). Sharing requires
   `hris.report.catalog.manage`, which this role holds. Shared views evaluate
   the viewer's own scope when applied. Owners can **Edit** or **Delete** a
   view; deleting opens the **Delete saved view?** confirmation.
4. Choose **Export** on a report (or **Request export** on `/exports`), pick
   **Format** `CSV` or `HTML` and submit. The dialog says **Choose a format.
   The job runs in the background and appears in Exports.** and a toast
   confirms **Export requested. Track progress in Exports.** Both sensitive
   visible reports (`performance.rating_distribution`, `audit.events`) are
   exportable because the role holds `hris.export`.
5. `/exports` lists jobs with **Report**, **Format**, **Status** (`Queued`,
   `Running`, `Ready`, `Failed`, `Expired`), **Rows**, **Requested**,
   **Expires** and **Download**. The clean seed shows **No export jobs yet**
   with **Request an export from a report or from this page.** and **Browse
   reports**.

::: figure {#fig-ta-reports src="assets/screenshots/en/desktop/reports-catalog-annotated.annotated.webp" alt="Reports catalog with the first report card boxed as 1 and a label noting sections grouped by module" caption="Reports catalog grouped by module with four tenant-visible reports"}
:::

::: callout {type="warning" title="Exports are asynchronous and expire"}
A requested export is a background job processed by the `export.process`
worker. A job that is still `Queued` or `Running` cannot be downloaded
(`EXPORT_NOT_READY`); an expired artifact cannot be downloaded either
(`EXPORT_EXPIRED`). Download tokens are HMAC-signed and time-limited; use
`/api/v1/files/[token]` without a session only with a valid token.
:::

## Read and clear notifications {#tenant-admin-notification-tasks}

1. Open the bell in the top bar or **Work → Notifications** (`/notifications`).
2. Use **All** / **Unread only** to filter; **Mark all read** is disabled when
   the unread count is zero.
3. Each row shows an unread accent bar, the subject (or **Notification**), the
   body (or **No message content.**), a timestamp, an **Unread** or **Read**
   badge and a **Mark read** button for unread items.
4. The clean seed has no notifications, so the page shows **No notifications**
   with **You're all caught up. New alerts will appear here.** and **Back to
   dashboard**; in unread-only mode it shows **No unread notifications** with
   **You have read every notification.** Rows appear when an in-app template
   matches an event.

::: figure {#fig-ta-notifications src="assets/screenshots/en/desktop/notifications-annotated.annotated.webp" alt="Notifications screen with the All and Unread only filter boxed as 1 and the empty panel boxed as 2" caption="Notifications page with filters and empty state"}
:::

## Update profile, password, appearance and two-factor authentication {#tenant-admin-settings-tasks}

1. **Settings → Profile** (`/settings/profile`): change **Name**, **Email**,
   **Phone** and **Job title**, then **Save profile**. Name is 2–120
   characters; email must be valid and unique; changing email may require
   verification. The success toast is **Profile updated.**
2. **Settings → Password** (`/settings/password`): enter **Current password**,
   **New password** and **Confirm new password**. The new password is 8–128
   characters and must match the confirmation. Success is **Password updated.**
3. **Settings → Appearance** (`/settings/appearance`): choose **Theme**
   (`Light`, `Dark`, `System`), **Language** (`English` / `Bahasa Indonesia`)
   and a **Color theme** (38 generated palettes; default Stripe). Changes are
   stored as cookies and the language also changes the interface immediately.
4. **Settings → Security** (`/settings/security`): the card shows **Two-factor
   authentication** with **Disabled** in the seed and **Enable 2FA**. Enabling
   asks **Confirm your password.**, then shows the QR code, manual secret,
   **6-digit code** input and **Verify code**, followed by single-use backup
   codes. **Disable 2FA** confirms the current password. Two-factor is disabled
   in the seed.

::: figure {#fig-ta-security src="assets/screenshots/en/desktop/settings-security-annotated.annotated.webp" alt="Security settings screen with the two-factor card boxed as 1 and a two-factor authentication label" caption="Security settings with two-factor authentication disabled"}
:::

::: callout {type="danger" title="Backup codes are shown once"}
When two-factor is enabled, the dialog lists backup codes and warns that each
code works once. Copy them to a safe place before closing the dialog; they are
not displayed again. Disabling 2FA requires the current password.
:::

## Self-service attendance and correction requests {#tenant-admin-self-attendance-tasks}

1. Open `/me/attendance` directly. The page has no permission redirect; it
   resolves the linked employee `STC-00002`. Without `hris.attendance.read`
   the **Attendance history** section is hidden; without `hris.leave.read` the
   **Leave quota** section and **Correction requests** link are hidden.
2. The **Today** card shows the local date in the `Asia/Jakarta` timezone;
   on the manual's frozen capture clock it reads `2026-01-01 · Asia/Jakarta`,
   then **Not punched**, **Check-in —**, **Check-out —**,
   **Worked 0 min**, **Late 0 min**, **Work mode** (`At office (WFO)` or
   `Work from home (WFH)`), **Attendance photo** (a photo is required for
   this punch), optional **Latitude (optional)** / **Longitude (optional)**
   with hint text, and **Check-in** / **Check-out** buttons. Punching uses
   `POST /api/v1/attendance/check-in` or `/check-out` with an
   `Idempotency-Key`; errors include `CORRECTION_WINDOW_EXPIRED`,
   `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`,
   `WFH_QUOTA_EXCEEDED`, `NO_OPEN_CHECK_IN`, `CAMERA_PERMISSION_REQUIRED` and
   the client-side coordinate/photo checks.
3. Open `/me/attendance/corrections` directly (or follow the **Correction
   requests** link when it is visible). **Request a correction** asks for
   **Work date**, **Correction type** (`Missing check-in`, `Missing check-out`,
   `Wrong time`), **Proposed punch time** and **Reason**, then **Submit
   correction**. Success shows **Correction request submitted.**
4. **My correction requests** lists **Work date**, **Type**, **Status**
   (`Pending`, `Approved`, `Rejected`, `Returned`, `Cancelled`) and **Reason**;
   on the clean seed it shows **No correction requests yet.** The **Back to my
   attendance** link returns to `/me/attendance`.

::: figure {#fig-ta-me-attendance-desktop src="assets/screenshots/en/desktop/me-attendance.webp" alt="My attendance screen at the desktop viewport with the Today card showing 2026-01-01 · Asia/Jakarta, Work mode, Attendance photo and Check-in controls" caption="Self-service attendance on the frozen clock (2026-01-01 · Asia/Jakarta)"}
:::

::: callout {type="note" title="Why these pages are reachable without Me navigation"}
The `Me` sidebar group is hidden because the role holds neither
`hris.self.read` nor `hris.attendance.read`, but the two attendance pages do
not redirect on those tokens. They are session-only self-service surfaces
bound to the linked employee; keep them in onboarding notes even though they
do not appear in the sidebar or the static coverage page list.
:::

## Tenant administration APIs {#tenant-admin-api-tasks}

Configuration entries, workflow definitions, hiring-portal configuration,
organization units, master values and documents are managed through `/api/v1`
in this build (there is no dedicated admin screen for them). All mutations
need the session cookie and a fresh `Idempotency-Key` header or
`client_request_id` body field. Examples use the seeded `STC` tenant.

```json
POST /api/v1/config
Idempotency-Key: <fresh key>
{
  "area": "ATTENDANCE",
  "key": "late_tolerance_minutes",
  "value": 10,
  "reason": "Pilot tolerance for STC"
}
```

1. **Configuration** — `GET /api/v1/config` lists 35 current keys (with
   `area`, `key`, `companyId`, `limit`, `cursor`); `GET
/api/v1/config?area=…&key=…` reads one value; `POST /api/v1/config` appends
   a new effective-dated row and audits `CONFIG_UPDATED`. Reads resolve
   company override → tenant entry → code default. Unknown areas return
   `422 VALIDATION_FAILED` with `area: invalid_config_area`.
2. **Workflow definitions** — `GET /api/v1/workflow-definitions` returns the
   five tenant definitions (`LEAVE_REQUEST`, `ATTENDANCE_CORRECTION`,
   `EMPLOYMENT_EVENT`, `PAYROLL_ADJUSTMENT`, `DEVELOPMENT_PLAN`). `POST
/api/v1/workflow-definitions` upserts a definition by `type` and validated
   `config` JSON containing `steps` (`key`, `mode`, `approverSource`,
   optional `roleCode`, `slaHours`, `escalateAfterHours`) and
   `allowSelfApproval`; invalid definitions return `VALIDATION_FAILED` with
   the failing path and valid writes audit `WORKFLOW_DEFINITION_UPDATED`.
   `GET /api/v1/workflows/[instanceId]` is readable for this role through
   `hris.workflow.config` or `hris.audit.read`; starting, cancelling,
   delegating or deciding instances needs tokens or task ownership the role
   does not hold.
3. **Hiring-portal settings** — `GET /api/v1/hiring/config` returns
   `sources`, `defaultPipeline` and `publicStageLabels`. `PATCH
/api/v1/hiring/config` updates `sources` and `defaultPipeline` (requires
   `hris.config.manage`, which the role holds) and `publicStageLabels`
   (requires `hris.hiring.portal.manage`, also held). The default sources are
   `CAREER_PORTAL`, `REFERRAL`, `JOB_BOARD`, `SOCIAL`, `OTHER`; the default
   pipeline is `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`,
   `USER_REVIEW`, `OFFER`, `HIRED`; default public stage labels are `applied:
Diterima`, `screening: Sedang ditinjau`, `interview: Wawancara`, `offer:
Penawaran`, `hired: Diterima kerja`, `rejected: Belum sesuai`, `withdrawn:
Dibatalkan`. An empty source list or missing `APPLIED`/`HIRED` stage
   returns `VALIDATION_FAILED` / `PIPELINE_CONFIG_INVALID`.
4. **Organization and master data** — `GET /api/v1/organization/tree`,
   `POST /api/v1/organization/units`, `PATCH
/api/v1/organization/units/[unitId]`, `GET/POST
/api/v1/job-definitions`, `PATCH /api/v1/job-definitions/[id]` mirror the
   screen validations. `GET /api/v1/job-definitions` requires a valid `type`
   (`JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`, `EMPLOYMENT_TYPE`,
   `EMPLOYMENT_STATUS`); an unknown type returns 422.
5. **Documents** — `GET/POST /api/v1/documents`, `GET
/api/v1/documents/[id]`, `POST /api/v1/documents/[id]/versions`, `POST
/api/v1/documents/[id]/archive` and `POST
/api/v1/documents/[id]/download-token` use `hris.document.read`,
   `hris.document.upload` and `hris.document.manage`. Uploads accept the
   allowed MIME types, are bounded by `DOCUMENTS.max_upload_mb` (10 MB) and
   support employee-bound or tenant entities; archives honour legal hold and
   current-version rules.

::: callout {type="note" title="Configuration and workflow details"}
Chapter [Tenant capabilities](#tenant-admin-capabilities) lists the seeded
configuration keys, workflow definition fields, hiring config defaults,
document rules and service-only surfaces.
:::

## Cross-module handoffs {#tenant-admin-handoffs}

::: table {#tbl-ta-handoffs caption="Tenant Admin actions and their downstream effects"}

| Action                       | Downstream effect                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| Create user / assign role    | Effective role assignments change the permission set on the next request; new sessions inherit it |
| Suspend or revoke user       | All target sessions are deleted immediately; sign-in is refused until reactivated                 |
| Grant or update access scope | Employee lists, reports, audit filters and document scope resolve to the new boundary             |
| Create or edit tenant role   | Users assigned the role receive the updated permission set on the next request                    |
| Delete unused tenant role    | Role disappears from lists and pickers; assigned roles cannot be deleted                          |
| Edit organization tree       | Positions and employee placements reference units; archiving hides them from active selects       |
| Create or edit master value  | Positions and people screens offer the value in Job family, Level and Grade pickers               |
| Update config entry          | Modules read the latest effective value at request time; audit records `CONFIG_UPDATED`           |
| Upsert workflow definition   | New leave/correction/event runs use the active definition; open instances keep their snapshot     |
| Update hiring-portal config  | Public stage labels change for candidate applications; audit records `CONFIG_UPDATED`             |
| Request report export        | Queued `ReportExportJob` appears in `/exports`; worker produces CSV/HTML; download token expires  |
| Save a shared view           | Other users with the report permission can apply it; it evaluates their own scope                 |
| Submit attendance correction | Creates a correction request for `STC-00002` and routes it through the correction workflow        |
| Update profile or password   | Session user changes immediately; email change clears verification and triggers a mail attempt    |
| Enable or disable 2FA        | Better Auth stores the factor; subsequent sign-ins require a TOTP or backup code                  |

:::
