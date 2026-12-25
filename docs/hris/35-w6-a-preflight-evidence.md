# W6.A reporting backend — QA pre-flight evidence (catalog, queries, exports)

This document records how Slice W6.A (Combined W6.1+W6.2, branch
`w6-a-reporting-catalog-exports`, rebased onto `origin/main` `438bd6ad` with
W7.1 and W4.C included) satisfies the ten pre-flight checklist items
in `docs/hris/32-qa-preflight-checklist.md`. Evidence is executable Vitest
coverage (unit + throwaway-tenant `withRollback` DB tests) plus route-level
tests for the mutating/idempotent surface. `docs/hris/32` and `tests/e2e` are
untouched.

## Scope delivered

- `src/lib/reporting/catalog.ts`, `types.ts`, `filters.ts`, `queries.ts`
  - Code-defined catalog for all 13 v1 report keys (`employee.directory`,
    `employee.headcount`, `attendance.recap`, `leave.balances`, `leave.recap`,
    `payroll.summary`, `payroll.variance`, `hiring.pipeline`,
    `hiring.candidates`, `performance.rating_distribution`,
    `performance.competency_gap`, `identity.access_review`, `audit.events`),
    permission/masking column metadata and CSV/HTML formats.
  - `runReport`: permission check, filter whitelist/type/date-range validation,
    per-column masking (sensitive columns are omitted and listed in
    `maskedFields`), row projection (masked values never reach rows), `asOf`.
- Owning-module report queries (reporting never queries another module's
  Prisma model directly):
  - `src/lib/people/report-queries.ts`
  - `src/lib/attendance/report-queries.ts`
  - `src/lib/payroll/report-queries.ts`
  - `src/lib/hiring/report-queries.ts`
  - `src/lib/performance/report-queries.ts`
  - `src/lib/identity/report-queries.ts`
  - `src/lib/audit/report-queries.ts` (company/tenant scope delegated to the
    audit query, which applies actor `companyIds` for COMPANY/narrow scopes)
- Export pipeline (`src/lib/reporting/export.ts`, `render.ts`, `download.ts`,
  `mutation.ts`):
  - `requestExport`: validates report permission + `hris.report.export`
    (+ `hris.export` for sensitive reports) and filter scope, creates
    `ReportExportJob(QUEUED)`, audits `EXPORT_REQUESTED` with redacted filter
    summary, requires an idempotency key.
  - `runExportProcessJob` / `export.process`: re-resolves the requester actor
    from current DB roles/scopes, re-validates permission/scope, renders RFC
    4180 CSV (UTF-8 BOM, header, metadata comment row) or print-friendly HTML
    (company header, title, period, generated timestamp, `CONFIDENTIAL` banner
    for sensitive reports), stores artifacts, sets `rowCount`,
    `artifactExpiresAt = now + DOCUMENTS.export_retention_hours`, audits
    `EXPORT_COMPLETED`; failures retry once, then store `FAILED` error code and
    audit `EXPORT_FAILED`. `ReportExportJob.origin` distinguishes legacy
    `employee.directory` jobs created by `src/lib/people/export.ts`
    (`PEOPLE_EXPORT`) from reporting jobs (`REPORTING`); legacy jobs (or direct
    legacy rows carrying `contractExpiringBefore`) are delegated to the people
    export processor with the same transaction/storage, so the shared
    `export.process` built-in supports both pipelines and never rewrites a
    reporting HTML job as CSV.
  - `runExportExpireJob` / `export.expire`: deletes artifacts and clears
    `artifactStorageKey`, audits `EXPORT_EXPIRED`.
  - Signed export download tokens use the same HMAC secret/mechanism as
    document tokens (`BETTER_AUTH_SECRET`, 5-minute expiry, `/api/v1/files/`
    URL); `GET /api/v1/exports/{id}/download` issues the signed token and
    requires the requester or an `hris.audit.read` admin. Expired artifact ->
    `EXPORT_EXPIRED` (410). Each artifact delivery through the signed file or
    direct download path audits its own `EXPORT_DOWNLOADED` row (token issuance
    itself is not counted as a download).
  - `GET /api/v1/exports` lists the caller's own jobs; `hris.audit.read`
    admins see jobs for users in their company/tenant scope.
