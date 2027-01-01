# 0026 — Typed column filters and header sorting for data tables

- Status: accepted
- Date: 2027-01-01

## Context

Operational HRIS screens have many columns with different data types (names,
codes, enums, references, dates, numbers/currency, booleans, computed values,
masked fields). Today each table is hand-built with fixed ordering, a few
global filters, and cursor/offset pagination conventions that differ across
modules. The full inventory and per-table analysis are in
[`docs/hris/47-table-redesign-survey.md`](../hris/47-table-redesign-survey.md).

Operational users need to filter and sort per column without leaving the list
or loading the whole dataset into the browser. Sensitive fields (salary,
masked person fields, report-restricted columns) must not become a side-channel
through filter/sort behavior.

## Decision

1. **Adopt one typed `DataTable` column contract.** Each column declares its
   data type, sort key (or `null`), filter kind (`text`, `enum`, `reference`,
   `date`, `datetime`, `number`, `boolean`, or none), options, and renderer.
   The type determines the control:

   | Type                | Filter                                    | Sort               |
   | ------------------- | ----------------------------------------- | ------------------ |
   | Text / code         | Contains search (debounced 300ms)         | Yes                |
   | Enum / status       | Multi-select facet                        | Yes                |
   | Reference / entity  | Searchable select; multi-select for lists | Yes, by label/code |
   | Date / datetime     | Date or range with presets                | Yes                |
   | Number / currency   | Min–max range                             | Yes                |
   | Boolean             | Any / Yes / No                            | Yes                |
   | Computed            | Opt-in when query supports it             | Opt-in             |
   | Long text           | Contains search only                      | No by default      |
   | Masked / restricted | Hidden when masked for actor              | No                 |
   | Actions / selection | None                                      | None               |

2. **Apply filters and sorting server-side by default.** List query functions
   accept a whitelisted sort (`<column>:<asc|desc>`) and typed filter params,
   validate them (same pattern as existing `parse*SearchParams` helpers), keep
   tenant/scope/permission filtering first, and add a deterministic `id`
   tie-breaker to every sort. Unknown sort keys are rejected or ignored.
   Small unpaginated lists may filter/sort client-side through the same column
   definitions while keeping URL state and permission filtering.

3. **Use URL state for table controls.** Filters, sort and page/cursor live in
   the route query string. Changing a filter or sort resets pagination/cursor
   history to page 1. Existing route-specific params (tab, cycle, company)
   stay intact.

4. **Interaction:** desktop shows an optional typed filter row under the table
   header with active-filter chips and Clear all; header sort buttons cycle
   asc → desc → default with `aria-sort` and arrows. Mobile uses a bottom-sheet
   filter panel built from the same column definitions instead of squeezing
   inputs into narrow columns. Clickable rows keep working; filter/sort
   controls do not trigger row navigation. Tables add `aria-sort`, labelled
   controls and a result-count `aria-live` region.

5. **Security and masking are part of the contract.** Server-derived visible
   columns define what can be filtered/sorted. Any column whose values are
   masked for the actor (People `maskedFields`, Users employee code, Offers
   salary, payroll gross/net/amount/compensation fields) is excluded from
   filter and sort controls and rejected server-side. Report columns extend
   `ReportColumn` with a type and keep `sensitive`/`permission` rules; filter/
   sort is allowed only when the actor can read that column and it is not
   masked.

6. **Dynamic reports use the same contract.** `ReportTable` becomes a
   `DataTable` consumer; each report definition supplies column types and
   allowlisted sort/filter mappings, while keeping existing offset pagination.

7. **Keep fixed tables simple.** Print payslips, tiny configuration tables
   (vacancy pipeline/scorecard), dashboard overview widgets and zero-row
   fixed layouts do not get column filters/sort.

## Consequences

- Every main operational list gets consistent, predictable filtering and
  sorting without new permissions or changes to domain schemas.
- Server queries need sort/filter allowlists, scoped distinct-value support
  where facets are needed, and index review for filtered sort columns.
- Masked and sensitive data paths require explicit column visibility metadata
  before controls can be shown; this prevents leaking values through ordering.
- The rollout is phased (P0 shared contract/primitives, P1 admin + people,
  P2 attendance + hiring, P3 payroll + reports, P4 detail tables/performance),
  avoiding a risky big-bang rewrite of every table.
- New i18n strings for filter labels, empty states, clear actions and sort
  announcements go in both locale files and the UI-hardening ledger.
- Existing list filters remain available while pages migrate; old query
  params are preserved or mapped to the new typed params so bookmarks and API
  consumers do not break.
