# 48 — Data table P0: typed columns, URL query codec and shared controls

- Date: 2027-01-01
- Status: implemented and locally verified (not yet deployed)
- P1 page migration: [`49-data-table-p1-migration.md`](49-data-table-p1-migration.md)
- Implements: [ADR 0026](../adr/0026-typed-column-filters-and-header-sorting.md)
- Survey: [`47-table-redesign-survey.md`](47-table-redesign-survey.md)

## 1. What P0 delivers

| Piece                  | Path                                              | Purpose                                                                                                                 |
| ---------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Column contract        | `src/lib/table/columns.ts`                        | `DataTableColumn<T>`, `DataTableColumnMeta`, type-derived filters and masked-column guards                              |
| URL query codec        | `src/lib/table/query.ts`                          | `parseTableQuery`, typed `f.*` params, `sort`, pagination reset, `applyTableQuery`, typed getters                       |
| Temporal helpers       | `src/lib/table/temporal.ts`                       | Strict date/datetime validation, business-timezone today, date presets                                                  |
| Summaries              | `src/lib/table/summary.ts`                        | Human-readable chip/trigger summaries and active-filter list                                                            |
| `DataTable`            | `src/components/data-table/data-table.tsx`        | Server-rendered table shell, toolbar, header row, filter row, empty state, clickable rows                               |
| Header sorting         | `src/components/data-table/sortable-header.tsx`   | Asc → desc → default cycle, `aria-sort`, Altics arrow icons                                                             |
| Filter controls        | `src/components/data-table/filter-controls.tsx`   | Text (debounced), enum/reference facets, date/datetime, number range, boolean segmented controls                        |
| Filter row             | `src/components/data-table/column-filter-row.tsx` | Desktop filter row under the header, hidden below `lg`                                                                  |
| Toolbar + mobile sheet | `src/components/data-table/table-toolbar.tsx`     | Result count `aria-live`, active chips, clear filters, bottom-sheet filter panel                                        |
| URL updater            | `src/components/data-table/use-table-url.ts`      | Builds the next URL from the live `window.location.search`, resets pagination, `router.replace(..., { scroll: false })` |

## 2. Column contract

```tsx
const columns: DataTableColumn<UserRow>[] = [
  {
    key: "name",
    header: t("columns.name"),
    type: "text",
    sortKey: "name",
    render: (row) => row.name,
  },
  {
    key: "status",
    header: t("columns.status"),
    type: "enum",
    sortKey: "status",
    filter: {
      kind: "enum",
      options: [
        { value: "ACTIVE", label: tStatus("ACTIVE"), count: 12 },
        { value: "PENDING", label: tStatus("PENDING"), count: 3 },
      ],
    },
    render: (row) => tStatus(row.status),
  },
  {
    key: "employeeCode",
    header: t("columns.employeeCode"),
    type: "code",
    sortKey: "employeeCode",
    masked: !canUnmaskEmployeeCode,
    render: (row) => row.employeeCode,
  },
];
```

- `type` drives the default filter: `text`, `code` and `longText` → text;
  `date` → date; `datetime` → datetime; `number` and `currency` → min/max;
  `boolean` → Any/Yes/No. `enum` and `reference` need `filter.options`;
  `computed` results only filter/sort when explicitly opted in.
- `sortKey` is required (`string | null`). Set it to `null` when the server
  query does not support sorting the column.
- `masked: true` removes the filter and sort key in `resolveTableColumns` and
  again in `parseTableQuery`/server queries; the client never receives filter
  options or a sort control for that column.
- `filter: false` disables the derived control without masking the column.
- `masked` and `actions` columns always resolve to no filter and no sort key.

## 3. URL contract

| Control                 | Params                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| Text, bool              | `f.<key>=value` / `f.<key>=true                                                                | false`                     |
| Enum, reference (multi) | repeated `f.<key>=a&f.<key>=b`                                                                 |
| Date, datetime          | `f.<key>.from=YYYY-MM-DD` / `f.<key>.to=YYYY-MM-DD` (datetime also accepts `YYYY-MM-DDTHH:mm`) |
| Number, currency        | `f.<key>.min=…` / `f.<key>.max=…`                                                              |
| Sort                    | `sort=<sortKey>:asc                                                                            | desc`(URL-encoded as`%3A`) |

