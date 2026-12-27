# 40 — Operations runbook

Concise operator guide for the delivered HRIS. Product/spec context lives in
`docs/hris/`; this page covers setup, databases, jobs, storage, backup and
common failures.

## 1. Prerequisites and environment

- Node.js 22+ (Node 24 in the container), npm 10+.
- PostgreSQL 18 locally (`initdb`/`pg_ctl` on `PATH`) or Docker Compose.
- Copy `.env.example` to `.env`; `make env` generates `BETTER_AUTH_SECRET`.
- Required by `src/lib/env.ts`: `DATABASE_URL`, `BETTER_AUTH_SECRET` (min 32
  chars), `BETTER_AUTH_URL` (URL) and `NEXT_PUBLIC_APP_URL` (URL).
- Defaulted in `src/lib/env.ts`: `NODE_ENV` (`development`), `APP_LOCALE`
  (`id`; enum `en|id`), `NEXT_PUBLIC_APP_NAME` (`Next React Boilerplate`),
  `SMTP_PORT` (`1025`), `SMTP_SECURE` (`false`), `MAIL_FROM`
  (`hello@example.com`).
- Optional / runtime-only: `TEST_DATABASE_URL` (Playwright/E2E, defaults to
  `next_boilerplate_test` on `127.0.0.1:5432`), `UPLOAD_DIR` (default
  `./var/uploads`), `INTERNAL_JOB_TOKEN` (job runner disabled when empty),
  `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`,
  `RATE_LIMIT_TRUSTED_PROXY_HEADER`, and `SKIP_ENV_VALIDATION` (build).

## 2. Local setup, migrate and seed

```bash
make setup        # npm ci, .env, local Postgres, migrate deploy, generate, seed
make db-start     # start local Postgres cluster in .manus/postgres
make db-migrate   # apply pending migrations (prisma migrate deploy)
make db-seed      # idempotent seed: permissions, roles, config, demo data
make db-reset     # destructive: drop and rebuild the dev database
```

- `scripts/start-postgres.sh` initialises `.manus/postgres` on first run and
  listens on `127.0.0.1:${PGPORT:-5432}` as `${PGUSER:-postgres}`; logs go to
  `.manus/postgres/server.log`. If PostgreSQL binaries are absent it reuses a
  reachable server on that address.
- Default databases: `next_boilerplate` (dev) and `next_boilerplate_test`
  (tests), created by `make db-create-postgres`.
- The seed is re-runnable and creates 12 STC demo accounts (password
  `password`), 11 system roles plus tenant custom `LEAVE_HR_HEAD`, 100
  permissions, the three tenants/companies (`STC`, `TCN`, `TCL`) and demo
  org/attendance/payroll data. Profiles: `SEED_PROFILE=extensive` (default,
  ~460 employees with full module history), `standard` (~135 employees) and
  `minimal` (demo accounts only). `SEED_ANCHOR=2026-06-15T00:00:00Z` fixes the
  date anchor. The extensive seed also creates candidate portal accounts and
  TCN/TCL admin/HRD demo accounts. See `docs/hris/01-domain-model.md` §12.
- Migrations (8): `20261112031819_init`, `20261222220933_hris_foundation`,
  `20261224000000_hiring_w4b`, `20261225000000_reporting_html_format`,
  `20261225000001_report_export_origin`,
  `20261227000000_identity_link_person_employee`,
  `20261228000000_person_purge_fields`,
  `20261229000000_reporting_query_indexes` (pg_trgm search and reporting
  filter indexes).
- Docker alternative: `docker compose up --build` runs Postgres, Mailpit,
  one-shot `prisma migrate deploy && prisma db seed`, and the app.

## 3. Development and production start

```bash
make dev                 # Next.js dev server, http://localhost:3000
npm run build            # production build
npm run start            # serve the production build on :3000
make lint                # ESLint, i18n parity, Prettier, tsc
make test                # Vitest unit/DB tests
make test-e2e            # Playwright against next_boilerplate_test, port 3100
```

