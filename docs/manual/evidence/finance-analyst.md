# W9.9 Finance Analyst manual — evidence

- Date: 2026-12-27
- Base: `main` @ `8a9cb5d9934b9438cea8f080a11290a980d7c897` (includes W9.0c fixed frozen-clock preload). The final delivery tip is reported in the handoff.
- Role slice: W9.9 — `finance-analyst` (`HRIS-ROLE-009`, `finance@example.com`, scope `COMPANY`); `role.json` status **published**
- Ownership path: `docs/manual/src/roles/finance-analyst/**`, `docs/manual/dist/finance-analyst/**`, `docs/manual/evidence/finance-analyst.md`.
- Diff vs base: only owned paths — role chapters/assets/manifest/role metadata, the two dist PDFs, and this evidence file. No scripts, shared chapters/styles/fonts, other roles, product code, tests, configs or `docs/hris/32` were modified.
- Environment: Node v24.24.0, npm 11.21.3, Chromium `/opt/chromium/chrome` 154.0.8037.92, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.
- Product setup before the gate: `make env` (generated `BETTER_AUTH_SECRET`) and `npm run db:generate` (generated Prisma client into ignored `src/generated/prisma`) were run once after checkout, then `make db-migrate` + `make db-seed`.

## Delivered artifacts

| Area                  | Path                                                                                   | Notes                                                                                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters           | `docs/manual/src/roles/finance-analyst/en/10-role-overview.md` … `18-faq-and-index.md` | 9 chapters replacing the `01` skeleton (deleted); 34 figures, 50 role tables + 4 shared tables = 54 numbered tables                                                                                                                                     |
| ID chapters           | `docs/manual/src/roles/finance-analyst/id/10-role-overview.md` … `18-faq-and-index.md` | Matching anchors, figure order, table order and counts (34 figures, 54 tables)                                                                                                                                                                          |
| Role metadata         | `docs/manual/src/roles/finance-analyst/role.json`                                      | Status `published`; final EN/ID title, summary and audience                                                                                                                                                                                             |
| Screenshot manifest   | `docs/manual/src/roles/finance-analyst/screenshots.json`                               | 33 shots: 20 base (desktop+mobile, EN+ID = 80 image reports) + 13 annotated (desktop, EN+ID = 26 image reports); total 106 image reports, 132 WebP files with annotated variants                                                                        |
| Capture wrapper       | `docs/manual/src/roles/finance-analyst/assets/chromium-wrapper.sh`                     | Executes `/opt/chromium/chrome --disable-partial-raster "$@"`; used through the documented `PLAYWRIGHT_CHROMIUM_EXECUTABLE` hook for deterministic captures (see below)                                                                                 |
| Committed screenshots | `docs/manual/src/roles/finance-analyst/assets/screenshots/<locale>/<viewport>/*.webp`  | **132 tracked WebP files**, 4,734,156 bytes (4.7 MB); aggregate content SHA-256 `4b58b060a8763809158dabaa91ea8c4f85fe00eea0e270d88b0f2254e274d45f` (sorted relative path bytes + file bytes); figures reference these committed assets, never the cache |
| EN PDF                | `docs/manual/dist/finance-analyst/manual-finance-analyst-en.pdf`                       | 100 pages, 13,195,974 bytes, 116 bookmarks, 34 figures, 54 tables; SHA-256 `0191cec515d7db288c2cb14f4e180a9c501cda2e59a4aae4d2b97acb639c9cc1`                                                                                                           |
| ID PDF                | `docs/manual/dist/finance-analyst/manual-finance-analyst-id.pdf`                       | 102 pages, 13,106,521 bytes, 116 bookmarks, 34 figures, 54 tables; SHA-256 `d701c64f6c09efa479a2c0486af254f6b7a1a8456f9a5544a89cc2991c24ec93`                                                                                                           |
| Evidence              | `docs/manual/evidence/finance-analyst.md`                                              | this file                                                                                                                                                                                                                                               |

Figure directives reference `src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"`
under the role assets directory. The ignored cache directories
`.manus/manual/screenshots`, `.manus/manual/build` and all temporary probe
scripts were removed before the final verification; the build consumes only
committed assets and two consecutive rebuilds are byte-identical.

### Screenshot determinism for a fixed seeded DB baseline

Determinism is defined on one unchanged seeded dev database baseline. The
recorded capture baseline was **tables=87 rowsum=1010 digest
`24b2b0d838d6a08c`**. A later `make db-seed` re-seed preserves existing
role/user/employee ids (the seed uses `findFirst`/`update`/`upsert`; for
example `HRIS-ROLE-009` keeps id `01MAVF6JCMWPHB02D6B1GNENQ0`) but regenerates
password hashes and timestamps, so the row digest changes between seeds (for
example earlier seeds produced `9096d0e4e26b1248` and `d6813943fe17c7c5`)
while `tables=87 rowsum=1010` stays constant; the screenshots are asserted
against the recorded fixed baseline, not across re-seeds. Screenshots contain
only seeded demo data.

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

- Frozen-clock capture produced **106 image reports / 132 WebP files, 0 failed**
  (log birth 13:43:42 → mtime 13:49:09 UTC, wall 327 s); one auth session row
  created by capture was deleted in `finally`; DB baseline before and after was
  identical (`tables=87 rowsum=1010 digest=24b2b0d838d6a08c`).
