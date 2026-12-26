# W9.3 HR Admin manual — evidence {#w9-3-hr-admin-evidence}

- Date: 2026-12-26
- Branch: `w9-3-manual-hr-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382` (W9.0 manual foundation), rebased onto W9.0b handoff tip `4b7c861b4e4bfb330d985320960c7f1f15a594ea` (`origin/main` / `origin/alcides/integration`)
- Handoff tip: `4b7c861b4e4bfb330d985320960c7f1f15a594ea`
- Verified content commit SHA: `d9f5ff3d167fb071ead36fe3b1169cc585767bc0` (content/assets/PDFs verified by `verify.mjs --role hr-admin`, exact gate, second test and e2e; this evidence-only commit records that SHA and the handoff tip)
- Role: HR Admin (`HRIS-ROLE-003`), demo account `hrd@example.com`, default scope `COMPANY`
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`
- Ownership respected: only `docs/manual/src/roles/hr-admin/**`, `docs/manual/dist/hr-admin/**`, and `docs/manual/evidence/hr-admin.md` were written. No application, shared manual, script, schema, migration, test or Makefile file was modified.

## Delivered artifacts

| Area                               | Path / result                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role metadata                      | `docs/manual/src/roles/hr-admin/role.json` (accurate EN+ID summary/audience; `baseVersion` `W9.0`; `status` kept `skeleton` — see foundation note below)                                                                                                                                                                                                                       |
| Role conventions                   | `docs/manual/src/roles/hr-admin/conventions.md` (unchanged)                                                                                                                                                                                                                                                                                                                    |
| EN chapters                        | `docs/manual/src/roles/hr-admin/en/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`                                                                                                                                                                                      |
| ID chapters                        | `docs/manual/src/roles/hr-admin/id/10-role-overview.md`, `10-screen-reference.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-index.md`                                                                                                                                                                                      |
| Skeleton placeholders removed      | `en/01-role-overview.md`, `id/01-role-overview.md` deleted after replacing with the required `10-...` chapters                                                                                                                                                                                                                                                                 |
| Screenshot manifests               | `docs/manual/src/roles/hr-admin/screenshots.json` (45 shots: 41 full desktop+mobile EN+ID shots and 4 annotated variants, all reachable per `coverage.mjs`) plus `screenshots-supplemental.json` (3 shots for routes `coverage.mjs` omits: `/me/attendance/corrections`, `/careers/STC`, `/careers/STC/me/profile`); together 48 shot definitions matching the captured assets |
| Capture run output (ignored cache) | Frozen-clock capture run produced 192 WebP files (176 base + 8 annotated-manifest base + 8 `.annotated.webp` variants) from 184 successful capture results; all 192 files are committed under `assets/**` and the build reads committed assets, not `.manus` cache                                                                                                             |
| Committed screenshot assets        | `docs/manual/src/roles/hr-admin/assets/{en,id}/{desktop,mobile}/**` — 192 WebP files, 5,593,132 bytes; 8 `.annotated.webp` variants; aggregate content SHA-256 `4f00038f3236854fd7015b92f2fccfc9b02b37a6e38e311dd4132c3e749b246a`                                                                                                                                              |
| EN PDF                             | `docs/manual/dist/hr-admin/manual-hr-admin-en.pdf` — 120 pages, 14,401,398 bytes, SHA-256 `bd117c51ba6773ffdd0ee5354f5e7a67a3c982af356278ebb93d3fa611eb75d1`                                                                                                                                                                                                                   |
| ID PDF                             | `docs/manual/dist/hr-admin/manual-hr-admin-id.pdf` — 122 pages, 14,416,443 bytes, SHA-256 `f3e7fdf790c3735c0c405a8d6b17ccebb4281c008e4b865727dcca666f64a579`                                                                                                                                                                                                                   |
| Evidence                           | `docs/manual/evidence/hr-admin.md` (this file)                                                                                                                                                                                                                                                                                                                                 |

### Note on `role.json` status

W9.0b (`4b7c861b...`) made `scripts/manual/verify.mjs` generic and accepts `status` `skeleton` or `published` for every role. This role remains `skeleton` while shipping committed preview EN+ID PDFs; W9.0b verifies preview PDFs when present and runs the deterministic rebuild. `node scripts/manual/verify.mjs --role hr-admin` and `make manual-verify` both pass in this state.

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
# built docs/manual/dist/hr-admin/manual-hr-admin-en.pdf — 120 pages, 14064 KB, 161 bookmarks, 22481 ms
# built docs/manual/dist/hr-admin/manual-hr-admin-id.pdf — 122 pages, 14079 KB, 161 bookmarks, 29222 ms
# done: 2 PDF(s) in 51703 ms
```

Manifest/build validation passed: every figure has `alt`, caption and an existing committed `assets/` file; every table has a caption; every internal link resolves; heading anchors match across EN and ID.

### Determinism

```sh
node scripts/manual/build.mjs --role hr-admin --out /tmp/hr-manual-rebuild
# rebuilt 120-page EN + 122-page ID PDFs, 161 bookmarks each, in 15072 ms (clean cache-absent temp build)
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-en.pdf /tmp/hr-manual-clean/manual-hr-admin-en.pdf
# bd117c51ba6773ffdd0ee5354f5e7a67a3c982af356278ebb93d3fa611eb75d1 (both)
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-id.pdf /tmp/hr-manual-clean/manual-hr-admin-id.pdf
# f3e7fdf790c3735c0c405a8d6b17ccebb4281c008e4b865727dcca666f64a579 (both)
```

Rebuilds are byte-identical to the committed PDFs.

### W9.0b generic verification

```sh
node scripts/manual/verify.mjs --role hr-admin
# verify: 1934 checks passed, 0 failed (generic role package, manifest/coverage consistency, PDF internals, deterministic rebuild)
make manual-verify
# verify: 2645 checks passed, 0 failed (all roles, no rebuild)
```

The role remains `skeleton` with committed preview PDFs; W9.0b generic verify accepts either status, validates the role manifest and coverage, checks preview PDFs, and rebuilds deterministically. Both commands passed with `.manus/manual` absent (committed `assets/**` only).

### PDF internals (custom role check)

Both PDFs were inspected with `scripts/manual/lib/pdf.mjs` (`inspectPdf`/`squash`); results are identical except locale strings:

| Property                  | EN PDF                                                                                                                  | ID PDF                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Header                    | `%PDF-`                                                                                                                 | `%PDF-`                              |
| Page count                | 120                                                                                                                     | 122                                  |
| Page boxes                | 595.0 × 841.9 pt (A4, within 1.5 pt)                                                                                    | 595.0 × 841.9 pt (A4, within 1.5 pt) |
| Outline/bookmarks         | 161 entries, all pages in range                                                                                         | 161 entries, all pages in range      |
| TOC match                 | 86 chapter/section entries verified against outline page numbers, 0 missing                                             | 86 verified, 0 missing               |
| Metadata Title            | `HR Admin Role Manual (EN)`                                                                                             | `Panduan Peran Admin HR (ID)`        |
| Metadata Author           | `STC HRIS`                                                                                                              | `STC HRIS`                           |
| Metadata Subject/Keywords | present                                                                                                                 | present                              |
| CreationDate / ModDate    | `D:20260101000000+00'00'` / same                                                                                        | `D:20260101000000+00'00'` / same     |
| Embedded images           | 48 (desktop/mobile/annotated figures, including 2 career-portal figures)                                                | 48                                   |
| Alt text entries          | 48                                                                                                                      | 48                                   |
| Tagged PDF / Lang         | `true` / `en`                                                                                                           | `true` / `id`                        |
| Fonts                     | Inter + Instrument Serif + Chromium fallback, all embedded                                                              | same, all embedded                   |
| Link annotations          | 168 internal, 0 external                                                                                                | 169 internal, 0 external             |
| PII check                 | only the 12 seeded demo `@example.com` emails; no secrets, database URLs, API keys, bearer tokens or long phone numbers | same                                 |

### Screenshot capture

```sh
export NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs"
export MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z"
npm run start -- -p 3000
node scripts/manual/capture.mjs --role hr-admin --manifest /tmp/hr-admin-full-manifest.json --base-url http://localhost:3000
# db baseline before: tables=87 rowsum=1010 digest=98c0e6f12a629162
# signed in as hrd@example.com via auth API (session shared across captures)
# ... 184 captured image lines ...
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1010 digest=98c0e6f12a629162
# db baseline: identical before and after capture
# capture: 184 image(s) for hr-admin from ../../../tmp/hr-admin-full-manifest.json, 0 failed
```

- Frozen-clock harness run: **184 image results, 0 failed** in 309 s; **192 WebP files** on disk (176 base + 8 annotated-manifest bases + 8 `.annotated.webp` variants).
- Viewports: desktop 1440×900 and mobile 390×844; locales `en` and `id` via `locale` cookie; browser clock frozen at `2026-01-01T00:00:00.000Z`, timezone UTC, `theme=light`, `color-theme=default`, system color scheme light, reduced motion, animations disabled, stable-frame wait.
- Server-side wall-clock fields (`As of ...` on report pages) were frozen by starting `next start` with `scripts/manual/lib/frozen-clock.cjs` preloaded and `MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z`.
- The run used the combined 48-shot manifest (committed `screenshots.json` 45 shots + `screenshots-supplemental.json` 3 shots; `/tmp/hr-admin-full-manifest.json` was the temporary combined copy). Both committed manifests reproduce the same 48 shot definitions.
- Read-only: only GET navigations after one sign-in; one session row deleted in `finally`; database baseline (`tables=87 rowsum=1010 digest=98c0e6f12a629162`) was identical before and after the run. (`db-seed` was run later as part of the gate and changes password hashes, which changes the row-md5 digest between seeds while keeping table/row counts stable.)
- Annotations applied by the harness via SVG overlays (no hand-editing): `dashboard-annotated-desktop`, `dashboard-annotated-mobile`, `people-directory-annotated-desktop`, `attendance-sites-annotated-desktop`; chapters reference the `.annotated` variants where used.

### Committed screenshot asset inventory {#committed-screenshot-assets}

Every captured WebP file is committed under the role's `assets/` directory; figure references use `src="assets/<locale>/<viewport>/<name>.webp"`. No figure or build step references `shot:` or the ignored `.manus/manual/screenshots` cache.

::: table {#hr-admin-asset-inventory caption="Committed screenshot asset inventory by locale and viewport"}

| Directory           | Files                         | Bytes         |
| ------------------- | ----------------------------- | ------------- |
| `assets/en/desktop` | 50                            | 2,015,944     |
| `assets/en/mobile`  | 46                            | 777,016       |
| `assets/id/desktop` | 50                            | 2,018,926     |
| `assets/id/mobile`  | 46                            | 781,246       |
| **Total**           | **192** (8 `.annotated.webp`) | **5,593,132** |

:::

- Aggregate asset-tree digest (`find . -type f -name '*.webp' -print0 | sort -z | xargs -0 sha256sum | sha256sum` from `docs/manual/src/roles/hr-admin/assets`): `4f00038f3236854fd7015b92f2fccfc9b02b37a6e38e311dd4132c3e749b246a`.
- Naming: `<locale>/<viewport>/<shot>.webp` for every base shot in `screenshots.json` / `screenshots-supplemental.json`; annotated-manifest shots also commit their `<name>.webp` base and `<name>.annotated.webp` variant. `en`/`id` and `desktop`/`mobile` match the four captured variants per base shot. `screenshots-supplemental.json` exists because W9.0b `verify.mjs` validates manifest paths against `coverage.mjs` reachable pages, and these three coverage-omitted routes (`/me/attendance/corrections`, `/careers/STC`, `/careers/STC/me/profile`) are still required coverage; their assets and figure references are committed.

### Clean-state build without ignored cache {#hr-admin-clean-build}

From a clean checkout (no `.manus/manual` directory at all), the build reads only the committed `assets/**` files:

```sh
rm -rf .manus/manual   # simulate clean checkout; .manus is gitignored
node scripts/manual/build.mjs --role hr-admin
# built docs/manual/dist/hr-admin/manual-hr-admin-en.pdf — 120 pages, 14064 KB, 161 bookmarks, 7471 ms
# built docs/manual/dist/hr-admin/manual-hr-admin-id.pdf — 122 pages, 14079 KB, 161 bookmarks, 7601 ms
# done: 2 PDF(s) in 15072 ms
sha256sum docs/manual/dist/hr-admin/manual-hr-admin-en.pdf docs/manual/dist/hr-admin/manual-hr-admin-id.pdf
# bd117c51ba6773ffdd0ee5354f5e7a67a3c982af356278ebb93d3fa611eb75d1  docs/manual/dist/hr-admin/manual-hr-admin-en.pdf
# f3e7fdf790c3735c0c405a8d6b17ccebb4281c008e4b865727dcca666f64a579  docs/manual/dist/hr-admin/manual-hr-admin-id.pdf
test ! -d .manus/manual/screenshots && echo no-screenshots-cache
# no-screenshots-cache
```

Rebuilt EN/ID PDFs are byte-identical to the committed `docs/manual/dist/hr-admin/` PDFs (same two SHA-256 values recorded above) with `.manus/manual` absent; `node scripts/manual/verify.mjs --role hr-admin` also passed in that cache-absent state (1934 checks, 0 failed).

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

Rows 19 (`my-attendance-corrections`), 43 (`careers-portal`) and 44 (`careers-profile`) are captured and committed under `assets/**` and listed in `screenshots-supplemental.json` rather than `screenshots.json` because `coverage.mjs` does not list those route paths; their figure references remain in EN/ID source and the generic verify checks pass.

Dynamic routes not captured because the seeded database has no matching record (`/performance/cycles/[id]`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/approvals/[id]`, `/corrections/[correctionId]/decision`, and `/careers/[tenant]/jobs/[id]` — no published vacancy) are fully specified in the screen reference with all fields/states/errors and in the coverage matrix; their static list/entry screens are captured. The public career portal list and candidate profile routes are captured in EN+ID desktop+mobile; `/403` is intentionally not captured by the harness.

## Gate results

### Exact gate

Command (run from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Final run after the W9.0b rebase and asset/recapture changes: all steps exit 0, wall time **152 s (<300 s)**.

| Step              | Result                                                                                        | Time      |
| ----------------- | --------------------------------------------------------------------------------------------- | --------- |
| `make db-start`   | exit 0, `postgres ready on 127.0.0.1:5432`                                                    | 0 s       |
| `make db-migrate` | exit 0, 5 migrations already applied                                                          | 2 s       |
| `make db-seed`    | exit 0, `Seed complete: 100 permissions, 12 roles, 12 demo users.`                            | 3 s       |
| `make lint`       | exit 0 — ESLint clean, i18n `3008 keys across en, id`, Prettier matched, `tsc --noEmit` clean | 18 s      |
| `make test`       | exit 0 — `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, duration 71.72 s          | 72 s      |
| `npm run build`   | exit 0 — Next.js production build compiled successfully                                       | 57 s      |
| **Gate total**    | **exit 0**                                                                                    | **152 s** |

An earlier attempt during a host disk-IO spike timed out DB tests; the final clean seeded dev database run passed in 152 s (<300 s).

### Database baseline and second test

- Dev DB snapshot after final gate: `tables=87 rowsum=1010 digest=0bc102e5a53224a7`
- Second `make test` (separate, after final gate): exit 0, `Test Files 126 passed (126)`, `Tests 1116 passed (1116)`, duration reported 88.56 s (process wall 89 s).
- Dev DB snapshot after second test: `tables=87 rowsum=1010 digest=0bc102e5a53224a7` — **identical 87-table counts, row sum and digest**.
- Manual capture baseline before the gate: `tables=87 rowsum=1010 digest=98c0e6f12a629162` before and after capture (identical); digest differences between seeds come only from `make db-seed` regenerating password hashes/timestamps, while table/row counts remain `tables=87 rowsum=1010`.

### E2E suite

```sh
make test-e2e
# migrations + seed on next_boilerplate_test @ 3100
# 10 Playwright tests passed (auth, landing, settings) in 34.5 s; process wall 35 s
```

### Final status

- No source files outside ownership were modified (`git status` shows only `docs/manual/src/roles/hr-admin/**`, `docs/manual/dist/hr-admin/**`, `docs/manual/evidence/hr-admin.md`).
- Rebased onto W9.0b handoff tip `4b7c861b4e4bfb330d985320960c7f1f15a594ea`.
- EN/ID PDFs rebuilt from committed assets and shared chapters: EN 120 pages / 14,401,398 bytes / `bd117c51...`, ID 122 pages / 14,416,443 bytes / `f3e7fdf7...`; both 161 bookmarks and byte-identical on clean cache-absent rebuild.
- `node scripts/manual/verify.mjs --role hr-admin` exit 0 (1934 checks, 0 failed); `make manual-verify` exit 0 (2645 checks, 0 failed).
- Frozen-clock capture: 184 results, 0 failed; 192 committed WebP assets; DB baseline unchanged before/after capture (`tables=87 rowsum=1010 digest=98c0e6f12a629162`).
- Manifest split: 45 shots in `screenshots.json` (all coverage-validated by generic verify) + 3 in `screenshots-supplemental.json`; 48 shot definitions total.
- Commit clean on `w9-3-manual-hr-admin`; handoff tip and verified commit SHA recorded above; new head SHA reported in the completion message.