Rules enforced by `parseTableQuery`:

- Unknown columns, unknown enum values, malformed dates/times, non-finite or
  out-of-bounds numbers, inverted ranges and unknown/masked/unsortable sort
  keys are dropped, not forwarded.
- Text defaults to 120 characters (`filter.maxLength` can lower or raise it up
  to 500).
- `applyTableQuery` rewrites only `f.*` and `sort`; route params such as `tab`,
  `companyId`, `cycleId` or legacy `q` are preserved. With
  `resetPagination: true` it also removes `cursor`, `history` and `page`.
- Client control changes always reset pagination to page 1.

## 4. Interaction and accessibility

- **Desktop (≥ `lg`):** a filter row under the column headers. Each sortable
  header is a button inside a `scope="col"` `<th>` with `aria-sort`
  (`ascending`, `descending` or `none`). Clicking cycles asc → desc → default.
- **Mobile (< `lg`):** the filter row is hidden and a **Filters** button opens a
  bottom sheet with the same column definitions in panel form, including
  search for long option lists and quick date ranges.
- **Active filters:** chips show `Column: summary` in column order; each chip
  removes its column filter. **Clear filters** removes all `f.*` params while
  keeping `sort`.
- **Announcements:** the toolbar always renders the localized result count in
  an `aria-live="polite"` region. Empty results render a centered row using
  the page-provided `emptyState` or the shared `table.empty` message.
- **Text inputs** debounce for 300ms, flush on Enter, and clear via the inline
  X button.
- **Date/datetime** controls provide Today / Last 7 days / Last 30 days / This
  month presets (Asia/Jakarta business date) and block inverted ranges with a
  localized alert. Number controls validate finite values, configured bounds
  and min ≤ max the same way.
- **Numeric columns** (`number`, `currency`) align right with `tabular-nums`.
- **Rows:** `DataTable` uses `ClickableTableRow`; interactive cells, header
  buttons and filter controls keep their own behavior.

## 5. P1 migration recipe

1. Define `columns: DataTableColumn<Row>[]` in the page or a colocated
   `<domain>-table.tsx` module. Keep renderers server-side.
2. In the page, `const tableQuery = parseTableQuery(params, columns)`. Read
   values with `getTableTextFilter` / `getTableListFilter` /
   `getTableDateRangeFilter` / `getTableNumberRangeFilter` /
   `getBooleanFilter` and pass them into the domain query function after its
   existing permission and scope checks.
3. Add a whitelisted `sort` allowlist to the server query (`<key>:asc|desc`,
   always append a deterministic `id` tie-breaker). Do not re-derive sort
   permission from the raw query string.
4. When building pagination hrefs, preserve the table query with
   `applyTableQuery(new URLSearchParams(), tableQuery)` or merge the current
   page params with `applyTableQuery(params, tableQuery)`.
5. Replace the page's hand-built table body with `<DataTable … />`. Keep
   mask-aware columns marked `masked` based on actor permissions.
6. Remove now-duplicate ad-hoc filter forms or map their old params to the new
   typed params so existing bookmarks keep working.

## 6. Tests and gates

- `tests/unit/data-table-contract.test.ts` — column resolution, masked
  columns, URL parsing/validation, sort allowlist, serialization round-trip,
  summaries, date presets.
- `tests/unit/data-table-ui.test.ts` — header sort cycle, debounced text
  filter and external clear sync, enum/reference facets, desktop popover,
  mobile sheet, date and number validation, active chips/clear, masked column
  controls, empty state, clickable rows.
- `tests/unit/ui-hardening-w8d.test.ts` — ledger updated with the 31 `table.*`
  keys; total is now 4024 keys in both locales.
- `npm run check:i18n`, `make lint`, `make test` and `npm run build` must pass
  before promotion.

## 7. Deferred to later batches

- Async reference option loading (P0 options are server-scoped arrays; add an
  async picker when a page's option list is too large to send).
- Report catalog column types and report-specific filter/sort allowlists
  (`ReportColumn` metadata, P3).
- Saved views persisting the typed URL state (after P3).
- Multi-column sort (single sort plus deterministic tie-breaker now).
- Page migrations themselves (P1–P4 in the survey).
