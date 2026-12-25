# W6.B reports UI — QA pre-flight evidence (catalog, views, export center)

This document records how Slice W6.B (branch `w6-b-reporting-ui`, based on
merged W6.A `main` `b73ef61e`) satisfies the pre-flight checklist in
`docs/hris/32-qa-preflight-checklist.md`. `docs/hris/32`, `tests/e2e` and all
tooling/Next configs (`next.config.ts`, CSP, type-checked build) are untouched
and identical to `b73ef61e`.

## Scope delivered

- Screens (Server Components, one `h1` via `PageHeader`):
  - `/reports` — catalog grouped by module, only reports visible through
    `listReportCatalog(actor)`; guarded by `hris.report.view`.
  - `/reports/[key]` — generic screen for all 13 report keys: whitelisted
    filter form, result table, masking notice, saved views (apply/create/edit/
    delete/private/shared) and export request. Unknown keys `notFound()`;
    missing report permission redirects `/403`.
  - `/exports` — export job center: request export (report + CSV/HTML format),
    job status, row count, created/expiry timestamps, signed sessionless
    download button, expiry/failed states and cursor pagination.
  - Loading and error boundaries for `/reports`, `/reports/[key]` and
    `/exports`.
- Server actions (`src/lib/reporting/ui-actions.ts`, next-safe-action + Zod):
  - `requestExportAction` (`hris.report.export`) → W6.A `requestExport` with
    `POST /api/v1/reports/{key}/export` scope key.
  - `createSavedViewAction` / `updateSavedViewAction` / `deleteSavedViewAction`
    (`hris.report.view`) → W6.A saved-view commands with nested route scope
    keys (`POST /api/v1/reports/{key}/views`,
    `PATCH|DELETE /api/v1/reports/{key}/views/{viewId}`), including DELETE
    `client_request_id`.
  - `createExportDownloadTokenAction` (authenticated; ownership enforced by
    W6.A `loadAuthorizedJob`) wraps `runReportingMutation` with
    `POST /api/v1/exports/{id}/download-token`, mirroring the route.
  - No new backend commands or Prisma models; all mutations reuse W6.A
    commands and their audit/idempotency/scope gates.
- Client forms: React Hook Form + Zod + next-safe-action with
  `client_request_id` from `useClientRequestId` (same payload replays the same
  key, edits rotate it); `FormAlert` maps `errors.<CODE>`; Sonner toasts;
  destructive delete uses `AlertDialog`; dialogs are inside
  `DialogErrorBoundary`.
- i18n: new `reports.index/detail/filters/views/export/exports/common` and
  `nav.exports` keys in both `en.json` and `id.json`; all 2568 pre-existing
  keys kept (2712 total, parity + no duplicates enforced by `check:i18n` and
  `reporting-ui.test.ts`). `errors.EXPORT_FORMAT_UNSUPPORTED` now states CSV
  and HTML support.
- Navigation: `reportsNavItems` (`/reports`, `/exports`) wired into the
  existing `reports` group; group gated on `hris.report.view`, Exports item on
  `hris.report.export` or `hris.audit.read` (matches `listExports` gate so the
  sidebar never links to a dead page); Altics icons only.
- Unit tests: `reporting-ui.test.ts`, `reporting-ui-actions.test.ts`,
  `reporting-ui-pages.test.ts`, `reporting-ui-dialog.test.ts` (38 tests).

## Checklist evidence