- The E2E config sets `DATABASE_URL=TEST_DATABASE_URL`, `E2E=1`, base URL
  `http://localhost:3100`; `tests/e2e/global-setup.ts` runs
  `prisma migrate deploy` and `prisma db seed` against the test database.
- Health check: `GET /api/health`.
- Demo accounts (all password `password`): `platform@example.com`,
  `tenant.admin@example.com`, `hrd@example.com`, `payroll@example.com`,
  `recruiter@example.com`, `hiring.manager@example.com`,
  `manager@example.com`, `employee@example.com`, `finance@example.com`,
  `attendance@example.com`, `auditor@example.com`, `hr.head@example.com`.

## 4. Job runner and cron

- `POST /api/internal/jobs/run` runs `runDueJobs()` once: every registered job
  executes once and writes a `JobRun` row. The proxy exempts only this exact
  path; the handler requires `x-internal-job-token` to equal
  `INTERNAL_JOB_TOKEN` and (since W8.A) an `Idempotency-Key` header or body
  `client_request_id`. The stored result is scoped to
  `POST /api/internal/jobs/run` for 24 hours, so an identical retry replays the
  stored summary without re-running jobs and a changed payload returns
  `IDEMPOTENCY_CONFLICT`.
  - `INTERNAL_JOB_TOKEN` unset -> `403 FORBIDDEN_SCOPE` (disabled).
  - Missing/wrong token header -> `401 UNAUTHORIZED`.
  - Missing idempotency key -> `422 VALIDATION_FAILED`.
  - Success -> `200` with `{ startedAt, finishedAt, jobs, succeeded, failed }`.
- Schedule it from cron (or any scheduler) with a fresh idempotency key per
  invocation. Example every 5 minutes:

```cron
*/5 * * * * curl -fsS -X POST -H "x-internal-job-token: $INTERNAL_JOB_TOKEN" -H "Idempotency-Key: cron-$(date +\%s)" http://127.0.0.1:3000/api/internal/jobs/run
```

- Registered jobs (13, `src/lib/platform/jobs/builtins.ts`):
  `outbox.dispatch`, `idempotency.cleanup`, `notification.retry`,
  `people.import`, `export.process`, `export.expire`, `workflow.sla`,
  `leave.accrual`, `workflow.retryCompletions`,
  `employment.applyScheduledEvents`, `attendance.missingPunch`,
  `hiring.expireOffers`, `hiring.interviewReminders`.
- Jobs are idempotent; failures are isolated per job and recorded on the
  `JobRun`. Tests can call `runDueJobs(now)` directly.

## 5. Storage and signed downloads

- Default adapter: local filesystem under `UPLOAD_DIR ?? "./var/uploads"`
  (`StorageAdapter` interface: `put`/`get`/`delete`); S3 can replace it.
- Document download: `POST /api/v1/documents/{id}/download-token` (permission
  and scope checked) requires an `Idempotency-Key` header or body
  `client_request_id` (missing -> `422 VALIDATION_FAILED`) and returns
  `{ data: { url, expiresAt } }`. The URL is `/api/v1/files/<hmac-token>`,
  HMAC-SHA256 signed with `BETTER_AUTH_SECRET`, valid for 5 minutes. Document
  file downloads still require a session and re-check tenant/permission;
  sensitive types write `DOCUMENT_ACCESSED`.
- Export download: `GET /api/v1/exports/{id}/download` downloads the artifact
  for an authorised session; `POST /api/v1/exports/{id}/download-token`
  requires `Idempotency-Key` or body `client_request_id` and returns
  `{ data: { url, expiresAt } }` with a signed `/api/v1/files/<token>` URL for
  the requester. Export tokens are verified without a session cookie and are
  valid for 5 minutes. Artifacts expire after
  `DOCUMENTS.export_retention_hours` (seeded 24h) via `export.expire`.
