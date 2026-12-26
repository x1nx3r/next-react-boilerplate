# W9.3 HR Admin manual — evidence {#w9-3-hr-admin-evidence}

- Date: 2026-12-26
- Branch: `w9-3-manual-hr-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382` (W9.0 manual foundation)
- Role: HR Admin (`HRIS-ROLE-003`), demo account `hrd@example.com`, default scope `COMPANY`
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`
- Ownership respected: only `docs/manual/src/roles/hr-admin/**`, `docs/manual/dist/hr-admin/**`, and `docs/manual/evidence/hr-admin.md` were written. No application, shared manual, script, schema, migration, test or Makefile file was modified.

## Delivered artifacts

| Area                               | Path / result                                                                                                                                                                                                                                                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata                      | `docs/manual/src/roles/hr-admin/role.json` (accurate EN+ID summary/audience; `baseVersion` `W9.0`; `status` kept `skeleton` — see foundation note below)                                                                                                                                                   |
| Role conventions                   | `docs/manual/src/roles/hr-admin/conventions.md` (unchanged)                                                                                                                                                                                                                                                |
| EN chapters                        | `docs/manual/src/roles/hr-admin/en/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`                                                                                                                  |
| ID chapters                        | `docs/manual/src/roles/hr-admin/id/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`                                                                                                                  |
| Skeleton placeholders removed      | `en/01-role-overview.md`, `id/01-role-overview.md` deleted after replacing with the required `10-...` chapters                                                                                                                                                                                             |
| Screenshot manifest                | `docs/manual/src/roles/hr-admin/screenshots.json` (48 shots: 44 full desktop+mobile EN+ID shots and 4 annotated variants)                                                                                                                                                                                  |
| Capture run output (ignored cache) | `.manus/manual/screenshots/hr-admin/<locale>/<viewport>/<name>.webp` produced 192 WebP files (176 base + 8 annotated-manifest base + 8 `.annotated.webp` variants) from 184 successful capture results; all 192 files are now committed under `assets/**` (below) and the build no longer reads this cache |
| Committed screenshot assets        | `docs/manual/src/roles/hr-admin/assets/{en,id}/{desktop,mobile}/**` — 192 WebP files, 5,726,434 bytes; 8 `.annotated.webp` variants; aggregate content SHA-256 `11b2068ff065fde0959eb60225d8d7b9f51f04072b46cf62790eee789b004368`                                                                          |
| EN PDF                             | `docs/manual/dist/hr-admin/manual-hr-admin-en.pdf` — 124 pages, 16,149,281 bytes, SHA-256 `ba6fc87b8658157f3a5ad2a13ad0f227c2359c85ccc99e4207da952b6debe43a`                                                                                                                                               |
| ID PDF                             | `docs/manual/dist/hr-admin/manual-hr-admin-id.pdf` — 125 pages, 15,702,648 bytes, SHA-256 `44e45672c84b63f03a5db3ed7c5b849099ceab14cd49c79629b24d7597297740`                                                                                                                                               |
| Evidence                           | `docs/manual/evidence/hr-admin.md` (this file)                                                                                                                                                                                                                                                             |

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
- Reachable pages: **36** app pages from `coverage.mjs` (24 navigation + 12 direct-guard). The audit adds **1** reachable app page omitted by the tool (`/me/attendance/corrections`) = **37 app pages**, plus **3** public career-portal page routes (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) = **40 page routes documented**.
- Reachable server actions: **48 of 102** by the static permission rule. Of the **16** exported actions without a static permission token, **14** are reachable for HR Admin and **2** are not (`moveApplicationStageAction`, `endMyImpersonationAction`); the audit adds **3** inline page server actions not counted by the tool = **17 additional reachable actions**, **65 permission/authenticated reachable actions in total** (64 with an app/auth screen entry point plus `convertApplicationAction` via the API boundary).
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
| Public careers      | `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile` (public tenant portal; list and profile return HTTP 200 for HR Admin)                                                                | Public vacancy read APIs (`/api/v1/public/[tenantCode]/vacancies*`) and candidate portal APIs (candidate session required); job detail uses valid vacancy ID; no seeded vacancy                                                                                 | `careers-portal`, `careers-profile`                                                                                                                                                                                | `/careers/[tenant]/jobs/[id]` has no seeded vacancy; valid/not-found states documented; `/403` cannot be captured      |
| 403/out-of-scope    | Boundary table covers `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/hiring/*`, `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`, `/me/leave/new`, restricted report keys, unknown IDs | All access checks documented                                                                                                                                                                                                                                    | None by design (harness rejects `/403`)                                                                                                                                                                            | None                                                                                                                   |

Static gaps reported by `coverage.mjs` and how they are closed:

1. **8 app pages without a static permission token** — `/approvals` (uses `hasAny(actor, APPROVAL_PERMISSIONS)` with a constant array the regex does not see), `/me/attendance/corrections` and `/notifications` (authenticated pages scoped to the signed-in account), `/settings` (redirects to `/settings/profile`), and the four settings pages inside the authenticated `/settings` layout. Dispositions are in chapter 11.
2. **16 exported server actions without a static permission token** — all 16 are authenticated/scoped: `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, `assignPeerReviewersAction`, `computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`. **14 are reachable** for HR Admin (listed in chapter 11 [exported audit actions](#hr-admin-audit-actions-exported) with their gates); **2 are not** reachable in normal use (`moveApplicationStageAction` requires `hris.hiring.application.manage` or a hiring-manager assignment; `endMyImpersonationAction` requires an active impersonation session). The audit also finds **3 inline `"use server"` page actions** not counted by the tool (`submitCorrection`, `submitBulk`, `decide`) — all reachable, listed in [inline audit actions](#hr-admin-audit-actions-inline). Thus 48 static + 14 exported + 3 inline = **65 permission/authenticated reachable actions** (64 with a screen entry point + `convertApplicationAction` via API).
3. **12 reachable pages not linked from navigation** — each has an in-page entry point (approval card, attendance header buttons, correction Review/Bulk, payslip row/print, directory row/New employee, cycle name, report card Open report). Additionally `/me/attendance/corrections` is a 13th non-navigation app page omitted from the tool's 36 because it has no permission token (linked from `/me/attendance`), and the 3 public career-portal routes are reached without HRIS permission. Reconciliation table in chapter 11 [page totals](#hr-admin-page-totals-reconciliation).

No permission tokens, page guards, server actions, dynamic tabs, dialog fields or seeded empty states remain unexplained: **0 unexplained gaps**.

## Manual build, verify and capture results

### Coverage command

```sh
node scripts/manual/coverage.mjs --role hr-admin
# 55 permissions; 24 navigation items; 36 reachable app pages (12 direct); 48/102 actions;
# gaps: 8 app pages without token, 16 exported actions without static token, 12 non-nav pages.
# Manual audit adds: 1 omitted app page (/me/attendance/corrections), 3 public career-portal routes,
# 14 reachable exported auth/scoped actions, 3 inline page actions = 40 page routes / 65 actions.
```

### PDF build

```sh
node scripts/manual/build.mjs --role hr-admin
# built docs/manual/dist/hr-admin/manual-hr-admin-en.pdf — 124 pages, 15771 KB, 160 bookmarks, 21309 ms
# built docs/manual/dist/hr-admin/manual-hr-admin-id.pdf — 125 pages, 15335 KB, 160 bookmarks, 14980 ms
# done: 2 PDF(s) in 36289 ms
```

Manifest/build validation passed: every figure has `alt`, caption and existing `shot:` asset; every table has a caption; every internal link resolves; heading anchors match across EN and ID.

### Determinism

```sh
node scripts/manual/build.mjs --role hr-admin --out /tmp/hr-manual-rebuild
# rebuilt 124-page EN + 125-page ID PDFs, 160 bookmarks each, in 46252 ms
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-en.pdf /tmp/hr-manual-rebuild2/manual-hr-admin-en.pdf
# ba6fc87b8658157f3a5ad2a13ad0f227c2359c85ccc99e4207da952b6debe43a (both)
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-id.pdf /tmp/hr-manual-rebuild2/manual-hr-admin-id.pdf
# 44e45672c84b63f03a5db3ed7c5b849099ceab14cd49c79629b24d7597297740 (both)
```

Rebuilds are byte-identical to the committed PDFs.

### Foundation verification

```sh
make manual-verify
# verify: 497 checks passed, 0 failed (sample-role PDF/string/determinism checks; includes all 12 skeleton role source-layout checks)
```

### PDF internals (custom role check)

Both PDFs were inspected with `scripts/manual/lib/pdf.mjs` (`inspectPdf`/`squash`); results are identical except locale strings:

| Property                  | EN PDF                                                                                                                  | ID PDF                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Header                    | `%PDF-`                                                                                                                 | `%PDF-`                              |
| Page count                | 124                                                                                                                     | 125                                  |
| Page boxes                | 595.0 × 841.9 pt (A4, within 1.5 pt)                                                                                    | 595.0 × 841.9 pt (A4, within 1.5 pt) |
| Outline/bookmarks         | 160 entries, all pages in range                                                                                         | 160 entries, all pages in range      |
| TOC match                 | 86 chapter/section entries verified against outline page numbers, 0 missing                                             | 86 verified, 0 missing               |
| Metadata Title            | `HR Admin Role Manual (EN)`                                                                                             | `Panduan Peran Admin HR (ID)`        |
| Metadata Author           | `STC HRIS`                                                                                                              | `STC HRIS`                           |
| Metadata Subject/Keywords | present                                                                                                                 | present                              |
| CreationDate / ModDate    | `D:20260101000000+00'00'` / same                                                                                        | `D:20260101000000+00'00'` / same     |
| Embedded images           | 48 (desktop/mobile/annotated figures, including 2 career-portal figures)                                                | 48                                   |
| Alt text entries          | 56                                                                                                                      | 56                                   |
| Tagged PDF / Lang         | `true` / `en`                                                                                                           | `true` / `id`                        |
| Fonts                     | Inter + Instrument Serif + Chromium fallback, all embedded                                                              | same, all embedded                   |
| Link annotations          | 160 internal, 0 external                                                                                                | 161 internal, 0 external             |
| PII check                 | only the 12 seeded demo `@example.com` emails; no secrets, database URLs, API keys, bearer tokens or long phone numbers | same                                 |

### Screenshot capture

```sh
node scripts/manual/capture.mjs --role hr-admin --base-url http://localhost:3000
# db baseline before: tables=87 rowsum=1010 digest=f40be85b72a3d657
# signed in as hrd@example.com via auth API (session shared across captures)
# ... 184 captured image lines ...
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1010 digest=f40be85b72a3d657
# db baseline: identical before and after capture
# capture: 184 image(s) for hr-admin from docs/manual/src/roles/hr-admin/screenshots.json, 0 failed
```

- Harness output: **184 image results, 0 failed** in 370 s; **192 WebP files** on disk (176 base + 8 annotated-manifest bases + 8 `.annotated.webp` variants).
- Viewports: desktop 1440×900 and mobile 390×844; locales `en` and `id` via `locale` cookie; `theme=light`, `color-theme=default`, system color scheme light, reduced motion and animations disabled.
- Read-only: only GET navigations after one sign-in; one session row deleted in `finally`; database baseline (`tables=87 rowsum=1010 digest=f40be85b72a3d657`) was identical before and after the run. (`db-seed` was run later as part of the gate and changes password hashes, which changes the row-md5 digest between seeds while keeping table/row counts stable.)
- Annotations applied by the harness via SVG overlays (no hand-editing): `dashboard-annotated-desktop`, `dashboard-annotated-mobile`, `people-directory-annotated-desktop`, `attendance-sites-annotated-desktop`; chapters reference the `.annotated` variants where used.

### Committed screenshot asset inventory {#committed-screenshot-assets}

Every captured WebP file is committed under the role's `assets/` directory; figure references use `src="assets/<locale>/<viewport>/<name>.webp"`. No figure or build step references `shot:` or the ignored `.manus/manual/screenshots` cache.

::: table {#hr-admin-asset-inventory caption="Committed screenshot asset inventory by locale and viewport"}

| Directory           | Files                         | Bytes         |
| ------------------- | ----------------------------- | ------------- |
| `assets/en/desktop` | 50                            | 2,053,890     |
| `assets/en/mobile`  | 46                            | 804,526       |
| `assets/id/desktop` | 50                            | 2,058,146     |
| `assets/id/mobile`  | 46                            | 809,872       |
| **Total**           | **192** (8 `.annotated.webp`) | **5,726,434** |

:::

- Aggregate asset-tree digest (`find . -type f -name '*.webp' -print0 | sort -z | xargs -0 sha256sum | sha256sum` from `docs/manual/src/roles/hr-admin/assets`): `11b2068ff065fde0959eb60225d8d7b9f51f04072b46cf62790eee789b004368`.
- Naming: `<locale>/<viewport>/<shot>.webp` for every base shot in `screenshots.json`; annotated-manifest shots also commit their `<name>.webp` base and `<name>.annotated.webp` variant. `en`/`id` and `desktop`/`mobile` match the four captured variants per base shot.

### Clean-state build without ignored cache {#hr-admin-clean-build}

From a clean checkout (no `.manus/manual` directory at all), the build reads only the committed `assets/**` files:

```sh
rm -rf .manus/manual   # simulate clean checkout; .manus is gitignored
node scripts/manual/build.mjs --role hr-admin
# built docs/manual/dist/hr-admin/manual-hr-admin-en.pdf — 124 pages, 15771 KB, 160 bookmarks, 18702 ms
# built docs/manual/dist/hr-admin/manual-hr-admin-id.pdf — 125 pages, 15335 KB, 160 bookmarks, 18254 ms
# done: 2 PDF(s) in 36956 ms
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-en.pdf docs/manual/dist/hr-admin/manual-hr-admin-id.pdf
# ba6fc87b8658157f3a5ad2a13ad0f227c2359c85ccc99e4207da952b6debe43a  docs/manual/dist/hr-admin/manual-hr-admin-en.pdf
# 44e45672c84b63f03a5db3ed7c5b849099ceab14cd49c79629b24d7597297740  docs/manual/dist/hr-admin/manual-hr-admin-id.pdf
test ! -d .manus/manual/screenshots && echo no-screenshots-cache
# no-screenshots-cache
```

Rebuilt EN/ID PDFs are byte-identical to the committed `docs/manual/dist/hr-admin/` PDFs (same two SHA-256 values recorded above) with the screenshot cache absent.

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
| 43  | `careers-portal`                    | `/careers/STC`                                      | —                                                                                            |
| 44  | `careers-profile`                   | `/careers/STC/me/profile`                           | —                                                                                            |

Dynamic routes not captured because the seeded database has no matching record (`/performance/cycles/[id]`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/approvals/[id]`, `/corrections/[correctionId]/decision`, and `/careers/[tenant]/jobs/[id]` — no published vacancy) are fully specified in the screen reference with all fields/states/errors and in the coverage matrix; their static list/entry screens are captured. The public career portal list and candidate profile routes are captured in EN+ID desktop+mobile; `/403` is intentionally not captured by the harness.

## Gate results

### Exact gate

Command (run from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Final run after the W9.3 QA fixes: all steps exit 0, wall time **178 s (<300 s)**.

| Step              | Result                                                                                                                             | Time      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `make db-start`   | exit 0, `postgres ready on 127.0.0.1:5432`                                                                                         | 0 s       |
| `make db-migrate` | exit 0, 5 migrations already applied                                                                                               | 2 s       |
| `make db-seed`    | exit 0, `Seed complete: 100 permissions, 12 roles, 12 demo users.`                                                                 | 6 s       |
| `make lint`       | exit 0 — ESLint clean, i18n `3008 keys across en, id`, Prettier `All matched files use Prettier code style!`, `tsc --noEmit` clean | 19 s      |
| `make test`       | exit 0 — `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, duration 81.37 s                                               | 82 s      |
| `npm run build`   | exit 0 — Next.js production build compiled successfully                                                                            | 69 s      |
| **Gate total**    | **exit 0**                                                                                                                         | **178 s** |

Earlier pre-QA-fix runs were 318 s (cold caches) and 190 s; the final recorded run is 178 s.

### Database baseline and second test

- Dev DB snapshot after final gate: `tables=87 rowsum=1010 digest=d917bdf81776f920`
- Second `make test` (separate, after final gate): exit 0, `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, duration reported 184.32 s (process wall 186 s under load).
- Dev DB snapshot after second test: `tables=87 rowsum=1010 digest=d917bdf81776f920` — **identical 87-table counts, row sum and digest**.
- Earlier gate/second-test pairs also produced identical snapshots (`tables=87 rowsum=1010 digest=c23fb8c95433f994` and `d2315ef1e77adc44`), confirming repeatability across seeds.
- Manual capture baseline before the gate: `tables=87 rowsum=1010 digest=f40be85b72a3d657` before and after capture (identical); digest differences between seeds come only from `make db-seed` regenerating password hashes/timestamps, while table/row counts remain `tables=87 rowsum=1010`.

### E2E suite

```sh
make test-e2e
# migrations + seed on next_boilerplate_test @ 3100
# 10 Playwright tests passed (auth, landing, settings) in 1.4 min; process wall 85 s
```

### Final status

- No source files outside ownership were modified (`git status` shows only `docs/manual/src/roles/hr-admin/**`, `docs/manual/dist/hr-admin/**`, `docs/manual/evidence/hr-admin.md`).
- PDFs are rebuilt from the final sources (124 EN pages / 125 ID pages, 160 bookmarks each); deterministic rebuild matches byte-for-byte.
- QA fixes reconciled: careers routes added (EN/ID source + evidence), permission-gated API families added, page/action totals reconciled to auditable figures, theme path corrected to `src/lib/theme/theme-options.ts`.
- Screenshot assets are committed under `docs/manual/src/roles/hr-admin/assets/{en,id}/{desktop,mobile}/` (192 WebP files, aggregate SHA-256 `11b2068ff065fde0959eb60225d8d7b9f51f04072b46cf62790eee789b004368`); source figures use `assets/...` paths and the clean-state build reproduces the committed PDFs byte-for-byte without `.manus` cache.
- The shared W9.0b role-generic `verify.mjs`/capture determinism fix is still pending upstream; this slice's PDFs were verified with the clean-state build hash comparison above and `make manual-verify` (497 sample-role checks). Once W9.0b merges, rebase and run `node scripts/manual/verify.mjs --role hr-admin`.
- Commit clean on `w9-3-manual-hr-admin`; head SHA reported in the completion message.
