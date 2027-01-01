# 54 — Table result-count visibility and row numbering

- Date: 2027-01-02
- Status: deployed to trial (`c416de2`); production not deployed yet
- Builds on: [`53-table-page-size-selector.md`](53-table-page-size-selector.md)

## 1. Context-aware result count

- `DataTable` no longer shows the `150 results` count on an unfiltered table.
- `TableToolbar` shows the count only when a quick search or column filter is
  active.
- `DataTable` / `ReportTable` accept `resultContextActive` for page-level
  filters outside the table toolbar. `/reports/[key]` passes its existing
  `hasActiveFilters` flag so applying report filters or a saved view reveals
  the result count.

## 2. Automatic row numbering

- Every `DataTable` renders a leading `No.` column using the new
  `table.rowNumber` translation key (`No.` in both locales).
- Standard rows show `rowNumberStart + index`; the default start is `1`.
- Paginated pages pass their display offset so numbering continues across
  pages:
  - cursor pages (`/people`, `/admin/users`, `/admin/audit`, `/exports`,
    `/hiring/vacancies`, `/hiring/candidates`) use
    `(currentPage - 1) * pageSize + 1`;
  - `/reports/[key]` uses `pageOffset + 1`.
- Custom `renderRow` renderers receive `(row, rowNumber)`. Audit events and the
  performance team roster now render their numbering cell and widen expanded
  rows accordingly.
- Empty states span the numbering column too; desktop filter rows include a
  matching leading blank cell.

## 3. Verification

- `make lint` passes (ESLint, i18n `4032` keys, Prettier, TypeScript).
- `npm run build` passes.
- 165 targeted tests pass, including result-count visibility, numbering
  start/continuation, custom row numbering, shared pagination footer and page
  render tests.
- UI hardening i18n ledger tracks the added `table.rowNumber` key.
