# W9.9 Finance Analyst manual — evidence

- Date: 2026-12-27
- Base: `main` @ `8a9cb5d9934b9438cea8f080a11290a980d7c897` (includes W9.0c fixed frozen-clock preload). The final delivery tip is reported in the handoff.
- Role slice: W9.9 — `finance-analyst` (`HRIS-ROLE-009`, `finance@example.com`, scope `COMPANY`); `role.json` status **published**
- Ownership path: `docs/manual/src/roles/finance-analyst/**`, `docs/manual/dist/finance-analyst/**`, `docs/manual/evidence/finance-analyst.md`.
- Slice diff: W9.9's own commits touch only `docs/manual/src/roles/finance-analyst/**`, `docs/manual/dist/finance-analyst/**` and `docs/manual/evidence/finance-analyst.md` (role chapters/assets/manifest/role metadata, the two dist PDFs, this evidence file). No scripts, shared chapters/styles/fonts, other roles, product code, tests, configs or `docs/hris/32` were modified by this slice. Note the integrated review chain vs base `8a9cb5d9` also contains prior stacked sibling role manuals — W9.12 `hr-head`, W9.6 `hiring-manager`, W9.2 `tenant-admin` and W9.10 `attendance-admin` — so the full integrated diff vs base is not finance-only.
- Environment: Node v24.24.0, npm 11.21.3, Chromium `/opt/chromium/chrome` 154.0.8037.92, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.
- Product setup before the gate: `make env` (generated `BETTER_AUTH_SECRET`) and `npm run db:generate` (generated Prisma client into ignored `src/generated/prisma`) were run once after checkout, then `make db-migrate` + `make db-seed`.

## Delivered artifacts

| Area                  | Path                                                                                   | Notes                                                                                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters           | `docs/manual/src/roles/finance-analyst/en/10-role-overview.md` … `18-faq-and-index.md` | 9 chapters replacing the `01` skeleton (deleted); 33 figures, 50 role tables + 4 shared tables = 54 numbered tables                                                                                                                                     |
| ID chapters           | `docs/manual/src/roles/finance-analyst/id/10-role-overview.md` … `18-faq-and-index.md` | Matching anchors, figure order, table order and counts (33 figures, 54 tables)                                                                                                                                                                          |
| Role metadata         | `docs/manual/src/roles/finance-analyst/role.json`                                      | Status `published`; final EN/ID title, summary and audience                                                                                                                                                                                             |
| Screenshot manifest   | `docs/manual/src/roles/finance-analyst/screenshots.json`                               | 32 shots: 19 base (desktop+mobile, EN+ID = 76 image reports) + 13 annotated (desktop, EN+ID = 26 image reports); total 102 image reports, 128 WebP files with annotated variants; no path embeds a database-generated id                                |
| Capture wrapper       | `docs/manual/src/roles/finance-analyst/assets/chromium-wrapper.sh`                     | Executes `/opt/chromium/chrome --disable-partial-raster "$@"`; used through the documented `PLAYWRIGHT_CHROMIUM_EXECUTABLE` hook for deterministic captures (see below)                                                                                 |
| Committed screenshots | `docs/manual/src/roles/finance-analyst/assets/screenshots/<locale>/<viewport>/*.webp`  | **128 tracked WebP files**, 4,592,414 bytes (4.6 MB); aggregate content SHA-256 `6ce8eab0f557c22c439e6ca16bacc5bad22ff19b95adfe78fb07b8565f5a4426` (sorted relative path bytes + file bytes); figures reference these committed assets, never the cache |
| EN PDF                | `docs/manual/dist/finance-analyst/manual-finance-analyst-en.pdf`                       | 100 pages, 12,978,893 bytes, 116 bookmarks, 33 figures, 54 tables; SHA-256 `c1999dd77d8be6c9a770f0f9148a3f3827b0611841649f10c7081562603554f9`                                                                                                           |
| ID PDF                | `docs/manual/dist/finance-analyst/manual-finance-analyst-id.pdf`                       | 102 pages, 12,895,449 bytes, 116 bookmarks, 33 figures, 54 tables; SHA-256 `7df02384cad99c1910bcb128ea2528c3f3bdd5fe58ccbf08020df9175abb493c`                                                                                                           |
| Evidence              | `docs/manual/evidence/finance-analyst.md`                                              | this file                                                                                                                                                                                                                                               |

