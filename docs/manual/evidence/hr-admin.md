# W9.3 HR Admin manual — evidence {#w9-3-hr-admin-evidence}

- Date: 2026-12-26
- Branch: `w9-3-manual-hr-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382` (W9.0 manual foundation)
- Role: HR Admin (`HRIS-ROLE-003`), demo account `hrd@example.com`, default scope `COMPANY`
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`
- Ownership respected: only `docs/manual/src/roles/hr-admin/**`, `docs/manual/dist/hr-admin/**`, and `docs/manual/evidence/hr-admin.md` were written. No application, shared manual, script, schema, migration, test or Makefile file was modified.

## Delivered artifacts

| Area                          | Path / result                                                                                                                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata                 | `docs/manual/src/roles/hr-admin/role.json` (accurate EN+ID summary/audience; `baseVersion` `W9.0`; `status` kept `skeleton` — see foundation note below)                                        |
| Role conventions              | `docs/manual/src/roles/hr-admin/conventions.md` (unchanged)                                                                                                                                     |
| EN chapters                   | `docs/manual/src/roles/hr-admin/en/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`       |
| ID chapters                   | `docs/manual/src/roles/hr-admin/id/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`       |
| Skeleton placeholders removed | `en/01-role-overview.md`, `id/01-role-overview.md` deleted after replacing with the required `10-...` chapters                                                                                  |
| Screenshot manifest           | `docs/manual/src/roles/hr-admin/screenshots.json` (46 shots: 42 full desktop+mobile EN+ID shots and 4 annotated variants)                                                                       |
| Captured screenshot cache     | `.manus/manual/screenshots/hr-admin/<locale>/<viewport>/<name>.webp` — 184 WebP files (176 capture results + 8 `.annotated.webp` variants) for 176 successful shot renders; cache is gitignored |
| EN PDF                        | `docs/manual/dist/hr-admin/manual-hr-admin-en.pdf` — 119 pages, 15,503,283 bytes, SHA-256 `6b8b2e31a87de26f554538887ac730c86c9deaf3197364ecfca8db586c887122`                                    |
| ID PDF                        | `docs/manual/dist/hr-admin/manual-hr-admin-id.pdf` — 119 pages, 15,165,753 bytes, SHA-256 `0dba667f160c8d074b151b6957db59a4c49451cfcda23d1f53c6b872ce3c7aa8`                                    |
| Evidence                      | `docs/manual/evidence/hr-admin.md` (this file)                                                                                                                                                  |

### Foundation note on `role.json` status

`scripts/manual/verify.mjs` (`make manual-verify`) enforces `status === "skeleton"` for every one of the 12 `SLICE_ROLE_IDS`, and its sample-role assertions are hard-coded to `sample-role`. Changing `hr-admin` to `published` makes `make manual-verify` fail on the source-layout check. Because W9.0 owns `scripts/manual/**` and shared files and this slice may not edit them, `role.json` stays `skeleton` while both PDFs are built explicitly with `--role hr-admin` (as documented in `docs/manual/evidence/foundation.md`: slice roles ship as `skeleton` and build on demand). When the foundation later makes `verify.mjs` role-generic, flip `hr-admin` to `published` and run `make manual-build-all`.

### Prerequisite note

`src/generated/prisma` is gitignored and absent in a fresh checkout, so `npm run db:generate` was run once before the gate; after that the exact gate command (`make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`) passes. `make setup` includes `db:generate`, but the requested exact gate command does not.

## Zero-gap coverage matrix

`node scripts/manual/coverage.mjs --role hr-admin` reports:

- Role codes: `HRIS-ROLE-003`
- Demo account: `hrd@example.com` (present in `prisma/seed.ts`)
- Permission tokens granted: **55**
- Reachable navigation items: **24**
- Reachable pages: **36** (12 additional pages via direct guard, not in navigation)
- Reachable server actions: **48 of 102** by the static permission rule
- Unknown permission tokens in navigation/page guards/actions: **none**
- Missing role codes in registry: **none**
- Missing demo account in seed: **none**
- Visible nav items without page route: **none**

### Module coverage (every reachable route/page/action explained)

| Module              | Reachable routes / tabs covered in source                                                                                                                                                                               | Actions / APIs covered                                                                                                                                                                                                                                          | Screenshots captured                                                                                                                                                                                               | Gaps                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Auth + shell        | `/login`, account menu settings links, 403/404 boundaries; shared chapter links                                                                                                                                         | `setLocale`, sign-in/sign-out, password confirmation link                                                                                                                                                                                                       | `dashboard`, `dashboard-annotated-desktop`, `dashboard-annotated-mobile`                                                                                                                                           | None unexplained; `/403` cannot be captured by harness and is documented textually                                     |
| Dashboard           | `/dashboard` personal fallback (no identity user read)                                                                                                                                                                  | Account/settings shortcuts                                                                                                                                                                                                                                      | `dashboard` ×4 + annotated                                                                                                                                                                                         | None                                                                                                                   |
| People              | `/people`, `/people/new`, `/people/[id]` tabs `profile`, `timeline`, `documents`, `onboarding`                                                                                                                          | `createEmployeeAction`, `updateEmployeeProfileAction`, `createEmploymentEventAction`, `cancelEmploymentEventAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, document upload/download API, profile report | `people-directory`, `people-directory-annotated-desktop`, `people-profile`, `people-timeline`, `people-documents`, `people-onboarding`, `people-new`                                                               | None                                                                                                                   |
| Organisation        | `/organization` tabs `tree`, `positions`, `masters`                                                                                                                                                                     | `create/update/archiveOrgUnitAction`, `create/update/archivePositionAction`, `create/update/archiveMasterValueAction`                                                                                                                                           | `organization-tree`, `organization-positions`, `organization-masters`                                                                                                                                              | None                                                                                                                   |
| Attendance admin    | `/attendance` tabs `sites`, `shifts`, `schedules`; `/attendance/days`; `/attendance/exceptions`; `/attendance/corrections`; `/corrections/[correctionId]/decision`; `/corrections/bulk`                                 | 9 site/shift/schedule actions, inline correction submit, inline decision, inline bulk, `decideCorrectionAction`, correction/admin APIs                                                                                                                          | `attendance-sites` + annotated, `attendance-shifts`, `attendance-schedules`, `attendance-days`, `attendance-exceptions`, `attendance-corrections`, `corrections-bulk`                                              | None                                                                                                                   |
| Leave               | `/me/leave` balances/requests/cancel override; `/approvals` + `/approvals/[id]` leave tasks; leave report                                                                                                               | `decideLeaveAction`, `cancelLeaveAction`; leave types/balances/adjustments/requests API-only documented                                                                                                                                                         | `my-leave`, `approvals`, `report-leave-balances`                                                                                                                                                                   | No leave-policy UI in build; API-only endpoints documented in chapter 11, no dead links                                |
| Self-service Me     | `/me/profile`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/payslips`                                                                                                                              | `updateSelfProfileAction`, `createCorrectionAction`, `cancelLeaveAction`, punch check-in/check-out APIs                                                                                                                                                         | `my-profile`, `my-attendance`, `my-attendance-corrections`, `my-leave`, `my-payslips`                                                                                                                              | `/me/leave/new` is a deliberate 403 boundary (no `hris.leave.request`)                                                 |
| Work                | `/approvals`, `/approvals/[id]`, `/notifications`                                                                                                                                                                       | `decideLeaveAction`, `decideCorrectionAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`                                                                                                                                                   | `approvals`, `notifications`                                                                                                                                                                                       | Development-plan/payroll approval tasks not rendered in this list; documented                                          |
| Payroll read        | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                                                                                                                                         | Payslip read APIs; `createExportDownloadTokenAction` for downloads; payslip list/detail/print                                                                                                                                                                   | `payroll-payslips`                                                                                                                                                                                                 | No seeded payslips; period/run/admin routes documented as 403; detail/print dynamic screens documented with states     |
| Performance         | `/performance`, `/performance/cycles/[id]`, `/performance/my` (4 tabs), `/performance/team`, `/performance/competency` (3 tabs), `/performance/development`, `/performance/career`                                      | 19 cycle/review/goal/competency/development/career actions + `assignPeerReviewersAction`, `computeGapsAction`                                                                                                                                                   | `performance-cycles`, `performance-my`, `performance-team`, `performance-competency-gaps`, `performance-competency-frameworks`, `performance-competency-mappings`, `performance-development`, `performance-career` | No seeded cycles/frameworks; empty states documented; cycle detail dynamic route documented                            |
| Reports / exports   | `/reports`, `/reports/[key]`, `/exports`                                                                                                                                                                                | `requestExportAction`, `create/update/deleteSavedViewAction`, `createExportDownloadTokenAction`; 9 accessible reports listed                                                                                                                                    | `reports`, `report-employee-directory`, `report-leave-balances`, `exports`                                                                                                                                         | Payroll/hiring report keys documented as 403; `hris.report.catalog.manage` absent so sharing documented as unavailable |
| Administration      | `/admin/audit`                                                                                                                                                                                                          | Audit read; `audit.events` and `identity.access_review` reports                                                                                                                                                                                                 | `audit`                                                                                                                                                                                                            | None                                                                                                                   |
| Settings / security | `/settings`, `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                                                                                                                    | `updateProfileAction`, Better Auth change-password and 2FA flows, `setLocale`                                                                                                                                                                                   | `settings-profile`, `settings-password`, `settings-appearance`, `settings-security`                                                                                                                                | None                                                                                                                   |
| Hiring boundary     | No `/hiring` index; all `/hiring/*` 403                                                                                                                                                                                 | `convertApplicationAction` and `POST /api/v1/hiring/applications/[applicationId]/convert` only (`hris.hiring.convert`)                                                                                                                                          | None (403 boundary)                                                                                                                                                                                                | Explicitly documented as out-of-scope; no missing screen                                                               |
| 403/out-of-scope    | Boundary table covers `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/hiring/*`, `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`, `/me/leave/new`, restricted report keys, unknown IDs | All access checks documented                                                                                                                                                                                                                                    | None by design (harness rejects `/403`)                                                                                                                                                                            | None                                                                                                                   |

Static gaps reported by `coverage.mjs` and how they are closed:

1. **8 app pages without a static permission token** — `/approvals` (uses `hasAny(actor, APPROVAL_PERMISSIONS)` with a constant array the regex does not see), `/me/attendance/corrections` and `/notifications` (authenticated pages scoped to the signed-in account), `/settings` (redirects to `/settings/profile`), and the four settings pages inside the authenticated `/settings` layout. Dispositions are in chapter 11.
2. **16 server actions without a static permission token** — they use `authActionClient` or inline `"use server"` form actions and delegate to services that check ownership/permission/scope: `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, `assignPeerReviewersAction`, `computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`. Every reachable one is listed in chapter 11 [additional actions] with its real gate.
3. **12 reachable pages not linked from navigation** — each has an in-page entry point (approval card, attendance header buttons, correction Review/Bulk, payslip row/print, directory row/New employee, cycle name, report card Open report). Listed in chapter 11.

No permission tokens, page guards, server actions, dynamic tabs, dialog fields or seeded empty states remain unexplained: **0 unexplained gaps**.

## Manual build, verify and capture results

### Coverage command

```sh
node scripts/manual/coverage.mjs --role hr-admin
# 55 permissions; 24 navigation items; 36 reachable pages (12 direct); 48/102 actions;
# gaps: 8 unguarded app pages, 16 unguarded actions, 12 non-nav pages — all explained above.
```

### PDF build

```sh
node scripts/manual/build.mjs --role hr-admin
# built docs/manual/dist/hr-admin/manual-hr-admin-en.pdf — 119 pages, 15140 KB, 148 bookmarks, 18012 ms
# built docs/manual/dist/hr-admin/manual-hr-admin-id.pdf — 119 pages, 14810 KB, 148 bookmarks, 15464 ms
# done: 2 PDF(s) in 33476 ms
```

Manifest/build validation passed: every figure has `alt`, caption and existing `shot:` asset; every table has a caption; every internal link resolves; heading anchors match across EN and ID.

### Determinism

```sh
node scripts/manual/build.mjs --role hr-admin --out /tmp/hr-manual-rebuild
# rebuilt 119-page EN + 119-page ID PDFs in 33866 ms
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-en.pdf /tmp/hr-manual-rebuild/manual-hr-admin-en.pdf
# 6b8b2e31a87de26f554538887ac730c86c9deaf3197364ecfca8db586c887122 (both)
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-id.pdf /tmp/hr-manual-rebuild/manual-hr-admin-id.pdf
# 0dba667f160c8d074b151b6957db59a4c49451cfcda23d1f53c6b872ce3c7aa8 (both)
```

Rebuilds are byte-identical to the committed PDFs.

### Foundation verification

```sh
make manual-verify
# verify: 497 checks passed, 0 failed (sample-role PDF/string/determinism checks; includes all 12 skeleton role source-layout checks)
```

### PDF internals (custom role check)

Both PDFs were inspected with `scripts/manual/lib/pdf.mjs` (`inspectPdf`/`squash`); results are identical except locale strings:

| Property                  | EN PDF                                                                                                                  | ID PDF                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Header                    | `%PDF-`                                                                                                                 | `%PDF-`                                |
| Page count                | 119                                                                                                                     | 119                                    |
| Page boxes                | 595.0 × 841.9 pt (A4, within 1.5 pt)                                                                                    | 595.0 × 841.9 pt (A4, within 1.5 pt)   |
| Outline/bookmarks         | 148 entries, pages 0–117, all in range                                                                                  | 148 entries, pages 0–117, all in range |
| TOC match                 | 85 chapter/section entries verified against outline page numbers, 0 missing                                             | 85 verified, 0 missing                 |
| Metadata Title            | `HR Admin Role Manual (EN)`                                                                                             | `Panduan Peran Admin HR (ID)`          |
| Metadata Author           | `STC HRIS`                                                                                                              | `STC HRIS`                             |
| Metadata Subject/Keywords | present                                                                                                                 | present                                |
| CreationDate / ModDate    | `D:20260101000000+00'00'` / same                                                                                        | `D:20260101000000+00'00'` / same       |
| Embedded images           | 46 (desktop/mobile/annotated figures)                                                                                   | 46                                     |
| Alt text entries          | 54                                                                                                                      | 54                                     |
| Tagged PDF / Lang         | `true` / `en`                                                                                                           | `true` / `id`                          |
| Fonts                     | Inter + Instrument Serif + Chromium fallback, all embedded                                                              | same, all embedded                     |
| Link annotations          | 154 internal, 0 external                                                                                                | 154 internal, 0 external               |
| PII check                 | only the 12 seeded demo `@example.com` emails; no secrets, database URLs, API keys, bearer tokens or long phone numbers | same                                   |

### Screenshot capture

```sh
node scripts/manual/capture.mjs --role hr-admin --base-url http://localhost:3000
# db baseline before: tables=87 rowsum=1010 digest=5f7a5966271e32bc
# signed in as hrd@example.com via auth API (session shared across captures)
# ... 176 captured image lines ...
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1010 digest=5f7a5966271e32bc
# db baseline: identical before and after capture
# capture: 176 image(s) for hr-admin from docs/manual/src/roles/hr-admin/screenshots.json, 0 failed
```

- Harness output: **176 image results, 0 failed**; **184 WebP files** on disk (168 base + 8 annotated-manifest bases + 8 `.annotated.webp` variants).
- Viewports: desktop 1440×900 and mobile 390×844; locales `en` and `id` via `locale` cookie; `theme=light`, `color-theme=default`, system color scheme light, reduced motion and animations disabled.
- Read-only: only GET navigations after one sign-in; one session row deleted in `finally`; database baseline (`tables=87 rowsum=1010 digest=5f7a5966271e32bc`) was identical before and after the run. (`db-seed` was run later as part of the gate and changes password hashes, which changes the row-md5 digest between seeds while keeping table/row counts stable.)
- Annotations applied by the harness via SVG overlays (no hand-editing): `dashboard-annotated-desktop`, `dashboard-annotated-mobile`, `people-directory-annotated-desktop`, `attendance-sites-annotated-desktop`; chapters reference the `.annotated` variants where used.

#### Screenshot list

Every base shot below was captured in **EN + ID × desktop + mobile** (4 images each):

| #   | Shot name                           | Route                                               | Annotated variant                                                                            |
| --- | ----------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | `dashboard`                         | `/dashboard`                                        | `dashboard-annotated-desktop` (desktop, EN+ID), `dashboard-annotated-mobile` (mobile, EN+ID) |
| 2   | `people-directory`                  | `/people`                                           | `people-directory-annotated-desktop` (desktop, EN+ID)                                        |
| 3   | `people-new`                        | `/people/new`                                       | —                                                                                            |
| 4   | `people-profile`                    | `/people/01MAS8AF5DYK34GZXGGD3CZ1YA?tab=profile`    | —                                                                                            |
| 5   | `people-timeline`                   | `/people/01MAS8AF5DYK34GZXGGD3CZ1YA?tab=timeline`   | —                                                                                            |
| 6   | `people-documents`                  | `/people/01MAS8AF5DYK34GZXGGD3CZ1YA?tab=documents`  | —                                                                                            |
| 7   | `people-onboarding`                 | `/people/01MAS8AF5DYK34GZXGGD3CZ1YA?tab=onboarding` | —                                                                                            |
| 8   | `organization-tree`                 | `/organization`                                     | —                                                                                            |
| 9   | `organization-positions`            | `/organization?tab=positions`                       | —                                                                                            |
| 10  | `organization-masters`              | `/organization?tab=masters`                         | —                                                                                            |
| 11  | `attendance-sites`                  | `/attendance`                                       | `attendance-sites-annotated-desktop` (desktop, EN+ID)                                        |
| 12  | `attendance-shifts`                 | `/attendance?tab=shifts`                            | —                                                                                            |
| 13  | `attendance-schedules`              | `/attendance?tab=schedules`                         | —                                                                                            |
| 14  | `attendance-days`                   | `/attendance/days`                                  | —                                                                                            |
| 15  | `attendance-exceptions`             | `/attendance/exceptions`                            | —                                                                                            |
| 16  | `attendance-corrections`            | `/attendance/corrections`                           | —                                                                                            |
| 17  | `corrections-bulk`                  | `/corrections/bulk`                                 | —                                                                                            |
| 18  | `my-attendance`                     | `/me/attendance`                                    | —                                                                                            |
| 19  | `my-attendance-corrections`         | `/me/attendance/corrections`                        | —                                                                                            |
| 20  | `my-leave`                          | `/me/leave`                                         | —                                                                                            |
| 21  | `my-profile`                        | `/me/profile`                                       | —                                                                                            |
| 22  | `my-payslips`                       | `/me/payslips`                                      | —                                                                                            |
| 23  | `approvals`                         | `/approvals`                                        | —                                                                                            |
| 24  | `notifications`                     | `/notifications`                                    | —                                                                                            |
| 25  | `payroll-payslips`                  | `/payroll/payslips`                                 | —                                                                                            |
| 26  | `performance-cycles`                | `/performance`                                      | —                                                                                            |
| 27  | `performance-my`                    | `/performance/my`                                   | —                                                                                            |
| 28  | `performance-team`                  | `/performance/team`                                 | —                                                                                            |
| 29  | `performance-competency-gaps`       | `/performance/competency`                           | —                                                                                            |
| 30  | `performance-competency-frameworks` | `/performance/competency?tab=frameworks`            | —                                                                                            |
| 31  | `performance-competency-mappings`   | `/performance/competency?tab=mappings`              | —                                                                                            |
| 32  | `performance-development`           | `/performance/development`                          | —                                                                                            |
| 33  | `performance-career`                | `/performance/career`                               | —                                                                                            |
| 34  | `reports`                           | `/reports`                                          | —                                                                                            |
| 35  | `report-employee-directory`         | `/reports/employee.directory`                       | —                                                                                            |
| 36  | `report-leave-balances`             | `/reports/leave.balances`                           | —                                                                                            |
| 37  | `exports`                           | `/exports`                                          | —                                                                                            |
| 38  | `audit`                             | `/admin/audit`                                      | —                                                                                            |
| 39  | `settings-profile`                  | `/settings/profile`                                 | —                                                                                            |
| 40  | `settings-password`                 | `/settings/password`                                | —                                                                                            |
| 41  | `settings-appearance`               | `/settings/appearance`                              | —                                                                                            |
| 42  | `settings-security`                 | `/settings/security`                                | —                                                                                            |

Dynamic routes not captured because the seeded database has no matching record (`/performance/cycles/[id]`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/approvals/[id]`, `/corrections/[correctionId]/decision`) are fully specified in the screen reference with all fields/states/errors and in the coverage matrix; their static list/entry screens are captured. `/403` is intentionally not captured by the harness.

## Gate results

### Exact gate

Command (run from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

| Step               | Result                                                                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make db-start`    | exit 0, `postgres ready on 127.0.0.1:5432`                                                                                                                                                                                        |
| `make db-migrate`  | exit 0, 5 migrations already applied                                                                                                                                                                                              |
| `make db-seed`     | exit 0, `Seed complete: 100 permissions, 12 roles, 12 demo users.`                                                                                                                                                                |
| `make lint`        | exit 0 — ESLint clean, i18n `3008 keys across en, id`, Prettier `All matched files use Prettier code style!`, `tsc --noEmit` clean                                                                                                |
| `make test`        | exit 0 — `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, 87.31 s                                                                                                                                                       |
| `npm run build`    | exit 0 — Next.js production build compiled successfully                                                                                                                                                                           |
| **Gate wall time** | **190 s** on the final run (all steps exit 0; below the 300 s budget). Stage timings: db-start 0 s, db-migrate 2 s, db-seed 6 s, lint 17 s, test 106 s, build 59 s. An initial cold-cache run took 318 s before caches were warm. |

### Database baseline and second test

- Dev DB snapshot after final gate: `tables=87 rowsum=1010 digest=c23fb8c95433f994`
- Second `make test` (separate, after final gate): exit 0, `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, duration reported 92.17 s (process wall 92 s).
- Dev DB snapshot after second test: `tables=87 rowsum=1010 digest=c23fb8c95433f994` — **identical 87-table counts, row sum and digest**.
- The earlier gate run and its second `make test` also produced identical baselines (`tables=87 rowsum=1010 digest=d2315ef1e77adc44` before and after), confirming repeatability across seeds.
- Manual capture baseline earlier in the session: `tables=87 rowsum=1010 digest=5f7a5966271e32bc` before and after capture (identical); the digest differs between seeds only because `make db-seed` regenerated password hashes/timestamps, while table/row counts stayed `tables=87 rowsum=1010`.

### E2E suite

```sh
make test-e2e
# migrations + seed on next_boilerplate_test @ 3100
# 10 Playwright tests passed (auth, landing, settings) in 35.8 s; process wall 37 s
```

### Final status

- No source files outside ownership were modified (`git status` shows only the owned paths plus the gitignored `.next` and `.manus` caches).
- PDFs are rebuilt from the final sources; deterministic rebuild matches byte-for-byte.
- Commit clean on `w9-3-manual-hr-admin` after formatting; head SHA reported in the completion message.
