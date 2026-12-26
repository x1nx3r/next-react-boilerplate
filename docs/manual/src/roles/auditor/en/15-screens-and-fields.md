# Auditor screens and fields {#auditor-screens}

This chapter is the field-by-field reference for every reachable Auditor
screen. Each table names the visible fields, their purpose and the validation
or state rules that apply. Screens use the shared app shell: a collapsible
sidebar, a breadcrumb-free `PageHeader` with one `h1`, a language switcher in
the account menu, toasts for success feedback and inline alerts for form-level
errors. On mobile the sidebar collapses behind the toggle and tables scroll
horizontally.

## App shell and responsive states {#auditor-screen-shell}

- **Sidebar** — groups and items described in the
  [navigation map](#auditor-nav-map). Empty groups are hidden.
- **Account menu** — shows the signed-in name and account type, the language
  switcher and **Sign out**.
- **Page header** — one `h1`, optional description and page actions such as
  **Back to reports**, **Refresh** or **Export**.
- **Loading and empty states** — buttons show a spinner while pending; lists
  show an `Empty` block with a title and helper text.
- **Error handling** — page errors redirect to `/403` or the 404 page; action
  errors appear in a `FormAlert` or toast with a localized error key.

::: figure {#fig-auditor-mobile-dashboard src="shot:auditor/en/mobile/dashboard" alt="Mobile dashboard at 390 by 844 pixels showing collapsed sidebar toggle, statistic cards and recent users" caption="Mobile dashboard layout with collapsible navigation"}
:::

## Dashboard {#auditor-screen-dashboard}

::: table {#tbl-screen-dashboard caption="Dashboard fields and states"}

| Field               | Meaning and behaviour                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Page header         | `h1` Dashboard, description _A quick view of your team and access_, **View all users** link to `/admin/users` |
| Stat cards          | **Total users**, **Active users**, **Pending approval**, **Roles**; seeded values 12, 12, 0, 12               |
| Users by role chart | Bar chart of accounts grouped by role with hint _Accounts grouped by role_                                    |
| User growth chart   | 30-day signup chart with hint _Accounts created in the last 30 days_; _No data yet_ when empty                |
| Recent users        | Table of **Name**, **Role**, **Status**, **Created**; empty helper _No users yet_                             |
| States              | No write actions; numbers use the active locale formatting                                                    |

:::

## Audit log screen {#auditor-screen-audit}

::: table {#tbl-screen-audit-filters caption="Audit log filter fields"}

| Field       | Control                                                                                   | Validation and behaviour                                        |
| ----------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Actor       | Select of tenant users (label `Name · Email`) or text input when user list is unavailable | Defaults to **All actors**; sends `actorUserId`                 |
| Action      | Text input, placeholder `e.g. IDENTITY_USER_CREATED`                                      | Trimmed, max 120 characters, exact match                        |
| Entity type | Text input, placeholder `e.g. User`                                                       | Trimmed, max 120 characters                                     |
| Entity ID   | Text input, placeholder `Record ID`                                                       | Trimmed, max 120 characters                                     |
| From        | Date input                                                                                | Inclusive lower bound; invalid date returns `VALIDATION_FAILED` |
| To          | Date input                                                                                | Inclusive upper bound; invalid date returns `VALIDATION_FAILED` |
| Actions     | **Apply filters**, **Clear**                                                              | Apply pushes the query string; Clear resets all filters and URL |

:::

::: table {#tbl-screen-audit-table caption="Audit log columns, detail and states"}

| Element        | Meaning and behaviour                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Notice         | _Audit records are append-only and cannot be edited or deleted._                                                                        |
| Columns        | **Occurred** (localized date/time), **Actor** (name · email or id), **Action** (monospace), **Entity** (type and id), **Details**       |
| Row toggle     | **Show details** / **Hide details** expands an inline row                                                                               |
| Detail fields  | **Reason**, **Request ID**, **IP address**, **Sensitive** (Yes/No), **Before**, **After** snapshots; empty snapshot shows _No snapshot_ |
| Pagination     | 50 events per page; **Previous** / **Next** and page link; footer count _{count} events_                                                |
| Empty state    | _No audit events match these filters_ with helper _Adjust or clear the filters_                                                         |
| Invalid cursor | Info alert _The pagination cursor expired; showing the first page_ and first page reload                                                |

:::

::: figure {#fig-auditor-mobile-audit src="shot:auditor/en/mobile/admin-audit" alt="Mobile audit log screen showing filter form and empty audit result" caption="Mobile audit log layout with filters and empty state"}
:::

## Reports catalog {#auditor-screen-reports}

::: table {#tbl-screen-reports-catalog caption="Reports catalog fields"}

| Field         | Meaning and behaviour                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Page header   | `h1` Reports, description _Browse the report catalog grouped by module_                                  |
| Module groups | People, Attendance & leave, Payroll, Hiring, Performance, Identity, Audit; empty groups are not rendered |
| Report card   | Localized title, monospace report key, filter count _{count} filters_, **Open report** button            |
| Empty state   | _No reports available_ with description _Your role does not currently include any report you may view_   |
| Count         | 13 cards visible to the Auditor; all permissions satisfied                                               |

:::

::: figure {#fig-auditor-mobile-reports src="shot:auditor/en/mobile/reports" alt="Mobile reports catalog showing report cards in a single column" caption="Mobile reports catalog layout"}
:::

## Report detail and masking {#auditor-screen-report-detail}

::: table {#tbl-screen-report-detail caption="Report detail fields"}

| Area             | Fields and behaviour                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header actions   | **Back to reports**, **Save view**, **Export**                                                                                                                                |
| Filter card      | Title _Filters_, description _Only filters supported by this report are sent to the query_, one field per allowed filter (date, number or text), **Apply filters**, **Reset** |
| Result summary   | _{count} rows_, _As of {time}_, applied view badge and **Clear view** link                                                                                                    |
| Masking alert    | _Some fields are masked for your role_ — _Values your role cannot read are omitted: {fields}_                                                                                 |
| Saved views card | **Save view** dialog, list with visibility badge (**Private**, **Shared**, **Shared by another user**), **Apply**, **Edit**, **Delete**; empty text _No saved views yet_      |
| Results table    | Column headers translated; cells truncate at 320 px with tooltip; masked cells render `••••`; empty cells show `—`                                                            |
| Empty state      | _No rows match these filters_ with **Clear filters** button                                                                                                                   |
| Error alert      | _Filters were not accepted_ with localized error detail                                                                                                                       |

:::

::: table {#tbl-screen-report-columns-1 caption="Visible report columns for the Auditor — people, attendance, leave and payroll"}

| Report key           | Visible columns                                                                                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `employee.directory` | `employeeId`, `employeeCode`, `legalName`, `preferredName`, `personalEmail`, `phone`, `status`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `positionTitle`, `employmentTypeId`, `employmentTypeCode`, `startDate` |
| `employee.headcount` | `month`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `status`, `employmentTypeId`, `employmentTypeCode`, `headcount`                                                                                               |
| `attendance.recap`   | `recordType`, `employeeId`, `employeeCode`, `employeeName`, `workDate`, `dayStatus`, `clockInAt`, `clockOutAt`, `workedMinutes`, `lateMinutes`, `workMode`, `geofenceResult`, `days`                              |
| `leave.balances`     | `employeeId`, `leaveTypeId`, `leaveTypeCode`, `leaveTypeName`, `periodYear`, `opening`, `granted`, `carriedForward`, `used`, `pending`, `expired`, `available`                                                    |
| `leave.recap`        | `requestId`, `employeeId`, `employeeCode`, `employeeName`, `leaveTypeId`, `leaveTypeCode`, `leaveTypeName`, `startDate`, `endDate`, `daysRequested`, `status`, `decidedAt`, `createdAt`                           |
| `payroll.summary`    | `runId`, `companyId`, `companyName`, `companyCode`, `periodId`, `periodMonth`, `status`, `finalizedAt`, `employeeCount` (gross, deductions and net omitted)                                                       |
| `payroll.variance`   | `runId`, `previousRunId`, `employeeId`, `componentCode` (current, previous, delta, deltaPct and flagged omitted)                                                                                                  |

:::

::: table {#tbl-screen-report-columns-2 caption="Visible report columns for the Auditor — hiring, performance, identity and audit"}

| Report key                        | Visible columns                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hiring.pipeline`                 | `vacancyId`, `vacancyTitle`, `companyId`, `stage`, `source`, `count`                                                                                                                                                            |
| `hiring.candidates`               | `candidateId`, `fullName`, `email`, `phone`, `status`, `latestVacancyId`, `latestVacancyTitle`, `companyId`, `currentStage`, `applicationStatus`, `source`, `appliedAt`, `applicationCount`                                     |
| `performance.rating_distribution` | `cycleId`, `cycleName`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `rating`, `count`                                                                                                                                            |
| `performance.competency_gap`      | `gapId`, `employeeId`, `employeeCode`, `employeeName`, `orgUnitId`, `orgUnitCode`, `orgUnitName`, `cycleId`, `competencyId`, `competencyCode`, `competencyName`, `expectedLevel`, `currentLevel`, `gap`, `status`, `computedAt` |
| `identity.access_review`          | `recordType`, `userId`, `name`, `email`, `status`, `accountType`, `roles`, `roleCodes`, `scopes`, `scopeTypes`, `companyIds`, `expiring`, `expiresAt`                                                                           |
| `audit.events`                    | `auditEventId`, `occurredAt`, `action`, `entityType`, `entityId`, `actorUserId`, `companyId`, `requestId`, `sensitive`, `before`, `after`                                                                                       |

:::

::: figure {#fig-auditor-report-headcount src="shot:auditor/en/desktop/report-employee-headcount" alt="Employee headcount report showing one seeded row for Engineering with headcount 12" caption="Employee headcount report with one seeded aggregate row"}
:::

::: figure {#fig-auditor-report-payroll-summary src="shot:auditor/en/desktop/report-payroll-summary" alt="Payroll summary report with masked fields alert and empty report result" caption="Payroll summary report with masked salary columns omitted"}
:::

## Exports job center and dialogs {#auditor-screen-exports}

::: table {#tbl-screen-exports caption="Exports job center fields"}

| Field           | Meaning and behaviour                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Header actions  | **Back to reports**, **Request export**                                                                                         |
| Request dialog  | **Report** select (on `/exports`) or fixed report (on a report page), **Format** CSV/HTML, **Request export**, **Cancel**       |
| Empty state     | _No export jobs yet_ with helper _Request an export from a report or from this page_ and **Browse reports**                     |
| Table columns   | **Report** (title + key), **Format**, **Status**, **Rows**, **Requested**, **Expires**, **Actions**                             |
| Status badge    | **Queued**, **Running**, **Ready** (DONE), **Failed**, **Expired**; failed rows show localized error under the badge            |
| Download action | **Download** button disabled with _The export artifact is not ready yet_ or _This export artifact has expired_ when unavailable |
| Pagination      | 20 jobs per page; **Newer jobs** / **Older jobs**; footer _Showing {count} job(s)_                                              |
| Feedback        | Toast _Export requested. Track progress in Exports._; _Download started._ after token mint                                      |

:::

## Identity users and roles {#auditor-screen-users}

::: table {#tbl-screen-users caption="Users page fields"}

| Field       | Meaning and behaviour                                                                                                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header      | `h1` Users, **Refresh** button; no **Create user** button for the Auditor                                                                                                                                                          |
| Filters     | **Search users** (120 max), **Status** (pending activation, active, suspended, revoked), **Account type** (12 types), **Apply filters**, **Clear**                                                                                 |
| Columns     | **Email**, **Name** (with job title), **Account type**, **Status**, **Roles** (active assignments with effective dates in tooltip), **Employee** (masked `••••` for others, own code `STC-00011`), **Actions** (empty for Auditor) |
| Empty state | _No users match your filters_ with _No results_                                                                                                                                                                                    |
| Mobile      | Table scrolls horizontally; filters stack vertically                                                                                                                                                                               |

:::

::: table {#tbl-screen-roles caption="Roles list and role detail fields"}

| Screen / field        | Meaning and behaviour                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Roles list columns    | **Name**, **Code**, **Kind** (System/Tenant), **Description**, **Permissions** count, **Users** count, **Actions** (**View role**)                                 |
| Role detail header    | Role name, description, **Back to roles**                                                                                                                          |
| Role detail card      | **Code**, **Kind**, **Permissions** count, **Assignments** count; system-role footer _System roles are shared across every tenant and cannot be edited or deleted_ |
| Permissions by module | Grouped cards showing permission key and label; `HRIS-ROLE-011` shows 28 permissions across 13 modules                                                             |
| Write controls        | None; no create, edit or delete button for the Auditor                                                                                                             |

:::

## Employee directory and profile {#auditor-screen-people}

::: table {#tbl-screen-people-dir caption="Employee directory fields"}

| Field          | Meaning and behaviour                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header         | `h1` Employee directory, description _Search and browse employees within your access scope_; no **New employee** action                                                                                 |
| Filters        | **Search** (name, code, email; max 120), **Organization unit** select with `code · name`, **Status** select (preboarding, probation, active, notice period, terminated, archived), **Apply**, **Clear** |
| Columns        | **Employee code**, **Legal name** (link), **Organization unit**, **Position**, **Status**                                                                                                               |
| Masking notice | _Some columns are masked for your role_                                                                                                                                                                 |
| Masked cells   | `••••` with tooltip _Hidden for your role_ for non-self rows                                                                                                                                            |
| Pagination     | 20 rows per page; **Previous**, page number, **Next**; _Showing {count} rows_                                                                                                                           |
| Invalid cursor | Info alert and reset to first page                                                                                                                                                                      |

:::

::: table {#tbl-screen-people-profile caption="Employee profile tabs and fields"}

| Tab / section                           | Fields and read-only behaviour                                                                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                                  | Employee name (or `••••` if masked), description code · status, **Back to directory**; **Edit** absent without `hris.employee.update`                                                                |
| Profile — Identity                      | Legal name, preferred name, date of birth, gender, photo document status                                                                                                                             |
| Profile — Contact and family            | Personal email, phone, address, marital status, dependents, emergency contact, education                                                                                                             |
| Profile — Statutory / Bank / Employment | NIK, NPWP, BPJS Kesehatan, BPJS Ketenagakerjaan, bank name, bank account number, bank account holder; employee code, status, org unit, position, employment type, start/end/contract/probation dates |
| Reporting lines                         | Manager, type (Primary/Secondary), from, to, note                                                                                                                                                    |
| Timeline tab                            | Employment events list; **Add event** absent without `hris.event.create`                                                                                                                             |
| Documents tab                           | Employee documents list; upload/manage absent without document write tokens                                                                                                                          |
| Onboarding tab                          | Onboarding tasks list; complete/waive/generate absent without onboarding write tokens                                                                                                                |
| Masking alert                           | Lists masked fields; self profile masks statutory/bank only                                                                                                                                          |

:::

::: figure {#fig-auditor-mobile-people src="shot:auditor/en/mobile/people" alt="Mobile employee directory showing filter form and masked colleague rows" caption="Mobile masked employee directory layout"}
:::

## Organization screen {#auditor-screen-org}

::: table {#tbl-screen-org caption="Organization tabs and fields"}

| Tab               | Fields and read-only behaviour                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization tree | Company label, unit hierarchy (Engineering, Platform, Platform Team, Product, Product Team), unit code, employee count; no add/edit/archive buttons     |
| Positions         | **Title**, **Organization unit**, **Job family**, **Level**, **Grade**, **Status**, **Occupancy**; 5 seeded positions                                   |
| Master data       | **Type** selector (Job family, Level, Grade, Employment type/status, etc.); table **Code**, **Name**, **Rank**, **Parent**, **Description**, **Status** |
| Access            | All three tabs visible via `hris.org.read`, `hris.position.read`, `hris.master.read`; manage tokens absent                                              |

:::

::: figure {#fig-auditor-organization-positions src="shot:auditor/en/desktop/organization-positions" alt="Organization positions tab with five seeded positions, levels, grades and occupancy counts" caption="Organization Positions tab with seeded positions"}
:::

## Attendance and leave screens {#auditor-screen-attendance}

::: table {#tbl-screen-attendance-admin caption="Attendance administration fields"}

| Screen / tab             | Fields and behaviour                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Attendance header        | **Attendance days**, **Attendance corrections**, **Attendance exceptions** links                                            |
| Sites tab                | **Name**, **Company**, **Address**, **Timezone**, **Geofence**, **Status**; seeded STC HQ                                   |
| Shifts tab               | **Code**, **Name**, **Company**, **Time**, **Break**, **Late tolerance**, **Status**; seeded Day and Night                  |
| Schedules tab            | **Employee**, **Shift**, **From**, **To**, **Work days**, **Status**; seeded schedule for `STC-00008`                       |
| Attendance days          | Filters **Employee ID**, **From**, **To**, **Status**; **Filter**; empty seeded list                                        |
| Attendance exceptions    | Filters **Employee ID**, **Work date**, **Status**; **Filter**; empty seeded list                                           |
| Corrections (admin view) | Tenant correction list with **Work date**, **Correction type**, **Status**, **Reason** plus the own correction request form |

:::

::: table {#tbl-screen-correction-form caption="Correction request form fields (self-service)"}

| Field               | Validation and behaviour                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Work date           | Required date; cannot be in the future; must fall within the correction window (default 7 days)                                       |
| Correction type     | Missing check-in, Missing check-out or Wrong time                                                                                     |
| Proposed punch time | Required datetime; invalid value redirects with `VALIDATION_FAILED`                                                                   |
| Reason              | Required reason text for the correction                                                                                               |
| Submit              | Creates an own correction request; duplicate pending for same date/type returns `CORRECTION_ALREADY_EXISTS`                           |
| List                | **Work date**, **Correction type**, **Status**, **Reason**; empty text _No correction requests yet_ or _No correction requests found_ |

:::

::: figure {#fig-auditor-attendance-shifts src="shot:auditor/en/desktop/attendance-shifts" alt="Attendance shifts tab showing the seeded Day and Night shifts with times, break and late tolerance" caption="Attendance Shifts tab with seeded shift definitions"}
:::

::: table {#tbl-screen-me-attendance caption="My attendance and My leave fields"}

| Screen / field     | Meaning and behaviour                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today card         | Date and timezone, punch state, **Check-in**, **Check-out**, **Worked**, **Late** summary; seeded state _Not punched_                                                                         |
| Punch form         | **Work mode** selector (e.g. At office WFO), **Attendance photo** input (photo required), optional **Latitude**/**Longitude** with manual fallback note, **Check-in** / **Check-out** buttons |
| Links              | **Correction requests**, **My leave**                                                                                                                                                         |
| Attendance history | Latest computed days; empty _No attendance records yet_                                                                                                                                       |
| Leave quota        | Cards for Annual Leave (12 available), Sick Leave (0), Unpaid Leave (0) with Period 2026, Entitlement, Used, Pending                                                                          |
| My leave           | Leave balance cards plus **My leave requests** table; empty _No leave requests yet_; no submit button because `hris.leave.request` is missing                                                 |

:::

## Payroll and payslip screens {#auditor-screen-payroll}

::: table {#tbl-screen-payroll caption="Payroll pages and fields"}

| Screen            | Fields and behaviour                                                                                                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payroll           | **Payroll periods** card with company, period, cut-off, status, closed at; **Payroll runs** card with period, company, type, status, version, employees, gross, net; empty seeded states; no create/open/close buttons                                                |
| Run detail        | Header _Payroll run · {period}_ / _{company} · {type}_; version, status, totals, variance table, monthly value card with masked notice, adjustments card; no lifecycle buttons                                                                                        |
| Adjustments       | **Run**, **Employee**, **Type**, **Amount**, **Reason**, **Status**, **Created at**, **Applied at**; empty _No adjustments yet_; no create button                                                                                                                     |
| Payslips          | **Payslip**, **Employee**, **Period**, **Company**, **Status**, **Gross**, **Net**, **Actions**; gross/net masked `••••`; empty _No payslips yet_                                                                                                                     |
| Payslip detail    | **Employee**, **Period**, **Payslip number**, **Status**, **Gross**, **Net**, **Issued at**, **Paid at**, deductions table (**Component**, **Amount**); masked notice; **Back to payslips**, **Printable view**; **Download document** only if document access allows |
| Printable payslip | Company, period, payslip number, employee, status, gross, deductions and net rows; masked notice; **Back to payslip**, **Print**                                                                                                                                      |
| My payslips       | Same table without company column; empty helper _Your payslips will appear here after payroll is finalized_                                                                                                                                                           |

:::

## Hiring screens {#auditor-screen-hiring}

::: table {#tbl-screen-hiring caption="Hiring pages and fields"}

| Screen           | Fields and seeded state                                                                                                                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vacancies        | Status filter (all, Draft, Open, On hold, Closed, Archived), **Search vacancies**, columns as defined when rows exist; empty _No vacancies yet_; no create                                                                                         |
| Vacancy detail   | Title, description, status, company, hiring manager, headcount, pipeline and scorecard sections; no edit/publish/close controls for Auditor                                                                                                        |
| Pipeline         | Vacancy selector, stage columns and application cards; empty _No vacancies to show_ with **Go to vacancies**                                                                                                                                       |
| Candidates       | Filters **Vacancy**, **Stage** (APPLIED, SCREENING, INTERVIEW, ASSESSMENT, USER_REVIEW, OFFER, HIRED), **Source** (CAREER_PORTAL, REFERRAL, JOB_BOARD, SOCIAL, OTHER), **From**, **To**, **Apply filters**, **Reset**; empty _No candidates found_ |
| Candidate detail | Candidate name, contact details, applications and stages; no move/convert controls                                                                                                                                                                 |
| Interviews       | Status filters (all, Upcoming, Scheduled, Completed, No show, Cancelled); empty _No interviews found_; no schedule dialog                                                                                                                          |
| Offers           | Status filters (all, Draft, Ready to send, Sent, Accepted, Declined, Expired), offers table, **Offer templates** section; offered salary masked when rows exist; empty _No offers found_ and _No offer templates yet_                              |

:::

## Performance screens {#auditor-screen-performance}

::: table {#tbl-screen-performance caption="Performance pages and fields"}

| Screen         | Fields and seeded state                                                                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| My performance | Tabs **Goals** (default) and **Result** visible; **Self assessment** and **Peers** redirect to 403; cycle selector; empty _No published cycles_ with **Back to dashboard**                                             |
| Competency     | Tab **Gap results** / **Competency gaps**; empty _No competency gaps yet_ with helper _Compute gaps after mapping competencies to positions_; frameworks and mappings tabs 403                                         |
| Career         | Employee selector with 12 seeded labels; **Promotion readiness** panel with employee, position, performance rating, tenure (years), open development plans, missing data; **Career paths** empty _No career paths yet_ |

:::

## Notifications screen {#auditor-screen-notifications}

::: table {#tbl-screen-notifications caption="Notifications fields and states"}

| Field        | Meaning and behaviour                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Header       | `h1` Notifications, description _Updates and alerts for your account_          |
| Filters      | **All** and **Unread only**; **Mark all read** button                          |
| List row     | Title, body (or _No message content_), unread/read badge, **Mark read** button |
| Empty states | _No notifications_ or _No unread notifications_; **Back to dashboard**         |
| Error state  | _Could not load notifications_ with **Try again**                              |
| Feedback     | Toasts _Notification marked as read._ and _All notifications marked as read._  |

:::

## Settings screens {#auditor-screen-settings}

::: table {#tbl-screen-settings-cross caption="Settings pages — profile, password and appearance"}

| Page / field     | Validation and behaviour                                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile          | **Name** (2–120 chars), **Email** (valid email, unique), **Phone** (max 40), **Job title** (max 120), **Save profile**; email hint _Changing your email may require verification_; toast _Profile updated._ |
| Password         | **Current password**, **New password**, **Confirm new password**, **Update password**; confirmation must match; wrong current password shows _Your password is incorrect._; success revokes other sessions  |
| Appearance       | **Theme** (Light/Dark/System), **Language** (English/Bahasa Indonesia), **Color theme** card grid with default palette; changes persist in cookies                                                          |
| Appearance state | No save button; controls apply immediately                                                                                                                                                                  |

:::

::: table {#tbl-screen-settings-security caption="Settings security — two-factor authentication"}

| Element        | Behaviour                                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status         | **Enabled** or **Disabled** badge; seeded state Disabled                                                                                            |
| Enable action  | **Enable 2FA** opens dialog asking password; then shows QR code and manual secret; **Verify code** accepts 6-digit code; success shows backup codes |
| Disable action | **Disable 2FA** opens dialog with password confirmation and disables on success                                                                     |
| Errors         | _Your password is incorrect_, _That code is invalid_, generic _Something went wrong. Try again._                                                    |

:::

::: figure {#fig-auditor-settings-password src="shot:auditor/en/desktop/settings-password" alt="Settings password form with current, new and confirm password fields and Update password button" caption="Password settings form"}
:::

## Error pages {#auditor-screen-error-pages}

- **403 Access denied** (`/403`) — heading _Access denied_, text _You do not have permission to view this page_, **Back to dashboard** button.
- **404 Page not found** — shown for unknown report keys, unknown record ids and unknown routes.
- **Session missing** — the proxy redirects to `/login?next=<path>`; after sign-in the original path is restored.
