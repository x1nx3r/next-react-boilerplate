# W9.11 Auditor role manual — evidence

- Date: 2026-12-26
- Branch: `w9-11-manual-auditor`
- Base: `main` @ `1dbf8df3c1f2cb514e0e7105a7fa5bef0b257cf5` (stable integration base with W9.0b tooling)
- Actor: `auditor@example.com` (`HRIS-ROLE-011`, TENANT scope, account type `AUDITOR`)
- Base version: `W9.0`
- Ownership: `docs/manual/src/roles/auditor/**`, `docs/manual/dist/auditor/**`, `docs/manual/evidence/auditor.md` only.

## Delivered artifacts

| Area                  | Path                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata         | `docs/manual/src/roles/auditor/role.json` (`status: published`, EN+ID summary/audience, 18 permission modules)                                           |
| EN chapters           | `docs/manual/src/roles/auditor/en/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-screens-and-fields,16-index}.md` |
| ID chapters           | `docs/manual/src/roles/auditor/id/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-screens-and-fields,16-index}.md` |
| Screenshot manifest   | `docs/manual/src/roles/auditor/screenshots.json` (41 shots × EN/ID × desktop/mobile)                                                                     |
| Committed screenshots | `docs/manual/src/roles/auditor/assets/<locale>/<viewport>/<name>.webp` (164 WebP files, 4,825,986 bytes)                                                 |
| Built PDFs            | `docs/manual/dist/auditor/manual-auditor-en.pdf`, `manual-auditor-id.pdf`                                                                                |
| Evidence              | `docs/manual/evidence/auditor.md`                                                                                                                        |

The two skeleton files `en/01-role-overview.md` and `id/01-role-overview.md` were
replaced by the required numbered chapters. Figures in both locales reference
the committed `assets/**` files, so builds and deterministic rebuilds require
no `.manus` screenshot cache.

## Coverage matrix (zero gaps)

### Static coverage CLI result

```sh
node scripts/manual/coverage.mjs --role auditor
```

- Granted permission tokens: 28; role code `HRIS-ROLE-011`; demo account in `prisma/seed.ts`: yes.
- Navigation items: 29 (25 application + 4 settings); reachable pages statically: 41 (12 via direct guard); reachable server actions matched by permission: 5 of 102.
- Gaps reported: 0 missing role codes, 0 unknown tokens in nav/pages/actions, 0 visible nav items without a route, 8 app pages without a permission token, 16 server actions without a permission check, 12 reachable pages not linked from navigation.

### Runtime route and action audit

Browser audit as `auditor@example.com` visited every application route, query
variant and redirect with locale `en`. Runtime confirms **41 reachable
application pages** and reconciles one static false positive and one unlisted
page:

| Discrepancy                  | Static result                                      | Runtime result                                                  | Disposition                                       |
| ---------------------------- | -------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------- |
| `/performance/team`          | Listed reachable via `hris.performance.cycle.read` | `302 → /403` (also needs `assessment.manager` or `goal.manage`) | Documented as forbidden in `11-pages-and-actions` |
| `/me/attendance/corrections` | Omitted (no guard token, not in nav)               | `200`, own correction form                                      | Documented and counted in the 41 reachable pages  |

Reachable application pages (41):

- **Core:** `/dashboard`, `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/audit`, `/reports`, `/reports/[key]` (13 allowed keys), `/exports`, `/settings` (redirect to `/settings/profile`), `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`.
- **People/attendance:** `/people`, `/people/[id]`, `/organization` (tree/positions/masters tabs), `/attendance` (sites/shifts/schedules tabs), `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/profile`.
- **Payroll:** `/payroll` (periods/runs tabs), `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/me/payslips`.
- **Hiring:** `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`.
- **Performance/notifications:** `/performance/my` (guards/result tabs; `tab=self|peers` → 403), `/performance/competency` (gap results; `tab=frameworks|mappings` → 403), `/performance/career`, `/notifications`.

Forbidden routes verified (redirect to `/403`; missing records 404 before
authorization where applicable): `/admin/access`, `/approvals`,
`/approvals/[id]`, `/corrections/bulk`,
`/corrections/[correctionId]/decision`, `/me/leave/new`, `/people/new`,
`/performance`, `/performance/cycles/[id]`, `/performance/development`,
`/performance/team`, `/performance/my?tab=self`,
`/performance/my?tab=peers`,
`/performance/competency?tab=frameworks`,
`/performance/competency?tab=mappings`. Report filter probes returned 422
`FILTER_NOT_ALLOWED` (`?bad=1`) and 422 `VALIDATION_FAILED`
(`?status=INVALID`).