- Saved views (`src/lib/reporting/saved-views.ts`):
  - list/create/update/delete `SavedReportView`; private by default, `SHARED`
    requires `hris.report.catalog.manage`, duplicate `(user, report, name)` ->
    `REPORT_VIEW_CONFLICT` (409), viewer scope is applied when the saved filters
    are evaluated through `runReport`.
- Routes:
  - `GET /api/v1/reports`, `GET /api/v1/reports/{key}`,
    `POST /api/v1/reports/{key}/export`
  - `GET/POST /api/v1/exports`, `GET /api/v1/exports/{id}`,
    `GET /api/v1/exports/{id}/download`,
    `POST /api/v1/exports/{id}/download-token`
  - `GET/POST /api/v1/reports/{key}/views`,
    `PATCH/DELETE /api/v1/reports/{key}/views/{viewId}`
  - flat aliases `GET/POST /api/v1/report-views`,
    `PATCH/DELETE /api/v1/report-views/{viewId}`
  - `/api/v1/files/{token}` now also serves signed export tokens; `src/proxy.ts`
    exempts the single-segment signed file token path from the login redirect so
    cookie-less signed download links reach the verifying route.
  - Schema/migrations: `ExportFormat` gains `HTML`
    (`prisma/migrations/20261225000000_reporting_html_format`) and
    `ReportExportJob.origin` records the producing pipeline
    (`prisma/migrations/20261225000001_report_export_origin`).
- Platform: reporting error codes/statuses added to `src/lib/platform/errors.ts`;
  built-in `export.process` and `export.expire` jobs registered to the reporting
  pipeline; `en`/`id` error and report label translations kept at parity.

## Checklist evidence

1. **Reachability & bypass paths**
   - `tests/unit/reporting-routes.test.ts` exercises the catalog route, report
     route (unknown key), export POST route, report export alias route, nested
     and flat saved-view POST/PATCH/DELETE routes, and file/export token route
     integration is covered by `reporting-db.test.ts` token verification and
     `downloadExportArtifactByToken`.
   - `tests/unit/reporting-db.test.ts` exercises direct commands
     (`requestExport`, `runExportProcessJob`, `downloadExportJob`,
     `createExportDownloadToken`, `runExportExpireJob`, saved-view commands) and
     proves the same permission/scope gates apply as routes; `runDueJobs`
     built-ins call the same exported job functions.
   - Legacy people export reachability: `reporting-db.test.ts` creates
     `employee.directory` jobs via `requestEmployeeExport` (including one with
     `contractExpiringBefore` and `hris.bulk.export`, and one where the actor
     also holds reporting permissions), runs the reporting `export.process`
     entrypoint, and asserts legacy CSV output/audit shape and a non-null `.csv`
     artifact key.
   - Company-scoped export job access: `reporting-db.test.ts` asserts a
     company-A `hris.audit.read` admin gets `FORBIDDEN_SCOPE` for metadata,
     token issuance and download of a company-B requester's job, while a
     TENANT-scoped admin can read it; `listExports` uses the same requester
     scope filter.
   - Direct commands and routes share `runReport` / `normalizeReportFilters`
     and `runReportingMutation`, so neither path bypasses filters, masking,
     scope or idempotency.
2. **Actor matrix**
   - `reporting-db.test.ts` probes full company-scoped HRD, a limited
     company-scoped actor (no `hris.statutory.view` / `hris.salary.view`), a
     `DIRECT_REPORTS` manager, cross-tenant explicit filter
     (`TENANT_SCOPE_VIOLATION` 403), out-of-scope manager employee filter
     (`FORBIDDEN_SCOPE` 403), and company-scoped `audit.events` reads (a
     COMPANY actor sees only its company's audit rows while a TENANT actor sees
     both). It also probes missing permissions for reports (403), report export
     missing `report.export` / `hris.export` (403) and role revocation (job
     `FAILED` `FORBIDDEN_SCOPE`). Unbound tenant-wide users (no company
     binding) are hidden from COMPANY-scoped export lists/job metadata/token
     download and from `identity.access_review`, while TENANT-scoped admins
     still see them; `listUserIdsInActorScope` and the access-review query fail
     closed for zero bindings.
   - Shared views are checked from another viewer's perspective; private views
     of other users are hidden and updates/deletes of another user's view return
     `FORBIDDEN_SCOPE`.