- `node scripts/manual/capture.mjs --self-test --role finance-analyst` (own
  frozen-clock server): **PASS — 132 files compared, 132 identical SHA-256
  hashes, 0 failed**; wall 644 s (log birth 13:50:14 → mtime 14:00:58 UTC).
  Both runs reported `106 image(s), 0 failure(s)`, DB baseline identical
  before/after both runs and across both runs (`tables=87 rowsum=1010 digest
24b2b0d838d6a08c`). All 132 self-test hashes were matched against the
  committed WebP files: **132/132 matched**, 0 missing, 0 mismatched.

### Screens captured and omissions

Captured paths are all coverage-listed: `/dashboard`, `/notifications`,
`/payroll`, `/payroll/payslips`, `/reports`, `/reports/employee.headcount`,
`/reports/payroll.summary`, `/reports/payroll.variance`,
`/reports/performance.rating_distribution`, `/reports/identity.access_review`,
`/reports/audit.events`, `/exports`, `/admin/users`, `/admin/roles`,
`/admin/roles/01MAVF6JCMWPHB02D6B1GNENQ0` (seeded `HRIS-ROLE-009` detail; role
ids are ULIDs created once and preserved by subsequent seeds), `/admin/audit`,
`/settings/profile`, `/settings/password`, `/settings/appearance`,
`/settings/security` (desktop + mobile, EN + ID), plus annotated desktop
variants for 13 list/report screens. No coverage-omitted page is in the
manifest and no error-boundary image is captured.

Omitted coverage-listed routes (documented textually in chapters 11 and 15):
`/me/payslips` (the page also requires `hris.self.read`, which the role lacks,
so it redirects to `/403`), and `/payroll/runs/[id]`, `/payroll/payslips/[id]`,
`/payslips/[id]` (no seeded runs/payslips; unknown IDs render 404).
`/reports/[key]` is represented by its six concrete report paths. `/403` and
404 error boundaries are intentionally not captured.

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
screen reference with states for all 19 routes plus the three dynamic-route
screens; the finance sign-off and payout workflows with separation-of-duties,
amount equality, audit events (`FINANCE_SIGN_OFF`, `PAYROLL_RUN_PAID`,
`PAYROLL_PAYMENT_FAILED`) and `payroll.payment.recorded`; the report catalog
(6 visible reports), allowed filters, columns, masking (`Rating` only),
saved-view rules (private only), export eligibility/request/download
(`employee.headcount` and `identity.access_review` only; sensitive reports
disabled) and 300-second signed download tokens; company data scope and
masking; validation/error codes (403, 404, payroll, reporting, export,
self-service); notifications, audit/identity reads, workflow and notification
boundaries; forbidden/out-of-scope quick reference; FAQ, role glossary,
permission index and master screen index. Audit-event sensitivity is documented
as implemented: `EXPORT_REQUESTED` is written with
`sensitive: definition.sensitive ?? false` (false for the two non-sensitive
reports this role can export), while `FINANCE_SIGN_OFF`, `PAYROLL_RUN_PAID`,
`PAYROLL_PAYMENT_FAILED`, `PAYSLIP_ACCESSED` and `PAYROLL_RUN_FINALIZED` are
sensitive. Seeded figures: 12 users, 12 roles, 12 employees, 3 tenants/companies,
5 organization units, 1 `employee.headcount` row, 9 `identity.access_review`
rows, 0 rows for the other four reports, 0 periods/runs/payslips/audit
events/notifications/exports/saved views.

### Verification results

| Command                                                                                            | Result                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/manual/verify.mjs --role finance-analyst`                                            | **exit 0 — 1854 checks passed, 0 failed**; deterministic rebuild EN byte-identical (`0191cec515d7…`) and ID byte-identical (`d701c64f6c09…`) against committed PDFs, run without the screenshot cache |
| `node scripts/manual/verify.mjs` (all roles)                                                       | **exit 0 — 12155 checks passed, 0 failed**                                                                                                                                                            |
| Gate `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **exit 0 — 272 s** (lint ESLint + i18n + Prettier + TypeScript passed; 126 test files / 1116 tests passed; seed `100 permissions, 12 roles, 12 demo users`; Next build compiled)                      |
| Second `make test`                                                                                 | **exit 0 — 137 s**, 126 files / 1116 tests passed; dev DB snapshot identical before/after: `tables=87 rowsum=1010 digest=d6813943fe17c7c5`                                                            |
| `make test-e2e`                                                                                    | **exit 0 — 47 s**, 10 Playwright tests passed (44.5 s)                                                                                                                                                |

After the QA-driven documentation corrections (audit-event sensitivity,
role-id/reseed wording, pagination strings, and the added role-detail capture)
`make lint` and `node scripts/manual/verify.mjs` were re-run on the final tree
with the results above; the gate result is from the same product tree.

### Determinism scope, PII and hygiene

- Determinism scope is the **fixed seeded dev DB baseline** (`tables=87
rowsum=1010 digest=24b2b0d838d6a08c`); re-seeding regenerates password
  hashes/timestamps while preserving existing role/user/employee ids, and
  changes the row digest (`9096d0e4e26b1248`, `d6813943fe17c7c5`,
  `24b2b0d838d6a08c` observed) while keeping `tables=87 rowsum=1010`.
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