### Server action audit

Permission-gated actions matched by the CLI: `refreshIdentityUsersAction`
(`hris.identity.user.read`), `requestExportAction` (`hris.report.export`),
`createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`
(`hris.report.view`). Authenticated self-service actions reachable by the
Auditor: `createExportDownloadTokenAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `updateProfileAction`,
`confirmPasswordAction`, `setLocale`, `createCorrectionAction` / inline
`submitCorrection`. The 16 unguarded actions reported by the CLI were reviewed
one by one: reachable self-service actions above versus
`updateSelfProfileAction` (`hris.self.update`), `cancelLeaveAction`
(`hris.leave.request`), `moveApplicationStageAction`, onboarding task actions,
`assignPeerReviewersAction`, `computeGapsAction` and `endMyImpersonationAction`
(no active impersonation), all failing closed. Full tables are in
`11-pages-and-actions.md`.

### Gap dispositions

| CLI gap category                                                           | Items                                                                                                                                                                                                                                                | Disposition                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| App pages without a token                                                  | `/approvals` (403), `/me/attendance/corrections` (reachable), `/notifications` (reachable), `/settings` (redirect), `/settings/{appearance,password,profile,security}` (reachable)                                                                   | Classified and documented                                      |
| Actions without token check                                                | 16 actions listed above                                                                                                                                                                                                                              | Reachable self-service vs. forbidden/not-applicable classified |
| Reachable pages not in navigation                                          | `/admin/roles/[id]`, `/attendance/{corrections,days,exceptions}`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/people/[id]`, `/performance/team` (403), `/reports/[key]` | Documented; `performance/team` flagged as false positive       |
| Unknown tokens / missing routes / missing role code / missing demo account | none                                                                                                                                                                                                                                                 | —                                                              |

## Facts verified against runtime/source

- `HRIS-ROLE-011` grants 28 permissions across **18 modules** (`attendance`,
  `audit`, `competency`, `document`, `employee`, `hiring`, `identity`, `leave`,
  `master`, `onboarding`, `org`, `payroll`, `performance`, `platform`
  (including `hris.export`), `position`, `report`, `self`, `timeline`).
- `TENANT` scope covers the **STC company** inside the STC tenant (one seeded
  company; `TCN` and `TCL` are separate tenants).
- API write calls: syntactically valid requests outside self-service return
  `FORBIDDEN_SCOPE` (403); malformed requests missing the required
  `Idempotency-Key`/`client_request_id` fail `VALIDATION_FAILED` (422) before
  permission checks. `/me/attendance` uses `requireActor` only; its history
  block needs `hris.attendance.read` and leave quota needs `hris.leave.read`.
- Seeded demo data: 12 users, 12 roles, 12 employees, 5 org units, 5 positions,
  1 site, 2 shifts, 1 schedule, 36 leave balances, 9 salary components,
  12 compensations; transactional audit/export/payroll/hiring/performance
  screens are intentionally empty in the seed.

## Manual pipeline commands and results

### Build

```sh
node scripts/manual/build.mjs --role auditor
# built docs/manual/dist/auditor/manual-auditor-en.pdf — 85 pages, 11691 KB, 102 bookmarks, 13781 ms
# built docs/manual/dist/auditor/manual-auditor-id.pdf — 83 pages, 11886 KB, 102 bookmarks, 13557 ms
```

### Shared verifier (generic W9.0b tooling)

```sh
node scripts/manual/verify.mjs --role auditor
# exit 0 — verify: 1623 checks passed, 0 failed (29.24 s incl. deterministic rebuild)
node scripts/manual/verify.mjs
# exit 0 — verify: 4125 checks passed, 0 failed (10.74 s)
```

- The explicit `--role auditor` run rebuilt both PDFs into a temp directory and
  confirmed byte-identical determinism:
  - EN `60ab235ca8581d15a451e73d10a933171e1bd4779306e7bae1c467eed18b6162`
  - ID `0b71894ab9177fb9c1802cb691700fe954b6487d62cd72c158078fdb99614308`

### Deterministic capture (two runs, frozen clock)

```sh
# Production server preloaded with frozen clock + E2E=1 (rate limit off)
NODE_OPTIONS="--require scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z TZ=UTC E2E=1 \
  node node_modules/next/dist/bin/next start -p 3000
node scripts/manual/capture.mjs --self-test --role auditor --keep-temp
```

- Exit 0 in 695 s (two full captures while the host was loaded); server health
  `/api/health` = 200; every route returned HTTP < 400 and no capture failed.
- Run 1: 164 images, 0 failures; DB baseline before/after
  `tables=87 rowsum=1010 digest=072c47af2f30c697` (identical).
