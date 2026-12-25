# 41 — W8.E architecture docs, runbook and final reconciliation

- **Slice:** W8.E documentation hardening (architecture docs, ops runbook,
  final spec reconciliation).
- **Branch:** `w8-e-docs-reconciliation`
- **Base:** main `c009d878ab99cbcf4d38b17021ef19fcda343dc0` (W8.A security
  hardening merged; all delivery-plan waves and hardening slices merged).
- **Scope:** documentation only. No product code, tests, schema, migration,
  message catalogue or tooling configuration changes.
  `docs/hris/32-qa-preflight-checklist.md` is untouched.

## 1. What changed

- Added [`39-evidence-and-completion-index.md`](39-evidence-and-completion-index.md):
  verified final inventory, wave/slice completion matrix, evidence document
  index and verification commands.
- Added [`40-ops-runbook.md`](40-ops-runbook.md): prerequisites/env, setup,
  migrate/seed, dev/start, dev and test databases, job runner/cron invocation,
  storage and signed-download flow, backup/restore and troubleshooting.
- Added `docs/adr/0016-upload-body-cap-and-tooling-config-freeze.md`: records
  the W2.6 `experimental.proxyClientMaxBodySize: "11mb"` exception for the
  10 MB `DOCUMENTS.max_upload_mb` limit and the tooling-config freeze; indexed
  from `docs/adr/README.md`.
- Reconciled `docs/hris/`:
  - `README.md` — complete reading order including 32–41 and evidence docs.
  - `00-build-spec.md` — API route-handler locations/counts and doc links.
  - `02-identity-rbac.md` — 12 seeded roles (11 system + `LEAVE_HR_HEAD`),
    100 permission tokens.
  - `03-platform.md` — 13 registered job names; outbox consumer table matches
    `registerBuiltInConsumers()`; 10 MB upload limit and 11 MB proxy headroom.
  - `10-module-hris-core.md` — reporting-assignment route reference; contract
    alert job marked not registered in v1.
  - `11-module-attendance-leave.md` — `/api/v1/leave/types` and alias route
    families; delivered screens.
  - `12-module-payroll.md` — removed nonexistent `/api/v1/payroll/data-policy`
    and `/financial-controls` endpoints; policy metadata is config + tokens
    (matched in `90-pack-deviations.md` R-20).
  - `13-module-hiring.md` — canonical `/api/v1/hiring/*` routes, alias scope,
    `Candidate.externalSubject` link, public apply/respond paths.
  - `15-module-reporting.md` — explicit 13 report keys and corrected
    `identity.access_review` permission.
  - `20-ui-and-navigation.md` — 64-page route map, actual dashboard login
    behavior, and §1 sidebar table matching `src/config/navigation.ts`
    (Users/Roles/Access/Audit only under Admin; Attendance under People;
    Positions/Masters/Onboarding are tabs; My performance under Performance;
    Reports separate from Payroll).
  - `30-delivery-plan.md` — link to completion index.
- Runbook accuracy follow-up: corrected `40-ops-runbook.md` upload backup/
  restore to extract into the configured `UPLOAD_DIR` parent (relative and
  absolute paths), made the document/export download-token bullets state the
  required `Idempotency-Key`/`client_request_id` and
  `{ data: { url, expiresAt } }` envelope, and listed env vars accurately per
  `src/lib/env.ts` (required vs defaulted/optional).
- Reconciled root docs to the delivered system: `README.md`,
  `docs/architecture.md`, `docs/routes-reference.md` (accurate page/API tables
  and counts), `docs/auth-and-rbac.md`, `docs/users-and-roles.md`,
  `docs/settings.md`, `docs/internationalization.md` and `docs/demo-guide.md`.
- Rebased onto `c009d878` (W8.A merged): preserved
  `docs/hris/38-w8a-security-hardening.md`, renamed this slice's evidence index
  to `39-evidence-and-completion-index.md`, and folded W8.A facts (job-runner
  idempotency key, origin/session/rate-limit hardening) into the runbook,
  architecture, routes and auth docs.

## 2. Verified facts (grep/count checks against code)

All checks were run from the repository root during this slice:

