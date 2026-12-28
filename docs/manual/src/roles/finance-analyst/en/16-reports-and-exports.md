# Reports, saved views and exports {#finance-analyst-reporting}

The Finance Analyst holds `hris.report.view` and `hris.report.export`, plus
`hris.payroll.run.read`, `hris.identity.user.read`, `hris.audit.read`,
`hris.salary.view` and `hris.identity.permission.read`. Those tokens shape the
report catalog, the columns that stay visible, the masking you meet and the
exports you may request. This chapter is the complete reference for the
reporting surface.

## Report catalog for this role {#finance-analyst-report-catalog}

`listReportCatalog(actor)` filters the 13 registered report definitions by
`canViewReport`. Six definitions pass for this role. `employee.directory`
requires `hris.employee.read` (not held), attendance and leave reports require
`hris.attendance.read` or `hris.leave.read`, hiring reports require hiring
tokens, and the competency gap report requires `hris.competency.gap.read`.

::: table {#tbl-fin-report-catalog caption="The six reports visible to the Finance Analyst"}

| Key                               | Title (EN / ID)                                             | Required permission                                                   | Sensitive | Export                         | Seeded rows |
| --------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- | --------- | ------------------------------ | ----------- |
| `employee.headcount`              | Employee headcount / Jumlah karyawan                        | `hris.report.view`                                                    | no        | Enabled (CSV/HTML)             | 1 row       |
| `payroll.summary`                 | Payroll summary / Ringkasan gaji                            | `hris.payroll.run.read`                                               | yes       | Disabled (needs `hris.export`) | 0 rows      |
| `payroll.variance`                | Payroll variance / Varians gaji                             | `hris.payroll.run.read`                                               | yes       | Disabled (needs `hris.export`) | 0 rows      |
| `performance.rating_distribution` | Performance rating distribution / Distribusi rating kinerja | `hris.report.view`                                                    | yes       | Disabled (needs `hris.export`) | 0 rows      |
| `identity.access_review`          | Identity access review / Tinjauan akses identitas           | `hris.identity.user.read` (any of `identity.user.read`, `audit.read`) | no        | Enabled (CSV/HTML)             | 9 rows      |
| `audit.events`                    | Audit events / Peristiwa audit                              | `hris.audit.read`                                                     | yes       | Disabled (needs `hris.export`) | 0 rows      |

:::

Reports hidden from this role are refused even if the URL is typed:
`/reports/employee.directory` (requires `hris.employee.read`),
`/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`
(`hris.attendance.read` / `hris.leave.read`), `/reports/hiring.pipeline`
(`hris.hiring.vacancy.read`), `/reports/hiring.candidates`
(`hris.hiring.candidate.read`) and `/reports/performance.competency_gap`
(`hris.competency.gap.read`) all redirect to `/403`. An unknown report key
renders 404.

## Report filters {#finance-analyst-report-filters}

Each report page renders one input for every key in the definition's `filters`
array. Labels come from `reports.filters.*` (shared across reports), inputs
are `text`, `date` (for `from`, `to`, `startDate`, `endDate`, `dateFrom`,
`dateTo`, `date`, `asOfDate`) or `number` step 1 (for `year`, `periodYear`,
`expiringWithinDays`, `withinDays`, `limit`).

::: table {#tbl-fin-report-filters caption="Allowed filters per visible report"}

| Report                            | Filter inputs (in form order)                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `organization unit ID`, `status`, `employment type ID`, `date`, `as of date`, `from`, `to`, `year`, `period year`       |
| `payroll.summary`                 | `company ID`, `period ID`, `run ID`, `year`, `month`, `period month`, `status`                                          |
| `payroll.variance`                | `run ID`, `current run ID`, `company ID`                                                                                |
| `performance.rating_distribution` | `cycle ID`, `cycle`, `organization unit ID`, `company ID`                                                               |
| `identity.access_review`          | `view`, `type`, `kind`, `company ID`, `expiring within days`, `within days`                                             |
| `audit.events`                    | `actor user ID`, `actor`, `action`, `entity type`, `entity`, `entity ID`, `from`, `to`, `date from`, `date to`, `limit` |

:::

Filter values are sent as query-string parameters when **Apply filters** is
pressed; empty inputs are omitted. The page also accepts a `filters` JSON query
parameter and a `view` parameter for saved views. Server validation
(`normalizeReportFilters`) works as follows:

- prototype keys (`__proto__`, `constructor`, `prototype`) and non-scalar
  values are rejected with `VALIDATION_FAILED`;
- keys outside the definition's allow-list are rejected with
  `FILTER_NOT_ALLOWED`;
- numeric keys (`year`, `periodYear`, `expiringWithinDays`, `withinDays`,
  `limit`) must be safe integers (`VALIDATION_FAILED` otherwise);
- date pairs (`from`/`to`, `startDate`/`endDate`, `dateFrom`/`dateTo`) must
  parse as dates, `from` must not be after `to`
  (`VALIDATION_FAILED`, `must_be_on_or_after_from`), and the span must not
  exceed 366 days (`RANGE_TOO_LARGE`, `range_exceeds_366_days`);
- empty strings are dropped before the query runs.

Report-specific notes:

- **Payroll summary:** `status` must be one of `DRAFT`, `CALCULATING`,
  `REVIEW`, `VERIFIED`, `APPROVED`, `FINALIZED`, `PAID`; an unknown value
  returns `VALIDATION_FAILED` (`invalid_status`). A `periodId` or `runId` from
  another company returns `FORBIDDEN_SCOPE`; an unknown one returns `NOT_FOUND`.
- **Payroll variance:** `runId` falls back to `currentRunId`; without either,
  the query picks the latest `FINALIZED` or `PAID` run for the company and
  returns no rows when none exists.
- **Identity access review:** the `view` filter is accepted as a plain filter
  key; the report returns `USER_WITH_ROLES` rows at baseline.

## Report columns and masking {#finance-analyst-report-columns}

Column labels come from `reports.columns.*`. The Indonesian locale keeps the
same English column labels because the translation catalog maps those keys to
the same strings; the report titles, module headings and filter labels are
translated. Each definition declares every column; `visibleReportColumns`
removes a column when the column carries a permission the actor lacks and adds
its key to `maskedFields`. Permission-masked columns are excluded from
`result.columns` and never rendered (no `••••` cell); a query-masked cell in a
still-visible column renders as `••••`. `ReportTable` is rendered only when the result has at least one row, so a
zero-row result shows the empty state and the masking alert with no table
headers in the DOM. The page shows the alert **Some fields are masked for your
role** whenever `maskedFields` is non-empty.

::: table {#tbl-fin-report-columns caption="Visible columns and masking per report"}

| Report                            | Columns visible to the Finance Analyst                                                                                                                        | Masked columns (removed from result.columns)                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Status`, `Employment Type Id`, `Employment Type Code`, `Headcount`                                 | none                                                                                           |
| `payroll.summary`                 | `Run Id`, `Company Id`, `Company Name`, `Company Code`, `Period Id`, `Period Month`, `Status`, `Finalized At`, `Employee Count`, `Gross`, `Deductions`, `Net` | none (`Gross`/`Deductions`/`Net` need `hris.salary.view`, which is held)                       |
| `payroll.variance`                | `Run Id`, `Previous Run Id`, `Employee Id`, `Component Code`, `Current`, `Previous`, `Delta`, `Delta Pct`, `Flagged`                                          | none (`Current` through `Flagged` need `hris.salary.view`, which is held)                      |
| `performance.rating_distribution` | `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Count`                                                                            | `Rating` (needs `hris.performance.cycle.read`; omitted from rendered columns, listed in alert) |
| `identity.access_review`          | `Record Type`, `User Id`, `Name`, `Email`, `Status`, `Account Type`, `Roles`, `Role codes`, `Scopes`, `Scope Types`, `Company Ids`, `Expiring`, `Expires At`  | none                                                                                           |
| `audit.events`                    | `Audit Event Id`, `Occurred At`, `Action`, `Entity Type`, `Entity Id`, `Actor User Id`, `Company Id`, `Request Id`, `Sensitive`, `Before`, `After`            | none                                                                                           |

:::

## Saved views {#finance-analyst-saved-views}

Saved views store a named filter combination per user and report. The Finance
Analyst can create, edit, apply and delete its own views because it holds
`hris.report.view`; it cannot share views because sharing requires
`hris.report.catalog.manage`.

::: table {#tbl-fin-saved-views caption="Saved view fields, actions and rules"}

| Item / action      | Behaviour                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| View name          | Required, trimmed, 1–120 characters; placeholder `e.g. Active Jakarta staff`                                                                                                                  |
| Visibility         | Select offering only `Private`; the hint reads `Sharing a view requires the report catalog manager permission.`; a `SHARED` value submitted directly is rejected with `Choose a valid value.` |
| Filters stored     | The currently applied filters (sanitized scalar values); applied views merge stored filters with URL filters, URL filters winning on the same key                                             |
| Apply              | **Apply** link opens `/reports/{key}?view={id}`; the status line shows an `Applied: {name}` badge and **Clear view** link                                                                     |
| Edit               | Owner-only **Edit** opens `Edit saved view` (name and visibility) and saves with `updateSavedViewAction`; toast `Saved view updated.`                                                         |
| Delete             | Owner-only **Delete** opens the AlertDialog `Delete saved view?` with `Delete "{name}"? This cannot be undone.` and **Delete view**; toast `Saved view deleted.`                              |
| Shared with others | A shared view created by another user would render a `Shared by another user` badge and only **Apply**; this role creates private views only                                                  |
| Duplicate name     | Returns `REPORT_VIEW_CONFLICT` (`A saved view with this name already exists.`)                                                                                                                |
| Seeded baseline    | 0 saved views; the Saved views card shows `No saved views yet` / `Save the current filters to reuse them later.`                                                                              |

:::

## Export permissions and eligibility {#finance-analyst-export-eligibility}

`requireExportPermissions(actor, reportKey)` enforces three checks in order:
`hris.report.export`, `canViewReport` for the definition, and `hris.export`
when the definition is sensitive or sets `exportPermission: "hris.export"`.
The Finance Analyst holds the first two and not `hris.export`, so eligibility
is:

::: table {#tbl-fin-export-eligibility caption="Export eligibility per visible report"}

| Report                            | Sensitive | Export from report page                                                                      | Offered in `/exports` Request export |
| --------------------------------- | --------- | -------------------------------------------------------------------------------------------- | ------------------------------------ |
| `employee.headcount`              | no        | **Export** enabled (CSV or HTML)                                                             | Yes                                  |
| `identity.access_review`          | no        | **Export** enabled (CSV or HTML)                                                             | Yes                                  |
| `payroll.summary`                 | yes       | **Export** disabled — `This sensitive report also requires the sensitive export permission.` | No                                   |
| `payroll.variance`                | yes       | **Export** disabled — same reason                                                            | No                                   |
| `performance.rating_distribution` | yes       | **Export** disabled — same reason                                                            | No                                   |
| `audit.events`                    | yes       | **Export** disabled — same reason                                                            | No                                   |

:::

## Request an export {#finance-analyst-export-request}

1. Use **Export** on an eligible report page (report fixed, current filters
   passed) or **Request export** on `/exports` (report select lists
   `Employee headcount` and `Identity access review`).
2. Choose **Format** `CSV` or `HTML` (default `CSV`) and submit **Request
   export**.
3. Client validation: report required, format enum, filters scalar object.
4. Server `requestExport` validates the report, format
   (`EXPORT_FORMAT_UNSUPPORTED`), filters (`normalizeReportFilters`),
   idempotency key (`client_request_id`), company scope via
   `assertExportJobCompanyScope`, inserts a `ReportExportJob` with status
   `QUEUED` (origin default), and writes `EXPORT_REQUESTED` audit with the `q`
   filter redacted to `[REDACTED]`. Because `requestExport` does not pass a
   company id, that row is stored with `company_id = NULL` and is not visible
   in the Finance Analyst's company-scoped `/admin/audit` or Audit events
   report (the screens stay at 0 events / 0 rows after the export is queued).
5. Success toast: `Export requested. Track progress in Exports.`

## Track and download exports {#finance-analyst-export-track}

- `/exports` lists jobs owned by the actor and (because the actor has
  `hris.audit.read`) jobs requested by users whose company bindings fall in the
  actor's company scope; ordering is newest first (`createdAt desc`, `id desc`).
- Columns: `Report` (title + key), `Format`, `Status`, `Rows`, `Requested`,
  `Expires`, `Actions`.
- Status mapping: `QUEUED` → `Queued`, `RUNNING` → `Running`, `DONE` → `Ready`
  (or `Expired` when `artifactExpiresAt` is in the past), `FAILED` → `Failed`,
  `EXPIRED` → `Expired`. A failed job prints the mapped error under the badge.
- **Download** is enabled only when the job is `DONE`, has an artifact storage
  key and is not expired. Clicking it calls `createExportDownloadTokenAction`,
  which re-checks job ownership/scope and current export permissions, issues
  an HMAC-signed URL valid for `300` seconds, and downloads the artifact via
  `/api/v1/files/<token>` with `credentials: "omit"`; success toast
  `Download started.`
- Artifact retention defaults to 24 hours via the tenant/company config
  `DOCUMENTS.export_retention_hours`; expired artifacts return
  `EXPORT_EXPIRED` / `URL_EXPIRED` (`This download link has expired. Prepare
a new one.`).
- Pagination keeps page history in the URL (`cursor`, `history`) with
  **Newer jobs** (previous) and **Older jobs** (next), `50` jobs per page.

## Payroll and finance data scope {#finance-analyst-data-scope}

::: table {#tbl-fin-data-scope caption="Data scope and masking rules for payroll and finance data"}

| Surface                                | Scope filter                                                                                  | Masking for the Finance Analyst                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Payroll periods list                   | company in actor company ids (`STC`); limit 100                                               | none; period status and dates visible                                                            |
| Payroll runs list and run detail       | company in actor company ids; `FORBIDDEN_SCOPE` or `/403` outside scope                       | none; gross/net/totals visible via `hris.salary.view`; monthly value block hidden by permission  |
| Payslip list, detail and print         | payslips whose run company is in actor company ids; other-company payslip → `FORBIDDEN_SCOPE` | none; `maskPayslip` unmasks when `canViewSalary`; every detail view writes `PAYSLIP_ACCESSED`    |
| Payroll summary report                 | run company in actor company ids (`companyId` filter checked with `assertCompanyAccess`)      | none; `Gross`/`Deductions`/`Net` columns require `hris.salary.view` (held)                       |
| Payroll variance report                | run in company scope, previous finalized run for the same company                             | none; variance amounts require `hris.salary.view` (held)                                         |
| Performance rating distribution        | company/org filters accepted; `rating` column requires `hris.performance.cycle.read`          | `Rating` removed from `result.columns` and listed in the masking alert                           |
| Identity access review report          | tenant users and scopes returned by the identity report query                                 | none of the declared columns require extra tokens for this role; employee codes are not a column |
| Audit events report and `/admin/audit` | `companyId` in resolved company ids (`STC`)                                                   | none; audit records returned with before/after snapshots                                         |
| Exports list, request and download     | jobs requested by users in company scope plus the actor; other-company job access denied      | only non-sensitive report definitions can be requested; artifacts carry the same report masking  |

:::

## Masking rules {#finance-analyst-masking}

::: table {#tbl-fin-masking caption="Where fields are masked or hidden for the Finance Analyst"}

| Field or region                             | Behaviour                                                                                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Salary and payroll amounts                  | Visible everywhere (`hris.salary.view`): run totals, employee review amounts, payslip gross/net/deductions, payroll summary and variance columns, run variance block |
| Performance rating column                   | Omitted from `result.columns` and never rendered (no `••••` cell); the masking alert lists `Rating`                                                                  |
| User employee codes on `/admin/users`       | Masked `••••` with title `Hidden by field access rules.` except the actor's own row `STC-00009`                                                                      |
| NIK, NPWP, BPJS and bank fields             | Not exposed on any report this role can view (Employee directory is forbidden; no `hris.statutory.view`)                                                             |
| Payslip document download                   | Button hidden without `hris.document.read`                                                                                                                           |
| Monthly value block                         | Hidden without `hris.payroll.monthlyvalue.read`                                                                                                                      |
| Adjustments card and `/payroll/adjustments` | Hidden without `hris.payroll.adjustment.read` / `hris.payroll.adjust`                                                                                                |
| Sensitive export payloads                   | Export disabled without `hris.export`; the export dialog never offers sensitive reports                                                                              |
| Saved-view sharing                          | Only `Private` offered without `hris.report.catalog.manage`                                                                                                          |

:::

::: callout {type="note" title="Masked values are not merely hidden"}
The server drops masked columns from the projected result rows before the page
renders (`visibleReportColumns`), so a masked value is never sent to the
browser. Hiding is a permission outcome, not a CSS trick.
:::
