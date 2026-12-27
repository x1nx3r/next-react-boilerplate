# Screen and field reference {#hr-head-screens}

This chapter describes every screen, tab, dialog and field reached by the HR Head account, including its empty, loading, validation, masked and error states. Permission tokens are shown in `code`; the full matrix is in [the permission matrix](#hr-head-permission-matrix).

## Application shell and navigation {#hr-head-shell}

After sign-in the application shell has three persistent areas:

- **Sidebar** — groups filtered by the signed-in permissions. The HR Head sees Home, People, Me, Work, Payroll, Performance, Reports and Administration; the Hiring group is hidden. In icon-collapsed mode the labels move into tooltips; on mobile the sidebar opens in a sheet.
- **Header** — sidebar toggle, breadcrumb, notification bell with unread badge, language switcher (`EN` / `ID`) and light/dark/system theme toggle. The breadcrumb shows mapped segments for admin/settings/notifications routes and falls back to the **Dashboard** label on routes without a mapped segment.
- **Account menu** — bottom of the sidebar. It shows the signed-in name and role label, links to `/settings/profile`, `/settings/password`, `/settings/appearance` and `/settings/security`, and **Sign out**. Settings are not a sidebar group; they are reached from this menu.

Every page has one `h1` in the page header, followed by its description and action buttons. Loading boundaries show skeleton placeholders; route errors render the shared error boundary with **Try again** unless the error is a permission or scope error, which redirects to `/403`.

### Role-specific navigation map {#hr-head-nav-map}

::: table {#hr-head-nav-map-table caption="Sidebar groups and items visible to HR Head"}

| Group          | Visible items (href)                                                                                                                                                                                              | Hidden in this group                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Home           | Dashboard (`/dashboard`)                                                                                                                                                                                          | —                                                                                                                           |
| People         | Directory (`/people`), Organization (`/organization`), Attendance (`/attendance`)                                                                                                                                 | —                                                                                                                           |
| Me             | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                | —                                                                                                                           |
| Work           | Approvals (`/approvals`), Notifications (`/notifications`)                                                                                                                                                        | —                                                                                                                           |
| Payroll        | Payslips (`/payroll/payslips`)                                                                                                                                                                                    | Periods & runs, Adjustments (`hris.payroll.period.read` / `hris.payroll.run.read` / `hris.payroll.adjustment.read` missing) |
| Performance    | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`) | —                                                                                                                           |
| Reports        | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                        | —                                                                                                                           |
| Administration | Audit log (`/admin/audit`)                                                                                                                                                                                        | Users, Roles, Access scopes                                                                                                 |
| Hiring         | — (entire group hidden)                                                                                                                                                                                           | Vacancies, Pipeline, Candidates, Interviews, Offers                                                                         |

:::

### Dashboard {#hr-head-dashboard}

The dashboard page has two renderings. HR Head lacks `hris.identity.user.read`, so it renders the **personal fallback** rather than the tenant statistics cards and charts. The fallback contains:

- **Page header** — title _Dashboard_, description, and a **Profile** action linking to `/settings/profile`.
- **Profile card** — avatar initials, signed-in name, email, role badge, account status badge, job title and phone number (or `—` when empty).
- **Stat cards** — Role, Status and Security (Enabled/Disabled for two-factor authentication).
- **Shortcut buttons** — Profile, Password and Security, opening the matching settings pages.

::: figure {#fig-hr-head-dashboard src="assets/en/desktop/dashboard.webp" alt="HR Head dashboard showing the personal profile card, role/status/security stat cards and settings shortcut buttons with the filtered sidebar" caption="HR Head dashboard: personal fallback because identity user read is not granted"}
:::

::: figure {#fig-hr-head-dashboard-mobile src="assets/en/mobile/dashboard-annotated-mobile.annotated.webp" alt="Mobile dashboard with a collapsed navigation header and the personal profile card labelled 1" caption="Mobile dashboard with the collapsed shell and profile summary"}
:::

::: figure {#fig-hr-head-dashboard-annotated src="assets/en/desktop/dashboard-annotated-desktop.annotated.webp" alt="Annotated desktop dashboard with box 1 around the sidebar and box 2 around the profile and stat cards" caption="Annotated dashboard: 1 sidebar groups, 2 role and account summary"}
:::

## People module {#hr-head-people-screens}

### Employee directory (`/people`) {#hr-head-people-directory}

The directory lists employees in the `COMPANY` scope, 20 rows at a time with cursor pagination.

- **Header** — _Employee directory_, description and **New employee** button (shown because `hris.employee.create` is granted).
- **Filters** — Search (`q`, code/name/email), Organization unit dropdown, Status dropdown (Preboarding, Probation, Active, Notice period, Terminated, Archived) and **Apply** / **Clear**. Filters are preserved in the URL and in cursor links.
- **Masked hint** — shown when any row has masked fields; masked cells render `••••`.
- **Invalid cursor alert** — _The page cursor was invalid. Showing the first page instead._ when the cursor cannot be decoded.
- **Table columns** — Employee code, Legal name (link to `/people/[id]`), Organization unit, Position and Status.
- **Footer** — row count, Previous, current page number and Next. Arriving at an empty page with a cursor falls back to the first page.
- **Empty state** — _No employees found_ with the **New employee** action.

::: figure {#fig-hr-head-people-directory src="assets/en/desktop/people-directory.webp" alt="Employee directory with search and filter controls above a table of seeded employees" caption="Employee directory with filters, masked-aware table and pagination"}
:::

::: figure {#fig-hr-head-people-directory-annotated src="assets/en/desktop/people-directory-annotated-desktop.annotated.webp" alt="Annotated employee directory with box 1 around the filter panel and box 2 around the employee table" caption="Annotated directory: 1 filters, 2 employee rows"}
:::

### New employee (`/people/new`) {#hr-head-people-new}

The creation form creates a person, employee record and preboarding employment in one step. All fields are on one page grouped in three cards.

::: table {#hr-head-people-new-fields caption="New employee form fields and rules"}

| Section            | Field               | Rule                                                    |
| ------------------ | ------------------- | ------------------------------------------------------- |
| Identity           | Legal name          | Required, 1–200 characters                              |
| Identity           | Preferred name      | Optional, max 120                                       |
| Identity           | Personal email      | Optional, valid email format                            |
| Identity           | Phone               | Optional, max 40                                        |
| Identity           | Date of birth       | Optional valid date (`YYYY-MM-DD`)                      |
| Identity           | Gender              | Optional: Male, Female, Other, Unspecified              |
| Statutory and bank | NIK                 | Optional, exactly 16 digits                             |
| Statutory and bank | NPWP                | Optional, 15–16 digits or `00.000.000.0-000.000` format |
| Statutory and bank | Bank name           | Optional, max 120                                       |
| Statutory and bank | Bank account number | Optional, digits only, max 34                           |
| Statutory and bank | Bank account holder | Optional, max 160                                       |
| Employment         | Employment type     | Required, from active `EMPLOYMENT_TYPE` master values   |
| Employment         | Organization unit   | Required, from organisation tree options                |
| Employment         | Position            | Required, from active positions                         |
| Employment         | Start date          | Required valid date                                     |
| Employment         | Probation end date  | Optional valid date                                     |

:::

Submitting calls `createEmployeeAction` (`hris.employee.create`). Success shows the toast _Employee created._ and a busy state _Creating..._; field errors are translated from `validation.*`, and domain errors such as `EMPLOYEE_DUPLICATE`, `EMPLOYEE_CODE_CONFLICT`, `INVALID_COMPANY`, `FORBIDDEN_SCOPE` appear in the form alert. The **Back to directory** button returns to `/people`.

### Employee profile (`/people/[id]`) {#hr-head-people-detail}

The profile page is opened from the directory name link or directly by employee ID. The page header shows the legal name and a meta line `{employeeCode} · {status}`. Actions are **Back to directory** and **Edit** (when `hris.employee.update` is granted). A masked-fields banner lists fields hidden by scope or role.

Four tabs are available, and the active tab is stored in `?tab=`:

1. **Profile** — read-only cards:
   - Identity: Legal name, Preferred name, Date of birth, Gender, Photo document (Photo on file / No photo on file).
   - Contact and family: Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education.
   - Statutory: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number.
   - Bank: Bank name, Bank account number, Bank account holder.
   - Employment: Employee code, Status, Organization unit, Position, Employment type, Start date, End date, Contract end date, Probation end date.
   - Reporting lines table: Manager, Type (Primary/Secondary), From, To, Note; empty text _No reporting lines recorded._
2. **Timeline** — employment events table (see below).
3. **Documents** — employee documents table and upload dialog (see below).
4. **Onboarding** — progress, activation gate, task list and actions (see below).

The **Edit employee profile** dialog edits person fields only: Legal name (required), Preferred name, Personal email, Phone, Date of birth, Gender, Marital status, Address line/city/province/postal code, Emergency contact name/phone, Education school/level/year, NIK, NPWP, BPJS numbers, Bank name/account/holder. Employment-controlled fields (status, unit, position, dates) are intentionally not editable here; use an employment event. Saving calls `updateEmployeeProfileAction` (`hris.employee.update`), shows _Profile updated._ on success and keeps the dialog open on validation errors.

::: figure {#fig-hr-head-people-profile src="assets/en/desktop/people-profile.webp" alt="Employee profile tab with identity, contact, statutory, bank and employment cards for a seeded employee" caption="Employee profile tab with read-only cards and the tab switcher"}
:::

### Employment timeline (`/people/[id]?tab=timeline`) {#hr-head-people-timeline}

The timeline lists effective-dated employment events with columns Effective date, Event, Reason, Status, Document and Actions.

- **Statuses** — Pending approval, Scheduled, Applied, Rejected, Cancelled.
- **Create event** dialog (`hris.event.create`) — Event type, Effective date (required), Reason (required, max 1000), optional document, and type-specific fields: New position, New organization unit, Target company, Employment type, New manager, Contract end date, End date, Probation end date, New status. Only create types are listed: Promotion, Transfer, Manager change, Company change, Contract change, Status change, Probation confirmation, Resignation.
- **Type rules** — Promotion requires a position; Transfer requires an organisation unit; Manager change requires a manager; Company change requires company, unit and position; Contract change requires at least one contract date or metadata; Status change requires a new status; Resignation status must be Notice period or Terminated. Promotion, Transfer and Company change require a supporting document. Effective dates cannot be more than 30 days in the past.
- **Cancel event** dialog — available for Pending approval or Scheduled events, with optional cancellation reason. Applied, Rejected and Cancelled events cannot be cancelled.

::: figure {#fig-hr-head-people-timeline src="assets/en/desktop/people-timeline.webp" alt="Employment timeline tab showing the create event action and an empty timeline table" caption="Employment timeline tab with the Create event action and empty state"}
:::

### Employee documents (`/people/[id]?tab=documents`) {#hr-head-people-documents}

The Documents tab lists documents with columns Title, Type (with a Sensitive badge when applicable), Current version, Uploaded, Size and Actions.

- **Upload document** dialog (`hris.document.upload`) — File (required; PDF, PNG, JPEG, DOCX or XLSX), Document type (required), optional Title. Errors: _Choose a file to upload._ and _Choose a document type._
- **Download** — calls the signed download flow; failure shows _Could not prepare the download._
- **Empty state** — _No documents_ with helper to upload contracts, decrees or certificates.

::: figure {#fig-hr-head-people-documents src="assets/en/desktop/people-documents.webp" alt="Employee documents tab with the upload action and an empty documents table" caption="Employee documents tab with the Upload document action"}
:::

### Onboarding (`/people/[id]?tab=onboarding`) {#hr-head-people-onboarding}

The onboarding tab has two summary cards and a task table:

- **Progress** — done/total summary, percent, progress bar, Completed, Waived and Open required counters.
- **Activation gate** — status badge Disabled, Blocked, Clear or Not applicable, with explanation. Blocked lists the open required task codes; Not applicable appears when employment is not in preboarding.
- **Generate tasks** (`hris.onboarding.manage`) — generates tasks from the active onboarding template; toast _Generated {created} onboarding task(s)._
- **Task table** — Task (title + code), Status (Not started, Assigned, In progress, Completed, Waived), Due date, Owner (Assigned/Unassigned), Requirements (Required/Optional, Evidence required), Evidence (document label or waiver reason) and Actions.
- **Complete** dialog — evidence document selector; required when the task requires evidence. Submits `completeOnboardingTaskAction`.
- **Waive** dialog (`hris.onboarding.waive`) — waiver reason is required. Submits `waiveOnboardingTaskAction`.
- **Empty state** — _No onboarding tasks_ with guidance to generate tasks.

::: figure {#fig-hr-head-people-onboarding src="assets/en/desktop/people-onboarding.webp" alt="Onboarding tab with progress and activation gate cards above an empty task table and Generate tasks button" caption="Onboarding tab with progress, activation gate and Generate tasks"}
:::

### New employee screenshots {#hr-head-people-new-figure}

::: figure {#fig-hr-head-people-new src="assets/en/desktop/people-new.webp" alt="New employee form with identity, statutory and employment sections" caption="New employee form with the three grouped cards"}
:::

## Organisation module {#hr-head-organization-screens}

### Organisation tabs (`/organization`) {#hr-head-organization-tabs}

The header shows **Organization** and description _Manage the organization tree, positions and master data._ Three tabs are switched with `?tab=tree` (default), `?tab=positions` and `?tab=masters`. HR Head holds `hris.org.read`, `hris.position.read` and `hris.master.read`, so all three tabs are visible.

#### Organisation tree {#hr-head-organization-tree}

- The tree renders organisation units with type (Division, Department, Team), code, parent/child hierarchy and employee occupancy (`{count} employees`).
- **New unit** (`hris.org.manage`) opens the unit dialog: Company (required), Type (Division/Department/Team), Code (required, unique per company), Name (required), Parent unit (or _No parent (root)_).
- Existing units expose **Edit** and **Archive**. Archive confirmation states that archived units stay in history but are hidden from active selection.
- Errors: `ORG_CYCLE_DETECTED`, `ORG_DEPTH_EXCEEDED`, `ORG_UNIT_CODE_CONFLICT`, `MASTER_IN_USE`, `NOT_FOUND`, `ASSIGNMENT_CONFLICT`, `VALIDATION_FAILED`.

::: figure {#fig-hr-head-organization-tree src="assets/en/desktop/organization-tree.webp" alt="Organization tree tab showing seeded Engineering, Platform and Product units with occupancy" caption="Organisation tree with New unit and edit/archive actions"}
:::

#### Positions {#hr-head-organization-positions}

- Header action **New position** (`hris.position.manage`).
- Table columns: Title, Organization unit, Job family, Level, Grade, Status (Active/Inactive/Archived), Occupancy (`{count} assigned`) and Actions.
- Position dialog fields: Title (required, max 200), Organization unit (optional), Job family (optional active master), Level (optional active master), Grade (optional active master), Status (Active/Inactive/Archived).
- Edit and Archive are available per row; archived positions hide their archive action. Empty state offers **New position**.

::: figure {#fig-hr-head-organization-positions src="assets/en/desktop/organization-positions.webp" alt="Positions tab showing seeded positions, their classifications, status and occupancy" caption="Positions tab with classification, status and occupancy columns"}
:::

#### Master data {#hr-head-organization-masters}

- **Type filter** selects Job family, Role category, Level, Grade, Employment type or Employment status.
- **New value** (`hris.master.manage`) dialog fields: Type (fixed to the selected filter when creating), Code (required, max 64), Name (required, max 200), Rank (whole number or empty), Description (max 1000), Parent value (optional), Active toggle.
- Table columns: Code, Name, Rank, Parent, Description, Status (Active/Archived) and Actions (Edit, Archive). Editing omits Type and Code from the editable payload; archiving is blocked when the value is in use (`MASTER_IN_USE`).
- Empty state: _No master values for this type_.

::: figure {#fig-hr-head-organization-masters src="assets/en/desktop/organization-masters.webp" alt="Master data tab with type filter, New value action and a table of master values" caption="Master data tab with the type filter and seeded values"}
:::

## Attendance module {#hr-head-attendance-screens}

### Attendance administration (`/attendance`) {#hr-head-attendance-tabs}

The header has _Attendance administration_ and three shortcut buttons: **Attendance days** (`/attendance/days`), **Correction requests** (`/attendance/corrections`) and **Attendance exceptions** (`/attendance/exceptions`). Three tabs use `?tab=sites` (default), `?tab=shifts` and `?tab=schedules`.

#### Sites {#hr-head-attendance-sites}

- Table columns: Name, Company, Address, Timezone, Geofence (`latitude, longitude · radius m` or _No geofence_), Status (Active/Archived) and Actions.
- **Create site** / **Edit work site** (`hris.attendance.site.manage`) fields: Company (required), Name (required, max 200), Address (max 500), Timezone (required, IANA identifier such as `Asia/Jakarta`), Latitude (-90..90), Longitude (-180..180), Radius in metres (positive whole number) and Active toggle. Latitude and longitude must be supplied together.
- Archive is available for active sites; a site in use returns `SITE_IN_USE`. Empty state: _No work sites yet_.

::: figure {#fig-hr-head-attendance-sites src="assets/en/desktop/attendance-sites.webp" alt="Attendance sites tab showing the seeded STC HQ site with its timezone and geofence" caption="Attendance sites tab with site dialog actions and geofence column"}
:::

::: figure {#fig-hr-head-attendance-annotated src="assets/en/desktop/attendance-sites-annotated-desktop.annotated.webp" alt="Annotated attendance screen with box 1 around the header and box 2 around the sites table" caption="Annotated attendance administration: 1 header actions, 2 sites table"}
:::

#### Shifts {#hr-head-attendance-shifts}

- Table columns: Code, Name, Company (or `—`), Time (`HH:MM–HH:MM`, with _crosses midnight_ marker), Break (minutes), Late tolerance (minutes), Status and Actions.
- **Create shift** / **Edit shift** fields: Code (required, max 64), Name (required, max 200), Company (optional, tenant-wide when _No company (tenant-wide)_), Start time and End time (`HH:MM`), Crosses midnight toggle, Break minutes (>= 0 whole number), Late tolerance minutes (>= 0 whole number), Active toggle.
- Validation: milliseconds are not accepted; end time must be after start time unless Crosses midnight is enabled, in which case end must be before start. Duplicate codes return `SHIFT_CODE_CONFLICT`; archived-but-used shifts return `SHIFT_IN_USE`.

::: figure {#fig-hr-head-attendance-shifts src="assets/en/desktop/attendance-shifts.webp" alt="Shifts tab showing Day Shift and Night Shift with time windows, breaks and tolerances" caption="Shifts tab with Day Shift and midnight-crossing Night Shift"}
:::

#### Schedules {#hr-head-attendance-schedules}

- Table columns: Employee, Shift, From, To (`—` when open-ended), Work days (Monday–Sunday labels), Status and Actions.
- **Create work schedule** / **Edit work schedule** fields: Employee (required on create), Shift (optional; _No shift_), Effective from (required date), Effective to (optional date, on or after Effective from), Work days (at least one checkbox from Monday to Sunday), Active toggle.
- Overlapping effective periods for the same employee return `SCHEDULE_OVERLAP`. Empty state: _No schedules yet_.

::: figure {#fig-hr-head-attendance-schedules src="assets/en/desktop/attendance-schedules.webp" alt="Schedules tab showing the seeded employee schedule with Day Shift and Monday to Friday work days" caption="Schedules tab with effective period and work-day selection"}
:::

### Attendance days (`/attendance/days`) {#hr-head-attendance-days}

- **Filter card** — Employee ID, From date, To date and Status (Present, Late, Absent, Leave, Holiday, Exception, Pending), with **Filter** button. The form submits GET parameters.
- **Error alert** — `Could not load attendance days: {code}` when a status is invalid or the service rejects the range.
- **Table columns** — Employee, Work date, Clock in, Clock out, Worked (min), Late (min), Status. Instants are formatted in the employee's timezone (falling back to the tenant default).
- **Empty state** — _No attendance days found._
- Action button **Correction requests** links to `/attendance/corrections`.

::: figure {#fig-hr-head-attendance-days src="assets/en/desktop/attendance-days.webp" alt="Attendance days page with employee, date and status filters above an empty results table" caption="Attendance days filters and empty seeded state"}
:::

### Attendance exceptions (`/attendance/exceptions`) {#hr-head-attendance-exceptions}

- **Header actions** — **Back to attendance** and **Correction requests**.
- **Filters** — Employee ID, Work date and Status (Open, Pending, Approved, Rejected, Cancelled).
- **Table columns** — Employee, Work date, Type (Missing check-in / Missing check-out), Status and Detected at (formatted in company timezone).
- **States** — invalid date or status shows the validation alert; empty state _No attendance exceptions found_ with helper that missing-punch exceptions appear when the job detects them; scope or tenant errors redirect to `/403`.

::: figure {#fig-hr-head-attendance-exceptions src="assets/en/desktop/attendance-exceptions.webp" alt="Attendance exceptions page with three filters and an empty state panel" caption="Attendance exceptions filters and empty state"}
:::

### Attendance corrections (`/attendance/corrections`) {#hr-head-attendance-corrections}

This page combines an inline correction-request form (available to any authenticated employee with a linked employee record) and a review list.

- **Request a correction form** — Work date (required date), Correction type (Missing check-in, Missing check-out, Wrong time), Proposed punch time (required `datetime-local`), Reason (required). Submits the inline server action; success redirects to `?submitted=1` and shows _Correction request submitted._; invalid input redirects with `?error=VALIDATION_FAILED`; domain errors redirect with `?error=CODE`.
- **Correction requests table** — Employee, Work date, Type, Status (Pending/Approved/Rejected/Returned/Cancelled), Reason and Actions. When `hris.attendance.correction.approve` is granted, Pending rows show a **Review** link to `/corrections/[correctionId]/decision`.
- **Bulk corrections** button (`hris.attendance.correction.admin`) links to `/corrections/bulk`.
- **Empty state** — _No correction requests found._

::: figure {#fig-hr-head-attendance-corrections src="assets/en/desktop/attendance-corrections.webp" alt="Attendance corrections page with the inline request form and an empty request list" caption="Attendance corrections page with inline request form and Bulk corrections action"}
:::

### Correction decision (`/corrections/[correctionId]/decision`) {#hr-head-correction-decision}

Requires `hris.attendance.correction.approve`. The page loads the correction or returns `not found` when absent, and redirects to `/403` for out-of-scope records.

- **Correction details** — Employee, Work date, Type, Status, Proposed time, Requested by and Reason.
- **Decision form** — Comment (optional; required for Reject or Return) and three submit buttons: **Approve**, **Reject** (destructive style) and **Return** (outline style). The form calls the inline `decide` server action; success redirects with `?decided=1` and shows _Decision recorded._; permission errors redirect to `/403`; domain errors return with `?error=CODE`.
- Comment is validated by the service (`COMMENT_REQUIRED`); self-approval and state conflicts return `SELF_APPROVAL_FORBIDDEN` and `CONFLICT_STATE`.

::: callout {type="note" title="HR Head has attendance correction decision rights"}
The seeded HR Head holds both `hris.attendance.correction.approve` and `hris.attendance.correction.admin` because `HRIS-ROLE-003` grants them. Live checks with the `hr.head@example.com` session return HTTP 200 for `/attendance/corrections` and `/corrections/bulk`, so pending correction rows expose **Review** and the decision page is reachable. A user whose sole role were `LEAVE_HR_HEAD` (not seeded) would hold only `hris.leave.approve` and would lack both correction tokens.
:::

### Bulk corrections (`/corrections/bulk`) {#hr-head-corrections-bulk}

Requires `hris.attendance.correction.admin`.

- **Form fields** — Batch reason (required), Rows (JSON textarea, required, placeholder shows an array of `{employeeId, workDate, correctionType, proposedTime, reason?}`), Dry run only checkbox and **Submit batch**.
- **Result alert** — dry run: _Dry run complete: {applied} valid, {failed} invalid._; applied run: _Batch {batchId}: {applied} applied, {failed} failed._ Query parameters are `applied`, `failed`, `dryRun`, optional `batchId`; error redirects carry `?error=CODE`.
- **Limits** — up to 200 rows (`BATCH_LIMIT_EXCEEDED`); invalid JSON redirects with `VALIDATION_FAILED`.
- **Back to corrections** returns to `/attendance/corrections`.

::: figure {#fig-hr-head-corrections-bulk src="assets/en/desktop/corrections-bulk.webp" alt="Bulk attendance corrections page with reason, JSON rows textarea and dry-run checkbox" caption="Bulk corrections form with JSON rows and dry-run option"}
:::

## Me and self-service module {#hr-head-me-screens}

### My attendance (`/me/attendance`) {#hr-head-my-attendance}

- **No employee record state** — _No employee record linked_ with helper to contact HR.
- **Today card** — today's date and timezone, status badge (Present/Late/Absent/Leave/Holiday/Exception/Pending or _Not punched_), four readouts (Check-in, Check-out, Worked, Late), and the punch form:
  - Work mode select: _At office (WFO)_ or _Work from home (WFH)_ (WFH disabled when config disables it).
  - Attendance photo input when `photo_required` is on; JPEG/PNG, camera capture hint.
  - Latitude and Longitude optional manual fields when WFO; leave blank to use device location. Coordinates must be valid and paired.
  - **Check-in** / **Check-out** buttons with busy states; errors such as `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED` are translated from the action error map.
- **Attendance history** — latest computed days with work date, status badge, clock-in, clock-out and worked minutes; empty state _No attendance records yet_.
- **Leave quota** — one card per leave balance with Available, Entitlement, Used and Pending; actions **Correction requests** (`/me/attendance/corrections`) and **My leave** (`/me/leave`). Empty state _No leave balances available._

::: figure {#fig-hr-head-my-attendance src="assets/en/desktop/my-attendance.webp" alt="My attendance page with today punch card, attendance history and leave quota sections" caption="My attendance with punch card, history and leave quota cards"}
:::

### My correction requests (`/me/attendance/corrections`) {#hr-head-my-corrections}

- **Header** — title _Attendance corrections_, description and **Back to my attendance**.
- **Request form** — Work date, Correction type, Proposed punch time, Reason and **Submit correction**; success shows _Correction request submitted._
- **My correction requests table** — Work date, Type, Status and Reason; empty state _No correction requests yet._
- **No employee state** — hides the form and explains that the account is not linked.

::: callout {type="note" title="No committed screenshot for this coverage-omitted route"}
`/me/attendance/corrections` is live and reachable (HTTP 200) for `hr.head@example.com`, but `coverage.mjs` omits it from the 36 reachable pages because the page carries no permission token and no navigation entry. The manifest `screenshots.json` therefore contains only coverage-listed routes and this screen is documented textually instead of captured.
:::

### My leave (`/me/leave`) {#hr-head-my-leave}

Requires `hris.leave.read`. HR Head lacks `hris.leave.request`, so the **Request leave** button is not rendered and `/me/leave/new` redirects to `/403`.

- **Leave balances** — cards per leave type and period: Available, Entitlement, Used, Pending, plus Carried forward and Expiring when greater than zero; empty state _No leave balances available._
- **My leave requests** — list with leave type, status badge (Draft, Submitted, In review, Approved, Rejected, Returned, Completed, Cancelled), date range, days requested and reason.
- **Cancel request** — shown because `hris.leave.override` is granted (and because the request is not Cancelled/Rejected). The confirmation dialog requires a reason when the request is Approved or Completed, with buttons **Cancel leave** and **Keep request**. Success shows _Leave request cancelled._ Empty state _No leave requests yet_.
- **No employee state** — when the account has no linked employee record.

::: figure {#fig-hr-head-my-leave src="assets/en/desktop/my-leave.webp" alt="My leave page showing leave balance cards for seeded leave types and an empty request list" caption="My leave balances for Annual, Sick and Unpaid leave"}
:::

### My profile (`/me/profile`) {#hr-head-my-profile}

Requires `hris.self.read`. The read-only summary shows Legal name, Employee code, Status, Organization unit, Position, Employment type, Gender, Start date and End date. When `hris.self.update` is granted, the editable card exposes only fields enabled in the tenant's `EMPLOYMENT.self_service_fields` configuration; supported fields are phone, personal email, preferred name, marital status, address (line, city, province, postal code), emergency contact (name, phone) and education (school, level, year). The photo document is displayed read-only. If no field is editable, the card shows _No self-service fields are editable for your account right now._ A read-only notice appears when `hris.self.update` is missing. Validation errors are translated per field and the save button shows _Saving..._.

::: figure {#fig-hr-head-my-profile src="assets/en/desktop/my-profile.webp" alt="My profile page with identity summary and self-service editable fields card" caption="My profile summary and self-service edit card"}
:::

### My payslips (`/me/payslips`) {#hr-head-my-payslips}

Requires both `hris.payroll.payslip.read` and `hris.self.read`. The page resolves the linked employee and lists their payslips with columns Payslip, Period, Status, Gross, Net and Actions (View/Print). Company column is hidden for the self-service list. Empty helper: _Your payslips will appear here after payroll is finalized._ Amounts are masked when salary viewing is restricted (HR Head holds `hris.salary.view`, but the component still respects `maskedFields`). Seeded data has no payslips yet, so the initial state is empty.

::: figure {#fig-hr-head-my-payslips src="assets/en/desktop/my-payslips.webp" alt="My payslips page with an empty state explaining payslips appear after payroll is finalized" caption="My payslips empty state in seeded demo data"}
:::

## Work module: approvals and notifications {#hr-head-work-screens}

### Approvals list (`/approvals`) {#hr-head-approvals}

The page requires one of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve` or `hris.payroll.run.approve`. HR Head holds the first three.

- **Filter toggle** — **Pending** (`?status=PENDING`, default) and **Completed** (`?status=COMPLETED`). Invalid status returns `VALIDATION_FAILED`.
- **Task cards** — workflow type (Leave request / Attendance correction), due date, workflow status badge, and request details: leave type, dates, days, leave status, reason; or work date, correction type, proposed time, status, reason. Missing entity details show _Linked request details are not available to your role._ The footer shows created time and a **Review** button to `/approvals/[id]`.
- **Empty state** — _No approvals to review_ with helper explaining tasks appear when a request needs a decision. Seeded demo data has no workflow instances, so this is the initial state.
- The page filters the task feed to leave and attendance-correction workflow types even though development-plan and payroll approval permissions contribute to navigation visibility.
- **HR Head specifics** — HR Head holds `hris.leave.approve`, `hris.attendance.correction.approve` and `hris.developmentplan.approve` (not `hris.payroll.run.approve`). The tenant role `LEAVE_HR_HEAD` makes the HR Head the seeded candidate for the `HR_HEAD` leave tier when configured; it does not add a 56th token. Active delegations to the HR Head add the delegator's tasks to this list (`listMyApprovals` includes delegator user IDs; delegation is recorded on the approval action via `delegatedFromUserId`).

::: figure {#fig-hr-head-approvals src="assets/en/desktop/approvals.webp" alt="Approvals page with Pending and Completed filter buttons and an empty approvals panel" caption="Approvals centre pending filter in the seeded demo state"}
:::

### Approval detail (`/approvals/[id]`) {#hr-head-approval-detail}

- **Workflow card** — Status, Current step (Manager/HRD/HR Head or raw key), Requested by, Started at, Completed at, Cancelled at.
- **Request details** — leave fields (employee, leave type, dates, days, status, requested by, reason) or correction fields (employee, work date, correction type, proposed time, status, requested by, reason); otherwise _Linked request details are not available to your role._
- **Decision form** — shown only when the workflow is `IN_REVIEW` and the signed-in user has a pending task and the matching approval permission. Fields: Comment (required for Reject or Return) and buttons **Approve**, **Reject**, **Return**. When a workflow is in review but no task is assigned to the actor, the page shows _No pending task is assigned to you for this request._
- **Timeline** — Approval tasks (step, task status, assignee userId, due date) and Decision history (action, actor userId, timestamp, comment); empty text _No workflow activity yet._
- **HR Head visibility and delegation** — because HR Head holds `hris.workflow.config` and `hris.audit.read`, `getWorkflowInstance` permits reading any workflow instance in the tenant by ID; the decision form still appears only when HR Head holds a pending task on the instance (directly or via an active delegation) and the matching token. Current step `hr_head` is labelled **HR Head**; delegated decisions store the delegator in the action metadata.

### Notifications (`/notifications`) {#hr-head-notifications}

- **Header actions** — **All** / **Unread only** filter toggle and **Mark all read** (disabled when unread count is 0).
- **Notification list** — each item shows title (or _Notification_), Unread/Read badge, body (or _No message content._), timestamp and **Mark read** for unread items. Unread items get a subtle left border and muted background.
- **Pagination** — 20 per page with Previous/Next and cursor history.
- **Empty states** — _No notifications_ with **Back to dashboard**, or _No unread notifications_ with **Show all notifications**.
- **Actions** — `markNotificationReadAction` and `markAllNotificationsReadAction` (authenticated, own notifications only). Conflict state returns `conflictState` (_This notification is no longer unread._).

::: figure {#fig-hr-head-notifications src="assets/en/desktop/notifications.webp" alt="Notifications page with All and Unread only filters, Mark all read disabled and an empty state" caption="Notifications page in the seeded demo state"}
:::

## Payroll module {#hr-head-payroll-screens}

### Payslips list (`/payroll/payslips`) {#hr-head-payroll-payslips}

Requires `hris.payroll.payslip.read`. HR Head can list payslips in scope with columns Payslip, Employee, Period, Company, Status, Gross, Net and Actions (View/Print). Amounts are masked when `maskedFields` includes them. Empty state: _No payslips yet_ with helper _Payslips are generated when a payroll run is finalized._ Seeded demo data contains no finalized run or payslip, so the list is empty until payroll runs are finalized by a payroll role.

::: figure {#fig-hr-head-payroll-payslips src="assets/en/desktop/payroll-payslips.webp" alt="Payroll payslips page with an empty state explaining payslips are generated when a run is finalized" caption="Payroll payslips list in the seeded demo state"}
:::

### Payslip detail (`/payroll/payslips/[id]`) {#hr-head-payslip-detail}

- **Header** — _Payslip {number or id}_, description `{employee} · {period}`, actions **Back to payslips**, **Printable view** (`/payslips/[id]`) and **Download document** (when a document is linked, the payslip is not masked and `hris.document.read` is granted).
- **Summary card** — Employee, Period, Payslip number, Status, Gross, Net, Issued at, Paid at. Amounts show `••••` and a masked notice when masked.
- **Deductions card** — Component and Amount rows; _No deductions recorded._ when empty; masked notice when hidden. `notFound` for missing payslip; scope/tenant errors redirect to `/403`.

### Printable payslip (`/payslips/[id]`) {#hr-head-payslip-print}

Standalone printable page with company name, period, payslip number, employee, status, gross, deduction rows (or masked row), net and generated note. Header actions **Back to payslip** and **Print** (hidden when printing). Same permission and masking rules as the detail page.

## Performance module {#hr-head-performance-screens}

All performance pages are reachable for HR Head because the role holds `hris.performance.cycle.read` plus the management, calibration, assessment, goal, competency, development-plan and career-path permissions. Seeded demo data has no cycles, frameworks, plans or paths, so the initial screens are empty states.

### Performance cycles (`/performance`) {#hr-head-performance-cycles}

- **Header action** — **New cycle** (`hris.performance.cycle.manage`).
- **Status filter** — All statuses, Draft, Published, In progress, Calibration, Finalized and Closed.
- **Table columns** — Cycle (link to detail), Company, Period, Frequency (Live/Weekly/Monthly/Quarterly/Semester/Annual), Scale, Calibration (Enabled/Disabled), Status and Actions (View cycle, Edit/Publish for Draft, Close for In progress or Calibration).
- **Cycle dialog** — Cycle name, Company, Period start, Period end, Frequency, Rating scale (1–5 or configured integer), KPI weight (%), Competency weight (%), weights total indicator (must total 100), Enable 360 peer reviews, Enable calibration. Draft only editable; publishing snapshots participants and notifies them; closing requires waiving outstanding reviews.
- **Close dialog** — lists outstanding reviews with **Waive {name} ({type})** checkboxes and optional waiver reason; _All reviews are resolved._ when none remain.
- **Empty state** — _No performance cycles yet_ with **New cycle**.

::: figure {#fig-hr-head-performance-cycles src="assets/en/desktop/performance-cycles.webp" alt="Performance cycles page with status filters and an empty cycles panel with New cycle action" caption="Performance cycles page in the seeded demo state"}
:::

### Cycle detail (`/performance/cycles/[id]`) {#hr-head-performance-cycle-detail}

- **Header** — cycle name, period description, **All cycles**, optional Edit/Publish for Draft, **Close cycle** for In progress/Calibration.
- **Cycle configuration** — Status, Frequency, Rating scale, Participants count, KPI weight, Competency weight, 360 enabled, Calibration enabled, company name.
- **Review progress** — Total, Draft, Submitted, In review, Calibrated, Final counts.
- **Rating distribution** — bands Outstanding, Exceeds expectations, Meets expectations, Needs improvement, Unsatisfactory with count bars.
- **Participants** — Employee, Position, Employment status; empty state when none.
- **Calibration table** — Employee, Type, Status, Scores ({count} criteria or masked), Weighted score, Overall rating, Calibrated rating, Calibration notes; actions **Aggregate** (Submitted/In review) and **Calibrate** (when calibration enabled and status Submitted/In review/Calibrated). Calibration dialog requires a rating between 1 and scale.
- **Goals** — Employee, Goal title, Weight, Target value, Goal status, Versions.

### My performance (`/performance/my`) {#hr-head-performance-my}

- **Cycle selector** — published cycles (name + period); defaults to the latest active cycle; an unknown `cycleId` redirects to `/403`.
- **Tabs** — Goals, Self assessment, Peer reviews, Result. All four tabs are available to HR Head because self, peer and cycle-read permissions are granted.
- **Goals** — table of goal title, weight, target value, goal status and version history (`effectiveFrom: targetValue (reason)`).
- **Self assessment** — goal criteria list with score dialog when the window is open; locked note after submission; comments.
- **Peer reviews** — peer assignment list, score submission when the window is open, anonymous peer feedback received; empty states when none.
- **Result** — final/calibrated/aggregated rating, band, self/manager status and peer count; _Result not available yet_ until aggregation; manager scores are masked with an aggregate-only note.
- **No cycles / no employee states** — explicit empty panels with dashboard/HR guidance.

::: figure {#fig-hr-head-performance-my src="assets/en/desktop/performance-my.webp" alt="My performance page showing the no published cycles empty state" caption="My performance in the seeded demo state with no published cycles"}
:::

### Team reviews (`/performance/team`) {#hr-head-performance-team}

- **Cycle selector** and **Set goals** action when the cycle is Published or In progress (`hris.performance.goal.manage`).
- **Team reports table** — Employee, Goals (`{count} goals · {total}%`), Self assessment status, Manager assessment status, Peers badges and Actions: **Set goals** when no goals exist and the cycle is editable; **Assess** when the assessment window is open, goals exist and the manager review is absent or Draft; **Assign peers** when 360 is enabled and the cycle is Published/In progress.
- **Set goals dialog** — Goal title, Goal description, Weight (%), Target value, Unit, Measurement method, behavioural definition per scale score; weights must total 100; at least one goal; supports add/remove goal.
- **Change goal target dialog** — appends a version: Effective from, Reason, target value; previous versions preserved.
- **Assign peer reviewers dialog** — choose reviewers for an employee; anonymous by default; requires cycle-manager or manager-assessment permission.
- **Empty state** — _No team members in scope_ or _No published cycles_.

::: figure {#fig-hr-head-performance-team src="assets/en/desktop/performance-team.webp" alt="Team reviews page with cycle selector and no published cycles empty state" caption="Team reviews in the seeded demo state"}
:::

### Competency (`/performance/competency`) {#hr-head-performance-competency}

The page defaults to the first tab the role can see; HR Head can see all three tabs via `?tab=gaps`, `?tab=frameworks` and `?tab=mappings`.

- **Gap results** — table Employee, Competency (`code — name`), Expected, Current, Gap (or Incomplete badge when null), Status (Open/Acknowledged/Resolved), Computed; **Compute gaps** dialog selects Cycle (Any cycle), Employee (All in scope) and Position (All positions), then runs `computeGapsAction`.
- **Frameworks** — cards per framework with name, status badge (Active/Inactive/Archived), **Edit framework**, **Add competency**, and a table of Code, Name, Category, Levels (count), Description and Edit action. **New competency framework** dialog has Name, Status and **Clone SHINE template** toggle. **Add competency** dialog has Framework, Code, Name, Category, Description and Levels JSON placeholder.
- **Mappings** — table Position, Framework, Competency, Expected level, Required (Required/Optional); **New competency mapping** dialog selects Position, Framework, Competency, Expected level and Required toggle; optional mappings are informational.

::: figure {#fig-hr-head-performance-competency src="assets/en/desktop/performance-competency-gaps.webp" alt="Competency page gap results tab with Compute gaps action and empty state" caption="Competency gap results tab in the seeded demo state"}
:::

::: figure {#fig-hr-head-performance-frameworks src="assets/en/desktop/performance-competency-frameworks.webp" alt="Competency frameworks tab with New framework action and empty frameworks panel" caption="Competency frameworks tab"}
:::

::: figure {#fig-hr-head-performance-mappings src="assets/en/desktop/performance-competency-mappings.webp" alt="Competency mappings tab with New mapping action and empty mappings table" caption="Competency mappings tab"}
:::

### Development plans (`/performance/development`) {#hr-head-performance-development}

- **Header action** — **New plan** (`hris.developmentplan.manage`).
- **Table columns** — Employee, Status badge (Draft/Active/Completed/Closed) plus Pending approval badge when a draft has a workflow instance, Items (action · type · target date), Cycle (or `—`) and Actions.
- **Plan dialog** — Employee, Cycle (optional; _No cycle_), item list: Action, Type, Target date (at least one item must have a target date), Success measure, Competency (optional; _No competency_); add/remove item. Create, edit draft, submit for approval (`submitDevelopmentPlanAction`, workflow starts), and close (`closeDevelopmentPlanAction`) with evaluation note.
- **States** — submit only on Draft; close only on Active or Completed; empty state _No development plans yet_.

::: figure {#fig-hr-head-performance-development src="assets/en/desktop/performance-development.webp" alt="Development plans page with New plan action and an empty plans table" caption="Development plans page in the seeded demo state"}
:::

### Career (`/performance/career`) {#hr-head-performance-career}

- **Header action** — **New career path** (`hris.careerpath.manage`).
- **Employee selector** — buttons for employees; selection is stored in `?employeeId=`.
- **Promotion readiness card** — badge Ready/Not ready/Insufficient data, descriptive-only note (_never triggers promotion_), Position, Performance rating (with source), Tenure (years) or _Insufficient data_, Open development plans, readiness criteria chips, failed criteria list, missing data list and competency gaps table (Competency, Expected, Current, Gap/Incomplete, Status).
- **Career paths table** — From position, Job family, Next roles (position + notes), Criteria, Active (Active/Inactive) and Edit action. **Career path** dialog fields: From position, Job family, next-role rows (Role, Notes; add/remove), readiness criteria (minPerformanceRating, maxCompetencyGap, minTenureYears, maxOpenDevelopmentPlans), Active toggle.

::: figure {#fig-hr-head-performance-career src="assets/en/desktop/performance-career.webp" alt="Career page showing the employee selector, promotion readiness card and empty career paths table" caption="Career page with promotion readiness and career paths"}
:::

## Reports and exports {#hr-head-reports-screens}

### Reports catalog (`/reports`) {#hr-head-reports}

Requires `hris.report.view`. The catalog groups accessible reports by module (People, Attendance & leave, Payroll, Hiring, Performance, Identity, Audit). Each card shows report title, report key, filter count and **Open report**.

HR Head can see these reports: `employee.directory`, `employee.headcount`, `attendance.recap`, `leave.balances`, `leave.recap`, `performance.rating_distribution`, `performance.competency_gap`, `identity.access_review` (via `hris.audit.read`) and `audit.events`. `payroll.summary`, `payroll.variance`, `hiring.pipeline` and `hiring.candidates` are not in the catalog because their view permissions are not held; opening those URLs directly redirects to `/403`.

::: figure {#fig-hr-head-reports src="assets/en/desktop/reports.webp" alt="Reports catalog grouped by module with report cards and Open report buttons" caption="Reports catalog with the reports visible to HR Head"}
:::

### Report detail (`/reports/[key]`) {#hr-head-report-detail}

- **Header actions** — **Back to reports**, **Save view** (when a result exists), **Export** (disabled with a reason when filters are invalid, export permission is missing or the report is sensitive and `hris.export` is missing).
- **Filters card** — only the filters declared by the report are sent; invalid, disallowed or oversized ranges show an error alert with the translated code (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).
- **Result summary** — row count, `As of {time}`, applied saved-view badge with **Clear view**, masked-field banner when columns are hidden by role.
- **Saved views card** — list with visibility badge (Private, Shared, Shared by another user), applied badge, updated time, **Apply**, **Edit** and **Delete** for the owner; create/edit dialog fields View name and Visibility (Private/Shared; sharing requires `hris.report.catalog.manage`); delete confirmation requires confirming the view name. Actions: `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`.
- **Results table** — report-specific columns, masked cells and empty state _No rows match these filters_ with clear-filters action.
- **Export dialog** — Report (fixed when opened from a report), Format (CSV/HTML) and **Request export**; success toast _Export requested. Track progress in Exports._; errors such as `RANGE_TOO_LARGE`, `FILTER_NOT_ALLOWED`, `EXPORT_FORMAT_UNSUPPORTED`, `IDEMPOTENCY_CONFLICT` are shown in the dialog.

::: figure {#fig-hr-head-report-employee-directory src="assets/en/desktop/report-employee-directory.webp" alt="Employee directory report page with filters, saved views section and seeded employee rows" caption="Employee directory report run with filters, saved views and result table"}
:::

::: figure {#fig-hr-head-report-leave-balances src="assets/en/desktop/report-leave-balances.webp" alt="Leave balances report page with filters and seeded leave balance rows" caption="Leave balances report with seeded balance rows"}
:::

### Exports (`/exports`) {#hr-head-exports}

Requires `hris.report.view` and either `hris.report.export` or `hris.audit.read`; HR Head holds both.

- **Header actions** — **Back to reports** and **Request export** (disabled with reason _You need permission to request exports._ or _No reports are available for export._).
- **Request export dialog** — report selector, Format CSV/HTML, submit; only reports the actor can view and export (including sensitive reports when `hris.export` is held) are offered.
- **Jobs table** — Report (title + key), Format, Status (Queued/Running/Ready/Failed/Expired), Rows, Requested, Expires and Actions (Download). Download is disabled with _The export artifact is not ready yet._ or _This export artifact has expired._; download token action `createExportDownloadTokenAction` issues a signed URL.
- **Pagination** — newer/older jobs with cursor history (50 per page); empty state _No export jobs yet_ with **Browse reports**.

::: figure {#fig-hr-head-exports src="assets/en/desktop/exports.webp" alt="Exports page with Request export action and empty export jobs state" caption="Exports page in the seeded demo state"}
:::

## Administration and audit {#hr-head-audit-screens}

### Audit log (`/admin/audit`) {#hr-head-audit}

Requires `hris.audit.read`. The page is read-only with an explicit note: _Audit records are append-only and cannot be edited or deleted._

- **Filters** — Actor dropdown (only populated when `hris.identity.user.read` is held; HR Head sees the free-text actor input in the filter component where applicable), Action, Entity type, Entity ID, From and To, with **Apply filters** and **Clear**.
- **Table columns** — Occurred, Actor (name · email or ID), Action, Entity (`type` + id) and Details (expand/collapse showing Before, After, Reason, Request ID, IP address and Sensitive Yes/No; _No snapshot_ when empty).
- **Pagination** — 50 per page with cursor history; an invalid cursor shows the alert _The pagination cursor expired; showing the first page._
- **Empty state** — _No audit events match these filters._ with helper to adjust or clear filters.

::: figure {#fig-hr-head-audit src="assets/en/desktop/audit.webp" alt="Audit log page with read-only notice, filters and an empty audit table" caption="Audit log with read-only notice and filters"}
:::

## Settings {#hr-head-settings-screens}

Settings pages share a two-column layout with a vertical Settings nav (Profile, Password, Appearance, Security) and are reachable from the account menu or directly at `/settings/*`. `/settings` redirects to `/settings/profile`.

### Profile settings (`/settings/profile`) {#hr-head-settings-profile}

Form fields: Name (required, 2–120), Email (required, valid email; hint that changing email may require verification), Phone and Job title. **Save profile** shows the busy state and toast _Profile updated._ Form-level errors map the server error key (for example `EMAIL_IN_USE`). This is the account profile, separate from the employee profile (`/me/profile`).

::: figure {#fig-hr-head-settings-profile src="assets/en/desktop/settings-profile.webp" alt="Settings profile page with name, email, phone and job title fields and Save profile button" caption="Account profile settings"}
:::

### Password settings (`/settings/password`) {#hr-head-settings-password}

Fields: Current password (required), New password (8–128 characters), Confirm new password (must match). **Update password** calls Better Auth change-password with other sessions revoked; success toast _Password updated._ Wrong current password shows _Your password is incorrect._

::: figure {#fig-hr-head-settings-password src="assets/en/desktop/settings-password.webp" alt="Settings password page with current, new and confirm password fields" caption="Password settings"}
:::

### Appearance settings (`/settings/appearance`) {#hr-head-settings-appearance}

- **Theme** toggle — Light, Dark, System.
- **Language** select — English / Bahasa Indonesia; changing language calls `setLocale` and refreshes the server components.
- **Color theme** grid — the generated palettes exported by `src/lib/theme/theme-options.ts` (generated from `src/lib/theme/opencode-themes.json` by `npm run themes:generate`); the default is the Stripe-inspired palette. Selection is stored in the `color-theme` cookie.

::: figure {#fig-hr-head-settings-appearance src="assets/en/desktop/settings-appearance.webp" alt="Settings appearance page with theme toggles, language select and color theme cards" caption="Appearance settings with theme, language and color palettes"}
:::

### Security settings (`/settings/security`) {#hr-head-settings-security}

- **Two-factor authentication** card shows Enabled/Disabled badge and **Enable 2FA** or **Disable 2FA**.
- **Enable dialog** — step 1 asks for the password _Confirm your password._; step 2 shows a QR code, backup codes (each single-use) and a 6-digit code field. Errors: _Your password is incorrect._ or invalid code message.
- **Disable dialog** — asks for the password before disabling; success toast _Two-factor authentication disabled._
- Session change refreshes the page and the dashboard Security stat card.

::: figure {#fig-hr-head-settings-security src="assets/en/desktop/settings-security.webp" alt="Security settings page with two-factor authentication status and Enable 2FA button" caption="Two-factor authentication card in security settings"}
:::

## Public career-portal routes {#hr-head-careers-portal}

The career portal is a separate tenant-facing surface outside the `(app)` shell. It has no HRIS permission guard, so `hr.head@example.com` can open the public list and, with its session, the candidate profile route. It is audited here because those routes return HTTP 200 for the HR Head account.

### Career portal list (`/careers/[tenant]`) {#hr-head-careers-portal-list}

- **Access** — public page; the `tenant` path segment is resolved by `resolvePublicTenant`. Seeded code `STC` resolves; an unknown tenant returns not found (404).
- **Header** — title _Open positions_, description _Explore current job openings and apply as a candidate._, and a **Candidate area** button linking to `/careers/[tenant]/me/profile`.
- **Content** — cards per published vacancy (title, company · optional employment type, description excerpt, **View details** link) or an empty card:
  - Empty title _No open positions_ and empty description _There are no published vacancies right now. Please check back later._
- **Seeded state** — no published vacancy exists in the seed, so `/careers/STC` renders the empty card with HTTP 200.
- **No app shell** — no sidebar, notification bell or account menu; it is the public portal layout.

::: callout {type="note" title="Documented textually, not in the screenshot manifest"}
The public career-portal routes are outside `coverage.mjs` reachable pages for the HR Head role, so they are excluded from `screenshots.json` and documented textually here and in [the route and API audit](#hr-head-route-api-audit).
:::

### Career job detail (`/careers/[tenant]/jobs/[id]`) {#hr-head-careers-job-detail}

- **Access** — public for a valid tenant code and published vacancy ID; unknown tenant or vacancy returns not found (404). The seeded database has no published vacancy, so there is no valid seeded ID to open.
- **Header** — vacancy title, company name and **Back to jobs** (`/careers/[tenant]`).
- **Job card** — _Job description_, optional _Requirements_, and footer metadata: _Company_, _Openings_ (headcount) and optional _Employment type_.
- **Apply card** — title _Apply for this role_; when the signed-in session is a `CANDIDATE` of the same tenant, the page renders the `ApplyForm`; otherwise it shows _Sign in with a candidate account to apply for this position._ with **Sign in to apply** (to `/login?next=...`) and **Candidate area** buttons.
- **Errors** — unknown tenant/vacancy is not found (404); `resolvePublicTenant` mismatch is handled by the not-found path.

### Candidate profile area (`/careers/[tenant]/me/profile`) {#hr-head-careers-profile}

- **Access** — requires a session; a signed-out visitor redirects to `/login?next=%2Fcareers%2FSTC%2Fme%2Fprofile`. With the `hr.head@example.com` (`HRD`) session the page returns HTTP 200 and renders the candidate-account-required card.
- **Non-candidate state** — page title _Candidate profile_ / description _Your profile is reused for every application._; card title _Candidate account required_ with description _This area is only available to candidate accounts of this career portal._ No application list or edit form is shown to HR Head.
- **Candidate state** — profile summary (full name, email, phone or _Not provided_), _Update profile_ form (`CandidateProfileForm`: Full name, Phone), and _My applications_ list (vacancy title, applied date, stage) or _You have not applied to any vacancies yet._; tenant mismatch shows _Wrong career portal_ with its description; a missing profile shows _Profile not found_.
- **Header action** — **Browse open jobs** links back to `/careers/[tenant]`.

::: callout {type="note" title="No candidate-account screenshot"}
With the `hr.head@example.com` session the page returns HTTP 200 and shows the candidate-account-required card; it is documented textually here because `/careers/[tenant]/me/profile` is not a coverage-listed route in `screenshots.json`.
:::

## Out-of-scope screens and boundary pages {#hr-head-boundary-screens}

There is no screenshot for these screens because HR Head never renders them; the guard redirects to `/403` before the page body runs.

::: table {#hr-head-boundary-routes caption="Routes that redirect to 403 for HR Head and the missing permissions"}

| Route pattern                                                                                                                                                 | Screen                     | Missing permission(s)                                          | Result          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------- | --------------- |
| `/admin/users`                                                                                                                                                | Identity users             | `hris.identity.user.read`                                      | `/403`          |
| `/admin/roles`, `/admin/roles/[id]`                                                                                                                           | Roles                      | `hris.identity.role.read`                                      | `/403`          |
| `/admin/access`                                                                                                                                               | Access scopes              | `hris.identity.access.manage`                                  | `/403`          |
| `/hiring/vacancies`, `/hiring/vacancies/[id]`                                                                                                                 | Vacancy admin              | `hris.hiring.vacancy.read`                                     | `/403`          |
| `/hiring/pipeline`                                                                                                                                            | Hiring pipeline            | `hris.hiring.vacancy.read`                                     | `/403`          |
| `/hiring/candidates`, `/hiring/candidates/[id]`                                                                                                               | Candidates / conversion UI | `hris.hiring.candidate.read`                                   | `/403`          |
| `/hiring/interviews`                                                                                                                                          | Interviews                 | `hris.hiring.candidate.read`, `hris.hiring.application.manage` | `/403`          |
| `/hiring/offers`                                                                                                                                              | Offers                     | `hris.hiring.offer.manage`, `hris.hiring.candidate.read`       | `/403`          |
| `/payroll`                                                                                                                                                    | Periods and runs           | `hris.payroll.period.read`, `hris.payroll.run.read`            | `/403`          |
| `/payroll/adjustments`                                                                                                                                        | Adjustments                | `hris.payroll.adjustment.read`, `hris.payroll.adjust`          | `/403`          |
| `/payroll/runs/[id]`                                                                                                                                          | Payroll run detail         | `hris.payroll.run.read`, `hris.payroll.run.execute`            | `/403`          |
| `/me/leave/new`                                                                                                                                               | New leave request          | `hris.leave.request`                                           | `/403`          |
| `/reports/payroll.summary`, `/reports/payroll.variance`                                                                                                       | Payroll reports            | `hris.payroll.run.read`                                        | `/403`          |
| `/reports/hiring.pipeline`, `/reports/hiring.candidates`                                                                                                      | Hiring reports             | `hris.hiring.vacancy.read` / `hris.hiring.candidate.read`      | `/403`          |
| `/reports/unknown-report`                                                                                                                                     | Unknown report             | —                                                              | not found (404) |
| `/people/[unknown-id]`, `/payroll/payslips/[unknown-id]`, `/approvals/[unknown-id]`, `/performance/cycles/[unknown-id]`, `/corrections/[unknown-id]/decision` | Unknown record             | —                                                              | not found (404) |

:::

The 403 page itself is a centered card with a large `403`, title _Access denied_, description _You do not have permission to view this page._ and a **Back to dashboard** button. Because the capture harness treats any redirect to `/403` as a failed shot, this screen is documented textually rather than captured.

::: callout {type="warning" title="403 is not a bug"}
If a link you expected is missing, confirm the signed-in account is `hr.head@example.com` (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`) and open the route from the navigation map in [navigation and permissions](#hr-head-pages-and-actions). The role intentionally stops at `COMPANY` scope and does not include identity, hiring read or payroll administration permissions.
:::
