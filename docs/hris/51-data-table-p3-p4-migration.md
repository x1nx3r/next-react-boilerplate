# 51 — Data table P3 + P4: Payroll, reports, detail tables and mobile QA

- Date: 2027-01-01
- Status: deployed to trial (`d99487c`); production not deployed yet
- Builds on: [`48-data-table-p0.md`](48-data-table-p0.md),
  [`49-data-table-p1-migration.md`](49-data-table-p1-migration.md),
  [`50-data-table-p2-migration.md`](50-data-table-p2-migration.md), ADR 0026
- Survey: [`47-table-redesign-survey.md`](47-table-redesign-survey.md)

## 1. Shared additions

- `DataTable` accepts an optional `mobileList` renderer. When rows are present,
  mobile screens get the card/list layout while `md+` keeps the full table and
  toolbar. The toolbar (including the mobile filter sheet) stays available on
  every breakpoint.
- `src/lib/reporting/table.ts` defines report column contracts:
  - `ReportColumn` now carries an optional `type`, `sortKey` and `filter`.
    Catalog columns infer their type from the column key (dates/datetimes,
    numbers/currency, booleans, enums, codes and long text).
  - `reportColumnContracts` / `parseReportTableQuery` reuse the shared
    `parseTableQuery` allowlist. Masked columns lose their filter and sort
    contracts on the server.
  - `applyReportTableQuery` filters and sorts report rows with numeric handling
    for decimal strings. Enum filter specs keep option values for the parser
    and translate labels in the report table.
  - `hasReportTableQuery` detects `f.*` and `sort` URL params without touching
    legacy report filter params.
- Payroll compensations query (`listCompensations`) adds server filters for
  employee/company references, effective/created date ranges and salary range,
  plus a server sort allowlist. Salary filter/sort requests without
  `hris.salary.view` are rejected; salary columns are also marked masked in the
  page.
- Export job listing (`listExports`) adds server filters for report keys,
  formats, statuses (including computed `EXPIRED`), row-count range and
  created/expiry date ranges, plus a sort allowlist with stable `id`
  tie-breakers. Existing `{ limit, cursor }` callers are unchanged.
- No new i18n keys were needed; existing table, payroll, performance, people,
  organization and report labels are reused. Catalogue remains `4026` keys in
  both `en` and `id`.

## 2. Payroll migration (P3)

| Page                     | Typed filters                                                                                      | Sort keys                                                                  | Query mode                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `/payroll` (`runs`)      | period, company, type (enum), status (enum), version/employees ranges, gross/net (salary only)     | period, company, type, status, version, employees, gross, net              | in-memory over the existing 100-row list                     |
| `/payroll?tab=periods`   | company, period month, cut-off date range, status (enum), closed at range                          | company, period month, cut-off date, status, closed at                     | in-memory over the existing 100-row list                     |
| `/payroll/components`    | code, name, type (enum), taxable (boolean), default amount range, mapping text, status (enum)      | code, name, type, taxable, default amount, status                          | in-memory over the scoped component list (max 200)           |
| `/payroll/compensations` | employee (ref), company (ref), effective date range, created date range, base salary (salary only) | employee, company, effective date, created date, base salary (salary only) | `listCompensations` DB filters + sort allowlist + cursor     |
| `/payroll/adjustments`   | run, employee, type (enum), amount range (unmasked only), reason, status (enum), created/applied   | run, employee, type, amount, status, created at, applied at                | in-memory over the existing 100-row list                     |
| `/payroll/payslips`      | number, employee, period, company, status (enum), gross/net (unmasked only)                        | number, employee, period, company, status, gross, net                      | in-memory over the existing 100-row list (mobile cards kept) |
| `/me/payslips`           | same as payslips without company                                                                   | same as payslips without company                                           | in-memory; accepts the same typed params                     |

Masking rules:

- Payroll run gross/net, compensation base salary/allowances, payslip
  gross/net, adjustment amount and run detail amounts are marked `masked` when
  the actor lacks `hris.salary.view` or the rows carry masked fields. Masked
  columns keep their header but lose filter/sort controls, and the URL parser
  drops any `f.*` or `sort` attempt for them.
- `listCompensations` also rejects salary filter/sort requests without salary
  permission from direct callers.

Legacy mappings:

- `/payroll/components?status=active|archived|all` redirects to
  `?f.status=ACTIVE`, `?f.status=ARCHIVED`, or the clean URL. Components now
  show all statuses by default with the Status facet available.
- `/payroll/compensations?employeeId=…&companyId=…` redirects to
  `?f.employee=…&f.company=…` and clears the old cursor.
- Compensation cursor links preserve `f.*` and `sort`; changing a filter/sort
  resets the cursor through the shared table URL updater.

## 3. Reports and exports (P3)

### Reports

- `ReportTable` now renders through `DataTable`. It receives the parsed table
  query, result total and translation function. Only visible report columns
  become controls; masked/restricted columns stay visible as masked cells (or
  are absent when permission-denied) with no filter/sort control.
- `/reports/[key]` keeps the existing report-level filter form and saved views.
  `parseReportFiltersFromSearchParams` ignores `f.*` and `sort`; the page passes
  `tableQuery` to `runReport` only when the URL contains table controls, so
  existing call signatures remain stable.
- `runReport` applies typed table controls after tenant/scope/permission
  checks:
  1. Visible columns come from the definition + actor permissions.
  2. If the raw query has typed controls, the report query is run without page
     slicing, row-level `maskedFields` are inspected, and the contracts are
     rebuilt with those fields masked.
  3. Filter/sort is applied to the scoped rows, then the requested page is
     sliced and `total`/`nextOffset` reflect the filtered count.
  4. Attempts to filter or sort restricted or row-masked columns are ignored,
     and the report page drops those controls from the parsed URL state.
- Report pagination links preserve canonical `f.*` and `sort` params alongside
  legacy filters, `view` and `page`. Changing table controls resets `page`.
- Report enum filter specs cover employee status, attendance day/status, leave
  request status, payroll run status, hiring application/candidate status,
  competency gap status and identity user/account type; other enum-like columns
  fall back to text contains filters.

### Exports

- `/exports` replaces the raw table with `DataTable`:
  - report (reference over catalog keys), format (enum), status (enum),
    rows range, requested datetime range, expires datetime range and actions.
  - Filters/sorting run in `listExports`; status `EXPIRED` expands to
    `DONE` + expired artifacts, while `DONE` excludes expired artifacts.
  - Cursor links preserve typed params and keep the existing page labels and
    `aria-current` behaviour. Changing controls clears cursor/history.

## 4. P4 tables

### Run detail (`/payroll/runs/[id]`)

- Population: employee, eligibility (enum), snapshot at (datetime).
- Review: employee, eligibility, components (read-only), gross, deductions,
  employer cost and net (salary-masked).
- Adjustments: employee, type, amount (masked when any row is masked), reason,
  status and created at.
- Variance block: employee, component, numeric current/previous/delta/delta %
  and flagged/clear enum; masked rows remove financial controls.
- Monthly value block: employee, effective date, method (enum), components
  (read-only) and total (masked when rows are masked).
- All run-detail tables use in-memory filtering/sorting over the already
  scoped run data; tab links stay intact.

### Performance

