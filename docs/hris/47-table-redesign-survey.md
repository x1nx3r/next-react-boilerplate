# 47 — Table Redesign Survey: Typed Column Filters & Header Sorting

- Date: 2027-01-01
- Code checked: `main` at `9049092`
- Scope: every `<Table>` surface under `src/app` and `src/components`
  (excluding `src/components/ui/table.tsx` primitives).
- Related ADR: [ADR 0026](../adr/0026-typed-column-filters-and-header-sorting.md)

## 1. Current state

- Tables use the shared `Table` / `TableHeader` / `TableRow` primitives, but
  each screen builds its own header and cells. There is no shared column
  definition or filter/sort contract.
- Some screens already have **global** server filters and cursor pagination:
  People (`q`, `orgUnitId`, `status`), Users (`search`, `status`,
  `accountType`), Audit (`actorUserId`, `action`, `entityType`, `entityId`,
  `from`/`to`), Attendance corrections/days/exceptions (employee/date/status),
  Hiring lists (`q`/status/cursor), Payroll runs/adjustments/payslips
  (period/company/status/cursor), Exports (cursor).
- Only People has a server sort allowlist (`employeeCode`, `legalName`,
  `createdAt`, `status`), and the page does not expose it in the UI. Most
  tables have a fixed `orderBy` and no header sorting.
- Reports (`ReportTable`) are fully dynamic: 13 catalog reports return columns
  defined only by `key`, `label`, optional `sensitive`, and optional
  `permission`; they have no column type or per-column filter/sort metadata.
- Masking exists at both row and column level:
  - People rows carry per-row `maskedFields` (name/code/org unit/position/
    status can vary by viewer).
  - Users mask `employeeCode` per row.
  - Offers mask `offeredSalary`; payroll masks gross/net/amount/base salary/
    allowances; reports mark sensitive columns with a permission token.
- List pages use a mix of cursor pagination, offset pagination and small
  unpaginated lists.

## 2. Column type contract

| Code | Type                         | Filter UI                                                                | Sort               |
| ---- | ---------------------------- | ------------------------------------------------------------------------ | ------------------ |
| `T`  | Text / name                  | Contains input (debounced 300ms)                                         | Yes                |
| `C`  | Code / identifier            | Contains input (normalized; optional exact mode)                         | Yes                |
| `E`  | Enum / status                | Multi-select facet (options from scoped distinct values where practical) | Yes                |
| `R`  | Reference / entity           | Searchable select; multi-select for list references                      | Yes, by label/code |
| `D`  | Date                         | Date or date range + presets (Today/7d/30d/This month)                   | Yes                |
| `DT` | Datetime                     | Datetime range                                                           | Yes                |
| `N`  | Number / currency / quantity | Min–max range (currency format when money)                               | Yes                |
| `B`  | Boolean                      | Any / Yes / No segmented filter                                          | Yes                |
| `L`  | Long text                    | Contains input only (server cap; optional)                               | No by default      |
| `X`  | Computed / derived           | Opt-in only when the query can filter/sort server-side                   | Opt-in             |
| `M`  | Masked / permission-gated    | No filter/sort when masked for the actor                                 | No                 |
| `A`  | Actions / checkbox / expand  | None                                                                     | No                 |

Rules:

- Filters are applied **server-side** by default and always after tenant,
  scope and permission checks. Unknown sort keys and malformed filter values
  are rejected or dropped using the existing `parse*SearchParams` pattern.
- Masked/restricted columns are removed from filter and sort controls for
  actors who cannot unmask them; the server must ignore them too. Sorting a
  masked column would leak values even if the cell is visually masked.
- Every sort needs a deterministic tie-breaker (`id` or unique key). Cursor
  pagination must encode/apply the same sort key or revert to stable default
  order when the sort changes.
- Changing a filter or sort resets pagination/cursor history to page 1.

## 3. Primary list tables inventory

### 3.1 Administration