Figure directives reference `src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"`
under the role assets directory. After the final capture and self-test, the
ignored `.manus/manual/screenshots` cache and all temporary probe scripts were
deleted before the final verification (the verification rebuild only recreates
the two ignored HTML intermediates under `.manus/manual/build`); the build
consumes only committed assets and two consecutive rebuilds are
byte-identical. The `.manus/manual` tree was cleared once more after
verification.

### Screenshot determinism for a fixed seeded DB baseline

Determinism is defined on one unchanged seeded dev database baseline. The
recorded capture baseline for the committed assets was **tables=87 rowsum=1010
digest `b0ce71978e6ddd6b`**. Seeded row ids behave differently on re-seed
versus a fresh database: `make db-seed` on an existing database preserves
existing role/user/employee ids through `findFirst`/`update`/`upsert`, while a
**fresh database seed** assigns every role a new random ULID
(`Role.id @default(ulid())`), so id-bearing paths are not portable across
fresh seeds and no such path is committed in the manifest. Re-seeding also
regenerates password hashes and timestamps, so the row digest changes between
seeds (earlier runs observed `9096d0e4e26b1248`, `d6813943fe17c7c5`,
`24b2b0d838d6a08c` and `b0ce71978e6ddd6b`) while `tables=87 rowsum=1010` stays
constant; determinism is asserted against the recorded fixed baseline, not
across seeds. Screenshots contain only seeded demo data.

**Chromium partial-raster determinism fix.** On this host, Chromium 154's
partial rasterization occasionally produced two rasterization states differing
by 22 pixels of 1-level anti-aliasing on fractional-pixel rounded borders and
pill buttons (for example on `/admin/audit` and `/reports/audit.events`), which
broke byte-identical self-test hashes. Running Chromium with the flag
`--disable-partial-raster` produced 12/12 identical captures on the affected
page in a controlled comparison (default args produced two states 2/3 and 3/5
across repeated fresh launches). The role ships
`assets/chromium-wrapper.sh` (executes `/opt/chromium/chrome
--disable-partial-raster "$@"`) and captures through the harness's documented
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` override:

```sh
make db-start && make db-migrate && make db-seed
TZ=UTC MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" \
  NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  npm run start
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/home/ubuntu/workspace/docs/manual/src/roles/finance-analyst/assets/chromium-wrapper.sh \
  node scripts/manual/capture.mjs --role finance-analyst --base-url http://localhost:3000
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/home/ubuntu/workspace/docs/manual/src/roles/finance-analyst/assets/chromium-wrapper.sh \
  node scripts/manual/capture.mjs --self-test --role finance-analyst
```

- Frozen-clock capture produced **102 image reports / 128 WebP files, 0 failed**
  (log birth 14:42:56 → mtime 14:47:36 UTC, wall 280 s); one auth session row
  created by capture was deleted in `finally`; DB baseline before and after was
  identical (`tables=87 rowsum=1010 digest=b0ce71978e6ddd6b`).
- `node scripts/manual/capture.mjs --self-test --role finance-analyst` (own
  frozen-clock server): **PASS — 128 files compared, 128 identical SHA-256
  hashes, 0 failed**; wall 562 s (log birth 14:33:04 → mtime 14:42:26 UTC).
  Both runs reported `102 image(s), 0 failure(s)`, DB baseline identical
  before/after both runs and across both runs (`tables=87 rowsum=1010 digest
