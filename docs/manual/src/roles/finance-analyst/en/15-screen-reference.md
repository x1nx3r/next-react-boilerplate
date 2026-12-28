# Screen reference {#finance-analyst-screens}

This chapter documents every screen the Finance Analyst can reach, field by
field and state by state. Labels are quoted in English as rendered by the
locale `en`; the Indonesian edition quotes the `id` locale equivalents. Each
screen uses the shared layout: a sidebar with visible groups and items, a top
bar with breadcrumbs, the notification bell and the language switcher, and a
content area with one `h1` rendered by the page header.

## Dashboard {#finance-analyst-screen-dashboard}

`/dashboard` opens after sign-in. Because the Finance Analyst holds
`hris.identity.user.read`, the full dashboard branch renders instead of the
profile-only fallback.

::: table {#tbl-fin-screen-dashboard caption="Dashboard regions and fields"}

| Region / field      | Rendered value and behaviour                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header         | Title `Dashboard`, description `A quick view of your team and access.`, action **View all users** linking to `/admin/users`                                                         |
| Stat cards          | `Total users` 12, `Active users` 12, `Pending approval` 0, `Roles` 12 at the seeded baseline; numbers use the locale formatter                                                      |
| Users by role chart | Title `Users by role`, subtitle `Accounts grouped by role.`; bars per role with user counts (one bar of 2 for HRD / HR Admin because HR Admin and HR Head share the role, others 1) |
| User growth chart   | Title `User growth (30 days)`, subtitle `Accounts created in the last 30 days.`; daily signup line for the last 30 days                                                             |
| Recent users table  | Title `Recent users`, action `View all users`; columns `Name` (avatar initials, name, email), `Role`, `Status`, `Created`; latest five accounts; empty text `No users yet.`         |
| Top bar             | Notification bell, language switcher showing `English`, theme toggle; sidebar footer shows `Finance Analyst` / `Finance`                                                            |

:::

The charts are read-only visuals; hovering shows values and the page is
responsive (cards stack on mobile). The statistics are tenant-wide counts from
the dashboard query, not company-filtered.

## Notifications {#finance-analyst-screen-notifications}

`/notifications` lists in-app notifications addressed to the signed-in user.
The Finance Analyst has no seeded notifications, so the empty state renders on
first sign-in.

::: table {#tbl-fin-screen-notifications caption="Notifications screen controls and fields"}

| Region / field     | Rendered value and behaviour                                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header        | Title `Notifications`, description `Updates and alerts for your account.`                                                                                                                                                                   |
| Filter control     | Group labelled `Filter notifications` with **All** and **Unread only** links (`?unreadOnly=1`); the active one uses the secondary button style                                                                                              |
| Mark all read      | Button `Mark all read`; disabled when the unread count is 0; calls `markAllNotificationsReadAction` and toasts `All notifications marked as read.`                                                                                          |
| Notification item  | Title (`subject`, fallback `Notification`), body (`body`, fallback `No message content.`), timestamp in the locale date-time format, badge `Unread` (status `SENT`) or `Read` (status `READ`), left border and muted background when unread |
| Mark read          | Per-item button `Mark read` on unread items; toasts `Notification marked as read.`; conflict surfaces `This notification is no longer unread.`                                                                                              |
| Empty state (all)  | Bell-off icon, `No notifications`, `You're all caught up. New alerts will appear here.`, button **Back to dashboard**                                                                                                                       |
| Empty state unread | `No unread notifications`, `You have read every notification.`, button **Show all notifications**                                                                                                                                           |
| Pagination         | `{count} notifications`, page number link with aria-label `Page {page}`, **Previous** and **Next**; page size is `50` (`NOTIFICATIONS_PAGE_SIZE`)                                                                                           |

:::

::: figure {#fig-fin-notifications-annotated src="assets/screenshots/en/desktop/notifications-annotated.annotated.webp" alt="Annotated Notifications page with numbered boxes around the All and Unread only filter, the disabled Mark all read button and the empty state with Back to dashboard" caption="Notifications filters, mark-all control and seeded empty state" width="100%"}
:::

::: figure {#fig-fin-notifications-mobile src="assets/screenshots/en/mobile/notifications.webp" alt="Mobile viewport of the Notifications page showing the compact top bar and the empty state card" caption="Notifications on a mobile viewport" width="100%"}
:::

## Payroll periods and runs {#finance-analyst-screen-payroll}

`/payroll` renders the **Payroll periods** and **Payroll runs** cards because
the Finance Analyst holds `hris.payroll.period.read` and
`hris.payroll.run.read`. The **Open period**, **Close period**, **Create run**
and **Calculate** controls are absent because the role lacks the corresponding
manage/execute tokens.

::: table {#tbl-fin-screen-payroll caption="Payroll page sections, columns and states"}

| Region / field        | Rendered value and behaviour                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header           | Title `Payroll`, description `Manage payroll periods, runs, review, approvals, payslips and post-final adjustments.`                                                                |
| Payroll periods card  | Heading `Payroll periods`, description `Open a monthly period, then close it to snapshot the eligible population.`; no **Open period** button                                       |
| Periods table columns | `Company`, `Period` (month label), `Cut-off date`, `Status` badge (`Open`/`Closed`), `Closed at` (company timezone), `Actions` (`—` for rows because the role cannot close periods) |
| Periods empty state   | `No payroll periods yet` / `Open a period to start preparing a payroll run.`                                                                                                        |
| Payroll runs card     | Heading `Payroll runs`, description `Calculation, verification, approval and payout lifecycle per run.`; no **Create run** button                                                   |
| Runs table columns    | `Period`, `Company`, `Type` (`Regular`/`Special`), `Status` badge, `Version`, `Employees`, `Gross`, `Net`, `Actions` with **View run** linking to `/payroll/runs/[id]`              |
| Run status labels     | `Draft`, `Calculating`, `Review`, `Verified`, `Approved`, `Finalized`, `Paid`                                                                                                       |
| Money formatting      | Gross and net use the company currency (`IDR`) and locale formatting; amounts are shown, never masked, because the role holds `hris.salary.view`                                    |
| Runs empty state      | `No payroll runs yet` / `Close a period, then create a run to calculate payroll.`                                                                                                   |

:::

Both queries request up to `100` rows ordered by the list query's default sort
and are clamped to the actor's company (`STC`). On mobile the two cards stack
and the tables scroll horizontally inside their bordered wrappers.

::: figure {#fig-fin-payroll src="assets/screenshots/en/desktop/payroll.webp" alt="Payroll page showing the Payroll periods and Payroll runs cards each in their empty state with no Open period or Create run buttons" caption="Payroll periods and runs at the seeded baseline" width="100%"}
:::

::: figure {#fig-fin-payroll-annotated src="assets/screenshots/en/desktop/payroll-annotated.annotated.webp" alt="Annotated Payroll page with numbered boxes around the sidebar, the Payroll periods card and the Payroll runs card" caption="Payroll page regions for read-only finance review" width="100%"}
:::

## Payroll run detail {#finance-analyst-screen-run-detail}

`/payroll/runs/[id]` is a guard-only route (not in the navigation) reached
through **View run**. No payroll run is seeded, so the live baseline renders
the 404 page for unknown IDs; the screen below is the complete rendered state
once a run exists in company `STC`.

::: table {#tbl-fin-screen-run caption="Payroll run detail regions and fields"}

| Region / field           | Rendered value and behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header              | Title `Payroll run · {period}`, description `{company} · {type}`, action **Back to periods & runs** linking to `/payroll`                                                                                                                                                                                                                                                                                                                                                                            |
| Summary cards            | `Status` with hint `Version: {n}`, `Employees`, `Gross`, `Net`, `Finance sign-off` (formatted timestamp or `—`)                                                                                                                                                                                                                                                                                                                                                                                      |
| Workflow controls card   | Heading `Workflow controls`, description `Actions are gated by your permissions, run state and separation of duties.`; only **Finance sign-off** and **Record payout** can appear for this role                                                                                                                                                                                                                                                                                                      |
| Finance sign-off button  | Visible when status is `APPROVED` and `financeSignOffAt` is empty; opens AlertDialog `Record finance sign-off?` with description `Finance sign-off is required before finalizing the run and must be a distinct actor.`, buttons **Cancel** and **Finance sign-off**                                                                                                                                                                                                                                 |
| Blocked reason           | When disabled by separation of duties, a red line under the button reads `You already performed another step on this run; separation of duties blocks this action.` or `The actor who created this run cannot approve or finalize it.`                                                                                                                                                                                                                                                               |
| Record payout button     | Visible when status is `FINALIZED`; opens dialog `Record payout` with description `Record the payment reference. The paid amount must match the run net total.`                                                                                                                                                                                                                                                                                                                                      |
| Payout fields            | `Paid amount` (defaults to run total net), `Payment reference` (placeholder `Bank transfer reference`), `Attempt status` (`Succeeded`/`Failed`/`Returned`), hidden `expectedVersion` and `clientRequestId`; buttons **Cancel**, **Record payout**                                                                                                                                                                                                                                                    |
| Population snapshot card | Heading `Population snapshot`, description `Immutable employee snapshot captured for this run.`; columns `Employee` (`STC-000xx — Name`), `Eligibility` badge (`Eligible`/`Excluded`/`Joiner`/`Resigner`), `Snapshot at`; empty `No population snapshot` / `The snapshot is written when the run is created.`                                                                                                                                                                                        |
| Employee review card     | Heading `Employee review`, description `Calculated items aggregated per employee.`; columns `Employee`, `Eligibility`, `Components` (each `CODE: amount` with `(prorated)` when flagged), `Gross`, `Deductions`, `Employer cost`, `Net`; empty `No employees in this run` / `The run population snapshot is empty.`                                                                                                                                                                                  |
| Variance card            | Heading `Variance`, description `Compared with the previous finalized run for this company.`; threshold line `Threshold: {threshold}.`, optional **Open previous run** button, table columns `Employee`, `Component`, `Current`, `Previous`, `Delta`, `Delta %`, `Flag` (`Flagged`/`Within threshold`); empty `No variance rows` / `Variance appears once there is a previous finalized run to compare.`; with no previous run shows `No previous finalized run was found; variance rows are empty.` |
| Hidden blocks            | Monthly value is not rendered (missing `hris.payroll.monthlyvalue.read`); the Adjustments card is not rendered (missing `hris.payroll.adjustment.read` and `hris.payroll.adjust`); calculate/verify/approve/finalize buttons are hidden (missing tokens)                                                                                                                                                                                                                                             |
| Error states             | Unknown ID renders 404; run in another company redirects to `/403`; mutation errors appear as toast or payout form alert (see [Payroll workflow errors](#finance-analyst-payroll-errors))                                                                                                                                                                                                                                                                                                            |

:::

## Payslips {#finance-analyst-screen-payslips}

`/payroll/payslips` lists payslips in the actor's company scope.

::: table {#tbl-fin-screen-payslips caption="Payslips list columns and states"}

| Region / field  | Rendered value and behaviour                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Page header     | Title `Payslips`, description `Payslips in your scope. Amounts are masked when your role cannot view salary.`              |
| Masked notice   | Shown only when rows carry `maskedFields`; not shown for the Finance Analyst because `hris.salary.view` is held            |
| Table columns   | `Payslip` (number or `—`), `Employee` (`STC-000xx — Name`), `Period`, `Company`, `Status` badge, `Gross`, `Net`, `Actions` |
| Row actions     | **View** links to `/payroll/payslips/[id]`; **Print** links to `/payslips/[id]`                                            |
| Status labels   | `Generated`, `Issued`, `Paid`, `Failed`, `Revoked`                                                                         |
| Empty state     | `No payslips yet` / `Payslips are generated when a payroll run is finalized.`                                              |
| Scope and order | Latest first, up to `100` rows, filtered to runs whose company is in the actor's company ids                               |

:::

::: figure {#fig-fin-payslips src="assets/screenshots/en/desktop/payroll-payslips.webp" alt="Payslips page showing the empty state No payslips yet and the explanation that payslips are generated when a payroll run is finalized" caption="Company payslips page at the seeded baseline" width="100%"}
:::

::: figure {#fig-fin-payslips-annotated src="assets/screenshots/en/desktop/payroll-payslips-annotated.annotated.webp" alt="Annotated Payslips page with numbered boxes around the active Payslips sidebar item and the empty payslips state" caption="Payslips navigation entry and empty list" width="100%"}
:::

## Payslip detail {#finance-analyst-screen-payslip-detail}

`/payroll/payslips/[id]` is a guard-only route reached through **View**. It
requires `hris.payroll.payslip.read`; unknown IDs render 404 and other-company
payslips redirect to `/403`.

::: table {#tbl-fin-screen-payslip-detail caption="Payslip detail fields and sections"}

| Region / field  | Rendered value and behaviour                                                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header     | Title `Payslip {number}` (falls back to ID), description `{employee} · {period}`; actions **Back to payslips**, **Printable view**; **Download document** hidden without `hris.document.read` or a document ID               |
| Masked notice   | `Payslip amounts are masked for your role.` only when amounts are masked; not shown for the Finance Analyst                                                                                                                  |
| Summary card    | Heading `Payslip summary`, description `Payslip metadata and totals.`; fields `Employee`, `Period`, `Payslip number`, `Status` badge, `Gross`, `Net`, `Issued at`, `Paid at`                                                 |
| Deductions card | Heading `Deductions`, description `Deduction components captured on this payslip.`; table `Component`, `Amount`; empty text `No deductions recorded.`; masked text `Deduction details are masked for your role.` when masked |
| Side effect     | Every successful detail load writes a sensitive audit event `PAYSLIP_ACCESSED` with run, employee, own and masked flags                                                                                                      |
| Read-only       | No edit controls exist on this screen                                                                                                                                                                                        |

:::

## Printable payslip {#finance-analyst-screen-payslip-print}

`/payslips/[id]` is a standalone printable layout reached through **Print** or
**Printable view**. Print stylesheet hides the action buttons.

::: table {#tbl-fin-screen-payslip-print caption="Printable payslip fields"}

| Region / field  | Rendered value and behaviour                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header     | Title `Printable payslip`, description company name; actions **Back to payslip** and **Print** (hidden when printing)                                          |
| Card heading    | `Company: {company}` and subtitle `{period} · {payslip number}`                                                                                                |
| Metadata fields | `Employee`, `Period`, `Status` badge, `Payslip number`                                                                                                         |
| Amount table    | Columns `Description` and `Amount`; rows `Gross`, one row per deduction component (`componentCode`, amount; or `Deductions` masked row when masked), and `Net` |
| Footer note     | `Generated from the finalized payroll run. Amounts are shown in the company currency.`                                                                         |
| Masked notice   | `Payslip amounts are masked for your role.` when amounts are masked; not shown for the Finance Analyst                                                         |

:::

## Reports catalog {#finance-analyst-screen-reports}

`/reports` groups the report definitions the role can view by owner module.
The six visible cards and their filter counts are listed in
[Report catalog for this role](#finance-analyst-report-catalog).

::: table {#tbl-fin-screen-reports caption="Reports catalog layout"}

| Region / field  | Rendered value and behaviour                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Page header     | Title `Reports`, description `Browse the report catalog grouped by module. Only reports in your permission scope are listed.`         |
| Module headings | `People`, `Payroll`, `Performance`, `Identity`, `Audit` in catalog order                                                              |
| Report card     | Title (localized report title), report key in monospace, `{count} filters`, footer button **Open report** linking to `/reports/{key}` |
| Empty state     | `No reports available` / `Your role does not currently include any report you may view.`                                              |
| Responsive grid | One column on mobile, two on medium and three on wide screens                                                                         |

:::

::: figure {#fig-fin-reports src="assets/screenshots/en/desktop/reports.webp" alt="Reports catalog showing Employee headcount under People, Payroll summary and Payroll variance under Payroll, and Performance rating distribution under Performance" caption="Reports catalog grouped by module" width="100%"}
:::

## Report detail {#finance-analyst-screen-report-detail}

`/reports/[key]` is the shared report detail screen. It always renders the
Filters card, status line, Saved views card and result table or empty state.

::: table {#tbl-fin-screen-report-detail caption="Shared report detail controls"}

| Region / field   | Rendered value and behaviour                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header      | Localized report title; actions **Back to reports**, **Save view** (when a result exists) and **Export**                                                                                                                                                                                                                                                                                                                          |
| Export button    | Disabled when the report is sensitive (`requiresSensitivePermission`) or export is unavailable; the reason is shown under the header in small muted text and as the button title                                                                                                                                                                                                                                                  |
| Error alert      | Destructive alert titled `Filters were not accepted` above the Filters card when a filter error code is present                                                                                                                                                                                                                                                                                                                   |
| Filters card     | Heading `Filters`, description `Only filters supported by this report are sent to the query.`; one input per allowed filter key with its localized label (`filters.*`); date inputs use `type="date"`, numeric inputs use `type="number"` step 1                                                                                                                                                                                  |
| Filter actions   | **Apply filters** (submits query string), **Reset** (link back to `/reports/{key}`)                                                                                                                                                                                                                                                                                                                                               |
| Status line      | `{count} rows`, `As of {time}` in the reporting timezone (`Asia/Jakarta`), optional `Applied: {view name}` badge and **Clear view** link                                                                                                                                                                                                                                                                                          |
| Masking alert    | `Some fields are masked for your role` with `Values your role cannot read are omitted: {labels}` when the result has masked fields                                                                                                                                                                                                                                                                                                |
| Saved views card | Heading `Saved views`, description `Private views are personal. Shared views evaluate your own scope when applied.`; empty `No saved views yet` / `Save the current filters to reuse them later.`; each row shows name, visibility badge (`Private`, `Shared`, `Shared by another user`), optional `Applied` badge, `Updated {time}`, **Apply**, and for the owner **Edit** and **Delete**                                        |
| Results table    | Inside a bordered `overflow-x-auto` wrapper with a visually hidden caption `{report} results`; one column per visible column; empty cells render `—`; cells whose visible column is query-masked render `••••` with tooltip `Hidden for your role`, while permission-masked columns are absent from the table; `ReportTable` renders only when the result has at least one row, otherwise the empty result state is shown instead |
| Empty result     | `No rows match these filters` / `Adjust the filters or clear them to see the scoped data again.`; **Clear filters** button when any filter is active                                                                                                                                                                                                                                                                              |
| Wide tables      | Report tables wider than the viewport scroll horizontally inside their wrapper; the page header and actions may extend beyond narrower viewports                                                                                                                                                                                                                                                                                  |

:::

### Employee headcount report {#finance-analyst-screen-report-headcount}

Key `employee.headcount`, permission `hris.report.view`, non-sensitive,
export enabled. Filter labels: `Organization unit ID`, `Status`, `Employment
type ID`, `Date`, `As of date`, `From`, `To`, `Year`, `Period year`
(`date`/`asOfDate`/`from`/`to` are date inputs; `year`/`periodYear` numeric).
Columns: `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Status`,
`Employment Type Id`, `Employment Type Code`, `Headcount`. Seeded result: **1
row** — month `2026-01`, org unit `ENG` / `Engineering`, status `ACTIVE`,
employment type `FULL_TIME`, headcount `12`.

::: figure {#fig-fin-report-headcount src="assets/screenshots/en/desktop/report-employee-headcount-annotated.annotated.webp" alt="Annotated Employee headcount report with numbered boxes around the nine filter inputs, the empty saved views card and the single seeded headcount row for January 2026" caption="Employee headcount report with its single seeded row" width="100%"}
:::

### Payroll summary report {#finance-analyst-screen-report-summary}

Key `payroll.summary`, permission `hris.payroll.run.read`, **sensitive** (export
disabled for this role). Filter labels: `Company ID`, `Period ID`, `Run ID`,
`Year` (number), `Month`, `Period month`, `Status`. Columns: `Run Id`,
`Company Id`, `Company Name`, `Company Code`, `Period Id`, `Period Month`,
`Status`, `Finalized At`, `Employee Count`, `Gross`, `Deductions`, `Net`. The
gross, deductions and net columns are visible because the role holds
`hris.salary.view`. Seeded result: **0 rows**.

::: figure {#fig-fin-report-summary src="assets/screenshots/en/desktop/report-payroll-summary.webp" alt="Payroll summary report showing seven filter inputs, zero rows, an empty saved views card and a disabled Export button with the sensitive-export reason" caption="Payroll summary report in its seeded empty state" width="100%"}
:::

### Payroll variance report {#finance-analyst-screen-report-variance}

Key `payroll.variance`, permission `hris.payroll.run.read`, **sensitive**.
Filter labels: `Run ID`, `Current run ID`, `Company ID` (all text). Columns:
`Run Id`, `Previous Run Id`, `Employee Id`, `Component Code`, `Current`,
`Previous`, `Delta`, `Delta Pct`, `Flagged`. Without a run filter the query
picks the latest `FINALIZED` or `PAID` run for the company; with no such run it
returns no rows. Seeded result: **0 rows**.

::: figure {#fig-fin-report-variance src="assets/screenshots/en/desktop/report-payroll-variance.webp" alt="Payroll variance report showing three filter inputs, zero rows, saved views empty state and a disabled Export button" caption="Payroll variance report in its seeded empty state" width="100%"}
:::

### Performance rating distribution report {#finance-analyst-screen-report-performance}

Key `performance.rating_distribution`, permission `hris.report.view`,
**sensitive**. Filter labels: `Cycle ID`, `Cycle`, `Organization unit ID`,
`Company ID`. Columns: `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit
Code`, `Org Unit Name`, `Count` (six rendered columns). The `Rating` column
requires `hris.performance.cycle.read`, which the role lacks, so
`visibleReportColumns` removes it from `result.columns` and adds it to
`maskedFields`: the server `runReport` result has six columns with
`maskedFields: ["rating"]`, the masking alert lists `Rating`, and no `Rating`
cell or `••••` cell is produced. Seeded result: **0 rows**; because the page
renders `ReportTable` only when rows exist, the live DOM at seeded baseline
shows 0 table headers, the empty result state and the masking alert (the six
columns would render only if rows existed).

::: figure {#fig-fin-report-performance src="assets/screenshots/en/desktop/report-performance-rating.webp" alt="Performance rating distribution report showing the masking alert that the Rating field is omitted, four filter inputs, zero rows and a disabled Export button" caption="Performance rating distribution with the Rating column omitted from the rendered columns" width="100%"}
:::

### Identity access review report {#finance-analyst-screen-report-identity}

Key `identity.access_review`, permission `hris.identity.user.read` with
`anyPermissions` (`hris.identity.user.read` or `hris.audit.read`),
non-sensitive, export enabled. Filter labels: `View`, `Type`, `Kind`,
`Company ID`, `Expiring within days` (number), `Within days` (number).
Columns: `Record Type`, `User Id`, `Name`, `Email`, `Status`, `Account Type`,
`Roles`, `Role codes`, `Scopes`, `Scope Types`, `Company Ids`, `Expiring`,
`Expires At`. Seeded result: **9 rows** of `USER_WITH_ROLES` records for
company users (for example HR Admin, Payroll Officer, Recruiter, Hiring
Manager). The table is wide; it scrolls horizontally and pushes the page
header actions off-screen on a 1440 px viewport.

::: figure {#fig-fin-report-identity src="assets/screenshots/en/desktop/report-identity-access-review.webp" alt="Identity access review report showing six filter inputs, nine seeded user role rows with columns Record Type through Roles visible, and no masking alert" caption="Identity access review report with seeded identity rows" width="100%"}
:::

::: figure {#fig-fin-report-identity-annotated src="assets/screenshots/en/desktop/report-identity-access-annotated.annotated.webp" alt="Annotated Identity access review report with numbered boxes around the filters, the empty saved views card and the wide results table" caption="Identity access review regions, including the wide results table" width="100%"}
:::

### Audit events report {#finance-analyst-screen-report-audit}

Key `audit.events`, permission `hris.audit.read`, **sensitive**. Filter labels:
`Actor user ID`, `Actor`, `Action`, `Entity type`, `Entity`, `Entity ID`,
`From`, `To`, `Date from`, `Date to`, `Limit` (number; `From`/`To`/`Date
from`/`Date to` are date inputs). Columns: `Audit Event Id`, `Occurred At`,
`Action`, `Entity Type`, `Entity Id`, `Actor User Id`, `Company Id`,
`Request Id`, `Sensitive`, `Before`, `After`. Seeded result: **0 rows**.

::: figure {#fig-fin-report-audit src="assets/screenshots/en/desktop/report-audit-events.webp" alt="Audit events report showing eleven filter inputs including date pickers, zero rows, an empty saved views card and a disabled Export button" caption="Audit events report in its seeded empty state" width="100%"}
:::

## Exports {#finance-analyst-screen-exports}

`/exports` tracks export jobs and downloads ready artifacts. Because the role
holds `hris.audit.read`, the list includes jobs requested by users in its
company scope plus its own jobs.

::: table {#tbl-fin-screen-exports caption="Exports page controls, columns and states"}

| Region / field    | Rendered value and behaviour                                                                                                                                                                                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header       | Title `Exports`, description `Track export jobs, download ready artifacts and see when they expire.`; actions **Back to reports** and **Request export**                                                                                                                                                    |
| Request export    | Opens dialog `Request export`; when opened from `/exports` it shows a Report select containing `Employee headcount` and `Identity access review`, a Format select (`CSV`, `HTML`, default `CSV`), and buttons **Cancel** / **Request export**; success toast `Export requested. Track progress in Exports.` |
| Disabled request  | If no report can be exported the Request button is disabled with `No reports are available for export.`; if the role lacked `hris.report.export` it would show `You need permission to request exports.`                                                                                                    |
| Empty state       | `No export jobs yet` / `Request an export from a report or from this page.` with button **Browse reports**                                                                                                                                                                                                  |
| Job table columns | `Report` (localized title plus report key), `Format`, `Status` badge, `Rows` (number or `—`), `Requested`, `Expires` (or `—`), `Actions` with **Download**                                                                                                                                                  |
| Status badges     | `Queued` (outline), `Running` (secondary), `Ready` (default), `Failed` (destructive), `Expired` (destructive when the artifact expiry has passed)                                                                                                                                                           |
| Failed job        | Error mapped through the reporting error catalog printed under the status badge in destructive text                                                                                                                                                                                                         |
| Download button   | Disabled until the job is `Ready` and not expired; title `The export artifact is not ready yet.` or `This export artifact has expired.`; on click issues a signed token and starts the browser download (`Download started.`)                                                                               |
| Pagination        | `Showing {count} job(s)`, page number, **Newer jobs** (previous) and **Older jobs** (next); `50` jobs per page                                                                                                                                                                                              |

:::

::: figure {#fig-fin-exports src="assets/screenshots/en/desktop/exports.webp" alt="Exports page with Back to reports and Request export in the header, and the empty export jobs card with a Browse reports button" caption="Exports page at the seeded baseline" width="100%"}
:::

## Users {#finance-analyst-screen-users}

`/admin/users` is read-only for the Finance Analyst. The role holds
`hris.identity.user.read` and `hris.identity.role.read`, so the table loads the
tenant users and their role badges, while user management actions are absent.

::: table {#tbl-fin-screen-users caption="Users screen fields, filters and columns"}

| Region / field       | Rendered value and behaviour                                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header          | Title `Users`, description `Manage accounts, roles, access and impersonation.`; action **Refresh** (calls `refreshIdentityUsersAction`); no **Create user** button                                                                                       |
| Search filter        | Label `Search users`, input placeholder `Search`, max length 120; matches email or name case-insensitively                                                                                                                                               |
| Status filter        | Label `Status`, select with `All statuses`, `Pending activation`, `Active`, `Suspended`, `Revoked`                                                                                                                                                       |
| Account type filter  | Label `Account type`, select with `All account types` plus 12 account types (`Platform Admin`, `Tenant Admin`, `HRD / HR Admin`, `Payroll`, `Recruiter`, `Hiring Manager`, `Manager`, `Employee`, `Finance`, `Attendance Admin`, `Auditor`, `Candidate`) |
| Filter buttons       | **Apply filters** (pushes the query string) and **Clear** (resets the form and URL)                                                                                                                                                                      |
| Active impersonation | Card `Active impersonation sessions` renders only when the actor can impersonate; not rendered for this role                                                                                                                                             |
| Table columns        | `Email`, `Name` (name + job title line), `Account type` badge, `Status` badge, `Roles` badges, `Employee`, `Actions`                                                                                                                                     |
| Role badges          | Active role assignments (`effectiveFrom <= now` and no end or `effectiveTo > now`) rendered as role code badges with a title tooltip containing role name, `Starts {date}` and optional `Ends {date}`; `—` when none                                     |
| Employee column      | Masked `••••` with title `Hidden by field access rules.` on rows other than the actor's own; the finance row shows `STC-00009`                                                                                                                           |
| Actions column       | Empty for this role because it holds neither `hris.identity.user.manage`, `hris.identity.role.manage` nor `hris.identity.impersonate`                                                                                                                    |
| Empty state          | `No users match your filters.` / `No results.`; when no users exist and the actor cannot manage users the helper is also `No results.`                                                                                                                   |
| Seeded rows          | 12 demo users, latest first                                                                                                                                                                                                                              |

:::

::: figure {#fig-fin-users src="assets/screenshots/en/desktop/admin-users.webp" alt="Users page showing search, status and account type filters, the Refresh button, and twelve user rows where all employee codes except STC-00009 are masked and the Actions column is empty" caption="Users directory with masked employee codes and no row actions" width="100%"}
:::

::: figure {#fig-fin-users-annotated src="assets/screenshots/en/desktop/admin-users-annotated.annotated.webp" alt="Annotated Users page with numbered boxes around the Refresh button, the filter bar, the results table and the masked employee code column" caption="Users page controls, filters, table and masked employee column" width="100%"}
:::

## Roles and role detail {#finance-analyst-screen-roles}

`/admin/roles` lists system and tenant roles; `/admin/roles/[id]` shows the
permission mapping grouped by module. Both are read-only for the Finance
Analyst because `hris.identity.role.manage` is not held. The role holds
`hris.identity.permission.read`, so the permission catalog is readable.

::: table {#tbl-fin-screen-roles caption="Role list, columns and seeded rows"}

| Region / field | Rendered value and behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header    | Title `Roles`, description `System and tenant roles with their permission mappings.`; no **Create role** button                                                                                                                                                                                                                                                                                                                                                                                       |
| Table columns  | `Name` (link to `/admin/roles/[id]`), `Code`, `Kind` badge (`System`/`Tenant`), `Description`, `Permissions` count, `Users` count, `Actions` with **View role**                                                                                                                                                                                                                                                                                                                                       |
| Actions column | Only **View role** is shown; **Edit role** and **Delete role** appear only for editable tenant roles with manage + permission-read tokens                                                                                                                                                                                                                                                                                                                                                             |
| Seeded roles   | 12 rows: `HRIS-ROLE-001` Platform / Super Admin (100/1), `HRIS-ROLE-002` Tenant Admin (23/1), `HRIS-ROLE-003` HRD / HR Admin (55/2), `HRIS-ROLE-004` Payroll (21/1), `HRIS-ROLE-005` Recruiter (9/1), `HRIS-ROLE-006` Hiring Manager (4/1), `HRIS-ROLE-007` Manager (15/1), `HRIS-ROLE-008` Employee (12/1), `HRIS-ROLE-009` Finance (12/1), `HRIS-ROLE-010` Attendance Admin (10/1), `HRIS-ROLE-011` Auditor (28/1), `LEAVE_HR_HEAD` Leave HR Head (1/1, tenant) — counts shown as permissions/users |
| Empty state    | `No roles yet.` / `System and tenant roles with their permission mappings.`                                                                                                                                                                                                                                                                                                                                                                                                                           |

:::

::: table {#tbl-fin-screen-role-detail caption="Role detail fields and sections"}

| Region / field       | Rendered value and behaviour                                                                                                                                                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header          | Role name, description (or code when empty), action **Back to roles**; no edit/delete for this role                                                                                                                                                                                                                           |
| Summary card         | `Code`, `Kind` badge, `Permissions` (`{count} permissions`), `Assignments` (`{count} users`); footer `System roles are shared across every tenant and cannot be edited or deleted.` for system roles                                                                                                                          |
| Permissions section  | Heading `Permissions by module`; one card per module with the uppercase module code (`AUDIT`, `IDENTITY`, `PAYROLL`, `REPORT`, `SALARY` for Finance) and each permission key plus its registry label; empty `This role has no permissions.`                                                                                   |
| Finance role example | 12 permissions: `hris.audit.read`; `hris.identity.permission.read`, `hris.identity.role.read`, `hris.identity.user.read`; `hris.payroll.finance.signoff`, `hris.payroll.paid`, `hris.payroll.payslip.read`, `hris.payroll.period.read`, `hris.payroll.run.read`; `hris.report.export`, `hris.report.view`; `hris.salary.view` |
| Unknown role ID      | Renders the 404 page                                                                                                                                                                                                                                                                                                          |

:::

::: figure {#fig-fin-roles src="assets/screenshots/en/desktop/admin-roles.webp" alt="Roles page listing twelve system and tenant roles with code, kind, description, permission count, user count and a single View role action" caption="Roles list with read-only View role action" width="100%"}
:::

::: figure {#fig-fin-roles-annotated src="assets/screenshots/en/desktop/admin-roles-annotated.annotated.webp" alt="Annotated Roles page with numbered boxes around the Finance role row and the right-hand Actions column containing only View role" caption="Finance role row and the read-only Actions column" width="100%"}
:::

## Audit log {#finance-analyst-screen-audit}

`/admin/audit` is a read-only, company-scoped audit trail. The page has no
write controls; records are append-only.

::: table {#tbl-fin-screen-audit caption="Audit log controls, columns and states"}

| Region / field       | Rendered value and behaviour                                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page header          | Title `Audit log`, description `Read-only audit trail of tenant activity.`                                                                                                                                                                                                     |
| Read-only note       | `Audit records are append-only and cannot be edited or deleted.`                                                                                                                                                                                                               |
| Filter fields        | `Actor` (select of users when `hris.identity.user.read` is held, else text input; placeholder `All actors`), `Action` (placeholder `e.g. IDENTITY_USER_CREATED`), `Entity type` (placeholder `e.g. User`), `Entity ID` (placeholder `Record ID`), `From` and `To` date pickers |
| Filter buttons       | **Apply filters** and **Clear**                                                                                                                                                                                                                                                |
| Table columns        | `Occurred` (locale date-time), `Actor` (`Name · email` or user ID or `—`), `Action` (monospace), `Entity` (entity type plus monospace entity ID), `Details` with **Show details** / **Hide details**                                                                           |
| Expanded row         | `Reason`, `Request ID`, `IP address`, `Sensitive` (`Yes`/`No`), and `Before` / `After` JSON snapshots or `No snapshot`                                                                                                                                                         |
| Pagination           | `{count} events`, page number, **Previous** and **Next**; `50` events per page, newest first                                                                                                                                                                                   |
| Empty state          | `No audit events match these filters.` / `Adjust or clear the filters.`                                                                                                                                                                                                        |
| Invalid cursor alert | `The pagination cursor expired; showing the first page.`                                                                                                                                                                                                                       |
| Scope                | `companyId` restricted to the resolved company ids (`STC`); tenant-wide only for TENANT/GROUP scopes                                                                                                                                                                           |

:::

::: figure {#fig-fin-audit src="assets/screenshots/en/desktop/admin-audit.webp" alt="Audit log page showing the read-only note, actor, action, entity type, entity ID and date filters, and the empty state No audit events match these filters" caption="Audit log page at the seeded baseline" width="100%"}
:::

::: figure {#fig-fin-audit-annotated src="assets/screenshots/en/desktop/admin-audit-annotated.annotated.webp" alt="Annotated Audit log page with numbered boxes around the filter bar and the empty events state" caption="Audit log filters and empty event list" width="100%"}
:::

::: figure {#fig-fin-audit-mobile src="assets/screenshots/en/mobile/admin-audit.webp" alt="Mobile viewport of the Audit log page showing the compact top bar, stacked filters and the empty events card" caption="Audit log on a mobile viewport" width="100%"}
:::

## Settings: profile {#finance-analyst-screen-profile}

`/settings/profile` renders inside the Settings layout: page header `Settings`
/ `Manage your profile and preferences.` and the settings navigation
(`Profile`, `Password`, `Appearance`, `Security`).

::: table {#tbl-fin-screen-profile caption="Profile form fields"}

| Field / control  | Type and default                                                                                 | Validation and behaviour                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Name`           | Text, default `Finance Analyst`                                                                  | Required; trimmed 2–120 characters (`Name must be between 2 and 120 characters.`)                                                  |
| `Email`          | Email input, default `finance@example.com`; hint `Changing your email may require verification.` | Valid email; unique across users (`That email is already in use.`); a change clears `emailVerified` and sends a verification email |
| `Phone`          | Text, empty at seed                                                                              | Optional, max 40 characters; empty stored as null                                                                                  |
| `Job title`      | Text, default `Finance Analyst`                                                                  | Optional, max 120 characters; empty stored as null                                                                                 |
| **Save profile** | Submit button                                                                                    | Calls `updateProfileAction`; success toast `Profile updated.`; failure shows a form alert                                          |

:::

::: figure {#fig-fin-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Settings Profile page with Name Finance Analyst, Email finance@example.com, empty Phone, Job title Finance Analyst and the Save profile button" caption="Profile settings prefilled with the seeded account" width="100%"}
:::

## Settings: password {#finance-analyst-screen-password}

`/settings/password` changes the signed-in account password through Better
Auth.

::: table {#tbl-fin-screen-password caption="Password form fields"}

| Field / control        | Type           | Validation and behaviour                                                                                                                                                              |
| ---------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Current password`     | Password input | Required (`This field is required.`)                                                                                                                                                  |
| `New password`         | Password input | Required; 8–128 characters (`Password must be between 8 and 128 characters.`)                                                                                                         |
| `Confirm new password` | Password input | Required; must equal the new password (`Passwords do not match.`)                                                                                                                     |
| **Update password**    | Submit button  | Calls `authClient.changePassword` with `revokeOtherSessions: true`; success toast `Password updated.` and the form resets; wrong current password shows `Your password is incorrect.` |

:::

::: figure {#fig-fin-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Settings Password page with current password, new password and confirm new password fields and the Update password button" caption="Password settings form" width="100%"}
:::

## Settings: appearance {#finance-analyst-screen-appearance}

`/settings/appearance` controls theme, interface language and color theme.

::: table {#tbl-fin-screen-appearance caption="Appearance controls"}

| Control       | Options and behaviour                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Theme`       | Toggle group `Light`, `Dark`, `System`; stored in browser cookies/local state and applied immediately                                                                                                                                                                                                                                                                                                              |
| `Language`    | Select with `Bahasa Indonesia` and `English`; calls `setLocale` to write the `locale` cookie and refreshes the page                                                                                                                                                                                                                                                                                                |
| `Color theme` | Description `Choose a palette for light and dark mode. The default is the Stripe-inspired palette.`; grid of 38 theme cards (`default` Stripe selected at seed, plus AMOLED, Aura, Ayu, Carbonfox, Catppuccin variants, Cobalt2, Cursor, Dracula, Everforest, Flexoki, GitHub, Gruvbox, Kanagawa, Lucent Orng, Material, Matrix, Mercury, Monokai and others); selecting a card applies it to light and dark modes |
| Persistence   | Theme and color-theme choices are client preferences; language is server-side through the cookie                                                                                                                                                                                                                                                                                                                   |

:::

::: figure {#fig-fin-appearance src="assets/screenshots/en/desktop/settings-appearance.webp" alt="Settings Appearance page with Light, Dark and System theme buttons, an English language select, and a grid of color theme cards with Stripe selected" caption="Appearance settings with theme, language and color-theme cards" width="100%"}
:::

## Settings: security {#finance-analyst-screen-security}

`/settings/security` manages two-factor authentication. The seeded account has
2FA disabled.

::: table {#tbl-fin-screen-security caption="Security screen states and dialogs"}

| Region / field         | Rendered value and behaviour                                                                                                                                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header / card     | Card title `Security`, description `Protect your account with two-factor authentication.`                                                                                                                                                                                                                                   |
| Status row             | `Two-factor authentication` with badge `Enabled` or `Disabled` (seeded `Disabled`) and icon                                                                                                                                                                                                                                 |
| Primary button         | **Enable 2FA** when disabled; **Disable 2FA** when enabled                                                                                                                                                                                                                                                                  |
| Enable dialog — step 1 | Title `Enable 2FA`, description `Protect your account with two-factor authentication.`, field `Confirm your password.`, buttons **Cancel** and **Enable 2FA**; wrong password shows `Your password is incorrect.`                                                                                                           |
| Enable dialog — step 2 | QR code rendered from the TOTP URI, text `Scan this QR code with your authenticator app.`, backup codes block `Save these backup codes somewhere safe. Each code works once.`, field `6-digit code`, button **Verify code**; invalid code shows `That code is invalid.`; success toast `Two-factor authentication enabled.` |
| Disable dialog         | Title `Disable 2FA`, description `Protect your account with two-factor authentication.`, field `Confirm your password.`, action button; success toast `Two-factor authentication disabled.`                                                                                                                                 |
| Next sign-in           | After enabling, sign-in redirects to `/two-factor` for a one-time code                                                                                                                                                                                                                                                      |

:::

::: figure {#fig-fin-security src="assets/screenshots/en/desktop/settings-security.webp" alt="Settings Security page showing Two-factor authentication with a Disabled badge and an Enable 2FA button" caption="Security settings with two-factor authentication disabled" width="100%"}
:::

::: figure {#fig-fin-security-annotated src="assets/screenshots/en/desktop/settings-security-annotated.annotated.webp" alt="Annotated Settings Security page with numbered boxes around the settings navigation, the two-factor status card and the Enable 2FA button" caption="Security page navigation, status card and 2FA action" width="100%"}
:::

## Dynamic pages without seeded records {#finance-analyst-screen-dynamic}

Three dynamic routes are reachable by guard but have no matching seeded record,
so they are documented here in full instead of being captured. The seeded
baseline has no payroll periods, runs, payslips or export artifacts, and no
screenshot shows an error boundary. A fourth dynamic route,
`/admin/roles/[id]`, does have a seeded role record and is reachable from the
`/admin/roles` links, but it is documented textually rather than captured: a
fresh database seed assigns every role a new random ULID
(`Role.id @default(ulid())`), so the seeded role id cannot be pinned in a
portable manifest (subsequent seeds of the same database keep the id via
`findFirst`/`update`).

::: table {#tbl-fin-screen-dynamic caption="Dynamic Finance Analyst routes and their live behaviour at the seeded baseline"}

| Route                    | Seeded behaviour                                                                                                                                                  | Documented where                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `/payroll/runs/[id]`     | Unknown ID renders the 404 page                                                                                                                                   | [Payroll run detail](#finance-analyst-screen-run-detail)   |
| `/payroll/payslips/[id]` | Unknown ID renders the 404 page                                                                                                                                   | [Payslip detail](#finance-analyst-screen-payslip-detail)   |
| `/payslips/[id]`         | Unknown ID renders the 404 page                                                                                                                                   | [Printable payslip](#finance-analyst-screen-payslip-print) |
| `/admin/roles/[id]`      | Seeded role exists and the route is reachable with its current ID; pinning that id in the manifest is not portable because a fresh seed assigns a new random ULID | [Roles and role detail](#finance-analyst-screen-roles)     |

:::

The mobile viewport uses the same routes with a collapsed sidebar behind the
menu button, stacked cards and horizontally scrolling tables. The dashboard
mobile capture below shows the layout.

::: figure {#fig-fin-dashboard-mobile src="assets/screenshots/en/mobile/dashboard.webp" alt="Mobile viewport of the dashboard showing the compact top bar, stacked stat cards and charts" caption="Dashboard on a mobile viewport" width="100%"}
:::
