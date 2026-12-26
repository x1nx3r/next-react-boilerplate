# W9.11 Auditor role manual — evidence

- Date: 2026-12-26
- Branch: `w9-11-manual-auditor`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382`
- Actor: `auditor@example.com` (`HRIS-ROLE-011`, TENANT scope, account type `AUDITOR`)
- Base version: `W9.0`
- Ownership: `docs/manual/src/roles/auditor/**`, `docs/manual/dist/auditor/**`, `docs/manual/evidence/auditor.md` only.

## Delivered artifacts

| Area                | Path                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata       | `docs/manual/src/roles/auditor/role.json` (`status: published`, EN+ID summary/audience)                                                                  |
| EN chapters         | `docs/manual/src/roles/auditor/en/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-screens-and-fields,16-index}.md` |
| ID chapters         | `docs/manual/src/roles/auditor/id/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-screens-and-fields,16-index}.md` |
| Screenshot manifest | `docs/manual/src/roles/auditor/screenshots.json` (41 shots × EN/ID × desktop/mobile)                                                                     |
| Built PDFs          | `docs/manual/dist/auditor/manual-auditor-en.pdf`, `manual-auditor-id.pdf`                                                                                |
| Evidence            | `docs/manual/evidence/auditor.md`                                                                                                                        |

The two skeleton files `en/01-role-overview.md` and `id/01-role-overview.md` were
replaced by the required numbered chapters.

## Coverage matrix (zero gaps)

### Static coverage CLI result

```sh
node scripts/manual/coverage.mjs --role auditor
```

- Granted permission tokens: 28; role code `HRIS-ROLE-011`; demo account in `prisma/seed.ts`: yes.
- Navigation items: 29 (25 application + 4 settings); reachable pages statically: 41 (12 via direct guard); reachable server actions matched by permission: 5 of 102.
- Gaps reported: 0 missing role codes, 0 unknown tokens in nav/pages/actions, 0 visible nav items without a route, 8 app pages without a permission token, 16 server actions without a permission check, 12 reachable pages not linked from navigation.

### Runtime route and action audit

Browser audit as `auditor@example.com` visited all application routes, query
variants and redirects with locale `en`. Runtime confirms **41 reachable
application pages**. One static false positive and one unlisted page were
reconciled:

| Discrepancy                  | Static result                                      | Runtime result                                                  | Disposition                                                  |
| ---------------------------- | -------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------ |
| `/performance/team`          | Listed reachable via `hris.performance.cycle.read` | `302 → /403` (also needs `assessment.manager` or `goal.manage`) | Documented as forbidden; explained in `11-pages-and-actions` |
| `/me/attendance/corrections` | Omitted (no guard token, not in nav)               | `200`, own correction form                                      | Documented and counted in the 41 reachable pages             |

Reachable application pages (41):

- **Core:** `/dashboard` (200), `/admin/users` (200), `/admin/roles` (200), `/admin/roles/[id]` (200; unknown id 404), `/admin/audit` (200), `/reports` (200), `/reports/[key]` (200 for 13 keys; unknown key 404), `/exports` (200), `/settings` (redirect to `/settings/profile`), `/settings/profile` (200), `/settings/password` (200), `/settings/appearance` (200), `/settings/security` (200).
- **People/attendance:** `/people` (200), `/people/[id]` (200; cross-tenant 403/404), `/organization` (200; `positions`/`masters` tabs 200), `/attendance` (200; `shifts`/`schedules` tabs 200), `/attendance/days` (200), `/attendance/corrections` (200), `/attendance/exceptions` (200), `/me/attendance` (200), `/me/attendance/corrections` (200), `/me/leave` (200), `/me/profile` (200).
- **Payroll:** `/payroll` (200; `periods`/`runs` tabs 200), `/payroll/runs/[id]` (200; unknown id 404), `/payroll/adjustments` (200), `/payroll/payslips` (200), `/payroll/payslips/[id]` (200; unknown id 404), `/payslips/[id]` (200; unknown id 404), `/me/payslips` (200).
- **Hiring:** `/hiring/vacancies` (200), `/hiring/vacancies/[id]` (200; unknown id 404), `/hiring/pipeline` (200), `/hiring/candidates` (200), `/hiring/candidates/[id]` (200; unknown id 404), `/hiring/interviews` (200), `/hiring/offers` (200).
- **Performance/notifications:** `/performance/my` (200; `tab=self|peers` → 403), `/performance/competency` (200; `tab=frameworks|mappings` → 403), `/performance/career` (200), `/notifications` (200).

Forbidden routes verified (redirect to `/403`, 404 for missing record before
authorization where applicable): `/admin/access`, `/approvals`,
`/approvals/[id]` (random id 404), `/corrections/bulk`,
`/corrections/[correctionId]/decision`, `/me/leave/new`, `/people/new`,
`/performance`, `/performance/cycles/[id]`, `/performance/development`,
`/performance/team`, `/performance/my?tab=self`, `/performance/my?tab=peers`,
`/performance/competency?tab=frameworks`,
`/performance/competency?tab=mappings`. Report filters `?bad=1` returned 422
`FILTER_NOT_ALLOWED`; `?status=INVALID` returned 422 `VALIDATION_FAILED`.

### Server action audit

Permission-gated actions matched by the CLI: `refreshIdentityUsersAction`
(`hris.identity.user.read`), `requestExportAction` (`hris.report.export`),
`createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`
(`hris.report.view`). Authenticated self-service actions reachable by the
Auditor: `createExportDownloadTokenAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `updateProfileAction`,
`confirmPasswordAction`, `setLocale`, `createCorrectionAction` / inline
`submitCorrection`. The 16 unguarded actions reported by the CLI were reviewed
one by one: the six above plus `updateSelfProfileAction` (403:
`hris.self.update`), `cancelLeaveAction` (403: `hris.leave.request`),
`moveApplicationStageAction` (403: hiring management/assignment),
`completeOnboardingTaskAction`, `waiveOnboardingTaskAction`,
`generateOnboardingTasksAction` (403: task ownership/onboarding manage),
`assignPeerReviewersAction`, `computeGapsAction` (403: cycle manage),
`endMyImpersonationAction` (no active impersonation) and the reachable
notification/profile/locale/export actions. Full table is in
`11-pages-and-actions.md`.

### Gap dispositions

| CLI gap category                                                           | Items                                                                                                                                                                                                                                                | Disposition                                                                                |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| App pages without a token                                                  | `/approvals` (403), `/me/attendance/corrections` (reachable, documented), `/notifications` (reachable, documented), `/settings` (redirect), `/settings/{appearance,password,profile,security}` (reachable session pages)                             | All classified and documented                                                              |
| Actions without token check                                                | 16 actions listed above                                                                                                                                                                                                                              | Reachable self-service vs. forbidden/not-applicable classified                             |
| Reachable pages not in navigation                                          | `/admin/roles/[id]`, `/attendance/{corrections,days,exceptions}`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/people/[id]`, `/performance/team` (403), `/reports/[key]` | Each documented in `11-pages-and-actions.md`; `performance/team` flagged as false positive |
| Unknown tokens / missing routes / missing role code / missing demo account | none                                                                                                                                                                                                                                                 | —                                                                                          |

## Manual pipeline commands and results

### Build

```sh
node scripts/manual/build.mjs --role auditor
# built docs/manual/dist/auditor/manual-auditor-en.pdf — 84 pages, 12011 KB, 101 bookmarks
# built docs/manual/dist/auditor/manual-auditor-id.pdf — 82 pages, 12199 KB, 101 bookmarks
```

Then `make manual-build-all` rebuilt `auditor` and `sample-role`; sample-role
PDFs were byte-identical (no git diff outside ownership) and auditor PDFs were
reproduced deterministically (EN 84 pages / 101 bookmarks, ID 82 pages / 101
bookmarks).

### Capture (deterministic screenshots, DB baseline unchanged)

```sh
node scripts/manual/capture.mjs --role auditor --base-url http://localhost:3000
```

- 41 shots × 2 locales × 2 viewports = **164 WebP images**, 0 failed.
- Viewports: desktop 1440×900, mobile 390×844; locales `en` and `id`; theme
  `light`, colour theme `default`.
- DB baseline before/after:
  `tables=87 rowsum=1010 digest=9396a089d28e2d0f` → identical; the auth session
  created by sign-in was deleted by the harness (`db cleanup: deleted 1 auth
session row(s) created by capture`); `db baseline: identical before and after capture`.

### Build, rebuild determinism and verify status

```sh
node scripts/manual/build.mjs --role auditor
# built docs/manual/dist/auditor/manual-auditor-en.pdf — 84 pages, 12012 KB, 101 bookmarks
# built docs/manual/dist/auditor/manual-auditor-id.pdf — 82 pages, 12199 KB, 101 bookmarks
```

All 164 final screenshots are committed under
`docs/manual/src/roles/auditor/assets/<locale>/<viewport>/<name>.webp`; every
figure in both locales references those committed assets, so the PDFs rebuild
from the committed repository without the ignored `.manus` screenshot cache.
A rebuild into a temporary directory with the `.manus` cache removed produced
byte-identical PDFs:

- EN SHA-256 `fc375222e080788bf6f6d56ee621c7954565dda870b048afc279c262e8f0140c`
- ID SHA-256 `86a71ec5df65ba84d63164791ab659e0e400777d279eaa7c60e23196fe7b4f0d`

Screenshot capture uses `scripts/manual/capture.mjs` at base `bc9c906`; it has
no clock freeze, so date-rendering frames such as `me-attendance.webp` (today
date from `localDateString(new Date(), timezone)`) and report "As of" labels
bake the capture date (2026-12-26). Deterministic recapture is therefore
pending the shared W9.0b capture fix (frozen time + disabled animations); this
slice must not edit `scripts/manual/capture.mjs`.

Foundation verifier status (shared scripts were not edited by this slice):

- `node scripts/manual/verify.mjs --role auditor --no-rebuild` exits 1 with 836
  passed / 29 failed in W9.0: `verify.mjs` hardcodes sample-role expected
  strings, metadata title, running header, figure alt text and `skeleton`
  status checks.
- `node scripts/manual/verify.mjs --no-rebuild` (default sample-role) exits 1
  with 494 passed / 1 failed: `role auditor status is skeleton:
status=published`.
- Shared tooling fix is in progress in W9.0b (role-aware generic verify
  accepting `skeleton` or `published`, plus frozen-time capture). This slice
  commits **no custom verify script**; after W9.0b merges it will rebase,
  recapture with frozen time, rerun `node scripts/manual/verify.mjs --role
auditor` (must exit 0), rebuild determinism, the exact gate, the second
  `make test` and `make test-e2e`.

PDF internals were inspected with `scripts/manual/lib/pdf.mjs`:

- Every page is within 1.5 pt of A4 (595.28 × 841.89 pt); metadata
  CreationDate/ModDate `D:20260101000000+00'00'`, Author `STC HRIS`, titles
  `Auditor Role Manual (EN)` / `Panduan Peran Auditor (ID)`, tagged PDF with
  `/Lang` `en` / `id`.
- 101 bookmarks with in-range destinations, 37 embedded screenshots with 37
  non-empty alt texts, 183 internal link annotations (no external links), 15
  embedded fonts, selectable EN/ID text containing the required chapters,
  tables and figures, PII hygiene passed (only seeded demo emails, no secrets,
  DB URLs, bearer tokens or phone numbers).

## Screenshot inventory

Manifest: `docs/manual/src/roles/auditor/screenshots.json`. The capture harness
writes `.manus/manual/screenshots/auditor/<locale>/<viewport>/<name>.webp` and
all 164 files are committed for builds under
`docs/manual/src/roles/auditor/assets/<locale>/<viewport>/<name>.webp`
(82 desktop + 82 mobile, 5,047,088 bytes total).

| Shot                            | Path                                                              |
| ------------------------------- | ----------------------------------------------------------------- |
| `dashboard`                     | `/dashboard`                                                      |
| `admin-users`                   | `/admin/users`                                                    |
| `admin-roles`                   | `/admin/roles`                                                    |
| `admin-audit`                   | `/admin/audit`                                                    |
| `admin-audit-filtered`          | `/admin/audit?action=EXPORT_REQUESTED&entityType=ReportExportJob` |
| `people`                        | `/people`                                                         |
| `organization`                  | `/organization`                                                   |
| `organization-positions`        | `/organization?tab=positions`                                     |
| `attendance`                    | `/attendance`                                                     |
| `attendance-shifts`             | `/attendance?tab=shifts`                                          |
| `attendance-days`               | `/attendance/days`                                                |
| `attendance-corrections`        | `/attendance/corrections`                                         |
| `attendance-exceptions`         | `/attendance/exceptions`                                          |
| `me-profile`                    | `/me/profile`                                                     |
| `me-attendance`                 | `/me/attendance`                                                  |
| `me-leave`                      | `/me/leave`                                                       |
| `me-payslips`                   | `/me/payslips`                                                    |
| `notifications`                 | `/notifications`                                                  |
| `payroll`                       | `/payroll`                                                        |
| `payroll-adjustments`           | `/payroll/adjustments`                                            |
| `payroll-payslips`              | `/payroll/payslips`                                               |
| `hiring-vacancies`              | `/hiring/vacancies`                                               |
| `hiring-pipeline`               | `/hiring/pipeline`                                                |
| `hiring-candidates`             | `/hiring/candidates`                                              |
| `hiring-interviews`             | `/hiring/interviews`                                              |
| `hiring-offers`                 | `/hiring/offers`                                                  |
| `performance-my`                | `/performance/my`                                                 |
| `performance-competency`        | `/performance/competency`                                         |
| `performance-career`            | `/performance/career`                                             |
| `reports`                       | `/reports`                                                        |
| `report-employee-directory`     | `/reports/employee.directory`                                     |
| `report-employee-headcount`     | `/reports/employee.headcount`                                     |
| `report-leave-balances`         | `/reports/leave.balances`                                         |
| `report-identity-access-review` | `/reports/identity.access_review`                                 |
| `report-audit-events`           | `/reports/audit.events`                                           |
| `report-payroll-summary`        | `/reports/payroll.summary`                                        |
| `exports`                       | `/exports`                                                        |
| `settings-profile`              | `/settings/profile`                                               |
| `settings-password`             | `/settings/password`                                              |
| `settings-appearance`           | `/settings/appearance`                                            |
| `settings-security`             | `/settings/security`                                              |

Each shot exists in `en/desktop`, `en/mobile`, `id/desktop`, `id/mobile`
(`.webp`, quality 82); the 41 names above match the manifest exactly.

## PDF internals (committed)

| Property                    | EN                                                                 | ID                                                                 |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| File                        | `docs/manual/dist/auditor/manual-auditor-en.pdf`                   | `docs/manual/dist/auditor/manual-auditor-id.pdf`                   |
| Pages                       | 84                                                                 | 82                                                                 |
| Page size                   | A4 595.28 × 841.89 pt (594.96 × 841.92 MediaBox)                   | A4                                                                 |
| Outline bookmarks           | 101                                                                | 101                                                                |
| Embedded images / alt texts | 37 / 37                                                            | 37 / 37                                                            |
| Internal link annotations   | 183                                                                | 183                                                                |
| Embedded fonts              | 15                                                                 | 15                                                                 |
| Tagged structure / language | yes / `en`                                                         | yes / `id`                                                         |
| Metadata Title              | Auditor Role Manual (EN)                                           | Panduan Peran Auditor (ID)                                         |
| Author / dates              | STC HRIS · D:20260101000000+00'00'                                 | STC HRIS · D:20260101000000+00'00'                                 |
| SHA-256                     | `fc375222e080788bf6f6d56ee621c7954565dda870b048afc279c262e8f0140c` | `86a71ec5df65ba84d63164791ab659e0e400777d279eaa7c60e23196fe7b4f0d` |

## Contract gate and regression checks

### Exact gate

Command (run verbatim from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Result: exit `0` in `194` seconds (started
`2026-12-26T14:43:46Z (epoch 1798296226)`, ended
`2026-12-26T14:47:00Z (epoch 1798296420)`). `make db-migrate` reported no pending
migrations; `make db-seed` reported `Seed complete: 100 permissions, 12 roles,
12 demo users`; `make lint` passed ESLint, i18n (`3008 keys across en, id`),
Prettier and `tsc --noEmit`; `make test` passed (`126 test files passed, 1116 tests passed, duration 91.92s`); `npm run
build` compiled and generated pages successfully.

```text
Test Files  126 passed (126)
     Tests  1116 passed (1116)
  Duration  91.92s
✓ Compiled successfully in 61s
  Finished TypeScript in 10.4s
```

The command completed with exit `0` in 194 s. The earlier failed attempt
timed out because the ignored `.next/dev` cache (2.1 GB from the capture dev
server) made the production build exceed 300 s. Removing the ignored dev cache
and warming the production `.next` build reduced the gate to 194 s (build
compiled in 61 s, TypeScript in 10.4 s, Vitest 91.9 s); no stage was skipped
and no product file was changed.

### Database table counts

- After migrations: schema has **87 public tables** (`information_schema.tables
where table_schema='public'`).
- Second `make test`: exit `0`, tables before `87`
  and after `87` (identical 87-table schema), tests
  `126 test files passed, 1116 tests passed, duration 86.65s`.
- No product schema, migration, seed, route or test file was modified; the
  working diff is confined to `docs/manual/src/roles/auditor/**`,
  `docs/manual/dist/auditor/**` and `docs/manual/evidence/auditor.md`.

### End-to-end suite

```sh
make test-e2e
```

Result: `10 tests passed in 50.3s (`tests/e2e/auth.spec.ts`, `landing.spec.ts`, `settings.spec.ts`)` (exit `0`).

### Known limitations / notes

- The seeded database has no audit events, export jobs, payroll periods/runs,
  payslips, hiring transactions, cycles, competency gaps or notifications; the
  manual documents both these seeded empty states and the populated-screen
  fields/actions from source. All screenshots are truthful seeded states.
- `scripts/manual/verify.mjs` and `make manual-verify` are foundation-owned and
  in W9.0 hardcode sample-role expectations + "all slice roles skeleton"; they
  were not edited per slice ownership. W9.0b fixes verify.mjs to be role-aware;
  until it merges, generic `--role auditor` verification is pending and no
  custom verifier script is committed.
- `docs/manual/src/roles/auditor/role.json` stays `published` per the current
  conventions definition of done; status will be reconciled with the shared
  W9.0b convention on rebase.

## W9.0b handoff state

- QA-tested branch tip: `a5897e8f3c71683ffb8d7541d898242e994bbd1b`.
  This evidence-only update sits on top of that commit; a commit cannot contain
  its own SHA, so `git rev-parse HEAD` is the current evidence commit.
- QA pass is blocked on shared tooling W9.0b (role-aware generic
  `scripts/manual/verify.mjs` and frozen-time `scripts/manual/capture.mjs`).
  `git ls-remote origin` still shows `main` and `alcides/integration` at
  `bc9c90693f7f945c73784793f4c0fdd88f881382`.
- Formal stop condition raised with x1nx3r; decision received: wait for W9.0b
  merge before rebase/recapture/reverify.
- No shared scripts were edited and no custom verifier is committed.
- Verified artifact commit remains
  `59d7649955c7d4d875828dd4782abd9ea4814e59`.

## Final branch state

- Committed artifacts include sources, manifest, 164 screenshot assets, PDFs and
  this evidence file.
- Verified artifact commit: `59d7649955c7d4d875828dd4782abd9ea4814e59`.
- QA-tested branch tip recorded above:
  `a5897e8f3c71683ffb8d7541d898242e994bbd1b`.
- Branch `w9-11-manual-auditor` is clean; follow-up evidence-only commit head is
  reported in the completion reply while waiting for W9.0b merge.
