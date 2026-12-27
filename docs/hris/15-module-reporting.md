# 15 — MOD-008 Reporting & analytics

Source requirements: FR-166..180 (pack). Module directory:
`src/lib/reporting/`.

## 1. Approach

- Reports are **code-defined** in `src/lib/reporting/catalog.ts` (deviates
  from FR-175's DB-editable catalog) so columns, filters and permissions are
  typed and tested. Adding a report is a code change; there is no admin
  report builder.
- Each report definition:

```ts
type ReportDefinition = {
  key: string; // e.g. "employee.directory"
  title: string; // i18n key
  ownerModule: string;
  permission: string; // required token, e.g. hris.report.view
  filters: string[]; // whitelist
  columns: {
    key: string;
    label: string;
    sensitive?: boolean;
    permission?: string;
  }[];
  formats: ("XLSX" | "HTML")[]; // export formats (see 90-pack-deviations)
  exportPermission?: string; // default hris.report.export
  query(
    ctx: ActorContext,
    filters: FilterInput,
    tx?: Prisma.TransactionClient,
    page?: { limit: number; offset: number },
  ): Promise<ReportQueryResult>;
};
```

- `query` always applies tenant + data scope + field masking through the
  owning module's query helpers. It never reads another module's Prisma model
  directly. It returns `{ columns, rows, total, asOf }`.
- Filter values outside the whitelist return `FILTER_NOT_ALLOWED` (422);
  unknown report `REPORT_NOT_FOUND` (404); oversized ranges
  `RANGE_TOO_LARGE` (422).
- `runReport` uses a shared page contract (`limit` default 50, max 200,
  `offset` default 0) and returns `total`, `limit`, `offset` and `nextOffset`.
  Row-level reports push `skip`/`take` into SQL; aggregate reports keep their
  SQL aggregation bounded (for example `groupBy` for payroll/hiring, latest
  compensation per employee, and chunked review scans). The report page renders
  one server-paginated page (`?page=N`) with links that preserve filters and
  the applied view. The API accepts `page` and `pageSize`; the legacy audit
  `limit` filter caps the total rows. Export jobs read all pages in bounded
  batches only after the one-row request validation.

## 2. Report catalog (v1 — 13 report keys)

| Key                               | Owner       | Permission                                                        | Content / filters                                                           | Sensitive columns                                                                          |
| --------------------------------- | ----------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `employee.directory`              | people      | `hris.employee.read`                                              | Active employees, filters: q, orgUnitId, status, employmentTypeId           | Columns flagged sensitive (statutory/bank/salary) are omitted without their token          |
| `employee.headcount`              | people      | `hris.report.view`                                                | Headcount by org/status/type/date; trend by month                           | none                                                                                       |
| `attendance.recap`                | attendance  | `hris.attendance.read`                                            | Day rows + summary by employee/period; filters employee, date range, status | none                                                                                       |
| `leave.balances`                  | attendance  | `hris.leave.read`                                                 | Balances per type/year; filters employee, type, year                        | none                                                                                       |
| `leave.recap`                     | attendance  | `hris.leave.read`                                                 | Leave requests by period/status/type                                        | none                                                                                       |
| `payroll.summary`                 | payroll     | `hris.payroll.run.read`                                           | Per finalized run: employees, gross, deductions, net totals by company      | amounts require `hris.salary.view`                                                         |
| `payroll.variance`                | payroll     | `hris.payroll.run.read`                                           | Variance rows for a run vs previous                                         | amounts require `hris.salary.view`                                                         |
| `hiring.pipeline`                 | hiring      | `hris.hiring.vacancy.read`                                        | Applications per vacancy/stage/source                                       | none                                                                                       |
| `hiring.candidates`               | hiring      | `hris.hiring.candidate.read`                                      | Candidate list with filters; export needs `hris.export`                     | candidate contact fields masked in export? no, masked without `hris.hiring.candidate.read` |
| `performance.rating_distribution` | performance | `hris.report.view`                                                | Rating distribution by org/cycle                                            | ratings require `hris.performance.cycle.read`                                              |
| `performance.competency_gap`      | performance | `hris.competency.gap.read`                                        | Gap rows by org/cycle                                                       | none                                                                                       |
| `identity.access_review`          | identity    | `hris.identity.user.read` or `hris.audit.read` (`anyPermissions`) | Users with roles and scopes, users without roles, expiring access           | none                                                                                       |
| `audit.events`                    | audit       | `hris.audit.read`                                                 | Audit rows by actor/action/entity/date                                      | masked snapshots                                                                           |

Every report supports `format: XLSX` and `HTML` export. Export permission is
`hris.report.export` (sensitive reports also require `hris.export`). The
catalog in `src/lib/reporting/catalog.ts` defines exactly these 13 keys; each
key has `ownerModule`, `permission`, column-level masking permissions,
`formats: ["XLSX", "HTML"]` and `exportPermission: "hris.report.export"`.

## 3. Saved views

- `SavedReportView(userId, reportKey, name, filters, sort, visibility)`.
- Private views only by default; `SHARED` requires `hris.report.catalog.manage`.
- Shared views still evaluate the viewer's own scope when loaded.

## 4. Export pipeline

1. `requestExport(ctx, { reportKey, format, filters, clientRequestId })`
   validates permission/scope, inserts `ReportExportJob(QUEUED)`, audits
   `EXPORT_REQUESTED` with report, filter summary, format, actor. Requires an
   idempotency key.
2. `export.process` job picks queued jobs, re-evaluates the requester's
   permission and scope at run time (scope changes between request and run are
   honoured), renders the artifact:
   - `XLSX`: minimal OOXML workbook with a `Report` sheet (header row and
     data rows preserving column keys and order) and a `Metadata` sheet with
     report key, generated time and filters.
   - `HTML`: print-friendly table with company header, title, period,
     generated timestamp and a "CONFIDENTIAL" banner for sensitive reports.
     Writes the artifact to the storage adapter, sets `rowCount`,
     `artifactExpiresAt = now + DOCUMENTS.export_retention_hours`, status
     `DONE`, audits `EXPORT_COMPLETED`.
3. Download: `GET /api/v1/exports/{id}/download` (authorized: requester or
   `hris.audit.read` admin) issues a signed file token (same mechanism as
   documents); every download is audited `EXPORT_DOWNLOADED`. Expired artifact
   -> `EXPORT_EXPIRED` (410).
4. `export.expire` job deletes artifacts and marks keys.
5. Failed jobs: `FAILED` with error code; retry once automatically.

`ReportExportJob` list endpoint `GET /api/v1/exports` returns the caller's own
jobs (admins with `hris.audit.read` see all in scope).

## 5. Screens

- `/reports`: catalog grouped by module, only reports the user may view.
- `/reports/[key]`: filters, table with server pagination, saved views, export
  buttons.
- `/exports`: export job center with status, download button, expiry.

## 6. Acceptance checks

1. Reports show only in-scope rows (manager team, HR company, employee own)
   and never leak cross-tenant data (`TENANT_SCOPE_VIOLATION` for explicit
   out-of-scope requests; lists simply filter).
2. Sensitive columns are omitted/masked without the corresponding token in
   both UI and export; a manager export never contains salaries.
3. Export job lifecycle: request -> QUEUED -> DONE with artifact -> signed
   download -> audit rows for request and download; expired artifact -> 410.
4. Export re-evaluates scope at job time: revoking a role after request makes
   the job fail with `FORBIDDEN_SCOPE` (recorded, audited).
5. Unknown report 404; disallowed filter 422; filter whitelist enforced.
6. Saved views: private by default; shared requires permission; duplicate name
   returns `REPORT_VIEW_CONFLICT`.
7. `asOf` freshness timestamp present on every result.
