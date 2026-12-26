# W8.B2 Reporting privacy parity hardening — evidence

- **Slice:** W8.B2 Reporting privacy parity hardening
- **Branch:** `w8-b2-reporting-privacy-parity`
- **Base:** `main` `94a5a9bf54775d477517208a633476fb77f73e44` (rebased from
  `5477b504e9b237b132e38d767087615d2221f4bc`; W8.A/W8.C/W8.D/W8.E merged)
- **Scope:** report query vs legacy people CSV/export parity, shared saved-view
  listing scope, legacy people export download/processing gates for
  REPORTING-origin artifacts, and masking-notice accuracy. Reuses existing
  masking/authorization helpers with minimal diffs in
  `src/lib/identity/mask.ts`, `src/lib/people/report-queries.ts`,
  `src/lib/people/export.ts`, `src/lib/reporting/export.ts`,
  `src/lib/reporting/saved-views.ts`, additive W8.B2 probes appended to
  `tests/unit/reporting-db.test.ts`, and this document.
- **Schema / migrations:** unchanged. Generic platform redaction/audit/logging,
  tooling configs, `prisma/migrations`, `tests/e2e`, `docs/hris/32` and the main
  `tests/unit/w8c-data-integrity-db.test.ts` content are untouched.
- **Current-state counts:** i18n parity `3008` keys across `en`/`id`; unit suite
  `126` files / `1116` tests; dev database `87` tables.

## Findings and fixes

### 1. Report query vs legacy people CSV/export parity

- **Finding:** `employeeDirectoryReport` masked direct person fields but still
  projected raw administrative/org fields (`orgUnitId`, `orgUnitCode`,
  `orgUnitName`, `positionTitle`, `employmentTypeId`, `employmentTypeCode`,
  `startDate`) even when the `ADMINISTRATIVE` group was masked, while the legacy
  people export blanked those cells. It also derived HR from
  `hris.employee.create`/`purge`/`bulk.import` (legacy and other people queries
  use `hris.employee.update`), treated any `DIRECT_REPORTS`/`DEPARTMENT` scope
  as manager for every row (legacy uses per-row direct-report membership), and
  formatted salary differently (`toFixed(2)` vs Decimal `toString()`).
- **Finding:** both report and legacy export `q` search always included
  `person.personalEmail` (and name/code fields) regardless of field-group
  masking, so a restricted actor could match rows by hidden contact or
  administrative values. A later probe showed the first hardening still used an
  actor-global manager flag for search while masking used per-row direct-report
  membership, so a manager with some direct report elsewhere could search a
  non-direct colleague's hidden `legalName`/`employeeCode` and receive a masked
  row.
- **Finding (round 1):** when no status filter was supplied the report defaulted
  to excluding `TERMINATED`/`ARCHIVED` while legacy people export returned them,
  so empty-filter output differed between the two paths. QA round 2 confirmed
  legacy `PEOPLE_EXPORT` filtering must stay unchanged; the report now matches
  the legacy default instead.
- **Finding (round 2):** the first fix widened manager visibility to
  `DEPARTMENT` scope subtrees for every row, exposing identity/admin/org fields
  that the people list and legacy export mask (they use per-row direct-report
  membership only).
- **Fix:** added `personSearchPolicy()` in `src/lib/identity/mask.ts` and shared
  search helpers in `src/lib/people/report-queries.ts`
  (`resolvePersonDirectorySearchScope`, `isPersonManagerForRow`,
  `personDirectorySearchWhere`), used by both the report query and legacy
  export. The per-row manager rule is active direct-report assignment only
  (matching `employee-queries.ts` and legacy export masking); department scope
  does not grant field visibility or search. HR sees all rows; self rows see
  their own record; contact is searchable only for HR or the self row. Hidden
  fields are matched only when that row is visible under the same rule used by
  masking, and queries targeting hidden fields return zero rows in both paths.
- **Fix:** legacy `employeeExportWhere` is unchanged with respect to default
  status filtering (no status filter includes `TERMINATED`/`ARCHIVED`);
  `employeeDirectoryReport` drops its default status exclusion so both paths
  return the same default rows, and both honor explicit status filters
  identically.
- **Fix:** directory report masking now resolves `isHr` as
  `hris.employee.update`, uses the same per-row direct-report manager rule,
  mirrors legacy administrative blanking for all org/employment summary fields,
  reports those masked keys in `maskedFields` (so the UI masking notice lists
  only real report columns), and uses the same salary string representation as
  the legacy exporter. Authorized HR actors receive identical field values from
  the report rows and the legacy CSV.

### 2. Shared saved-view listing filtered by report catalog access

- **Finding:** `GET /api/v1/report-views` (`listSavedViews`) returned every
  `SHARED` view in the tenant even when the viewer could not run/view the
  view's report definition, leaking view metadata and filters across report
  permission boundaries.
- **Fix:** `src/lib/reporting/saved-views.ts` now filters `SHARED` rows through
  the report catalog definition and `canViewReport(actor, definition)`; unknown
  report keys are hidden. Owner rows are always preserved, private rows of other
  users remain hidden, and tenant-level shared-view managers
  (`hris.report.catalog.manage`, e.g. Tenant Admin) retain visibility over
  shared views. `reportKey` listing still enforces `requireReportAccess`.

