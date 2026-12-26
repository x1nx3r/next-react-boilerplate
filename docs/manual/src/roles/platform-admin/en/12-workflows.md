# Daily workflows {#platform-admin-workflows}

This chapter walks through the tasks a Platform Admin performs day to day. Each section lists the steps, the screen fields that matter, the permission token behind the action and the states you can meet. Figures use the seeded demo data captured for this edition.

## Sign in and orient {#platform-admin-daily}

1. Open `/login` and sign in with `platform@example.com` and password `password`.
2. The app redirects to `/dashboard`. Confirm the four cards: **Total users** (12), **Active users** (12), **Pending approval** (0) and **Roles** (12).
3. Use the two charts to confirm role distribution and 30-day growth; both read seeded demo data.
4. Open **Recent users** or **View all users** to jump to `/admin/users`.
5. Switch locale with the language control in the top bar; the choice is stored in the `locale` cookie and persists across pages.

::: figure {#fig-pa-dashboard src="assets/screenshots/en/desktop/dashboard-annotated.annotated.webp" alt="Dashboard with four summary cards boxed as region 1, the sidebar boxed as region 2 and a label marking the recent users table" caption="Dashboard overview with the summary cards (1), sidebar (2) and recent users"}
:::

::: callout {type="tip" title="Deterministic view"}
The manual screenshots fix `theme=light`, `color-theme=default` and the page locale so figures are reproducible. Your own browser may show a different colour theme from **Settings → Appearance**.
:::

## Provision and maintain user accounts {#platform-admin-identity-tasks}

1. Open **Administration → Users** (`/admin/users`).
2. Filter with **Search users**, **Status** and **Account type**, then choose **Apply filters**; **Clear** resets them.
3. Choose **Create user**. Fill **Employee** (optional link; fills name and email from the employee), **Name**, **Email**, **Account type**, **Companies**, **Roles** (empty means the default Employee role) and **Initial password** (optional, at least 8 characters; the account stays pending until activated).
4. On the row menu use **Edit** to change contact details or account type, **Activate**, **Suspend** or **Revoke** to change status, **Assign role** / **Revoke role** for effective-dated role assignments, and **Impersonate** for an active target.
5. Suspend and revoke open a confirmation dialog and immediately delete the target's sessions.

::: table {#tbl-pa-user-actions caption="User row actions and guarding tokens"}

| Action                      | Shown when                                                           | Server action and token                        |
| --------------------------- | -------------------------------------------------------------------- | ---------------------------------------------- |
| Edit user                   | `hris.identity.user.manage`                                          | `updateIdentityUserAction`                     |
| Activate / Suspend / Revoke | manage token and not self; filters prevent no-op states              | `setIdentityUserStatusAction`                  |
| Assign role / Revoke role   | `hris.identity.role.manage`                                          | `assignUserRoleAction`, `revokeUserRoleAction` |
| Impersonate                 | PLATFORM_ADMIN or TENANT_ADMIN account type, target ACTIVE, not self | `startImpersonationAction`                     |
| Refresh                     | `hris.identity.user.read`                                            | `refreshIdentityUsersAction`                   |

:::

::: figure {#fig-pa-users src="assets/screenshots/en/desktop/admin-users-annotated.annotated.webp" alt="Users screen with the filter panel boxed as 1, the user table boxed as 2 and an arrow to the Create user button" caption="Users list with filters (1), account table (2) and Create user"}
:::

::: callout {type="warning" title="Impersonation is time-boxed and audited"}
The dialog requires a reason of 5–500 characters, a duration of 1–60 minutes and a mode (`READ_ONLY` by default or `READ_WRITE`). Starting a session writes `IMPERSONATION_STARTED` to the audit log and shows a banner. Read-only sessions reject every mutation. Stop the session from the active sessions card or the impersonation banner; stopping writes `IMPERSONATION_STOPPED`.
:::

## Manage roles and permission mappings {#platform-admin-rbac-tasks}

1. Open **Administration → Roles** (`/admin/roles`). The table lists **Name**, **Code**, **Kind** (`System` or `Tenant`), **Description**, **Permissions** count and **Users** count.
2. Choose any role name to open `/admin/roles/[id]`. The detail page groups permissions by module.
3. Create a tenant-local role with **Create role**: **Code** must start with `CUSTOM_` (uppercase letters, numbers, underscores), **Name** is lowercase letters, numbers and underscores, and at least one permission is required.
4. Edit or delete a tenant role from the list or detail page. A role that is still assigned to users cannot be deleted (`roleInUse`).
5. System roles are shared across tenants; their detail page shows **System roles are shared across every tenant and cannot be edited or deleted**, and no edit or delete control.

::: figure {#fig-pa-roles src="assets/screenshots/en/desktop/admin-roles-annotated.annotated.webp" alt="Roles screen with the roles table boxed as 1 and an arrow to the Create role button" caption="Roles list with tenant role actions and Create role"}
:::

::: callout {type="warning" title="Protected roles"}
The eleven canonical roles (`HRIS-ROLE-001` to `HRIS-ROLE-011`) and the tenant role `LEAVE_HR_HEAD` are seeded. Server commands refuse `SELF_ESCALATION_FORBIDDEN` if you try to grant yourself roles or permissions, and refuse `immutableRole` / `defaultRole` for protected roles.
:::

## Grant and update access scopes {#platform-admin-access-tasks}

1. Open **Administration → Access scopes** (`/admin/access`). Each row shows the **User**, **Scope**, **Target**, **Effective from**, **Effective to**, derived **Status** (`Effective`, `Scheduled`, `Expired`) and an **Edit** action.
2. Choose **New access grant**. Pick the **User**, **Scope type**, optional **Company** and **Organization unit**, then **Effective from** and optional **Effective to**.
3. Scope targets follow the rules below; an invalid combination returns `validation.scopeTarget` and an inverted window returns `validation.effectiveWindow`.
4. The seed grants every demo user one scope: `Group` for `platform@example.com`, `Tenant` for the tenant admin and auditor, `Company` for company roles, `Own` for the employee and `Direct reports` for the manager.

::: table {#tbl-pa-scope-rules caption="Scope type target rules"}

| Scope type     | Target requirement                                                                      |
| -------------- | --------------------------------------------------------------------------------------- |
| OWN            | `companyId` optional; no org unit required; resolves to the actor's employee record     |
| DIRECT_REPORTS | `companyId` optional; resolves to active PRIMARY reports of the actor's employee record |
| DEPARTMENT     | `orgUnitId` required and must belong to the user's tenant; optional company             |
| COMPANY        | `companyId` optional; empty means all tenant companies                                  |
| TENANT         | Whole tenant boundary; no company or org unit target                                    |
| GROUP          | Whole group boundary; resolves the group's companies across tenants                     |

:::

::: figure {#fig-pa-access src="assets/screenshots/en/desktop/admin-access-annotated.annotated.webp" alt="Access scopes screen with the scopes table boxed as 1 and an arrow to the New access grant button" caption="Access scopes table with effective-dated grants"}
:::

## Query the audit log {#platform-admin-audit-tasks}

1. Open **Administration → Audit log** (`/admin/audit`). The page states that records are append-only and cannot be edited or deleted.
2. Filter by **Actor** (picker of users you can read), **Action** (for example `IDENTITY_USER_CREATED`), **Entity type** (for example `User`), **Entity ID**, **From** and **To**, then choose **Apply filters**.
3. Expand a row with **Show details** to see **Before**, **After**, **Reason**, **Request ID**, **IP address** and **Sensitive** (`Yes`/`No`).
4. Move through results with **Previous** / **Next**; an expired cursor shows a notice and returns to the first page.
5. The clean seed has no audit events, so the page shows the empty state `No audit events match these filters.`; events appear after any audited mutation such as user creation, role assignment or impersonation.

::: figure {#fig-pa-audit src="assets/screenshots/en/desktop/admin-audit-annotated.annotated.webp" alt="Audit log screen with filter panel boxed as 1, empty results boxed as 2 and an append-only label" caption="Audit log filters and empty state"}
:::

::: callout {type="note" title="Audit reads are tenant-bound"}
Although the Platform Admin has `GROUP` scope, audit queries are filtered to the actor's home tenant (`STC`). Audit events from `TCN` or `TCL` are not returned by this screen; use a tenant-scoped account in that tenant for its own trail.
:::

## Maintain organization, positions and master data {#platform-admin-org-tasks}

1. Open **People → Organization** (`/organization`). The page has three tabs: **Organization tree**, **Positions** and **Master data**.
2. **Organization tree**: each card shows unit name, code, type (`Division`, `Department`, `Team`) and employee occupancy. Use **New unit** to create; **Edit** to change name, code, type, company or parent; **Archive** to remove it from active selection. A move that would create a cycle returns `ORG_CYCLE_DETECTED`; exceeding `max_org_depth` returns `ORG_DEPTH_EXCEEDED`; a duplicate code returns `ORG_UNIT_CODE_CONFLICT`.
3. **Positions**: choose **New position**, set **Title**, **Organization unit**, optional **Job family**, **Level**, **Grade**, **Status**. Occupancy counts assigned employees. Archive is refused when the position cannot be archived.
4. **Master data**: pick the **Type** filter (`JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`, `EMPLOYMENT_TYPE`, `EMPLOYMENT_STATUS`), then **New value** with **Code**, **Name**, **Rank** (whole number), **Description**, **Parent value** and **Active**. Archiving a value in use returns `MASTER_IN_USE`.

::: figure {#fig-pa-org src="assets/screenshots/en/desktop/organization-annotated.annotated.webp" alt="Organization screen with the three tabs boxed as 1, an arrow to New unit and a tree hierarchy label" caption="Organization tree with tabs and New unit control"}
:::

## Run reports, save views and request exports {#platform-admin-report-tasks}

1. Open **Reports → Reports** (`/reports`). The catalog lists only reports whose permission the role holds, grouped by module: People, Attendance & leave, Payroll, Hiring, Performance, Identity and Audit.
2. Open a report, for example **Employee directory** (`/reports/employee.directory`). Fill only the filters the report supports, choose **Apply filters**; **Reset** clears them. The result table shows **12 rows** for the seeded directory and an **As of** timestamp.
3. Save the current filters with **Save view**. Give a **View name** and choose **Private** or **Shared** (sharing needs `hris.report.catalog.manage`). Apply, edit or delete saved views from the **Saved views** section; a duplicate name returns `REPORT_VIEW_CONFLICT`.
4. Choose **Export**, pick **CSV** or **HTML** and submit. The toast confirms the job is queued; open **Exports** (`/exports`) to track status (`Queued`, `Running`, `Ready`, `Failed`, `Expired`) and download ready artifacts before they expire.
5. Sensitive columns in the employee directory (NIK, NPWP, BPJS, bank, salary) require `hris.statutory.view` and `hris.salary.view`; the Platform Admin holds both, and sensitive export additionally checks `hris.export`.

::: figure {#fig-pa-report-catalog src="assets/screenshots/en/desktop/reports-catalog-annotated.annotated.webp" alt="Reports catalog with the first report card boxed as 1 and a label that reports are grouped by module" caption="Report catalog grouped by module"}
:::

::: figure {#fig-pa-report-detail src="assets/screenshots/en/desktop/reports-detail.webp" alt="Employee directory report with filter form, saved views section and a twelve-row table of seeded employees" caption="Employee directory report with filters, saved views and results"}
:::

::: figure {#fig-pa-exports src="assets/screenshots/en/desktop/exports-annotated.annotated.webp" alt="Exports screen with the Request export button boxed as 1 and the empty jobs panel boxed as 2" caption="Exports list with request control and empty state"}
:::

::: callout {type="warning" title="Exports are asynchronous and expire"}
A requested export is a background job processed by the `export.process` worker. A job that is still `Queued` or `Running` cannot be downloaded (`EXPORT_NOT_READY`); an expired artifact cannot be downloaded either (`EXPORT_EXPIRED`). Request a new export if the link has expired. The download URL is an HMAC-signed token and expires.
:::

## Review assigned approvals {#platform-admin-approval-tasks}

1. Open **Work → Approvals** (`/approvals`). The list shows only tasks assigned to you, with **Pending** and **Completed** filters.
2. Choose **Review** on a leave request or attendance correction to open `/approvals/[id]`.
3. The detail page shows the workflow summary, linked request details, task list, timeline and decision history.
4. If a pending task is assigned to you, the **Decision** form accepts **Approve**, **Reject** or **Return**. **Reject** and **Return** require a comment; submitting without one shows `A comment is required for reject or return.`.
5. A self-approval is refused (`SELF_APPROVAL_FORBIDDEN`) when the definition sets `allowSelfApproval: false`, even for the Platform Admin.

::: figure {#fig-pa-approvals src="assets/screenshots/en/desktop/approvals.webp" alt="Approvals screen with pending and completed filters and an empty list of assigned tasks" caption="Approvals list for the signed-in approver"}
:::

## Read and clear notifications {#platform-admin-notification-tasks}

1. Open the bell in the top bar or **Work → Notifications** (`/notifications`).
2. Use **All** / **Unread only** to filter; **Mark all read** is disabled when the unread count is zero.
3. Each row shows an unread accent bar, the subject (or `Notification`), the body (or `No message content.`) and a **Mark read** button for unread items.
4. The clean seed has no notifications, so the page shows **No notifications** with a **Back to dashboard** action. Rows appear when an in-app notification template matches an event.

::: figure {#fig-pa-notifications src="assets/screenshots/en/desktop/notifications-annotated.annotated.webp" alt="Notifications screen with the All and Unread only filter boxed as 1 and the empty panel boxed as 2" caption="Notifications page with filters and empty state"}
:::

## Update profile, password, appearance and two-factor authentication {#platform-admin-settings-tasks}

1. **Settings → Profile** (`/settings/profile`): change **Name**, **Email**, **Phone** and **Job title**, then **Save profile**. Name is 2–120 characters; email must be valid. Changing email may require verification.
2. **Settings → Password** (`/settings/password`): enter **Current password**, **New password** and **Confirm new password**. The new password is 8–128 characters and must match the confirmation.
3. **Settings → Appearance** (`/settings/appearance`): choose **Theme** (`Light`, `Dark`, `System`), **Language** (`EN`/`ID`) and a **Color theme**. Changes are saved as cookies.
4. **Settings → Security** (`/settings/security`): choose **Enable 2FA**, confirm your password, scan the QR code or copy the manual secret, enter the 6-digit code and save the backup codes. To disable, choose **Disable 2FA** and confirm your password.
5. Two-factor is disabled in the seed (`Disabled`). Once enabled, `/login` redirects to `/two-factor` for a TOTP or backup code.

::: figure {#fig-pa-security src="assets/screenshots/en/desktop/settings-security-annotated.annotated.webp" alt="Security settings screen with the two-factor card boxed as 1 and a two-factor authentication label" caption="Security settings with two-factor authentication disabled"}
:::

::: callout {type="danger" title="Backup codes are shown once"}
When two-factor is enabled, the dialog lists backup codes and warns that each code works once. Copy them to a safe place before closing the dialog; they are not displayed again. Disabling 2FA requires the current password.
:::

## Group administration: configuration and workflow definitions {#platform-admin-platform-tasks}

Configuration entries, workflow definitions and delegations are managed through `/api/v1` in this build (there is no dedicated screen). Both endpoints require the session cookie for `platform@example.com` and the permission shown in [the API surface](#platform-admin-api-surface).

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

1. Create a configuration override with `area`, `key`, `value`, optional `companyId`, `effectiveFrom` and `reason`. Reads resolve company override → tenant entry → code default. A write appends a new row (history is kept) and audits `CONFIG_UPDATED`.
2. Update a workflow definition with `type` and a validated `config` object containing `steps` (each with `key`, `mode`, `approverSource` and optional `roleCode`, `slaHours`, `escalateAfterHours`) and `allowSelfApproval`. Invalid definitions return `VALIDATION_FAILED` with the failing path.
3. Create delegations for a delegate and time window with `delegateUserId`, `startsAt`, `endsAt` and `reason`; overlapping delegations return `DELEGATION_CONFLICT`.
4. Cancel a workflow with the cancel route or `POST /api/v1/workflows/[instanceId]/cancel`; a read-only impersonation session cannot write.

::: callout {type="note" title="Configuration and workflow details"}
Chapter [Platform capabilities](#platform-admin-platform) lists every seeded configuration area and key, the workflow definition fields, the seeded definitions and the numbering template.
:::

## Cross-module handoffs {#platform-admin-handoffs}

::: table {#tbl-pa-handoffs caption="Platform Admin actions and their downstream effects"}

| Action                     | Downstream effect                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Create user / assign role  | Effective role assignments change the permission set on the next request; new sessions inherit it |
| Suspend or revoke user     | All target sessions are deleted immediately; sign-in is refused                                   |
| Grant access scope         | Employee lists, reports and audit filters resolve to the new scope                                |
| Edit organization tree     | Positions and employee placements reference units; archiving hides them from active selects       |
| Create master value        | Positions and people screens offer the value in Job family, Level and Grade pickers               |
| Update config entry        | Modules read the latest effective value at request time; audit records `CONFIG_UPDATED`           |
| Upsert workflow definition | New leave/correction/event runs use the active definition; open instances keep their snapshot     |
| Request report export      | Queued `ReportExportJob` appears in `/exports`; worker produces CSV/HTML; download token expires  |
| Save a shared view         | Other users with report permission can apply it; it evaluates their own scope                     |
| Impersonation start/stop   | Banner appears for the actor; every action is audited; read-only blocks writes                    |
| Employee code template     | New employees allocate the next code from the active template; collisions retry once              |

:::

::: figure {#fig-pa-mobile-users src="assets/screenshots/en/mobile/admin-users.webp" alt="Mobile view of the Users screen with the hamburger menu, filter panel and stacked user table" caption="Users screen at the mobile viewport (390 × 844)"}
:::