| Surface                              | Columns (type)                                                                                       | Current query                                                                     | Proposed controls / notes                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin/users` `/admin/users`         | email `T`, name `T`, accountType `E`, status `E`, roles `R[]`, employeeCode `C/M`, actions `A`       | `search`, `status`, `accountType`; fixed `createdAt desc`; take 100               | Email/name contains, accountType/status multi-select, roles reference multi-select, employeeCode text only if unmasked; sort email/name/accountType/status/createdAt. Add pagination. |
| `admin/roles` `/admin/roles`         | name `T`, code `C`, kind `E`, description `L`, permissions `N`, users `N`, actions `A`               | all roles ordered by code; no filters/sort                                        | Small list; shared client-side mode or server query. Name/code/description contains, kind enum, permission/user count min range; sort all except actions.                             |
| `admin/companies` `/admin/companies` | code `C`, name `T`, timezone `T`, currency `C`, status `E`, employees `N`, orgUnits `N`, actions `A` | list all; no filters/sort                                                         | Text filters code/name/timezone/currency, status multi-select, min counts; sort data columns.                                                                                         |
| `admin/access` `/admin/access`       | user `R`, scopeType `E`, target `R/X`, effectiveFrom `D`, effectiveTo `D`, status `E/X`, actions `A` | list access scopes; no filters/sort                                               | User reference picker, scopeType enum, target reference/text, effective date range, derived status; sort dates/status/user.                                                           |
| `admin/audit` `/admin/audit`         | occurredAt `DT`, actor `R/T`, action `E/T`, entity `T`, details `L/JSON`                             | actorUserId, action, entityType, entityId, from/to; cursor; fixed occurredAt desc | Datetime range, actor reference, action/entity contains (server-capped), entity type; sort occurredAt (default desc); avoid unbounded JSON details search.                            |

### 3.2 People, organization, attendance & leave

| Surface                                          | Columns (type)                                                                                                                   | Current query                                                   | Proposed controls / notes                                                                                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `people` `/people`                               | employeeCode `C/M`, name `T/M`, orgUnit `R`, position `R/M`, status `E/M`                                                        | q, orgUnitId, status; cursor; server sort allowlist not exposed | Expose text/ref/enum controls; extend sort allowlist for org unit/position joins; disable controls per-row masked fields (actor-level capability list required). Keep global q if useful. |
| Organization positions `/organization`           | title `T`, orgUnit `R`, jobFamily `R`, level `R`, grade `R`, status `E`, occupancy `N/X`, actions `A`                            | list positions with optional filter input; no UI                | Title contains, reference selects, status, occupancy min; sort all data columns.                                                                                                          |
| Organization masters `/organization`             | code `C`, name `T`, rank `N`, parent `R`, description `L`, status `E`, actions `A`                                               | per master type; no UI filters                                  | Code/name/description contains, parent ref, status, rank range; sort.                                                                                                                     |
| Attendance sites `/attendance?tab=sites`         | name `T`, company `R`, address `L`, timezone `T`, geofence `X`, status `E`, actions `A`                                          | `listSites`; no filters                                         | Text name/address/timezone, company ref, geofence configured boolean, status; sort.                                                                                                       |
| Attendance shifts `/attendance?tab=shifts`       | code `C`, name `T`, company `R`, time `T/range`, break `N`, lateTolerance `N`, status `E`, actions `A`                           | `listShifts`; no filters                                        | Code/name contains, company ref, time range, break/tolerance min-max, status; sort.                                                                                                       |
| Attendance schedules `/attendance?tab=schedules` | company `R`, appliesTo `E`, scope `R/X`, shift `R`, effectiveFrom `D`, effectiveTo `D`, workDays `X`, status `E`, actions `A`    | `listSchedules`; no filters                                     | Company/scope/shift refs, appliesTo/status enums, effective date range; sort effective dates/shift/scope.                                                                                 |
| Attendance corrections `/attendance/corrections` | employee `R`, workDate `D`, type `E`, status `E`, reason `L`, actions `A`                                                        | employee/from/to/status; cursor; fixed createdAt desc           | Employee ref, work date range, type/status multi, reason contains; sort workDate/type/status/employee.                                                                                    |
| Attendance days `/attendance/days`               | employee `R`, workDate `D`, clockIn `DT`, clockOut `DT`, worked `N`, late `N`, status `E`                                        | employee/date range; cursor                                     | Employee ref, work date range, status, worked/late min-max; sort workDate/clock times/status/worked/late.                                                                                 |
| Attendance exceptions `/attendance/exceptions`   | employee `R`, workDate `D`, type `E`, status `E`, detectedAt `DT`                                                                | employee/workDate/status; pagination                            | Add type, detectedAt date range; sort workDate/detectedAt/type/status.                                                                                                                    |
| Leave types `/leave/types`                       | code `C`, name `T`, unit `E`, accrualMethod `E`, annualQuota `N`, carryForwardCap `N`, attachment `B/X`, status `E`, actions `A` | small list; no filters                                          | Code/name contains, unit/accrual/status enums, quota/cap range, attachment boolean; sort.                                                                                                 |

### 3.3 Hiring

| Surface                                                    | Columns (type)                                                                                                                                         | Current query                          | Proposed controls / notes                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vacancies `/hiring/vacancies`                              | title `T`, company `R`, headcount `N`, status `E`, publishedAt `DT`, actions `A`                                                                       | q, status, cursor; fixed order         | Title contain, company ref, headcount range, status, published date range; sort title/headcount/publishedAt/status/company.                        |
| Candidates `/hiring/candidates`                            | name `T`, email `T`, phone `T`, applications `N/X`, source `E/C`, appliedAt `DT`, actions `A`                                                          | cursor; status/search where present    | Name/email/phone contains, source enum/text, applications min, applied date range; sort name/applications/appliedAt/source.                        |
| Interviews `/hiring/interviews`                            | candidate `R`, vacancy `R`, scheduledAt `DT`, duration `N`, mode `E`, interviewers `R[]`, status `E`, actions `A`                                      | status/upcoming; cursor where present  | Candidate/vacancy refs, scheduled datetime range, duration range, mode/status enums, interviewer multi-ref; sort scheduledAt/duration/mode/status. |
| Offers `/hiring/offers`                                    | candidate `R`, vacancy `R`, status `E`, salary `N/M`, startDate `D`, expiryDate `D`, channel `E`, sentAt `DT`, actions `A`                             | status + cursor; salary masked per row | Candidate/vacancy refs, status/channel enums, date ranges, sent datetime; salary filter/sort only when unmasked and permitted.                     |
| Offer templates `/hiring/offers`                           | name `T`, active `B`, updatedAt `DT`, actions `A`                                                                                                      | small list                             | Name contains, active boolean; sort name/active/updatedAt.                                                                                         |
| Vacancy detail pipeline/scorecard `/hiring/vacancies/[id]` | order `N`, stageKey `C`, stageLabel `T`, allowSkip `B`, terminal `B`; criterionKey `C`, criterionLabel `T`, criterionWeight `N`, criterionMaxScore `N` | fixed config tables                    | Read-only configuration detail: no column controls; keep row actions.                                                                              |

### 3.4 Payroll

| Surface                                                              | Columns (type)                                                                                                                                                                                                                                                                                                                                                                                                                       | Current query                                 | Proposed controls / notes                                                                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Periods `/payroll`                                                   | company `R`, periodMonth `C/D`, cutOffDate `D`, status `E`, closedAt `DT`, actions `A`                                                                                                                                                                                                                                                                                                                                               | company/status filters where present          | Company ref, period month, cutoff date range, status; sort period/cutoff/closedAt/company/status.                                                    |
| Runs `/payroll`                                                      | period `C/D`, company `R`, type `E`, status `E`, version `N`, employees `N`, gross `N/M`, net `N/M`, actions `A`                                                                                                                                                                                                                                                                                                                     | period/company/status/type filters; cursor    | Ref/enum filters, version/employee ranges, date range; gross/net masked filter/sort only with salary permission.                                     |
| Salary components `/payroll/components`                              | code `C`, name `T`, type `E`, taxable `B`, defaultAmount `N`, mapping `E`, status `E`, actions `A`                                                                                                                                                                                                                                                                                                                                   | small list; status filter maybe               | Code/name contains, type/taxable/mapping/status filters, amount range; sort.                                                                         |
| Compensations `/payroll/compensations`                               | employee `R`, company `R`, effectiveDate `D`, baseSalary `N/M`, allowances `N/L/M`, createdAt `DT`                                                                                                                                                                                                                                                                                                                                   | employee/company filters; cursor              | Employee/company refs, effective date range; baseSalary/allowances filter/sort only when unmasked; sort dates/employee/company.                      |
| Adjustments `/payroll/adjustments`                                   | run `R`, employee `R`, type `E`, amount `N/M`, reason `L`, status `E`, createdAt `DT`, appliedAt `DT`                                                                                                                                                                                                                                                                                                                                | run/employee/company/status; cursor           | Ref/enum filters, date ranges, amount range and reason contains only when permitted; sort date/amount/status/type.                                   |
| Payslips `/payroll/payslips` (desktop table in `payslips-table.tsx`) | number `C`, employee `R`, period `C/D`, company `R`, status `E`, gross `N/M`, net `N/M`, actions `A`                                                                                                                                                                                                                                                                                                                                 | period/company/status; cursor                 | Same typed filters/sort; gross/net masked and excluded from sort/filter without salary permission.                                                   |
| Run detail `/payroll/runs/[id]`                                      | population: employee `R`, eligibility `E`, snapshotAt `DT`; review: employee `R`, eligibility `E`, components `N/M`, gross/deductions/employerCost/net `N/M`; adjustments: employee `R`, type `E`, amount `N/M`, reason `L`, status `E`, createdAt `DT`; variance: employee `R`, component `T`, current/previous/delta/deltaPct `N`, flag `E`; monthly value: employee `R`, effectiveDate `D`, method `E`, components `N`, total `N` | generated detail rows; mostly client-rendered | Use shared table with employee filter and enum/flag filters, numeric sort for amounts/variance; keep masking and fixed ordering for snapshot tables. |
| Payslip document `/payroll/payslips/[id]`, `/payslips/[id]`          | component `T`, amount `N`                                                                                                                                                                                                                                                                                                                                                                                                            | static document                               | No filters/sort; print layout.                                                                                                                       |

### 3.5 Performance (routes active; menu hidden)

| Surface                                 | Columns (type)                                                                                                                                                                                                                                                                          | Current query                   | Proposed controls / notes                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Cycles `/performance`                   | name `T`, company `R`, period `D range`, frequency `E`, scale `N`, calibration `B`, status `E`, actions `A`                                                                                                                                                                             | list cycles; fixed order        | Name contain, company ref, period/frequency/status/calibration filters, scale range; sort.             |
| Team reviews `/performance/team`        | employee `R`, goals `X` (count/weight), self `E/X`, manager `E/X`, peers `X/R`, actions `A`                                                                                                                                                                                             | cycle scoped; generated metrics | Employee ref, review-status enums, goal/peer count ranges; sort employee/counts/statuses.              |
| Cycle detail `/performance/cycles/[id]` | reviews: employee `R`, position `R`, employmentStatus `E`, reviewType `E`, reviewStatus `E`, scores `N`, weightedScore `N`, overallRating `N`, calibratedRating `N`, calibrationNotes `L`, actions `A`; goals: title `T`, weight `N`, targetValue `N`, goalStatus `E`, goalVersions `N` | cycle detail; generated rows    | Employee/type/status filters, numeric ranges, title/notes contains; sort numeric scores/ratings/title. |
| Competency `/performance/competency`    | gaps: employee `R`, competency `R`, expected/current/gap `N`, status `E`, computedAt `DT`; competencies: code `C`, name `T`, category `E/T`, levels `X/L`, description `L`, actions `A`; mappings: position `R`, framework `R`, competency `R`, expectedLevel `N`, required `B`         | tab lists; generated rows       | Ref/enum/text/numeric filters + sort per tab; keep tabs in URL.                                        |
| Development `/performance/development`  | employee `R`, status `E`, items `N/X`, cycle `R`, actions `A`                                                                                                                                                                                                                           | list plans                      | Employee/cycle refs, status enum, item count range; sort employee/status/cycle/items.                  |
| Career `/performance/career`            | fromPosition `R`, jobFamily `R`, nextRoles `X/list`, criteria `X/list`, active `B`, actions `A`                                                                                                                                                                                         | list paths                      | Position/jobFamily refs, active boolean; sort role/family/active.                                      |
| My performance `/performance/my`        | goals: title `T`, weight `N`, targetValue `N`, goalStatus `E`, goalVersions `N`                                                                                                                                                                                                         | cycle-scoped rows               | Title contain, status enum, weight/target ranges; sort values.                                         |

### 3.6 People profile detail tables & reporting

| Surface                                         | Columns (type)                                                                              | Proposed                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Profile reporting `/people/[id]`                | manager `R`, type `E`, from `D`, to `D`, note `L`                                           | Small detail: optional type filter/sort dates; keep simple.                           |
| Profile timeline `profile-timeline-tab.tsx`     | effectiveDate `D`, event `E`, reason `L`, status `E`, document `R`, actions `A`             | Event/status/date filters; sort date.                                                 |
| Profile documents `profile-documents-tab.tsx`   | title `T`, type `E`, version `N`, uploadedAt `DT`, size `N`, actions `A`                    | Title search, type filter, date range, min size; sort.                                |
| Profile onboarding `profile-onboarding-tab.tsx` | task `L`, status `E`, dueDate `D`, owner `R`, requirements `L`, evidence `R/T`, actions `A` | Status/owner/due date filters; task search; sort due date/status.                     |
| Employee leave quota panel                      | leaveType `R`, defaultQuota `N`, effectiveQuota `N`, source `E`, action `A`                 | Small; leave type filter + sort quotas.                                               |
| Exports `/exports`                              | report `T/R`, format `E`, status `E`, rows `N`, createdAt `DT`, expiresAt `DT`, actions `A` | Report/format/status/date filters, rows range; sort dates/status/format.              |
| Dashboard `/dashboard`                          | name `T`, role `R`, status `E`, createdAt `DT`                                              | Compact overview widget: keep fixed; no per-column controls (excluded from redesign). |

### 3.7 Dynamic reports `/reports/[key]`

`ReportTable` renders 13 catalog reports (`employee.directory`,
`employee.headcount`, `attendance.recap`, `leave.balances`, `leave.recap`,
`payroll.summary`, `payroll.variance`, `hiring.pipeline`,
`hiring.candidates`, `performance.rating_distribution`,
`performance.competency_gap`, `identity.access_review`, `audit.events`) with
columns supplied by the catalog. Today `ReportColumn` only has `key`, `label`,
`sensitive`, `permission`; report queries accept fixed `filters` and
offset/limit pagination, and results already carry `maskedFields`.

**Required contract extension:** add `type` (and optional filter/sort metadata)
to `ReportColumn`, define an allowlisted column → SQL/Prisma sort/filter
mapping per report, reject sort/filter on sensitive columns unless the actor
has the column `permission` and it is not masked, and keep offset pagination
while resetting offset on filter/sort changes.

## 4. Shared behavior and architecture

1. **Typed column contract** in a shared component:
   `DataTableColumn<T>` with `key`, `header`, `type`, `sortKey?`,
   `filter?` (`text | enum | reference | date | number | boolean`),
   `options?`, `masked?`, `render`.
2. **Server query contract**: whitelist `sort=<column>:<asc|desc>` and
   typed filter params; reject unknown sort keys; always add `id` tie-breaker;
   preserve cursor/offset history; parse filters with the same whitelist style
   as `parsePeopleSearchParams` / `parseAuditSearchParams`.
3. **URL state** on every list route: sort, per-column filters, page/cursor,
   plus existing tab/cycle/company params. Changing filters/sort clears cursor
   history. Browser Back/refresh restores state.
4. **Desktop UI**: filter row directly under `TableHeader` with controls by
   type; active-filter chips and Clear all; header sort button cycles
   asc → desc → default with arrow and `aria-sort`; filter row can be collapsed
   with a count badge when a table has many columns.
5. **Mobile UI**: same columns and sort, but filters open in a bottom sheet
   (existing Sheet primitive) instead of an inline row that breaks 375px
   layout.
6. **Client vs server**: server-side by default. Small unpaginated lists
   (roles, companies, leave types, templates, master values) may fetch all
   and filter/sort client-side through the same column definitions, but must
   keep URL state and permission filtering. Never load a full large table into
   the browser to simulate filtering.
7. **Row behavior**: preserve `ClickableTableRow`; interactive filter/sort
   controls stop propagation so row links do not trigger.
8. **Masking and permissions**: server computes the visible/filterable columns
   from actor permissions and scope; masked row fields cannot be sorted or
   filtered. Reference/enum option lists are scoped to the actor. Reports
   keep `sensitive`/`permission` rules and mask consistency.
9. **Performance**: debounce text inputs (300ms), index filter/sort columns
   where needed, avoid unindexed `contains` on huge audit details, and cap
   free-text length.
10. **Accessibility**: header buttons are real `<button>` elements with
    `aria-sort`, filter labels are associated, `aria-live` status for result
    counts, keyboard reachable, visible focus, 375px overflow handled by
    horizontal scroll or mobile filter sheet.

## 5. Suggested rollout

| Batch  | Scope                                                                                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0** | Shared `DataTable`/column types, URL query parser/serializer, sortable header/filter row/mobile sheet, tests.                                                              |
| **P1** | Admin (`users`, `roles`, `companies`, `access`, `audit`) + People directory + Leave types.                                                                                 |
| **P2** | Attendance (`sites`, `shifts`, `schedules`, `corrections`, `days`, `exceptions`) + Hiring (`vacancies`, `candidates`, `interviews`, `offers`, templates).                  |
| **P3** | Payroll (`periods`, `runs`, `components`, `compensations`, `adjustments`, `payslips` desktop) with salary masking; dynamic `ReportTable` column metadata + report queries. |
| **P4** | Detail/subtables (profile tabs, run detail blocks, performance tables when module re-enabled), mobile QA and docs/manual screenshot updates.                               |

## 6. Open questions

1. Should the existing global search box stay alongside per-column filters on
   tables that already have it (People/Users/Audit), or become one of the
   column filters? **Proposed:** keep global quick search, add typed column
   filters for precision.
2. Single-column sort first, or multi-column sort? **Proposed:** single sort
   initially with deterministic tie-breaker; revisit multi-sort later.
3. For enum/reference filters, should options include counts? **Proposed:**
   yes where the scoped query can provide distinct counts; otherwise plain
   options.
4. Which detail tables need controls? **Proposed:** apply typed controls to
   lists that can grow (documents, timeline, onboarding, run adjustments/
   review), keep fixed config/print/dashboard tables simple.
5. Should saved views (`SavedViewDialog`) persist the new filter/sort URL
   state? **Proposed:** later after P3 once URL format is stable.
