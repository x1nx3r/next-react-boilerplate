# W9.12 HR Head manual — evidence

- Date: 2026-12-27
- Base: `8a9cb5d9934b9438cea8f080a11290a980d7c897` (`main`)
- Final delivery tip SHA: reported in the handoff.
- Role slice: W9.12 — `hr-head` (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`, demo account `hr.head@example.com`, default scope `COMPANY`); `role.json` status **published**
- Ownership respected: only `docs/manual/src/roles/hr-head/**`, `docs/manual/dist/hr-head/manual-hr-head-en.pdf`, `docs/manual/dist/hr-head/manual-hr-head-id.pdf` and `docs/manual/evidence/hr-head.md` were written. No product source, tests, configs, scripts/manual, shared docs, README, other roles or `docs/hris/32` file was modified. The git-ignored local `.env` and `src/generated/prisma` client were prepared as sandbox prerequisites and are not tracked changes.
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.

## Delivered artifacts

| Area                            | Path / result                                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role metadata                   | `docs/manual/src/roles/hr-head/role.json` — status `published`, accurate EN+ID title/summary/audience, role codes `HRIS-ROLE-003` + `LEAVE_HR_HEAD`, demo account `hr.head@example.com`                                  |
| Role conventions                | `docs/manual/src/roles/hr-head/conventions.md` (unchanged)                                                                                                                                                               |
| EN chapters                     | `docs/manual/src/roles/hr-head/en/{10-role-overview,10-screen-reference,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md`                                                                   |
| ID chapters                     | `docs/manual/src/roles/hr-head/id/{10-role-overview,10-screen-reference,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md`                                                                   |
| Skeleton placeholders removed   | `en/01-role-overview.md` and `id/01-role-overview.md` deleted after replacing with the required `10-` chapters                                                                                                           |
| Screenshot manifest             | `docs/manual/src/roles/hr-head/screenshots.json` — 45 shots (41 full desktop+mobile EN+ID shots and 4 annotated variants), all paths coverage-listed and reachable                                                       |
| Deterministic Chromium launcher | `docs/manual/src/roles/hr-head/capture-chromium.sh`                                                                                                                                                                      |
| Committed screenshot assets     | `docs/manual/src/roles/hr-head/assets/{en,id}/{desktop,mobile}/**` — 180 WebP files, 4,910,526 bytes, 8 `.annotated.webp` variants; aggregate SHA-256 `4a26bdb7587c0d2a53cc9fd01136610e273abffcba4eb522881f680ff89c9677` |
| EN PDF                          | `docs/manual/dist/hr-head/manual-hr-head-en.pdf` — 123 pages, 15,219,934 bytes, 165 bookmarks, SHA-256 `828f3eef8ec96bf2845b4c8e18cf6451609d7f1997f5b409ae3e136e5a9e8b55`                                                |
| ID PDF                          | `docs/manual/dist/hr-head/manual-hr-head-id.pdf` — 124 pages, 14,966,844 bytes, 165 bookmarks, SHA-256 `f87e2f620ab6ba265f2ac7c07f55bce8d9994b9e3e7de868c8430c30ff64153a`                                                |
| Evidence                        | `docs/manual/evidence/hr-head.md` (this file)                                                                                                                                                                            |

## Live seeded ground truth (source + running app)

- Account query on the seeded dev database: `hr.head@example.com` has two effective role assignments — system role `HRIS-ROLE-003` (`HRD / HR Admin`, `SYSTEM`) and tenant role `LEAVE_HR_HEAD` (`Leave HR Head`, `TENANT`). The distinct effective permission union is **55** tokens. `LEAVE_HR_HEAD` contains only **1** permission: `hris.leave.approve`; `HRIS-ROLE-003` already contains `hris.leave.approve` plus 54 other tokens (55 unique).
- Seeded employee: `STC-00012` (`HR Head`, `hr.head@example.com`); `STC-00003` is HR Admin (`hrd@example.com`). The dashboard and shell badge for `hr.head@example.com` render **`HRD / HR Admin`** (primary system role label) with user name `HR Head` / avatar `HH`.
- **HR Head is not an approve-only account in the seeded baseline.** It holds `hris.attendance.correction.approve` and `hris.attendance.correction.admin` via `HRIS-ROLE-003`, so it can decide attendance corrections (`/attendance/corrections` → Review → `/corrections/[correctionId]/decision`) and run bulk corrections (`/corrections/bulk`). Live session checks returned HTTP 200 for `/attendance/corrections`, `/corrections/bulk`, `/approvals`, `/people`, `/dashboard`, `/attendance/days`, `/attendance/exceptions`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/profile`, `/me/payslips`, `/reports`, `/exports`, `/performance`, `/notifications`, `/organization`, `/payroll/payslips`, `/admin/audit`, `/settings/profile`. `/admin/users`, `/admin/roles`, `/hiring/vacancies` and `/payroll` served the app `/403` redirect marker for the same session.
- Leave approval configuration: seeded `LEAVE.approval_tiers` is `["MANAGER", "HRD"]`; seeded `LEAVE_REQUEST` workflow definitions have sequential `manager` (SLA 48 h) and `hrd` (`roleCode` `HRIS-ROLE-003`, SLA 72 h, `escalateAfterHours` 96 h) steps with `allowSelfApproval: false`. `buildLeaveApprovalTierSteps` also accepts `HR_HEAD` → step `hr_head`, `roleCode` `LEAVE_HR_HEAD`, SLA 72 h. HR Head resolves the `hrd` step (holds `HRIS-ROLE-003`) and the `hr_head` step when configured (holds `LEAVE_HR_HEAD`).
- Boundaries confirmed in source/UI: HR Head lacks `hris.identity.*`, `hris.hiring.*` read/manage, `hris.payroll.period/run/adjustment/adjust/run.approve`, `hris.leave.request`, `hris.workflow.delegate`, `hris.workflow.cancel` and `hris.workflow.force_close`; it holds `hris.workflow.config` (definitions API only) and can receive active delegations from other approvers (delegated tasks appear in `/approvals` and record `delegatedFromUserId`). These facts are documented in both locales, including the explicit comparison with HR Admin and an approve-only `LEAVE_HR_HEAD` hypothetical user (not the seeded HR Head).

## Coverage matrix reconciliation

`node scripts/manual/coverage.mjs --role hr-head` reports:

- Role codes: `HRIS-ROLE-003`, `LEAVE_HR_HEAD`
- Demo account: `hr.head@example.com` (present in `prisma/seed.ts`)
- Permission tokens granted: **55**
- Reachable navigation items: **24**
- Reachable pages: **36** app pages (24 via navigation, 12 via direct guard)
- Reachable server actions: **48 of 102**
- Gaps reported by the tool: app pages without a permission token (`/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/{appearance,password,profile,security}`), 16 unguarded server actions, and 12 reachable pages not linked from navigation — all explained in the manual as existing authenticated/scoped surfaces or in-page entry points, not unexplained gaps.
- Audited reconciliation: **36** coverage app pages + **1** reachable app page omitted by coverage (`/me/attendance/corrections`, no permission token, linked from `/me/attendance`) + **3** public career-portal routes (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) = **40 page routes documented**. Actions: **48** static coverage actions + **14** exported authenticated/scoped actions + **3** inline server actions = **65** permission/authenticated reachable actions (64 with a screen/auth entry point plus API-only `convertApplicationAction`).
- Only coverage-listed paths appear in `screenshots.json`. The coverage-omitted `/me/attendance/corrections` page and the three public career-portal routes are documented textually in both locales and are deliberately absent from the manifest; `/403` is not captured by the harness.
- Dynamic routes with no seeded record (`/approvals/[id]`, `/corrections/[correctionId]/decision`, `/performance/cycles/[id]`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/careers/[tenant]/jobs/[id]`) are fully specified field-by-field and by state in the screen reference; the seeded database has no workflow instances, leave requests, attendance corrections, performance cycles or payslips, so those detail screens are not captured.

## Screenshot capture and determinism (fixed seeded baseline)

Fresh seeded dev baseline used for determinism (after removing the one interactive verification session row):

- `tables=87 rowsum=1010 digest=0acce44d03ce2b93` before and after each capture run and across both self-test runs.
- The frozen-clock harness was used unchanged: browser clock `2026-01-01T00:00:00.000Z`, timezone UTC, light theme, `color-theme=default`, reduced motion, animations disabled, stable-frame wait, seeded demo data only. The self-test starts its own production server with `scripts/manual/lib/frozen-clock.cjs` preloaded and `MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z` on free port 3000 (frozen server-rendered `As of` fields).
- Initial full manifest capture: **172 image results, 0 failed**, producing **180 WebP files** (41 plain shots × 4 variants = 164; 4 annotated shots × 2 locales = 8 base + 8 `.annotated.webp` variants = 16). All 180 files are committed under `assets/**`; the build reads committed assets, not `.manus`.
- Self-test command:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/hr-head/capture-chromium.sh \
  node scripts/manual/capture.mjs --self-test --role hr-head --keep-temp
```

- Self-test result: **PASS — 180 file(s) compared, 180 identical SHA-256 hash(es), 0 failed**, wall ~650 s (started 10:33:34 UTC, finished 10:44:24 UTC).
  - Run 1: 172 image(s), 0 failure(s), DB before/after `tables=87 rowsum=1010 digest=0acce44d03ce2b93`.
  - Run 2: 172 image(s), 0 failure(s), DB before/after `tables=87 rowsum=1010 digest=0acce44d03ce2b93`.
  - Both runs' 180 files were compared against the committed `assets/**` files: **0 mismatches, 0 missing**.
- `capture-chromium.sh` execs `/opt/chromium/chrome "$@"` with `--no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning --num-raster-threads=1 --disable-partial-raster`, used through the documented `PLAYWRIGHT_CHROMIUM_EXECUTABLE` override for pixel-identical captures.
- Fixed-baseline determinism scope: byte-identical captures are proven for this unchanged seeded dev DB baseline. A later `make db-seed` regenerates password hashes and timestamps and therefore changes the row-content digest; all 87 table row counts remain identical (`rowsum=1010`, counts hash `2259aec3d2511b30`). Cross-reseed byte equality is explicitly out of scope.
- Committed asset inventory:
  | Directory           | Files                         | Bytes         |
  | ------------------- | ----------------------------- | ------------- |
  | `assets/en/desktop` | 47                            | 1,773,774     |
  | `assets/en/mobile`  | 43                            | 675,922       |
  | `assets/id/desktop` | 47                            | 1,780,734     |
  | `assets/id/mobile`  | 43                            | 680,096       |
  | **Total**           | **180** (8 `.annotated.webp`) | **4,910,526** |

### Screenshot manifest (45 shots)

| #   | Shot                                 | Path                                                | Annotations |
| --- | ------------------------------------ | --------------------------------------------------- | ----------- |
| 1   | `dashboard`                          | `/dashboard`                                        | —           |
| 2   | `people-directory`                   | `/people`                                           | —           |
| 3   | `people-new`                         | `/people/new`                                       | —           |
| 4   | `people-profile`                     | `/people/01MAVEZR463V0ENNAVV92SC3X1?tab=profile`    | —           |
| 5   | `people-timeline`                    | `/people/01MAVEZR463V0ENNAVV92SC3X1?tab=timeline`   | —           |
| 6   | `people-documents`                   | `/people/01MAVEZR463V0ENNAVV92SC3X1?tab=documents`  | —           |
| 7   | `people-onboarding`                  | `/people/01MAVEZR463V0ENNAVV92SC3X1?tab=onboarding` | —           |
| 8   | `organization-tree`                  | `/organization`                                     | —           |
| 9   | `organization-positions`             | `/organization?tab=positions`                       | —           |
| 10  | `organization-masters`               | `/organization?tab=masters`                         | —           |
| 11  | `attendance-sites`                   | `/attendance`                                       | —           |
| 12  | `attendance-shifts`                  | `/attendance?tab=shifts`                            | —           |
| 13  | `attendance-schedules`               | `/attendance?tab=schedules`                         | —           |
| 14  | `attendance-days`                    | `/attendance/days`                                  | —           |
| 15  | `attendance-exceptions`              | `/attendance/exceptions`                            | —           |
| 16  | `attendance-corrections`             | `/attendance/corrections`                           | —           |
| 17  | `corrections-bulk`                   | `/corrections/bulk`                                 | —           |
| 18  | `my-attendance`                      | `/me/attendance`                                    | —           |
| 19  | `my-leave`                           | `/me/leave`                                         | —           |
| 20  | `my-profile`                         | `/me/profile`                                       | —           |
| 21  | `my-payslips`                        | `/me/payslips`                                      | —           |
| 22  | `approvals`                          | `/approvals`                                        | —           |
| 23  | `notifications`                      | `/notifications`                                    | —           |
| 24  | `payroll-payslips`                   | `/payroll/payslips`                                 | —           |
| 25  | `performance-cycles`                 | `/performance`                                      | —           |
| 26  | `performance-my`                     | `/performance/my`                                   | —           |
| 27  | `performance-team`                   | `/performance/team`                                 | —           |
| 28  | `performance-competency-gaps`        | `/performance/competency`                           | —           |
| 29  | `performance-competency-frameworks`  | `/performance/competency?tab=frameworks`            | —           |
| 30  | `performance-competency-mappings`    | `/performance/competency?tab=mappings`              | —           |
| 31  | `performance-development`            | `/performance/development`                          | —           |
| 32  | `performance-career`                 | `/performance/career`                               | —           |
| 33  | `reports`                            | `/reports`                                          | —           |
| 34  | `report-employee-directory`          | `/reports/employee.directory`                       | —           |
| 35  | `report-leave-balances`              | `/reports/leave.balances`                           | —           |
| 36  | `exports`                            | `/exports`                                          | —           |
| 37  | `audit`                              | `/admin/audit`                                      | —           |
| 38  | `settings-profile`                   | `/settings/profile`                                 | —           |
| 39  | `settings-password`                  | `/settings/password`                                | —           |
| 40  | `settings-appearance`                | `/settings/appearance`                              | —           |
| 41  | `settings-security`                  | `/settings/security`                                | —           |
| 42  | `dashboard-annotated-desktop`        | `/dashboard`                                        | yes         |
| 43  | `dashboard-annotated-mobile`         | `/dashboard`                                        | yes         |
| 44  | `people-directory-annotated-desktop` | `/people`                                           | yes         |
| 45  | `attendance-sites-annotated-desktop` | `/attendance`                                       | yes         |

## Manual build, PDFs and verification

### PDF build

```sh
node scripts/manual/build.mjs --role hr-head
# built docs/manual/dist/hr-head/manual-hr-head-en.pdf — 123 pages, 14863 KB, 165 bookmarks, 14376 ms
# built docs/manual/dist/hr-head/manual-hr-head-id.pdf — 124 pages, 14616 KB, 165 bookmarks, 14403 ms
```

`make manual-build-all` also exited 0 (14 PDFs in 159,235 ms), rebuilding all published roles; only the two new `dist/hr-head` PDFs are untracked artifacts and every other role's committed PDF was unchanged.

### Deterministic rebuild and role verification

```sh
node scripts/manual/verify.mjs --role hr-head
# ok - hr-head deterministic rebuild en byte-identical (828f3eef8ec9…)
# ok - hr-head deterministic rebuild id byte-identical (f87e2f620ab6…)
# verify: 1963 checks passed, 0 failed
```

### All-role verification

```sh
node scripts/manual/verify.mjs
# verify: 12264 checks passed, 0 failed
```

### PDF content checks

- Both PDFs: A4 page boxes, 123/124 pages, 165 bookmarks each with in-range pages, TOC page numbers resolved from outline, tagged structure/language `en`/`id`, embedded Inter + Instrument Serif, normalized deterministic metadata, internal links only.
- Numbering: **37** numbered tables in each locale, sequential `Table 1`–`Table 37` / `Tabel 1`–`Tabel 37`; **45** numbered figures each, sequential `Figure 1`–`Figure 45` / `Gambar 1`–`Gambar 45`; 45 embedded images and 45 alt-text entries each.
- Table hygiene: all Markdown table rows match their header cell counts (0 malformed rows); no rendered directive leaks — the only literal `:::` text in either PDF is the shared screenshot-conventions chapter's Markdown code example (2 lines), with zero `:::` leaks from HR Head chapters.
- PII hygiene: only seeded `@example.com` demo emails appear; no secrets, database URLs, API keys, bearer tokens or long phone numbers.

## Project gate

Exact gate command:

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- First execution exited 0 but took **384 s** while the shared host load average was above 11 (cold caches; no failing check). A single rerun of the exact same command exited **0 in 172 s (< 300 s)**:
  - `make db-start`: postgres ready on `127.0.0.1:5432`.
  - `make db-migrate`: no pending migrations; `make db-seed`: `Seed complete: 100 permissions, 12 roles, 12 demo users.`
  - `make lint`: ESLint passed; `i18n OK: 3008 keys across en, id.`; Prettier matched; `tsc --noEmit` passed.
  - `make test`: 126 passed test files, 1116 passed tests, duration 86.95 s.
  - `npm run build`: Next.js 16.4.6 compiled in 36.1 s, TypeScript in 6.6 s, production build succeeded.

## Second `make test` and DB baseline

Dev DB snapshot immediately before and after the second `make test`:

- Before: `tables=87 rowsum=1010 digest=f60a9bb8deda5002 counts=2259aec3d2511b30`
- After: `tables=87 rowsum=1010 digest=f60a9bb8deda5002 counts=2259aec3d2511b30` — identical counts across all 87 tables.
- `make test` exit 0, elapsed 99 s: 126 passed test files, 1116 passed tests, duration 98.76 s.

## E2E

```sh
make test-e2e
# exit 0, elapsed 40 s; 10 passed (38.9 s) on next_boilerplate_test port 3100
```

Dev DB snapshot after E2E remained `tables=87 rowsum=1010 digest=f60a9bb8deda5002 counts=2259aec3d2511b30`. No servers remain on ports 3000/3100.