3. **Input & error contract**
   - `reporting-catalog.test.ts` covers unknown filters (`FILTER_NOT_ALLOWED`
     422 with field details), prototype keys (`VALIDATION_FAILED`),
     oversized ranges (`RANGE_TOO_LARGE` 422), bad dates/years
     (`VALIDATION_FAILED`), unsupported formats
     (`EXPORT_FORMAT_UNSUPPORTED` 422).
   - `reporting-routes.test.ts` covers missing idempotency keys, malformed JSON
     and top-level prototype payloads (`VALIDATION_FAILED` 422) and the nested
     `{ error: { code, message, requestId, fields } }` envelope; unknown report
     returns `REPORT_NOT_FOUND` 404.
   - Query helpers reject invalid enums (`invalid_status`), blank identifiers,
     cross-tenant resource ids (`TENANT_SCOPE_VIOLATION`) and out-of-scope ids
     (`FORBIDDEN_SCOPE`) before Prisma query execution.
4. **Idempotency**
   - All mutating routes require `Idempotency-Key` header or body
     `client_request_id`, including PATCH and DELETE: `POST /api/v1/exports`,
     `POST /api/v1/reports/{key}/export`, `POST /api/v1/exports/{id}/download-token`,
     saved-view POST/PATCH/DELETE (nested and flat). Missing key -> 422
     `VALIDATION_FAILED` with `idempotencyKey`/`client_request_id` fields.
   - Commands use `runReportingMutation` / `withIdempotency` with route scope
     keys (`POST /api/v1/exports`, `POST /api/v1/reports/{key}/views`,
     `DELETE /api/v1/report-views/{viewId}`, etc.) and request hashes covering
     actor + payload (+ request body); route tests capture scope keys/keys and
     DB tests plus platform idempotency tests cover replay/conflict, including
     concurrent same-key behaviour via the platform advisory lock. Saved-view
     create/update uses an additional per-name advisory lock + unique check to
     map duplicate names to `REPORT_VIEW_CONFLICT` 409, never raw P2002.
5. **Masking & output scope**
   - `reporting-db.test.ts` asserts `employee.directory` as a limited actor
     omits `nik`, `npwp`, `bpjsKesehatanNo`, `bpjsTkNo`, bank fields and
     `baseSalary` (and they appear in `maskedFields`), no NIK/bank/salary value
     appears in rows/CSV/HTML/audit snapshots, and payroll summary omits
     `gross`/`deductions`/`net` and their values without `hris.salary.view`.
   - Manager directory rows contain only the direct report; manager export
     never includes salary fields. Audit snapshot rows in the `audit.events`
     report replace salary/statutory/bank/identity/assessment/offer values with
     `[REDACTED]`.
   - `asOf` is non-empty ISO on every report result (all 13 keys looped).
6. **Concurrency & uniqueness**
   - Export request/exports use platform `withIdempotency` (advisory lock and
     unique `(tenant, scope, key)`), so concurrent same-key requests serialize
     to one job/audit; changed payload returns `IDEMPOTENCY_CONFLICT` 409.
   - Saved views serialize duplicate name creation with a transaction advisory
     lock and pre-check, then unique constraint; duplicate -> 409
     `REPORT_VIEW_CONFLICT`. Export jobs are the platform job runner's batch
     with per-job status transitions; expiry job only touches rows matching
     expired artifacts.
7. **Time & state boundaries**
   - Report date ranges are validated (bad dates 422, reversed range 422,
     span > 366 days `RANGE_TOO_LARGE` 422); calendar dates use UTC date
     strings and every payload carries `asOf`.
   - Export artifact expiry uses `DOCUMENTS.export_retention_hours` config
     (default 24h) from the job run time and is checked at token issue and
     download; expired -> `EXPORT_EXPIRED` 410. Signed token expiry -> 403
     `URL_EXPIRED`; tampered token -> 401 `UNAUTHORIZED`.
   - Failed jobs retry once then become `FAILED` with error code; role
     revocation between request and run produces `FORBIDDEN_SCOPE` and
     `EXPORT_FAILED` audit.
8. **Audit & PII**
   - Actions audited inside the command transaction: `EXPORT_REQUESTED`,
     `EXPORT_COMPLETED`, `EXPORT_DOWNLOADED`, `EXPORT_FAILED`,
     `EXPORT_EXPIRED`, `REPORT_VIEW_CREATED/UPDATED/DELETED`.
   - Export request/completion/download/failure/expiry audit payloads contain
     only report key, format, row count, status/error and a redacted filter
     summary (`q` is `[REDACTED]`); no row data, names, salary, bank,
     statutory, assessment or offer values. `before`/`after` snapshots pass
     through platform `redactSensitiveFields`; DB test scans export audit rows
     and audit.events report output for forbidden values.
   - Retries/replays do not duplicate audit rows (idempotent replays return the
     stored response without invoking the handler); every artifact download
     writes its own `EXPORT_DOWNLOADED` row (two downloads produce two rows,
     asserted by the DB test).
