# 49 — Data table P1: Admin, People and leave-type migration

- Date: 2027-01-01
- Status: deployed to trial (`f5e9992`); production not deployed yet
- Builds on: [`48-data-table-p0.md`](48-data-table-p0.md), ADR 0026
- Survey: [`47-table-redesign-survey.md`](47-table-redesign-survey.md)

## 1. Shared additions

- `DataTable` is now a synchronous server component. The empty fallback label
  is a tiny client island (`TableEmptyLabel`) so pages and tests can render the
  table without an async boundary.
- `quickSearch` prop renders a debounced global quick-search input in the
  toolbar for legacy broad-search params (`Users.search`, `People.q`). It keeps
  the param in the URL, resets pagination, and **Clear filters** clears it
  together with all `f.*` filters.
- `renderRow` prop lets a table keep custom body rows (used by Audit to retain
  the expandable full-width detail row).
- `src/lib/table/in-memory.ts` provides `filterAndSortTableRows` for small,
  already-scoped server lists (roles, companies, access scopes, leave types).
  It matches the typed URL contract (text contains, multi-enum/reference,
  boolean, number range, date/datetime range) and sorts with nulls last and a
  stable tie-break. It filters on the server; the client never receives the
  unfiltered list.
- Old filter bars (`user-filters`, `directory-filters`, `audit-filters`) were
  removed; typed filters and header sorting replace them.

## 2. Migrated pages

| Page               | Filters (typed)                                                                                                              | Sort keys                                             | Query mode                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------- |
| `/admin/users`     | email, name, accountType (enum), status (enum), roles (reference, active assignments); quick search `search` (email/name OR) | email, name, accountType, status                      | `listIdentityUsers` extended; 100-row cap retained    |
| `/admin/roles`     | name, code, kind (enum), description (text), permissions (number), users (number)                                            | name, code, kind, permissions, users                  | in-memory over scoped roles                           |
| `/admin/companies` | code, name, timezone, currency, status (enum), employees (number), orgUnits (number)                                         | same data columns                                     | in-memory over tenant companies                       |
| `/admin/access`    | user (reference), scopeType (enum), target (text), effectiveFrom/effectiveTo (date), status (enum)                           | user name, scopeType, target, effective dates, status | in-memory over flattened scopes                       |
| `/admin/audit`     | occurredAt (date range with presets), actor (reference, user lookup), action (text), entity (text over entityType/entityId)  | occurredAt asc/desc (direction-aware cursor keyset)   | `listAuditEvents` extended; invalid-cursor reset kept |
| `/people`          | code, name, orgUnit (reference), position (text title), status (enum); quick search `q` (code/name/email OR)                 | employeeCode, legalName, orgUnit, position, status    | `listEmployees` extended; cursor pagination kept      |
| `/leave/types`     | code, name, unit (enum), accrual (enum), annualQuota/carryForwardCap (number), attachment (boolean), status (enum)           | same data columns                                     | in-memory over scoped leave types                     |

### Masking

- Users `employeeCode` is marked `masked` on the column, so it has no filter or
  sort control and the server parser drops any `f.employeeCode`/sort attempt.
  The value is still displayed with the row-level mask.
- People enables typed filters/sort only when the actor has
  `hris.employee.update` (sees unmasked directory fields). Other actors get
  masked columns with no filter/sort controls; only the existing quick search
  `q` remains. The server parser rejects typed params for masked columns.

## 3. Legacy URL compatibility

Old query params redirect once to canonical typed URLs (unrelated params and
pagination state are preserved):

- Users: `status` → `f.status`, `accountType` → `f.accountType`; `search` stays
  as quick search.
- People: `orgUnitId` → `f.orgUnit`, `status` → `f.status`; `q` stays as quick
  search.
- Audit: `actorUserId` → `f.actor`, `action` → `f.action`,
  `entityType`/`entityId` → `f.entity`, `from`/`to` →
  `f.occurredAt.from`/`f.occurredAt.to` (date portion).
- Leave types: `status=active` → `f.status=ACTIVE`, `status=archived` →
  `f.status=ARCHIVED`, `status=all` → no filter.

Behaviour notes:

- Leave types now shows all rows by default with the Status filter available;
  previously the page defaulted to active-only. `status=active` bookmarks still
  restrict to active.
- Audit action/entity text filters use case-insensitive contains; legacy exact
  params redirect to those text filters.
- Audit's actor reference also accepts raw `f.actor` IDs from a bookmark even
  if the actor list is truncated or the user list is not readable.

## 4. Verification

- `make lint` passes (ESLint, i18n parity, Prettier, TypeScript).
- `npm run build` passes.
- New unit tests:
  - `tests/unit/data-table-in-memory.test.ts` — filtering/sorting helper.
  - `tests/unit/data-table-ui.test.ts` — quick search debounce/clear and
    `renderRow` added to the P0 UI suite.
  - `tests/unit/identity-admin-schemas.test.ts` — typed user filter/sort
    normalization.
  - `tests/unit/people-employee.test.ts` — new employee filters and
    `orgUnit`/`position` sorts exercised against the test database.
- Existing verification rerun: `audit-page-state`, `ui-hardening-w8d`,
  `people-ui-helpers`, `leave-types-db`, `company-service-db`.
- Browser smoke on the local dev server (Indonesian locale, platform admin):
  - loaded all seven pages without console/page errors;
  - Users: name filter, clear filters, email sort, mobile filter sheet;
  - Roles: code sort, name filter;
  - Companies: status facet;
  - Audit: occurredAt sort, detail row expand;
  - People: name filter, position sort;
  - Leave types: status facet and legacy `status=archived` redirect;
  - Access: filtered/sorted URL rendered 652 matching rows, active chip shown;
  - legacy Users/People/Audit URLs canonicalized as documented.
- Trial release `f5e9992` verified with `/api/health`, `/login` and a static
  chunk returning HTTP 200.

## 5. Deferred

- Users pagination (currently 100-row cap) — add cursor/offset handling when
  user counts justify it.
- Access page renders one client form dialog per scope row; with large tenants
  this is heavy to hydrate. Consider a single shared edit dialog triggered with
  the selected scope when the page is next revisited.
- Dynamic report catalog metadata and report-specific sort/filter mappings
  (P3).
- Attendance, hiring, payroll, performance, detail tables (P2–P4).
- Saved views persisting typed filter/sort URL state.