1. **Reachability & bypass paths**
   - Page guards are asserted in `reporting-ui-pages.test.ts`: `/reports`
     redirects `/403` without `hris.report.view`; `/reports/[key]` additionally
     requires `canViewReport(definition)` and maps command `FORBIDDEN_SCOPE` /
     `TENANT_SCOPE_VIOLATION` to `/403` and `NOT_FOUND`/`REPORT_NOT_FOUND` to
     `notFound()`; `/exports` requires `hris.report.view` plus
     `hris.report.export` or `hris.audit.read`.
   - `reporting-ui.test.ts` source contract checks every page uses
     `requireActor()`, `/403`, `PageHeader` and the expected components.
   - Direct UI server actions call the same W6.A commands and scope keys as
     the HTTP routes (`reporting-ui-actions.test.ts`), so neither route nor
     action bypasses the domain permission/scope/audit gates. The W6.A route
     and command tests (`reporting-routes.test.ts`, `reporting-db.test.ts`)
     still exercise the API surface directly.
   - Live smoke (built app, seeded roles): Employee `/reports` and Manager
     `/exports` return Next redirects to `/403`; Auditor `/reports`,
     `/reports/employee.directory`, `/reports/audit.events` and `/exports`
     render 200; HRD creates/applies a saved view, requests an export, a
     processed job shows `DONE` and downloads through the signed file URL with
     `credentials: "omit"` (`Unduhan dimulai.` toast, `EXPORT_DOWNLOADED`
     audit).
2. **Actor matrix**
   - `reporting-ui-pages.test.ts` probes role permission sets: report viewer
     vs. non-viewer, report-view-only (Manager) vs. export/audit admins on
     `/exports`, and scoped command failures.
   - `reporting-ui.test.ts` asserts nav gating for `hris.report.view`,
     `hris.report.export` and `hris.audit.read`.
   - Backend actor matrix remains covered by W6.A `reporting-db.test.ts`
     (full company HRD, limited actor without statutory/salary tokens,
     DIRECT_REPORTS manager, cross-tenant explicit filter, cross-company and
     unbound user cases, role revocation between request and run).
   - Live smoke as Auditor confirmed masked directory columns (`••••` cells,
     masking alert, no NIK/NPWP/salary/bank values in HTML); Manager export
     center is `/403`; Employee catalog is `/403`.
3. **Input & error contract**
   - `reporting-ui.test.ts` covers page filter parsing: malformed `filters`
     JSON and `__proto__`/`constructor` keys return `VALIDATION_FAILED`
     without mutating prototypes; only scalar values are forwarded.
   - Zod schemas require `client_request_id`, reject unknown format/visibility
     enums, prototype filter keys, nested filter objects and oversized text
     (`reporting-ui.test.ts`).
   - Report filter validation stays server-side in W6.A (`FILTER_NOT_ALLOWED`
     422, `RANGE_TOO_LARGE` 422, `VALIDATION_FAILED` 422); the detail page
     renders those as an inline destructive alert (not the error boundary) and
     maps action errors to `errors.<CODE>` via `resolveReportingActionError`
     (`reporting-ui-actions.test.ts`, `reporting-ui-pages.test.ts`).
   - API envelope `{ error: { code, message, requestId, fields } }` is
     unchanged (W6.A `reporting-routes.test.ts`).
4. **Idempotency**
   - All UI mutations send `client_request_id`; action tests assert it is
     passed as `idempotencyKey` with exact route scope keys and request bodies,
     including `DELETE /api/v1/reports/{key}/views/{viewId}` and download
     token (`reporting-ui-actions.test.ts`).
   - `useClientRequestId` keeps one key per payload signature (retry replays,
     edit rotates) and is used by saved-view dialogs, export request dialogs,
     delete confirmation and download button (`reporting-ui-dialog.test.ts`).
   - HTTP `Idempotency-Key` header OR body `client_request_id` (including PATCH
     and DELETE), replay/conflict 409 and concurrent same-key serialization
     remain covered by W6.A `reporting-routes.test.ts` / `reporting-db.test.ts`.
5. **Masking & output scope**
   - Detail page renders only `result.columns`, shows a masking alert for
     `result.maskedFields` and renders `ReportingMaskedValue` (`••••` with
     accessible tooltip/aria-label) for null masked cells
     (`isMaskedCellValue` tests in `reporting-ui.test.ts`); values on rows where
     the field is visible are preserved.
   - Export buttons are hidden/disabled without `hris.report.export`, and for
     sensitive reports without `hris.export`, with a visible reason; the
     command re-checks at request and job time (W6.A tests).
   - CSV/HTML/audit masking and manager-export-never-contains-salary remain
     covered by W6.A `reporting-db.test.ts`; live Auditor smoke confirmed the
     masked DOM and absence of raw values.