| Fact                        | Verified result                                                                                           | Command / source                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Route handlers (`route.ts`) | 184 total; 181 `/api/v1`, 1 internal, 1 health, 1 auth                                                    | `find src/app -name route.ts \| wc -l`; `find src/app/api/v1 -name route.ts \| wc -l`                             |
| Pages (`page.tsx`)          | 64 total (52 `(app)` + 6 auth + 1 landing + 3 careers + `/403` + `/payslips/[id]`)                        | `find src/app -name page.tsx \| wc -l`                                                                            |
| Permission tokens           | 100                                                                                                       | `grep -c '^    key:' src/lib/identity/permission-registry.ts`                                                     |
| Seeded roles / demo users   | 12 roles / 12 demo users                                                                                  | `make db-seed` output: `100 permissions, 12 roles, 12 demo users`                                                 |
| i18n keys                   | 3005 in `en.json`, 3005 in `id.json`                                                                      | `npm run check:i18n` -> `i18n OK: 3005 keys across en, id.`                                                       |
| Report keys                 | 13                                                                                                        | `grep -c '^    key:' src/lib/reporting/catalog.ts`                                                                |
| Registered jobs             | 13                                                                                                        | `grep -c 'registerJob(' src/lib/platform/jobs/builtins.ts`                                                        |
| Migrations                  | 5                                                                                                         | `ls prisma/migrations` (`init`, `hris_foundation`, `hiring_w4b`, `reporting_html_format`, `report_export_origin`) |
| W2.6 proxy exception        | `experimental.proxyClientMaxBodySize: "11mb"`; `max_upload_mb` 10 MB; route guard 10 MB + 64 KB           | `next.config.ts`, `src/lib/platform/config.ts`, `src/app/api/v1/leave/attachments/route.ts`                       |
| Evidence docs indexed       | 7 slice evidence docs (`33`, `34-w4-c`, `34-w7-1`, `35`, `36`, `37`, `38-w8a`) + protected `32` checklist | `ls docs/hris/*preflight*.md docs/hris/38-w8a-security-hardening.md`                                              |
| Unit / E2E files            | 121 `*.test.ts(x)` / 3 Playwright specs                                                                   | `make test`; `make test-e2e`                                                                                      |
| W8.A main hardening         | Base `c009d878`; job runner requires idempotency key; origin/session/rate-limit checks present            | `docs/hris/38-w8a-security-hardening.md`, `src/app/api/internal/jobs/run/route.ts`                                |

## 3. Verification record

- Gate command
  `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`:
  **exit 0** in 178s on final tree after W8.A merge (i18n 3005 keys, 121 test
  files / 1065 tests passed, production build compiled successfully).
- Separate second `make test`: **exit 0** — 121 files / 1065 tests passed; dev
  database counts identical before/after (`users=12`, `roles=12`,
  `permissions=100`, `employees=12`, `employments=12`, `attendance_days=0`,
  `leave_requests=0`, `payroll_runs=0`).
- `make test-e2e`: **exit 0** — 10 Playwright tests passed on
  `next_boilerplate_test` (port 3100).
- `git diff origin/main -- docs/hris/32-qa-preflight-checklist.md` — empty
  (protected checklist untouched).
- `git diff origin/main -- docs/hris/38-w8a-security-hardening.md` — empty
  (W8.A evidence preserved).
- `git diff origin/main -- tests next.config.ts package.json package-lock.json
tsconfig.json eslint.config.mjs vitest.config.ts playwright.config.ts
prisma7.config.ts` — empty (docs-only boundary; tooling identical to main;
  W2.6 `proxyClientMaxBodySize` remains the pre-existing main setting).
- Backup/restore commands in `40-ops-runbook.md` exercised with a temp-dir
  mock for both relative (`./var/uploads`) and absolute `UPLOAD_DIR` paths
  (archive/remove/extract created the files under the configured directory).
- Committed clean on `w8-e-docs-reconciliation`; head SHA reported in the
  delivery handoff.

## 4. Follow-up / known limits

- Evidence docs `33`–`37` and `38-w8a` retain their point-in-time test
  counts/timings; the current inventory is in
  `39-evidence-and-completion-index.md`.
- The contract-alert/probation-alert/effective-revocation jobs and separate
  payroll data-policy/financial-controls endpoints described by the original
  spec are not registered/exposed in v1 and are now documented as such rather
  than invented.