9. **Calculation & invariants**
   - Payroll summary totals reconcile (`gross - deductions = net`) from
     finalized runs/items/payslips; variance uses the owning payroll variance
     calculation; headcount counts per month/org/status/type; attendance recap
     summary totals equal summed day rows; export metadata row includes report
     key/generatedAt/filters; CSV is BOM + RFC 4180; HTML escapes values.
     Unit tests cover rendering/masking/filter validation; DB tests cover
     positive and negative cases.
10. **Hygiene**
    - DB tests create throwaway tenants/companies inside `withRollback` and
      clean up before/after; only non-rollback fixtures are the throwaway
      group/tenant/company deleted in `afterAll`; seeded `STC`/`TCN` rows are
      never touched (verified by row counts before/after repeated `make test`).
    - No `tests/e2e` edits. No `docs/hris/32` edits. No `next.config` or
      tooling config changes (identical to main). No dead runtime exports:
      route/command/job helpers are referenced from `src/` or tests.
    - Pre-flight verification command and separate repeated test/E2E runs are
      recorded below.

## Deliberate business-decision deviations (docs 15 ambiguity resolved)

- **Date range ceiling**: report filter ranges are capped at 366 days
  (`RANGE_TOO_LARGE` 422) to satisfy the documented oversized-range rule; a
  year/period filter remains available for headcount trends and payroll.
- **Payroll summary**: only `FINALIZED`/`PAID` runs are included; when a run's
  stored totals are absent the report reconciles from payroll items and
  payslips. `payroll.variance` defaults to the latest finalized run when
  `runId` is omitted.
- **employee.directory default status**: excludes `TERMINATED`/`ARCHIVED`;
  an explicit `status` filter overrides the default.
- **Export downloads**: `GET /api/v1/exports/{id}/download` follows the
  documents-token pattern (issues a signed `/api/v1/files/<token>` URL, 5
  minute token TTL, 24h artifact retention by default); raw download is also
  available by requesting the download with `download=1`/`Accept: text/csv|html`.
  Signed delivery does not require a browser session: `src/proxy.ts` lets
  `/api/v1/files/<token>` through without a cookie and the file route verifies
  the HMAC signature, expiry, tenant and current principal scope itself; token
  principal is re-resolved against DB status/permissions and company scope.
- **Export formats**: `XLSX`/`PDF` are rejected with
  `EXPORT_FORMAT_UNSUPPORTED` 422 (90-pack-deviations D-07); `HTML` is added to
  the `ExportFormat` enum by migration.
- **Sensitive export tokens**: sensitive reports (directory, payroll summary/
  variance, candidates, rating distribution, audit) require both
  `hris.report.export` and `hris.export`; candidate contact fields remain
  permission-gated by `hris.hiring.candidate.read`.

## Verification

Verification command (run from repository root):
`make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`

### Results

- Verification command: **exit 0**. `make db-start`, `make db-migrate`
  (all 5 migrations including `reporting_html_format` and
  `report_export_origin`), `make db-seed`,
  `make lint` (ESLint, i18n parity 2568 keys across `en`/`id`, Prettier,
  TypeScript), `make test` (106 test files, 978 tests passed) and
  `npm run build` (Next.js production build compiled 240 app routes — 183 API
  and 57 non-API — and generated 45 static pages) all succeeded.
- Separate second `make test`: **exit 0** — 106 files, 978 tests passed. Dev DB
  row counts before/after were identical (`groups=1`, `tenants=3`,
  `companies=3`, `users=12`, `employees=12`, `audit_events=0`,
  `report_export_jobs=0`, `saved_report_views=0`, `idempotency_keys=0`,
  `job_runs=0`); seeded `STC`/`TCN` rows were untouched.
- Separate `make test-e2e`: **exit 0** — 10 Playwright tests passed against
  `next_boilerplate_test` on port 3100 after applying the new migration.
- Branch head SHA and clean-tree status are recorded in the delivery report.