### 3. Legacy people export path and REPORTING-origin artifacts

- **Finding:** `downloadExportJob` in `src/lib/people/export.ts` required only
  `hris.bulk.export` and ownership, so a `REPORTING`-origin job could be
  downloaded through the legacy people export route without
  `hris.report.export`, the report's view permission, or `hris.export` for
  sensitive reports. The legacy people export processor also selected queued
  `employee.directory` jobs by report key only and could process a
  `REPORTING`-origin job as legacy CSV.
- **Fix:** exported `requireExportPermissions` from
  `src/lib/reporting/export.ts` and call it from the legacy people download
  path whenever `job.origin !== "PEOPLE_EXPORT"` (covers `REPORTING` and any
  future/unknown origin). Legacy `PEOPLE_EXPORT` downloads remain governed by
  `hris.bulk.export` + ownership + company scope. The legacy processor now
  skips non-legacy jobs (preserving the pre-origin
  `contractExpiringBefore` legacy fallback) so reporting jobs stay on the
  reporting processor and revoked reporting jobs cannot be completed as legacy
  CSVs.
- **Verification:** existing sensitive-report export gating (`hris.report.export`
  for any export, `hris.export` for sensitive reports) remains in
  `requireExportPermissions`, and the new probes assert a missing `hris.export`
  denies the legacy REPORTING-origin download while an authorized actor
  succeeds and a `PEOPLE_EXPORT` job still succeeds with only
  `hris.bulk.export`.

## Probes

`tests/unit/w8c-data-integrity-db.test.ts` is byte-identical to main
`94a5a9bf`; the W8.B2 probes are additive tests appended to
`tests/unit/reporting-db.test.ts` (8 DB tests, rollback-scoped, no committed
outbox/claimable rows) so the existing test-file schedule and main assertions
stay intact.

1. Restricted company actor (no `hris.employee.update`): report directory rows
   return `null` for contact/identity/admin/org fields, no hidden values appear
   in JSON, `maskedFields` covers every masked catalog column for the noticing
   UI, legacy CSV cells are blank for the same fields, and `q` probes by hidden
   email/phone return zero rows in both the report query and legacy export.
2. Direct-report manager: identity/admin fields and search remain available for
   the direct report, hidden contact fields are null/blank in report and legacy
   CSV, hidden-contact `q` probes return zero rows in both paths, and visible
   identity search still matches.
3. Authorized HR actor with statutory/salary tokens: report row values match
   legacy CSV values for all contact/admin/org/statutory/bank/salary columns,
   `maskedFields` is empty, and email search matches in both paths.
4. Saved views: a viewer with only `hris.report.view` sees their own view and
   the shared `employee.headcount` view but not shared/private
   `employee.directory` views; a tenant admin with
   `hris.report.catalog.manage` still sees shared directory views; the owner
   still sees their own shared/private views after losing report permissions.
5. Legacy download/process: a `REPORTING`-origin `employee.directory` artifact
   denies the owner without `hris.export`, allows an owner with
   `hris.report.export` + report permission + `hris.export`, a
   `PEOPLE_EXPORT` owner with only `hris.bulk.export` still downloads, and the
   legacy processor leaves a queued `REPORTING`-origin job `QUEUED`.
6. Status parity: active + terminated + archived employees return the same
   default rows (legacy baseline includes all three) in report and legacy CSV,
   and explicit `TERMINATED`, `ARCHIVED` and `ACTIVE` filters return identical
   rows in both paths.
7. Mixed manager: a company-scoped manager with one direct report and one
   non-direct colleague sees identity/admin fields for the direct report and
   self row only, gets null/blank hidden fields for the colleague, and
   searching the colleague's hidden `legalName`, `employeeCode` or
   `personalEmail` returns zero rows in both paths; searching the direct
   report's visible name still matches. A restricted actor searching
   `q="Hidden Colleague"` gets zero rows in both paths, while an authorized HR
   actor gets the row with values in both.
8. Department scope: a department-scoped actor with no direct reports gets
   masked identity/admin/org/contact fields for non-self colleagues, identical
   blank cells in legacy CSV, and zero matches for hidden-field searches in
   both paths (self row remains visible).

## Verification

Exact gate (run verbatim from the repository root on the rebased branch):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- Gate: `EXIT=0`, `109s` (< 300s); `make lint` clean (ESLint, `i18n OK: 3008
keys across en, id.`, Prettier, TypeScript), `make test` `126` files /
  `1116` tests passed, `npm run build` succeeded.
- Separate second and third `make test` runs: `EXIT=0`, `126` files / `1116`
  tests passed each time; dev database row counts across all `87` tables
  identical before and after each run (sha256
  `35644b4e1fd4a18c1856f2ce18a4975efbd55c77e5bf4499e8866bc987c7fadd`).
- Separate `make test-e2e`: `EXIT=0`, `10 passed (27.6s)`.
- Working tree clean after commit; final head SHA reported in the delivery
  response.