- Run 2: 164 images, 0 failures; DB baseline before/after
  `tables=87 rowsum=1010 digest=072c47af2f30c697` (identical).
- `self-test: 164 file(s) compared, 164 identical SHA-256 hash(es), 0 failed`
  and `self-test: PASS (two consecutive captures produced identical image hashes
and identical DB baseline)`.
- Run-1 outputs (all 164 WebP files) were copied byte-for-byte into
  `docs/manual/src/roles/auditor/assets/<locale>/<viewport>/`. The harness
  deleted every auth session it created; baseline remained identical.
- The frozen clock (2026-01-01T00:00:00Z) is visible in date-rendering frames
  such as `me-attendance` and report "As of" labels, so recaptures are
  date-stable.

## Screenshot inventory

Manifest: `docs/manual/src/roles/auditor/screenshots.json`. Committed assets:
`docs/manual/src/roles/auditor/assets/<locale>/<viewport>/<name>.webp`
(41 names × 2 locales × 2 viewports = 164 files, 4,825,986 bytes; desktop
1440×900, mobile 390×844). All 37 per-locale PDF figures reference existing
committed assets.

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

## PDF internals (committed)

| Property                    | EN                                                                 | ID                                                                 |
| --------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| File                        | `docs/manual/dist/auditor/manual-auditor-en.pdf`                   | `docs/manual/dist/auditor/manual-auditor-id.pdf`                   |
| Pages                       | 85                                                                 | 83                                                                 |
| Page size                   | A4 595.28 × 841.89 pt                                              | A4                                                                 |
| Outline bookmarks           | 102                                                                | 102                                                                |
| Embedded images / alt texts | 37 / 37                                                            | 37 / 37                                                            |
| Internal link annotations   | 183                                                                | 183                                                                |
| Embedded fonts              | 15 (embedded)                                                      | 15 (embedded)                                                      |
| Tagged structure / language | yes / `en`                                                         | yes / `id`                                                         |
| Metadata Title              | Auditor Role Manual (EN)                                           | Panduan Peran Auditor (ID)                                         |
| Author / dates              | STC HRIS · D:20260101000000+00'00'                                 | STC HRIS · D:20260101000000+00'00'                                 |
| SHA-256                     | `60ab235ca8581d15a451e73d10a933171e1bd4779306e7bae1c467eed18b6162` | `0b71894ab9177fb9c1802cb691700fe954b6487d62cd72c158078fdb99614308` |

## Contract gate and regression checks

### Exact gate

Command (run verbatim from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Result: exit `0` in **103 s** (< 300 s). `make db-migrate` reported no pending
migrations; `make db-seed` reported `Seed complete: 100 permissions, 12 roles,
12 demo users`; `make lint` passed ESLint, i18n (`3008 keys across en, id`),
Prettier and `tsc --noEmit`; `make test` passed `126` files / `1116` tests in
`46.41 s`; `npm run build` compiled in `22.5 s` with TypeScript in `5.5 s`.

### Database table counts

- After migrations: **87 public tables** (`information_schema.tables where
table_schema='public'`).
- Second `make test`: exit `0`, tables before `87`, tables after `87`,
  `126` files / `1116` tests passed in `47.60 s` (identical 87-table schema).
- No product schema, migration, seed, route, shared script or test file was
  modified; the diff is confined to `docs/manual/src/roles/auditor/**`,
  `docs/manual/dist/auditor/**` and `docs/manual/evidence/auditor.md`.

### End-to-end suite

```sh
make test-e2e
```

Result: exit `0`, `10 passed (28.2 s)` across `tests/e2e/auth.spec.ts`,
`landing.spec.ts` and `settings.spec.ts`.

### Known limitations / notes

- The seeded database has no audit events, export jobs, payroll periods/runs,
  payslips, hiring transactions, cycles, competency gaps or notifications; the
  manual documents both these seeded empty states and the populated-screen
  fields/actions from source. All screenshots are truthful frozen-clock seeded
  states.
- Shared tooling was rebased onto stable base `main`
  (`1dbf8df3c1f2cb514e0e7105a7fa5bef0b257cf5`, which includes W9.0b);
  `scripts/manual/**` was not edited by this slice. No custom verifier script is
  committed.

## Final branch state

- Committed artifacts include sources, manifest, 164 screenshot assets, PDFs and
  this evidence file.
- Stable base main: `1dbf8df3c1f2cb514e0e7105a7fa5bef0b257cf5`.
- Final branch tip: reported in the handoff reply; no branch/artifact commit SHA
  is recorded in this evidence file.
