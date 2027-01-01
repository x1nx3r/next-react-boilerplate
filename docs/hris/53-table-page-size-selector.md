# 53 — Table page-size selector

- Date: 2027-01-01
- Status: centralized pagination refactor ready for trial; prior release `bcf17f6` on trial, production not deployed yet
- Builds on: [`50-data-table-p2-migration.md`](50-data-table-p2-migration.md),
  [`51-data-table-p3-p4-migration.md`](51-data-table-p3-p4-migration.md)

## 1. URL and query contract

- Table pages accept `pageSize` in the URL. `parseTablePageSize` accepts whole
  numbers from `1` to `200` and falls back to the page default for invalid,
  multiple or out-of-range values.
- Changing the page size deletes `cursor`, `history` and `page`, so cursor and
  offset tables restart on page 1 with the new size. Filters, sort, quick
  search, report view and other route-specific params stay in the URL.
- Next/previous links preserve the active `pageSize`. Filter/sort changes keep
  `pageSize` and only reset pagination.
- All paginated list queries now share the same `200` row maximum:
  - employees, identity users, hiring vacancies/candidates/applications,
    compensation rows, export jobs and notifications accept `limit` up to
    `200`;
  - audit events and report queries already allowed `200`, and report pages
    forward `pageSize` to `runReport` as offset pagination (`limit` + `offset`);
  - hiring list API routes clamp `limit` at `200` to match the query layer.
- Defaults remain per screen:
  - `20` for `/people`, `/admin/users`, `/hiring/vacancies` and
    `/hiring/candidates`;
  - `50` for `/admin/audit`, `/exports`, `/notifications`,
    `/payroll/compensations` and `/reports/[key]`.

## 2. Shared control and centralized pagination

`src/lib/table/pagination.ts` owns the shared pagination helpers:

- page-size constants (defaults `20` / `50`, maximum `200`);
- `parseTablePageSize` / `clampTablePageSize`;
- cursor-history parsing, encoding, push and pop helpers;
- `buildTableHref` for cursor/offset URLs without losing filters, sorts or
  route-specific params;
- `buildCursorPagination` for previous/current/next links, including the
  exports direct-cursor mode and standard history stack mode.

`src/components/data-table/page-size-selector.tsx` renders the page-size
control used by the shared footer:

- `10`, `50` and `100` preset links.
- `−` / `+` steppers stepping by `10`, clamped to `1–200`.
- A custom numeric text input applied with the existing **Apply** button or
  Enter; invalid values mark the input `aria-invalid` and keep Apply disabled.
- The active preset carries `aria-current="true"`. Controls use existing
  semantic tokens and Altics icons.

`src/components/data-table/table-pagination.tsx` is the single footer used by
all nine paginated pages. It combines the summary text, page-size selector and
previous/page/next controls, exposes `data-testid="table-pagination"` as a
stable integration hook, and preserves the existing localized labels and
`aria-current` semantics.

`src/components/reporting/helpers.ts` keeps `reportPageHref` for report filter
URLs but delegates URL assembly to `buildTableHref`. Cursor-history helpers are
owned by `src/lib/table/pagination.ts` and re-exported from
`src/lib/identity/schemas.ts` and `src/components/notifications/helpers.ts` for
existing callers.

Five new i18n keys were added to both locales under `table.pageSize`
(`label`, `presets`, `custom`, `decrease`, `increase`). The UI hardening ledger
now tracks `4031` keys.

## 3. Wiring

| Page                     | Query option                   | Base params preserved               |
| ------------------------ | ------------------------------ | ----------------------------------- |
| `/people`                | `listEmployees({ limit })`     | typed filters, `q`                  |
| `/admin/users`           | `listIdentityUsers({ limit })` | typed filters, `search`             |
| `/admin/audit`           | `listAuditEvents({ limit })`   | typed filters, `sort`               |
| `/exports`               | `listExports({ limit })`       | typed filters, `sort`               |
| `/hiring/vacancies`      | `listVacancies({ limit })`     | typed filters, `q`                  |
| `/hiring/candidates`     | `listCandidates({ limit })`    | typed filters, `sort`               |
| `/payroll/compensations` | `listCompensations({ limit })` | typed filters, `sort`               |
| `/notifications`         | `listNotifications({ limit })` | `unreadOnly`                        |
| `/reports/[key]`         | `runReport` offset pagination  | view, legacy filters, `f.*`, `sort` |

The report filter parser ignores `pageSize`, and the API report endpoint keeps
accepting `page` + `pageSize` with the existing `200` maximum.

## 4. Verification

- `make lint` passes (ESLint, i18n parity `4031`, Prettier, TypeScript).
- Targeted Vitest suite: 134 tests across pagination helpers, shared footer,
  report pages/helpers, hiring pages, audit, payroll, notifications, people,
  users, identity schemas, data-table UI and hardening.
- Pagination coverage no longer scans page source for `Pagination*` component
  names. `TablePagination` is tested through rendered roles/links, and all nine
  paginated pages render `[data-testid="table-pagination"]` in page tests.