- Upload limit: `DOCUMENTS.max_upload_mb` seeded 10 MB, enforced on decoded
  bytes; leave attachments pre-check `content-length` at 10 MB + 64 KB. Next
  16's proxy default body cap is 10 MB including multipart overhead, so
  `next.config.ts` sets `experimental.proxyClientMaxBodySize: "11mb"`; this is
  the only tooling-config exception (ADR 0016). Do not remove it without
  lowering `max_upload_mb` or accepting failures near the 10 MB boundary.
- Back up `UPLOAD_DIR` together with the database; keep
  `BETTER_AUTH_SECRET` stable so existing signed URLs remain verifiable until
  expiry.

## 6. Backup and restore

Local dev database and uploads (`UPLOAD_DIR` may be relative like the default
`./var/uploads` or an absolute path such as `/srv/hris/uploads`; backup and
restore use the same directory):

```bash
UPLOAD_DIR="${UPLOAD_DIR:-./var/uploads}"
UPLOAD_DIR="${UPLOAD_DIR%/}"
mkdir -p "$UPLOAD_DIR"
pg_dump -h 127.0.0.1 -U postgres -d next_boilerplate -Fc -f backup.dump
tar -czf uploads.tgz -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
# restore (with the same UPLOAD_DIR value)
pg_restore -h 127.0.0.1 -U postgres -d next_boilerplate --clean --if-exists backup.dump
mkdir -p "$UPLOAD_DIR"
tar -xzf uploads.tgz -C "$(dirname "$UPLOAD_DIR")"
```

- Compose: the database lives in the `postgres_data` volume; stop the app or
  use `pg_dump` inside the `db` container for a consistent snapshot. The stock
  `compose.yaml` does not declare an uploads volume, so add one for
  `/app/var/uploads` (or copy `UPLOAD_DIR` out) before replacing the container.
- Run the same backup for `next_boilerplate_test` only if preserving test data
  matters (it is disposable). Restore into an empty database if `--clean` is
  not desired.
- Keep the seed idempotent after restore: `make db-migrate && make db-seed`.

## 7. Troubleshooting

| Symptom                                         | Check / fix                                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `make db-start` cannot find PostgreSQL binaries | Install PostgreSQL 18 or run a server on `127.0.0.1:5432`, or use `docker compose up --build`.                            |
| Port 5432/3000 already in use                   | Stop the conflicting service or set `PGPORT`/`PORT`; Compose binds loopback by default.                                   |
| Migration or client drift after schema change   | `make db-migrate`, then `npm run db:generate`; never edit `src/generated/prisma`.                                         |
| Seed fails on re-run                            | Seed upserts by natural key; fix partial writes with `make db-seed` (or `make db-reset` on dev only).                     |
| Upload near 10 MB fails                         | Confirm `next.config.ts` still has `experimental.proxyClientMaxBodySize: "11mb"` and `max_upload_mb` = 10.                |
| Job route returns 403 / 401 / 422               | Set `INTERNAL_JOB_TOKEN`; send `x-internal-job-token` and a fresh `Idempotency-Key`; exact path `/api/internal/jobs/run`. |
| Signed download returns 401/403                 | Token expired (5 min document TTL), wrong tenant, missing permission, or `BETTER_AUTH_SECRET` changed.                    |
| Email not delivered                             | In dev check Mailpit at `http://localhost:8025`; set SMTP vars; `notification.retry` job retries failures.                |
| Tests fail on dev data                          | DB tests use throwaway tenants/`withRollback`; run `make test` twice and compare dev row counts.                          |
| E2E fails to start                              | Ensure `make db-create-postgres` has created `next_boilerplate_test` and port 3100 is free.                               |
| `make lint` fails on i18n                       | Add the key to both `src/messages/en.json` and `id.json`; run `npm run check:i18n`.                                       |

Gate command:

```bash
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```