| Page                       | Migrated tables and controls                                                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/performance`             | Cycles table: name, company, period, frequency, scale, calibration (boolean), status; legacy `status` → `f.status`. Status quick links kept as a group and use `f.status`.                          |
| `/performance/team`        | Team roster rendered through `DataTable.renderRow` with `TeamRosterRow`; employee, goal count, self/manager review status, peer count and actions.                                                  |
| `/performance/cycles/[id]` | Participants (employee/position/status), reviews (type/status/scores/weighted/overall/calibrated/notes; row-masked score/notes columns lose controls), goals (title/weight/target/status/versions). |
| `/performance/competency`  | Gaps, framework competencies and mappings tabs with typed filters/sorts per tab; tab/framework params preserved.                                                                                    |
| `/performance/development` | Plans: employee, status, items text, cycle, actions.                                                                                                                                                |
| `/performance/career`      | Paths tab: from position, job family, next roles, criteria, active, actions; employee selector group unchanged.                                                                                     |
| `/performance/my`          | Goals tab: title, weight, target value, status, versions.                                                                                                                                           |

### Organization and people

- `/organization?tab=positions`: title, org unit, job family, level, grade,
  status (enum), occupancy (number) and actions.
- `/organization?tab=masters`: code, name, rank, parent, description, status
  and actions; master type switcher and `type` param preserved.
- `/people/[id]` profile reporting lines: manager, type (PRIMARY/SECONDARY),
  from/to dates and note.
- Profile timeline tab: effective date, event, reason, status, document
  (boolean) and actions.
- Profile documents tab: title, type, current version, uploaded at, size and
  download action.
- Profile onboarding tab: task, status, due date, owner, requirements,
  evidence and actions (actions column only when any row has an available
  action).
- Employee leave quota panel: leave type, default/effective quota, source
  (default/override) and override action; year selector retained. The panel is
  a client component and receives serializable query params from the profile
  page.

## 5. Mobile QA

- All new tables use the shared toolbar: inline filter row on `lg+`, filter
  sheet below `lg`, horizontal overflow inside the table wrapper, and
  `aria-live` result counts.
- Payslips keep their mobile card list through `DataTable.mobileList`; the
  mobile filter sheet is opened from the toolbar above the cards.
- Browser checks at 375 px confirmed zero horizontal document overflow and a
  visible filter button on `/payroll`, `/payroll/payslips`,
  `/payroll/compensations`, `/performance`, `/organization`,
  `/exports` and `/reports/employee.directory`.
- Opening the filter sheet on mobile (`/payroll/payslips`) rendered the status
  facet dialog without console errors.

## 6. Verification

- `make lint` passes (ESLint, i18n parity, Prettier, TypeScript).
- `npm run build` passes.
- Targeted unit/UI suites (252 tests) passed across DataTable, reporting,
  payroll, performance, people profile, organization, hiring/attendance
  contracts and UI hardening; the new `tests/unit/reporting-table.test.ts`
  covers masked/permission report contracts, enum labels and numeric in-memory
  filtering.
- Reporting and payroll DB suites passed (`reporting-db`, `payroll-db`,
  `payroll-integration`, `performance-db`, `people-org`).
- Production build browser smoke (Indonesian locale, platform admin):
  - all migrated payroll, report, performance, organization and profile tab
    pages returned 200 without console/page errors;
  - report typed sort and enum status facet worked and preserved each other in
    the URL; pagination preserves typed params;
  - report masked/permission checks verified directly against the database:
    a no-salary actor cannot see `baseSalary`, `f.baseSalary`/`sort=baseSalary`
    are ignored, and row-masked legal-name controls are dropped;
  - compensation salary sort is rejected without salary permission; masked
    compensation rows still render; `listExports` format/status filter works;
  - legacy `status=archived` on components and `status=DRAFT` on performance
    redirect to `f.status` URLs;
  - mobile filter sheet opened on a 375 px viewport.

## 7. Deferred and limitations

- Saved views still store legacy report filters only; persisting typed column
  filters/sort in saved views remains a later change.
- Periods/runs (100), components (200), adjustments (100) and payslips (100)
  still load their existing capped page into server memory before filtering;
  adding server-side paging to those queries would follow the compensation/export
  pattern later.
- Report typed filtering/sorting is applied on the server over the report's
  already scoped rows (after legacy domain filters) rather than a per-report
  SQL allowlist; bounded reports keep their existing caps (for example audit
  events limit).
- Run detail variance/monthly blocks operate on the full scoped run rows in
  server memory.