6. **Concurrency & uniqueness**
   - Dialogs disable submit while pending; download button disables while
     fetching; delete confirmation prevents duplicate action clicks.
   - Saved-view duplicate names map to `REPORT_VIEW_CONFLICT` 409 (UI maps it
     to a translated message) through W6.A advisory lock + unique constraint;
     export request/actions use `withIdempotency` advisory lock and unique
     `(tenant, scope, key)`; W6.A tests cover concurrent duplicate probes.
7. **Time & state boundaries**
   - Export status projects `DONE` + past `artifactExpiresAt` as `EXPIRED`
     (`exportStatusKey`, `isExportExpired` tests), shows expiry in locale/
     company timezone, disables download with an explicit reason and maps
     server `EXPORT_EXPIRED`/`URL_EXPIRED` to translated toasts.
   - Filter date inputs submit ISO date strings; company timezone is resolved
     via `getReportingTimezone(actor)` (company of the actor, fallback locale).
   - Export job lifecycle and retry/scope-revocation failures are W6.A
     backend-tested; UI only triggers the documented commands (no state bypass).
8. **Audit & PII**
   - UI actions call audited commands (`EXPORT_REQUESTED`,
     `EXPORT_COMPLETED`, `EXPORT_DOWNLOADED`, `EXPORT_EXPIRED`,
     `REPORT_VIEW_CREATED/UPDATED/DELETED` via W6.A); action tests assert the
     same command options as routes. UI never sends audit/filter data to logs
     and the exports table renders only report key, format, status, row count
     and timestamps; saved-view table renders name/visibility.
   - Audit redaction and append-only behaviour remain W6.A-tested (and the
     local trigger rejected audit deletion during smoke cleanup).
9. **Calculation & invariants**
   - No new calculations in W6.B; report rows/totals/asOf are rendered
     unchanged from W6.A `runReport`. UI formatting helpers (cell values,
     dates, expiry status, masked cells) are unit-tested; backend totals,
     CSV BOM/RFC 4180, HTML escaping and reconciliation remain W6.A-tested.
10. **Hygiene**
    - No `tests/e2e` or `docs/hris/32` edits; no config/tooling changes
      (`git diff b73ef61e -- next.config.ts package.json ...` empty).
    - New unit tests are pure/mocked (no dev DB writes); W6.A DB tests keep
      throwaway tenants inside `withRollback`.
    - `make test` run twice leaves dev DB row counts identical; seeded STC/TCN
      rows untouched.
    - No dead exports: helpers are referenced by pages/components or removed
      when test-only.
    - Gate command passes, second `make test` and `make test-e2e` exit 0; work
      committed on `w6-b-reporting-ui` with clean tree.
11. **UI runtime state**
    - `reporting-ui-dialog.test.ts` renders real dialogs in jsdom: create view
      opens with clean defaults and submits a `client_request_id`; stale
      server errors clear when the report target changes; edit view loads
      existing defaults and submits the nested update; delete AlertDialog
      opens and sends the idempotent DELETE; export request dialog submits
      report/format/filters; disabled export shows a reason; download button
      requests a token, downloads sessionlessly and disables for expired/not
      ready artifacts; filter form resets when filter props change and pushes
      whitelisted query params.
    - Page tests verify one `h1` via `PageHeader` (no raw `<h1>`) and the
      presence of loading/error boundaries for all three route folders.
    - en/id parity and nav ordering/permission gating are asserted in
      `reporting-ui.test.ts`.

## Verification commands

- Gate: `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`
- Repeat `make test` (twice) and `make test-e2e` to exit 0; report head SHA and
  clean tree.
