# 39 — Evidence and completion index

Final inventory of the delivered HRIS on main `c009d878ab99cbcf4d38b17021ef19fcda343dc0`
(W8.A security hardening merged; all delivery-plan waves and hardening slices
merged). Counts below were re-verified against the tree during W8.E; historical
pre-flight evidence docs remain point-in-time records of their own slice runs.

## 1. Verified inventory (W8.E)

| Item                        | Verified value                                                                                                                                                                                                                                                                                         | Check                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Route handlers (`route.ts`) | 184 total: 181 `/api/v1`, 1 `/api/internal/jobs/run`, 1 `/api/health`, 1 `/api/auth/[...all]`                                                                                                                                                                                                          | `find src/app -name route.ts \| wc -l`; `find src/app/api/v1 -name route.ts \| wc -l`                        |
| Pages (`page.tsx`)          | 64 total: 52 authenticated `(app)`, 6 auth, 1 marketing, 3 careers, `/403`, `/payslips/[id]`                                                                                                                                                                                                           | `find src/app -name page.tsx \| wc -l`                                                                       |
| Permission tokens           | 100 registry entries                                                                                                                                                                                                                                                                                   | `grep -c '^    key:' src/lib/identity/permission-registry.ts` (100)                                          |
| Seeded roles                | 12: 11 system (`HRIS-ROLE-001..011`) + tenant custom `LEAVE_HR_HEAD`                                                                                                                                                                                                                                   | `src/lib/identity/permission-registry.ts` `SYSTEM_ROLE_SEEDS` + `LEAVE_HR_HEAD_ROLE`; seed                   |
| Demo users                  | 12 seeded accounts (password `password`)                                                                                                                                                                                                                                                               | `prisma/seed.ts` `demoUsers`                                                                                 |
| i18n keys                   | 3005 leaf keys in `src/messages/en.json` and 3005 in `src/messages/id.json`                                                                                                                                                                                                                            | recursive leaf count + `npm run check:i18n`                                                                  |
| Report keys                 | 13: `employee.directory`, `employee.headcount`, `attendance.recap`, `leave.balances`, `leave.recap`, `payroll.summary`, `payroll.variance`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`, `performance.competency_gap`, `identity.access_review`, `audit.events`          | `grep -c '^    key:' src/lib/reporting/catalog.ts` (13 definition keys)                                      |
| Registered jobs             | 13: `outbox.dispatch`, `idempotency.cleanup`, `notification.retry`, `people.import`, `export.process`, `export.expire`, `workflow.sla`, `leave.accrual`, `workflow.retryCompletions`, `employment.applyScheduledEvents`, `attendance.missingPunch`, `hiring.expireOffers`, `hiring.interviewReminders` | `grep -c 'registerJob(' src/lib/platform/jobs/builtins.ts` (13)                                              |
| Migrations                  | 8: `20261112031819_init`, `20261222220933_hris_foundation`, `20261224000000_hiring_w4b`, `20261225000000_reporting_html_format`, `20261225000001_report_export_origin`, `20261227000000_identity_link_person_employee`, `20261228000000_person_purge_fields`, `20261229000000_reporting_query_indexes` | `ls prisma/migrations`                                                                                       |
| Upload boundary             | `DOCUMENTS.max_upload_mb` = 10 MB; `next.config.ts` `experimental.proxyClientMaxBodySize = "11mb"` (W2.6 exception)                                                                                                                                                                                    | `src/lib/platform/config.ts`, `next.config.ts`, `docs/adr/0016-upload-body-cap-and-tooling-config-freeze.md` |
| Unit test files             | 121 `*.test.ts(x)` files under `tests/unit`; 3 Playwright specs under `tests/e2e` (1065 tests at W8.A merge)                                                                                                                                                                                           | `make test`, `make test-e2e`                                                                                 |

## 2. Slice and wave completion

| Wave                      | Delivered scope                                                                                         | Status    | Evidence notes                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| Wave 0 — platform         | Tenancy, identity/RBAC, audit, idempotency, outbox, jobs, workflows, documents, notifications, admin UI | Delivered | Core unit/DB suites under `tests/unit`; seed verified by `make db-seed`    |
| Wave 1 — HRIS core        | People, organization/masters, employment events, onboarding, import/export, UI                          | Delivered | `tests/unit/people-*`, `organization-*`, `onboarding-*`                    |
| Wave 2 — attendance/leave | Sites/shifts/schedules, punches, corrections, leave, UI                                                 | Delivered | W2.6 pre-flight evidence `37-w2-6-preflight-evidence.md`                   |
| Wave 3 — payroll          | Components/compensation, periods/runs/calc, verification/finalize, adjustments, UI                      | Delivered | `tests/unit/payroll-*`                                                     |
| Wave 4 — hiring           | Vacancies/portal, candidates/applications, interviews/scorecards/offers, UI                             | Delivered | W4.B `33-w4-b-preflight-evidence.md`; W4.C `34-w4-c-preflight-evidence.md` |
| Wave 5 — performance      | Cycles/goals/assessments, competency/development/career, UI                                             | Delivered | `tests/unit/performance-*`                                                 |
| Wave 6 — reporting        | 13 report keys, export pipeline, saved views/export center                                              | Delivered | W6.A `35-w6-a-preflight-evidence.md`; W6.B `36-w6-b-preflight-evidence.md` |
| W7.1 hardening            | Audit redaction, error mapping, CSP/Permissions-Policy, export masking                                  | Delivered | `34-w7-1-preflight-evidence.md`                                            |
| W8.A security hardening   | Origin/CSRF checks, session DB check, rate limits, signed token boundary, idempotent routes/jobs, CSP   | Delivered | `38-w8a-security-hardening.md`                                             |
| W8.E docs                 | Architecture/runbook/spec reconciliation and evidence index                                             | Delivered | `41-w8e-docs-reconciliation.md`                                            |

## 3. Evidence document index

| Document                                                         | Slice / purpose                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| [`32-qa-preflight-checklist.md`](32-qa-preflight-checklist.md)   | Master-owned QA pre-flight checklist (unmodified)             |
| [`33-w4-b-preflight-evidence.md`](33-w4-b-preflight-evidence.md) | W4.B hiring: interviews, scorecards, offers, conversion       |
| [`34-w4-c-preflight-evidence.md`](34-w4-c-preflight-evidence.md) | W4.C hiring UI, pipeline board, career portal, navigation     |
| [`34-w7-1-preflight-evidence.md`](34-w7-1-preflight-evidence.md) | W7.1 security and consistency hardening                       |
| [`35-w6-a-preflight-evidence.md`](35-w6-a-preflight-evidence.md) | W6.A reporting catalog, scoped queries, export pipeline       |
| [`36-w6-b-preflight-evidence.md`](36-w6-b-preflight-evidence.md) | W6.B reports UI, saved views, export job center               |
| [`37-w2-6-preflight-evidence.md`](37-w2-6-preflight-evidence.md) | W2.6 attendance/leave UI, attachment boundary, proxy body cap |
| [`38-w8a-security-hardening.md`](38-w8a-security-hardening.md)   | W8.A security & RBAC boundary hardening evidence              |
| [`41-w8e-docs-reconciliation.md`](41-w8e-docs-reconciliation.md) | W8.E docs reconciliation record and verification checks       |

The evidence docs keep their original point-in-time test counts and timings;
use the verified inventory above for the final delivered tree.

## 4. Verification commands

```bash
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
make test          # second run; dev DB row counts must stay identical
make test-e2e      # Playwright on next_boilerplate_test, port 3100
```

Operational procedures (setup, jobs/cron, storage, backup, troubleshooting)
are in [`40-ops-runbook.md`](40-ops-runbook.md).