b0ce71978e6ddd6b`). All 128 self-test hashes were matched against the
  committed WebP files: **128/128 matched**, 0 missing, 0 mismatched; the
  capture cache for the same manifest matched all 128 committed files.

### Screens captured and omissions

Captured paths are all coverage-listed: `/dashboard`, `/notifications`,
`/payroll`, `/payroll/payslips`, `/reports`, `/reports/employee.headcount`,
`/reports/payroll.summary`, `/reports/payroll.variance`,
`/reports/performance.rating_distribution`, `/reports/identity.access_review`,
`/reports/audit.events`, `/exports`, `/admin/users`, `/admin/roles`,
`/admin/audit`, `/settings/profile`, `/settings/password`,
`/settings/appearance`, `/settings/security` (desktop + mobile, EN + ID), plus
annotated desktop variants for 13 of them. Every manifest path is static and
independent of database-generated ids; no coverage-omitted page is in the
manifest and no error-boundary image is captured.

Omitted coverage-listed routes (documented textually in chapters 11 and 15):
`/me/payslips` (the page also requires `hris.self.read`, which the role lacks,
so it redirects to `/403`), `/admin/roles/[id]` (reachable from the
`/admin/roles` links with the current seeded role id, but a fresh database seed
assigns a new random ULID to every role, so pinning that id in the manifest
would be a 404/error-boundary-only capture on a fresh seed), `/payroll/runs/[id]`,
`/payroll/payslips/[id]` and `/payslips/[id]` (no seeded runs/payslips; unknown
IDs render 404). `/reports/[key]` is represented by its six concrete report
paths. `/403` and 404 error boundaries are intentionally not captured.

### Coverage and content completeness

`node scripts/manual/coverage.mjs --role finance-analyst`: **12 permission
tokens granted, 13 visible navigation items, 19 reachable pages (6 via direct
guard, not in nav), 7 of 102 server actions reachable**. Gaps: no missing role
codes, no missing demo account, no nav item without a route, no unknown tokens
in navigation/page guards/actions. The 12 tokens are
`hris.payroll.period.read`, `hris.payroll.run.read`,
`hris.payroll.finance.signoff`, `hris.payroll.paid`,
`hris.payroll.payslip.read`, `hris.salary.view`, `hris.report.view`,
`hris.report.export`, `hris.audit.read`, `hris.identity.user.read`,
`hris.identity.role.read`, `hris.identity.permission.read`. The 7 gated actions
are `refreshIdentityUsersAction`, `financeSignOffAction`, `recordPayoutAction`,
`requestExportAction`, `createSavedViewAction`, `updateSavedViewAction`,
`deleteSavedViewAction`; the session-only/self-service actions used by the
screens (`createExportDownloadTokenAction`, `updateProfileAction`, `setLocale`,
`markNotificationReadAction`, `markAllNotificationsReadAction`, Better Auth
password/2FA client calls) and the unguarded-action/unguarded-page gaps are
explained in chapter 11.

Manual content covers, in EN and ID: role overview and boundaries; full
navigation map and permission matrix (held and missing tokens); reachable,
direct and forbidden routes; server actions and side effects; field-by-field
screen reference with states for all 19 routes plus the four dynamic-route
screens; the finance sign-off and payout workflows with separation-of-duties,
amount equality, audit events (`FINANCE_SIGN_OFF`, `PAYROLL_RUN_PAID`,
`PAYROLL_PAYMENT_FAILED`) and `payroll.payment.recorded`; the report catalog
(6 visible reports), allowed filters, columns, masking (for Performance rating distribution the server `runReport` result has six columns with `maskedFields: ["rating"]` and never produces a `••••` cell; because the page renders `ReportTable` only when rows exist, the seeded 0-row live DOM shows the empty state plus the masking alert with 0 table headers),
saved-view rules (private only), export eligibility/request/download
(`employee.headcount` and `identity.access_review` only; sensitive reports
disabled) and 300-second signed download tokens; company data scope and
masking; validation/error codes (403, 404, payroll, reporting, export,
self-service); notifications, audit/identity reads, workflow and notification
boundaries; forbidden/out-of-scope quick reference; FAQ, role glossary,
permission index and master screen index. Audit-event sensitivity and visibility are documented
as implemented: `EXPORT_REQUESTED` is written with
`sensitive: definition.sensitive ?? false` (false for the two non-sensitive
reports this role can export) and with `company_id = NULL`, so live probes of
`POST /api/v1/exports` as `finance@example.com` returned 201 and wrote
`EXPORT_REQUESTED` rows that are filtered out of the company-scoped
`/admin/audit` and `/reports/audit.events` screens (both rendered 0 events / 0
rows); `FINANCE_SIGN_OFF`, `PAYROLL_RUN_PAID`, `PAYROLL_PAYMENT_FAILED`,
`PAYSLIP_ACCESSED` and `PAYROLL_RUN_FINALIZED` are sensitive and carry the
run/payslip company id. Seeded figures: 12 users, 12 roles, 12 employees, 3 tenants/companies,
5 organization units, 1 `employee.headcount` row, 9 `identity.access_review`
rows, 0 rows for the other four reports, 0 periods/runs/payslips/audit
events/notifications/exports/saved views.

### Verification results

| Command                                                                                            | Result                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node scripts/manual/verify.mjs --role finance-analyst`                                            | **exit 0 — 1845 checks passed, 0 failed**; deterministic rebuild EN byte-identical (`c1999dd77d8b…`) and ID byte-identical (`7df02384cad9…`) against committed PDFs, run after `.manus/manual` cache removal                                                                                                                                     |
| `node scripts/manual/verify.mjs` (all roles; measured on base `8a9cb5d9` + W9.9 only)              | **exit 0 — 12146 checks passed, 0 failed** (10383 base checks + 1763 W9.9 checks). The integrated review chain additionally stacks W9.12 `hr-head`, W9.6 `hiring-manager`, W9.2 `tenant-admin` and W9.10 `attendance-admin` manuals, so its all-roles check count is higher (18746 at audit time); 12146 is not claimed for the integrated tree. |
| Gate `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **exit 0 — 272 s** (lint ESLint + i18n + Prettier + TypeScript passed; 126 test files / 1116 tests passed; seed `100 permissions, 12 roles, 12 demo users`; Next build compiled)                                                                                                                                                                 |
| Second `make test`                                                                                 | **exit 0 — 137 s**, 126 files / 1116 tests passed; dev DB snapshot identical before/after: `tables=87 rowsum=1010 digest=d6813943fe17c7c5`                                                                                                                                                                                                       |
| `make test-e2e`                                                                                    | **exit 0 — 47 s**, 10 Playwright tests passed (44.5 s)                                                                                                                                                                                                                                                                                           |

After the QA-driven corrections (evidence boundary and all-role verify
wording, audit visibility for export events, server-vs-DOM performance rating
wording, plus the earlier audit-event sensitivity, fresh-seed/role-id,
pagination and id-pinned-capture fixes) `make lint` and
`node scripts/manual/verify.mjs` were re-run on the final tree with the results
above; the gate result is from the same product tree.

### Determinism scope, PII and hygiene

- Determinism scope is the **fixed seeded dev DB baseline** (`tables=87
rowsum=1010 digest=b0ce71978e6ddd6b`); re-seeding regenerates password
  hashes/timestamps and changes the row digest (observed `9096d0e4e26b1248`,
  `d6813943fe17c7c5`, `24b2b0d838d6a08c`, `b0ce71978e6ddd6b`) while keeping
  `tables=87 rowsum=1010`. On a fixed database, seeds preserve existing
  role/user/employee ids; a fresh database seed assigns new random ULIDs.
  Cross-reseed digest stability is not claimed.
- PII check: only the 12 seeded demo `@example.com` emails appear; no secrets,
  database URLs, API keys, bearer tokens or long phone numbers. No real names
  or production values are present.
- Tables: 54 numbered tables per PDF (4 shared + 50 role), all rows match
  header cell counts; no malformed rows and no `:::` directive leaks from role
  chapters; figure and table numbering is automatic and consistent across
  EN/ID; every figure has alt text and a committed WebP source; bilingual
  heading anchors match exactly.
- No servers are left running at handoff; only owned files are modified in the
  working tree.
