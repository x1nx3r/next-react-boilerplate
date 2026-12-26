# Auditor workflows {#auditor-workflows}

Every task in this chapter starts and ends inside the Auditor's read-only
permissions. Where a task needs a write action, the workflow ends with a
handoff to the role that owns it. All screenshots show the seeded demo data for
`auditor@example.com`.

## Sign in and orient yourself {#auditor-wf-start}

1. Open `/login` and sign in with `auditor@example.com` / `password` (see
   [Logging in](#login)).
2. The app redirects to `/dashboard`. Confirm the account menu shows
   **Auditor** and the sidebar contains the nine groups listed in the
   [navigation map](#auditor-nav-map).
3. Switch language from the sidebar language switcher or **Settings →
   Appearance**; the choice is stored in the `locale` cookie (`en` or `id`).
4. Use the sidebar to reach every screen; items the role cannot use are hidden,
   so you never see a dead link.

::: figure {#fig-auditor-dashboard src="shot:auditor/en/desktop/dashboard" alt="Auditor dashboard with four statistic cards, users by role chart, user growth chart and recent users table" caption="Auditor dashboard with seeded tenant totals and recent users"}
:::

::: callout {type="tip" title="Use the language switcher for bilingual review"}
The manual is published in English and Bahasa Indonesia. Switching the app
language changes labels, dates and messages without changing permissions or
masked fields.
:::

## Review the audit log {#auditor-wf-audit-log}

The audit log is an append-only tenant trail. Open **Administration → Audit
log** (`/admin/audit`).

1. Read the page notice: _Audit records are append-only and cannot be edited
   or deleted._
2. Narrow the trail with the filter bar:
   - **Actor** — choose a seeded user label or all actors.
   - **Action** — exact action code, for example `EXPORT_REQUESTED` or
     `IDENTITY_USER_CREATED`.
   - **Entity type** — for example `User` or `ReportExportJob`.
   - **Entity ID** — the record identifier.
   - **From** / **To** — inclusive date bounds.
3. Select **Apply filters**. The URL carries the filters so a page can be
   bookmarked or shared inside the tenant. Select **Clear** to reset all
   filters.
4. In the seeded database there are no audit events yet, so the screen shows
   _No audit events match these filters_ and the helper _Adjust or clear the
   filters_.
5. When events exist, the table lists **Occurred**, **Actor**, **Action**,
   **Entity** and a **Details** column with **Show details**. Expanding a row
   reveals **Reason**, **Request ID**, **IP address**, **Sensitive** (Yes/No),
   **Before** and **After** snapshots. Empty snapshots show _No snapshot_.
   Sensitive keys inside snapshots are replaced with `[REDACTED]`.
6. Use the pagination controls when there are more than 50 events. An expired
   or invalid cursor shows _The pagination cursor expired; showing the first
   page_ and falls back to page one.

::: figure {#fig-auditor-audit-log src="shot:auditor/en/desktop/admin-audit" alt="Audit log page with actor, action, entity type, entity ID, from and to filters above an empty audit table" caption="Audit log with the seeded empty state and read-only notice"}
:::

::: figure {#fig-auditor-audit-filtered src="shot:auditor/en/desktop/admin-audit-filtered" alt="Audit log filtered by action EXPORT_REQUESTED and entity type ReportExportJob showing the empty result state" caption="Audit log after applying an action and entity-type filter"}
:::

::: callout {type="warning" title="There is no edit or delete control"}
The audit screen intentionally exposes no create, update or delete action.
Never attempt to modify audit records through another module; all business
mutations are audited server-side.
:::

## Export audit events from the report {#auditor-wf-audit-export}

The audit log screen has no direct export button. Audit export uses the
reporting pipeline so filters, masking, job tracking and download tokens are
identical to every other report.

1. Open **Reports → Audit events** (`/reports/audit.events`) or select
   **Reports**, then the **Audit** group card.
2. Set any of the filters: **Actor user ID**, **Actor**, **Action**, **Entity
   type**, **Entity**, **Entity ID**, **From**, **To**, **Date from**,
   **Date to**, **Limit** (1–200, default 200). Select **Apply filters**.
3. The report returns `auditEventId`, `occurredAt`, `action`, `entityType`,
   `entityId`, `actorUserId`, `companyId`, `requestId`, `sensitive`, `before`
   and `after`. Sensitive keys in `before`/`after` are redacted.
4. Select **Export**. Choose CSV or HTML and select **Request export**. The app
   queues a `ReportExportJob` and records `EXPORT_REQUESTED` in the audit log.
5. Follow the job in **Exports**, then download the artifact before the
   24-hour retention window ends. The same workflow is described in
   [Track exports and download artifacts](#auditor-wf-exports).

::: figure {#fig-auditor-report-audit-events src="shot:auditor/en/desktop/report-audit-events" alt="Audit events report with filter form, zero rows and empty-state message" caption="Audit events report with its filters and empty seeded result"}
:::

::: callout {type="note" title="Audit export is a sensitive report"}
`audit.events` is marked sensitive, so the export check requires both
`hris.report.export` and `hris.export`. The Auditor holds both, so Export is
enabled; a role without `hris.export` sees the disabled reason _This sensitive
report also requires the sensitive export permission_.
:::

## Browse and run reports {#auditor-wf-reports}

1. Open **Reports** (`/reports`). The catalog groups cards by module:
   People, Attendance & leave, Payroll, Hiring, Performance, Identity and
   Audit. All 13 seeded reports are visible because the Auditor holds every
   report's required read token.
2. Each card shows the localized report title, the report key in monospace,
   the number of filters and an **Open report** button.
3. Open a report. The page title is the report name; actions are **Back to
   reports**, **Save view** and **Export**.
4. Fill the filter form. Only filters allowed by the definition are accepted;
   dates use a date picker, numeric filters require integers, and date ranges
   may not be reversed or exceed 366 days.
5. Select **Apply filters** to reload results. The summary line shows the row
   count and **As of** time. **Reset** clears the filter form.
6. When a filter is unknown, the alert says _One or more report filters are not
   allowed_ (`FILTER_NOT_ALLOWED`). Invalid values show _Some fields are
   invalid_ (`VALIDATION_FAILED`). See
   [Auditor troubleshooting](#auditor-troubleshooting) for every code.
7. If no rows match, the table is replaced by _No rows match these filters_
   with a **Clear filters** action.
8. If any visible field is masked, an information alert lists the omitted or
   masked fields. The table renders masked cells as `••••`; columns the role
   cannot read at all are removed from the table and listed in the alert.

::: figure {#fig-auditor-reports src="shot:auditor/en/desktop/reports" alt="Reports catalog with 13 cards grouped into seven module sections" caption="Reports catalog showing all 13 seeded reports grouped by module"}
:::

::: figure {#fig-auditor-report-directory src="shot:auditor/en/desktop/report-employee-directory" alt="Employee directory report showing masked fields alert and masked cells for non-self rows" caption="Employee directory report with field masking and the masked-fields alert"}
:::

::: figure {#fig-auditor-report-leave-balances src="shot:auditor/en/desktop/report-leave-balances" alt="Leave balances report showing seeded leave balance rows for the 12 demo employees" caption="Leave balances report with seeded rows and no masked columns"}
:::

### Report reference and masking matrix {#auditor-wf-report-reference}

The Auditor can view and export all 13 reports. Column permissions are
evaluated before the query result is returned; omitted columns are absent from
the table and listed in the masking alert. Row-level masking can additionally
replace cells with `••••`.

::: table {#tbl-report-ref-1 caption="Report reference — people, attendance and leave"}

| Report key           | Required token(s)      | Filters                                                                                                                       | Masking for the Auditor                                                                                                                                                                                                              | Seed rows |
| -------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| `employee.directory` | `hris.employee.read`   | `q`, `orgUnitId`, `status`, `employmentTypeId`                                                                                | Omitted columns: `nik`, `npwp`, `bpjsKesehatanNo`, `bpjsTkNo`, `bankName`, `bankAccountNumber`, `bankAccountHolder`, `baseSalary`. Row masks hide other employees' identity/contact/administrative cells; own row shows those cells. | 12        |
| `employee.headcount` | `hris.report.view`     | `orgUnitId`, `status`, `employmentTypeId`, `date`, `asOfDate`, `from`, `to`, `year`, `periodYear`                             | No masked columns                                                                                                                                                                                                                    | 1         |
| `attendance.recap`   | `hris.attendance.read` | `employeeId`, `employee`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `status`                                | No masked columns                                                                                                                                                                                                                    | 0         |
| `leave.balances`     | `hris.leave.read`      | `employeeId`, `employee`, `leaveTypeId`, `type`, `year`, `periodYear`                                                         | No masked columns                                                                                                                                                                                                                    | 36        |
| `leave.recap`        | `hris.leave.read`      | `employeeId`, `employee`, `leaveTypeId`, `type`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `year` | No masked columns                                                                                                                                                                                                                    | 0         |

:::

::: table {#tbl-report-ref-2 caption="Report reference — payroll, hiring and performance"}

| Report key                        | Required token(s)            | Filters                                                                                                   | Masking for the Auditor                                                                   | Seed rows |
| --------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------- |
| `payroll.summary`                 | `hris.payroll.run.read`      | `companyId`, `periodId`, `runId`, `year`, `month`, `periodMonth`, `status`                                | Omitted columns: `gross`, `deductions`, `net` (`hris.salary.view` missing)                | 0         |
| `payroll.variance`                | `hris.payroll.run.read`      | `runId`, `currentRunId`, `companyId`                                                                      | Omitted columns: `current`, `previous`, `delta`, `deltaPct`, `flagged`                    | 0         |
| `hiring.pipeline`                 | `hris.hiring.vacancy.read`   | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`      | No masked columns                                                                         | 0         |
| `hiring.candidates`               | `hris.hiring.candidate.read` | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `q` | `email` and `phone` remain visible because the Auditor holds `hris.hiring.candidate.read` | 0         |
| `performance.rating_distribution` | `hris.report.view`           | `cycleId`, `cycle`, `orgUnitId`, `companyId`                                                              | `rating` remains visible because the Auditor holds `hris.performance.cycle.read`          | 0         |

:::

::: table {#tbl-report-ref-3 caption="Report reference — competency, identity and audit"}

| Report key                   | Required token(s)                              | Filters                                                                                                           | Masking for the Auditor                                  | Seed rows |
| ---------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------- |
| `performance.competency_gap` | `hris.competency.gap.read`                     | `cycleId`, `cycle`, `orgUnitId`, `employeeId`, `employee`, `competencyId`, `status`                               | No masked columns                                        | 0         |
| `identity.access_review`     | `hris.identity.user.read` or `hris.audit.read` | `view`, `type`, `kind`, `companyId`, `expiringWithinDays`, `withinDays`                                           | No masked columns                                        | 12        |
| `audit.events`               | `hris.audit.read`                              | `actorUserId`, `actor`, `action`, `entityType`, `entity`, `entityId`, `from`, `to`, `dateFrom`, `dateTo`, `limit` | Sensitive report; `before`/`after` payloads are redacted | 0         |

:::

::: figure {#fig-auditor-report-identity src="shot:auditor/en/desktop/report-identity-access-review" alt="Identity access review report listing 12 demo users with role codes, scopes and account types" caption="Identity access review with seeded users, roles and scope types"}
:::

### Save and apply views {#auditor-wf-views}

- Select **Save view**, enter a view name and choose visibility. The Auditor
  lacks `hris.report.catalog.manage`, so the dialog shows _Sharing a view
  requires the report catalog manager permission_ and the view is saved as
  Private.
- A saved view appears under **Saved views** with **Apply**, **Edit** and
  **Delete** for the owner. **Apply** reloads the report with `?view=<id>`
  and shows an **Applied** badge plus **Clear view**.
- Shared views from other users appear with _Shared by another user_ and
  evaluate the Auditor's own scope and masking when applied.
- Deleting opens an `AlertDialog` confirmation; this cannot be undone.

## Track exports and download artifacts {#auditor-wf-exports}

1. Open **Reports → Exports** (`/exports`) or select **Exports** in the
   Reports group. The page lists every export job in the tenant because the
   Auditor holds `hris.audit.read`.
2. In the seeded database the page shows _No export jobs yet_ with **Request
   export** and **Browse reports** actions.
3. Select **Request export** to open the dialog. Choose one of the 13 visible
   reports and a format (CSV or HTML), then **Request export**. From a report
   page the report is fixed and the current filters are carried into the job.
4. A queued job appears with status **Queued**, then **Running**, **Ready**,
   **Failed** or **Expired**. The table columns are **Report** (title and key),
   **Format**, **Status**, **Rows**, **Requested**, **Expires** and **Actions**.
   Failed jobs show the localized error beneath the badge.
5. When the artifact is ready, select **Download**. The app mints a signed
   token valid for 5 minutes and downloads
   `/api/v1/files/<token>`; the audit trail records `EXPORT_DOWNLOADED`.
   Before the job is ready the button is disabled with _The export artifact is
   not ready yet_; after the retention window it shows _This export artifact
   has expired_.
6. Use **Newer jobs** and **Older jobs** to paginate 20 jobs per page. The
   footer shows _Showing {count} job(s)_.
7. Artifacts expire after the configured export retention (default 24 hours);
   `EXPORT_EXPIRED` (410) and `URL_EXPIRED` are documented in
   [Auditor troubleshooting](#auditor-troubleshooting).

::: figure {#fig-auditor-exports src="shot:auditor/en/desktop/exports" alt="Exports job center showing Request export and Browse reports actions with the empty job state" caption="Exports job center with the seeded empty state"}
:::

::: callout {type="warning" title="Downloads are short-lived"}
The signed URL expires after 5 minutes and the artifact after the retention
window. Do not paste signed URLs into tickets or chat; request a fresh token
from the Exports page instead.
:::

## Read identity accounts, roles and access review {#auditor-wf-identity}

1. Open **Administration → Users** (`/admin/users`). The table lists email,
   name, account type, status, role badges, employee code and actions. For the
   Auditor the employee column shows `••••` for every other account and the
   own code `STC-00011`; the Actions cell is empty because user management
   requires `hris.identity.user.manage`.
2. Filter by **Search users**, **Status** (pending activation, active,
   suspended, revoked) and **Account type**, then **Apply filters** or
   **Clear**. Select **Refresh** to run `refreshIdentityUsersAction`. The
   seeded `SUSPENDED` filter returns _No users match your filters_.
3. Open **Administration → Roles** (`/admin/roles`). The table lists the 12
   system and tenant roles with code, kind, description, permission count,
   user count and a **View role** action.
4. Select **View role** for `HRIS-ROLE-011` to open the read-only detail. It
   shows code, kind, 28 permissions, 1 assigned user, the system-role notice
   and permissions grouped by module. No edit or delete control appears.
5. For an access review population, open **Reports → Identity access review**
   (`/reports/identity.access_review`). It lists users with roles, scope
   types, company ids, expiring flags and expiry dates, and can be exported
   as CSV or HTML.
6. **Access scopes** (`/admin/access`) is not available; it requires
   `hris.identity.access.manage` and redirects to `/403`.

::: figure {#fig-auditor-users src="shot:auditor/en/desktop/admin-users" alt="Users page showing search, status and account type filters and the user table with masked employee codes" caption="Identity users list with masked employee codes and read-only actions"}
:::

::: figure {#fig-auditor-roles src="shot:auditor/en/desktop/admin-roles" alt="Roles list showing system and tenant roles with permission and user counts and View role actions" caption="Role catalog with 12 seeded roles"}
:::

## Inspect the masked employee directory {#auditor-wf-directory}

1. Open **People → Directory** (`/people`). The filter bar provides **Search**,
   **Organization unit** and **Status** with **Apply** and **Clear**.
2. Because the Auditor is not HR, not a manager and only the subject of its
   own employee record, every other row shows `••••` in every column. The
   Auditor's own row shows `STC-00011`, `Auditor`, `Engineering` and `Active`.
   A notice reads _Some columns are masked for your role_.
3. Select **Auditor** to open `/people/<own-id>`. The profile page shows the
   **Profile**, **Timeline**, **Documents** and **Onboarding** tabs. All four
   are readable because the Auditor holds `hris.timeline.read`,
   `hris.document.read` and `hris.onboarding.read`; no upload, edit or task
   completion control appears. The alert lists the masked statutory and bank
   fields: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, bank
   name, bank account number and bank account holder.
4. Opening another employee shows the full masked-field list and `••••`
   values. The directory link remains usable, but no unmasked value is
   rendered.
5. Use the org unit and status filters to confirm the scope; the seeded
   directory contains 12 employees. Pagination uses **Previous** and
   **Next** in pages of 20.

::: figure {#fig-auditor-people src="shot:auditor/en/desktop/people" alt="Employee directory with masked columns, masked notice and the Auditor own row visible" caption="Masked employee directory showing the Auditor own row and masked colleagues"}
:::

::: figure {#fig-auditor-me-profile src="shot:auditor/en/desktop/me-profile" alt="My profile page with read-only employee summary, masked statutory and bank fields and the read-only notice" caption="My profile shows the Auditor own employee summary read-only"}
:::

## Review organization structure {#auditor-wf-org}

1. Open **People → Organization** (`/organization`). Three tabs are available:
   **Organization tree**, **Positions** and **Master data** (`hris.org.read`,
   `hris.position.read`, `hris.master.read`).
2. The tree shows the seeded units: Engineering (12 employees), Platform,
   Platform Team, Product and Product Team.
3. **Positions** lists title, organization unit, job family, level, grade,
   status and occupancy for 5 seeded positions. **Master data** defaults to
   Job family and lists code, name, rank, parent, description and status.
4. No create, edit or archive control is rendered because the Auditor lacks
   `hris.org.manage`, `hris.position.manage` and `hris.master.manage`.

::: figure {#fig-auditor-organization src="shot:auditor/en/desktop/organization" alt="Organization tree tab with seeded Engineering, Platform, Platform Team, Product and Product Team units" caption="Organization tree with seeded units and employee counts"}
:::

## Read payroll, payslips and adjustments {#auditor-wf-payroll}

1. Open **Payroll → Periods & runs** (`/payroll`). In the seeded database both
   cards show _No payroll periods yet_ and _No payroll runs yet_. When data
   exists, the periods table lists company, period, cut-off date, status and
   closed date; the runs table lists period, company, type, status, version,
   employees, gross and net.
2. Open **Payroll → Adjustments** (`/payroll/adjustments`). The history table
   lists run, employee, type, amount, reason, status, created and applied
   dates. No **Create adjustment** button is rendered.
3. Open **Payroll → Payslips** (`/payroll/payslips`) or **Me → My payslips**.
   The description states _Amounts are masked when your role cannot view
   salary_. The Auditor lacks `hris.salary.view`, so gross and net are masked
   (`••••`) in list rows and a payslip detail shows _Payslip amounts are masked
   for your role._ Deduction details are hidden.
4. A payslip detail (`/payroll/payslips/[id]`) shows employee, period, payslip
   number, status, gross, net, issued/paid dates and a deductions table; the
   printable view (`/payslips/[id]`) shows the same masked totals with a
   **Print** control. Both require `hris.payroll.payslip.read`.
5. A payroll run detail (`/payroll/runs/[id]`) contains run summary, variance
   and monthly value cards. Monthly value amounts are masked without
   `hris.salary.view`; no calculate, verify, approve, sign-off, finalize, paid
   or adjustment controls appear.
6. Hand off payroll questions to the Payroll Officer; the Auditor can quote
   masked report aggregates only.

::: figure {#fig-auditor-payroll src="shot:auditor/en/desktop/payroll" alt="Payroll page with empty periods and runs cards and no management buttons" caption="Payroll periods and runs with seeded empty state"}
:::

::: figure {#fig-auditor-payroll-payslips src="shot:auditor/en/desktop/payroll-payslips" alt="Payslips page describing amount masking and showing the empty seeded state" caption="Payslips list with salary masking notice and seeded empty state"}
:::

## Review attendance context and personal attendance {#auditor-wf-attendance}

1. Open **People → Attendance** (`/attendance`). The **Sites**, **Shifts** and
   **Schedules** tabs are read-only. Seeded rows show STC HQ site, Day and
   Night shifts, and one schedule for `STC-00008 — Software Engineer`. No
   create or archive dialog appears.
2. The attendance sub-pages are reachable from the page header:
   **Attendance days** (`/attendance/days`), **Attendance corrections**
   (`/attendance/corrections`) and **Attendance exceptions**
   (`/attendance/exceptions`). Each has filters and empty seeded lists.
3. **My attendance** (`/me/attendance`) shows today's punch card, check-in and
   check-out controls, work-mode selector, attendance photo requirement,
   optional latitude/longitude, attendance history and leave quota cards
   (Annual Leave 12 available, Sick Leave 0, Unpaid Leave 0).
4. **My leave** (`/me/leave`) shows the same three leave balances and the
   seeded empty request list. The **Submit leave request** action is absent
   because the Auditor lacks `hris.leave.request`; `/me/leave/new` redirects
   to `/403`.
5. The correction request forms on `/me/attendance/corrections` and
   `/attendance/corrections` are self-service. Submitting a correction records
   an own attendance correction request; it is not an approval action.

::: figure {#fig-auditor-attendance src="shot:auditor/en/desktop/attendance" alt="Attendance administration page with Sites, Shifts and Schedules tabs showing seeded site rows" caption="Attendance administration with seeded site, shift and schedule tabs"}
:::

::: figure {#fig-auditor-attendance-corrections src="shot:auditor/en/desktop/attendance-corrections" alt="Attendance corrections page with a correction request form and empty request list" caption="Attendance corrections page with the self-service request form"}
:::

::: figure {#fig-auditor-me-attendance src="shot:auditor/en/desktop/me-attendance" alt="My attendance page with today punch card, attendance history and three leave quota cards" caption="My attendance with punch card and seeded leave balances"}
:::

::: figure {#fig-auditor-me-leave src="shot:auditor/en/desktop/me-leave" alt="My leave page with leave balance cards and empty request list" caption="My leave with seeded balances and no request creation action"}
:::

## Read hiring data {#auditor-wf-hiring}

1. **Hiring → Vacancies** (`/hiring/vacancies`) filters by status (Draft, Open,
   On hold, Closed, Archived) and a search field. The seeded database has no
   vacancies, so the empty state invites HR/Recruiting to create one. The
   Auditor sees no create button.
2. **Pipeline** (`/hiring/pipeline`) shows a vacancy selector and an empty
   board when there are no vacancies. **Candidates** (`/hiring/candidates`)
   filters by vacancy, stage, source and date range. **Interviews**
   (`/hiring/interviews`) filters by status and upcoming flag.
3. **Offers** (`/hiring/offers`) lists offers and the **Offer templates**
   section; both tables are empty in the seed. When offers exist, the offered
   salary is masked for the Auditor because `hris.salary.view` is missing.
4. Candidate detail pages show profile, applications and stages; no move,
   schedule, scorecard, offer or convert action is rendered.

::: figure {#fig-auditor-hiring-vacancies src="shot:auditor/en/desktop/hiring-vacancies" alt="Vacancies page with status filters, search field and empty seeded vacancy state" caption="Vacancies list with read-only filters and seeded empty state"}
:::

::: figure {#fig-auditor-hiring-offers src="shot:auditor/en/desktop/hiring-offers" alt="Offers page with status filters, empty offers table and empty offer templates section" caption="Offers page with status filters and seeded empty state"}
:::

## Read performance and career data {#auditor-wf-performance}

1. **My performance** (`/performance/my`) opens on the **Goals** tab. The
   Auditor can also open the **Result** tab. The **Self assessment** and
   **Peers** tabs redirect to `/403` because the role lacks
   `hris.performance.assessment.self` and `hris.performance.assessment.peer`.
   The seeded database has no published cycles, so the page shows _No published
   cycles_.
2. **Competency** (`/performance/competency`) opens the **Gap results** tab
   (`hris.competency.gap.read`). **Frameworks** and **Mappings** tabs redirect
   to `/403`. The seeded state shows no gaps.
3. **Career** (`/performance/career`) lists all 12 employees in a selector and
   shows descriptive promotion readiness for the selected employee (default
   `STC-00011 — Auditor`): insufficient data, position, performance rating,
   tenure, open development plans and competency gaps. Career paths are empty
   in the seed. Nothing on the page triggers a promotion.
4. Cycle administration (`/performance`), cycle detail
   (`/performance/cycles/[id]`), team reviews (`/performance/team`) and
   development plans (`/performance/development`) redirect to `/403`.

::: figure {#fig-auditor-performance-my src="shot:auditor/en/desktop/performance-my" alt="My performance page with no published cycles empty state and back to dashboard action" caption="My performance with seeded empty cycles state"}
:::

::: figure {#fig-auditor-performance-career src="shot:auditor/en/desktop/performance-career" alt="Career page with employee selector showing the Auditor and descriptive promotion readiness" caption="Career readiness for the Auditor employee record"}
:::

## Use notifications {#auditor-wf-notifications}

1. Open **Work → Notifications** (`/notifications`). Filter with **All** or
   **Unread only**.
2. The seeded account has no notifications, so the empty state says _No
   notifications_ and offers **Back to dashboard**.
3. When notifications exist, each row shows the title, body, read/unread state
   and **Mark read** (`markNotificationReadAction`). **Mark all read** calls
   `markAllNotificationsReadAction` and reports the count in a toast.
4. A failed load shows _Could not load notifications_ with **Try again**.

::: figure {#fig-auditor-notifications src="shot:auditor/en/desktop/notifications" alt="Notifications page with All and Unread only filters, Mark all read button and empty state" caption="Notifications with filters and seeded empty state"}
:::

## Update account settings and security {#auditor-wf-settings}

1. **Settings → Profile** (`/settings/profile`) edits the own account name,
   email, phone and job title. Name must be 2–120 characters, email must be
   valid, phone at most 40 characters and job title at most 120 characters.
   Changing email clears verification and sends a verification email; a
   duplicate email returns _That email is already in use_. Select **Save
   profile** and expect the toast _Profile updated._
2. **Settings → Password** (`/settings/password`) requires current password,
   new password and confirmation; the confirmation must match and the new
   password must satisfy the password-length rule. Submitting revokes other
   sessions and shows _Password updated._; a wrong current password shows
   _Your password is incorrect._
3. **Settings → Appearance** (`/settings/appearance`) sets Theme (Light, Dark,
   System), Language (English / Bahasa Indonesia) and one of the colour
   themes. The default palette is used for manual screenshots.
4. **Settings → Security** (`/settings/security`) manages two-factor
   authentication. **Enable 2FA** asks for the password, shows a QR code and
   manual secret, then verifies a 6-digit code and displays backup codes.
   **Disable 2FA** asks for confirmation and the password. Errors show
   _Your password is incorrect_ or _That code is invalid_.
5. These are own-account settings. Updating them does not grant the Auditor
   any business permission.

::: figure {#fig-auditor-settings-profile src="shot:auditor/en/desktop/settings-profile" alt="Settings profile form with name, email, phone and job title fields and Save profile button" caption="Profile settings form for the Auditor account"}
:::

::: figure {#fig-auditor-settings-appearance src="shot:auditor/en/desktop/settings-appearance" alt="Appearance settings with theme toggles, language select and colour theme cards" caption="Appearance settings with theme, language and colour theme controls"}
:::

::: figure {#fig-auditor-settings-security src="shot:auditor/en/desktop/settings-security" alt="Security settings page showing two-factor authentication disabled and Enable 2FA button" caption="Security settings with two-factor authentication controls"}
:::

## Dashboard review {#auditor-wf-dashboard}

The dashboard is the Auditor's starting point. It shows four statistic cards
sampled from the tenant: total users, active users, pending approval and roles
(all seeded values are 12, 12, 0 and 12), a **Users by role** chart, a **User
growth (30 days)** chart and a **Recent users** table with name, role, status
and creation date. **View all users** opens `/admin/users`. The dashboard does
not expose write actions.

## Cross-module handoffs {#auditor-wf-handoffs}

The Auditor observes and exports evidence; another role acts on it.

::: table {#tbl-auditor-handoffs caption="Cross-module handoffs from the Auditor"}

| Situation                                    | Auditor does                                                                      | Handoff                                              | Owning role                                                             |
| -------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| Suspicious identity event found in audit log | Filter and expand event, export audit.events                                      | Create or edit user/role or investigate access       | Tenant Admin (`hris.identity.user.manage`, `hris.identity.role.manage`) |
| Attendance exception or correction issue     | Read `/attendance/exceptions`, `/attendance/corrections`, export attendance.recap | Approve correction or decide correction              | Attendance Admin or manager approver                                    |
| Leave balance or request question            | Read `/me/leave`, `leave.balances`, `leave.recap`                                 | Submit, cancel or approve leave                      | Employee, manager, HR Head                                              |
| Employee record looks incomplete or wrong    | Read masked profile and directory                                                 | Correct employee, event, document or onboarding task | HR Admin (`hris.employee.update`, `hris.event.create`)                  |
| Payroll variance or payslip amount question  | Read masked reports, run detail, payslip metadata                                 | Run payroll lifecycle or adjust pay                  | Payroll Officer / Finance (`hris.payroll.*`)                            |
| Candidate or offer question                  | Read vacancies, candidates, interviews, offers                                    | Move stage, schedule interview, create or send offer | Recruiter / Hiring Manager                                              |
| Competency gap or career data                | Read competency gaps and career readiness                                         | Create plans, mappings, frameworks or cycles         | HR Admin / manager                                                      |
| Export job failed or expired                 | Read Exports status and error; request a new export                               | Fix storage/job runner or permissions                | Tenant Admin / platform operations                                      |
| Access review finding                        | Run `identity.access_review` and export                                           | Adjust roles, scopes or user status                  | Tenant Admin                                                            |
| Notification needs action                    | Open notifications and mark read                                                  | Complete the underlying task                         | The role that owns the task                                             |

:::

## Daily close-out checklist {#auditor-wf-checklist}

1. Confirm the session role is Auditor and scope is TENANT.
2. Review `/admin/audit` with the action and entity-type filters relevant to
   the day and export `audit.events` when evidence is needed.
3. Check `/exports` for queued, failed or expiring jobs and download ready
   artifacts before the 24-hour retention window closes.
4. Review `identity.access_review` for users with expiring assignments.
5. Skim the payroll summary, payslip list and attendance exceptions for
   anomalies; remember all sensitive amounts are masked.
6. Confirm `/403` expectations for any link received from another role before
   reporting a defect.
