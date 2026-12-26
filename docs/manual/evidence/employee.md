# W9.8 Employee manual (EN+ID PDF bundle) — evidence

- Date: 2026-12-26
- Branch: `w9-8-manual-employee`
- Base commit: `bc9c90693f7f945c73784793f4c0fdd88f881382` (current `main` / `origin/main` reference in this workspace)
- Actor: `employee@example.com` (password `password`, role `HRIS-ROLE-008`, scope `OWN`, employee `STC-00008` — Software Engineer)
- Environment: Node v24.24.0, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, local PostgreSQL
  18 cluster (`.manus/postgres`, dev database `next_boilerplate`), Next.js 16.4.6 production build.
- Ownership: only `docs/manual/src/roles/employee/**`, `docs/manual/dist/employee/**` and
  `docs/manual/evidence/employee.md` were added or modified. No shared manual scripts, shared chapters,
  styles, fonts, product code, Prisma schema or tests were edited. `.env` (git-ignored) was created with
  `make env` and Prisma Client generated with `npm run db:generate` to run the local database and seed.

## Delivered artifacts

| Area                     | Path                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata + manifest | `docs/manual/src/roles/employee/role.json`, `screenshots.json`                                                                      |
| English chapters         | `docs/manual/src/roles/employee/en/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md` |
| Indonesian chapters      | `docs/manual/src/roles/employee/id/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md` |
| Built PDFs               | `docs/manual/dist/employee/manual-employee-en.pdf`, `manual-employee-id.pdf`                                                        |
| This evidence            | `docs/manual/evidence/employee.md`                                                                                                  |

The W9.0 skeleton chapters `en/01-role-overview.md` and `id/01-role-overview.md` were replaced by the
role chapters starting at `10-` as required by `conventions.md`.

### Role metadata note (status stays `skeleton`)

`role.json` title, summary and audience were filled in for the real Employee manual. `status` remains
`skeleton` because the foundation `scripts/manual/verify.mjs` (`checkSourceLayout`, lines 197–200)
asserts that every slice role in `SLICE_ROLE_IDS` has `"status": "skeleton"`; flipping Employee to
`published` makes `make manual-verify` fail on that foundation assertion (outside slice ownership).
`node scripts/manual/build.mjs --role employee` builds the role explicitly regardless of status, and the
committed PDFs are produced from the same source. Once the foundation relaxes that check, set
`"status": "published"` and run `make manual-build-all`; the deterministic build reproduces the same bytes.

## Coverage matrix (zero gaps)

Command: `node scripts/manual/coverage.mjs --role employee`

```
Role codes: HRIS-ROLE-008
Demo account: employee@example.com (password password)
Permission tokens granted: 12
Reachable navigation items: 16
Reachable pages: 23 (7 via direct guard, not in nav)
Reachable server actions: 7 of 102
```

Gap lines reported by the static CLI and how the manual resolves each:

| CLI gap                                                                                                                                                                                      | Resolution in the manual                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App pages without a permission token: `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/{appearance,password,profile,security}`                          | Session/own-scope guard; `/approvals` renders 403 for Employee. All reachable ones documented field by field.                                                                                                                                                                                                                                                                                                     |
| Server actions without a permission check (16 listed admin/cross-module actions)                                                                                                             | Their domain functions require admin permissions/scope; the own-scope actions Employee can actually call are listed separately in [Runtime actions](#employee-pages) (`createCorrectionAction`, `cancelLeaveAction`, `updateSelfProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction` plus the check-in/check-out and leave-attachment endpoints). |
| Reachable pages not in navigation: `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/me/leave/new`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/performance/team` | All are documented; `/performance/team` is runtime 403 because the guard also requires manager/goal tokens (static first-token analysis artifact).                                                                                                                                                                                                                                                                |

Every reachable route was verified at runtime with the seeded demo account (Playwright against the
production build on `http://localhost:3000`):

| Route                                                                                                                                                                                                                             | Result                                                                              | Manual section                                            | Screenshot(s)                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| `/dashboard`                                                                                                                                                                                                                      | 200 personal dashboard                                                              | `11-pages-and-actions.md` §Dashboard, `12-workflows.md`   | `dashboard` (desktop+mobile, en+id)                        |
| `/me/profile`                                                                                                                                                                                                                     | 200                                                                                 | §My profile, §Update your self-service profile            | `me-profile` (desktop+mobile, en+id)                       |
| `/me/attendance`                                                                                                                                                                                                                  | 200                                                                                 | §My attendance, §Daily check-in WFO/WFH, §Check-out       | `me-attendance` (desktop+mobile, en+id)                    |
| `/me/attendance/corrections`                                                                                                                                                                                                      | 200 (session + own scope; not in static list)                                       | §Attendance corrections, §Submit an attendance correction | `me-attendance-corrections` (desktop+mobile, en+id)        |
| `/me/leave`                                                                                                                                                                                                                       | 200                                                                                 | §My leave, §Request leave, §Cancel a leave request        | `me-leave` (desktop+mobile, en+id)                         |
| `/me/leave/new`                                                                                                                                                                                                                   | 200                                                                                 | §Request leave, §SICK >2-day attachment                   | `me-leave-new` (desktop+mobile, en+id)                     |
| `/me/payslips`                                                                                                                                                                                                                    | 200 empty state                                                                     | §My payslips                                              | `me-payslips` (desktop+mobile, en+id)                      |
| `/payroll/payslips`                                                                                                                                                                                                               | 200 empty state                                                                     | §My payslips                                              | `payroll-payslips` (desktop+mobile, en+id)                 |
| `/payroll/payslips/[id]`, `/payslips/[id]`                                                                                                                                                                                        | dynamic; own-only guard verified via source; unknown id → 404, other employee → 403 | §Payslip detail and printable view                        | not captured (no seeded payslip row; capture is read-only) |
| `/notifications`                                                                                                                                                                                                                  | 200 empty state                                                                     | §Notifications                                            | `notifications` (desktop+mobile, en+id)                    |
| `/performance/my`                                                                                                                                                                                                                 | 200 empty cycles state                                                              | §My performance                                           | `performance-my` (desktop+mobile, en+id)                   |
| `/performance/competency`                                                                                                                                                                                                         | 200 gaps tab only                                                                   | §Competency                                               | `performance-competency` (desktop+mobile, en+id)           |
| `/performance/development`                                                                                                                                                                                                        | 200 empty plans state                                                               | §Development plans                                        | `performance-development` (desktop+mobile, en+id)          |
| `/performance/career`                                                                                                                                                                                                             | 200 insufficient-data readiness                                                     | §Career                                                   | `performance-career` (desktop+mobile, en+id)               |
| `/settings`                                                                                                                                                                                                                       | redirects to `/settings/profile`                                                    | §Settings profile                                         | —                                                          |
| `/settings/profile`                                                                                                                                                                                                               | 200                                                                                 | §Settings profile                                         | `settings-profile` (desktop+mobile, en+id)                 |
| `/settings/password`                                                                                                                                                                                                              | 200                                                                                 | §Settings password                                        | `settings-password` (desktop+mobile, en+id)                |
| `/settings/appearance`                                                                                                                                                                                                            | 200                                                                                 | §Settings appearance                                      | `settings-appearance` (desktop+mobile, en+id)              |
| `/settings/security`                                                                                                                                                                                                              | 200 2FA disabled                                                                    | §Settings security                                        | `settings-security` (desktop+mobile, en+id)                |
| `/attendance`                                                                                                                                                                                                                     | 200 read-only sites/shifts/schedules                                                | §Attendance administration (read-only)                    | `attendance-admin` (desktop+mobile, en+id)                 |
| `/attendance/days`                                                                                                                                                                                                                | 200 read-only                                                                       | §Attendance administration                                | `attendance-days` (desktop+mobile, en+id)                  |
| `/attendance/corrections`                                                                                                                                                                                                         | 200 legacy correction form                                                          | §Attendance administration                                | `attendance-corrections-admin` (desktop+mobile, en+id)     |
| `/attendance/exceptions`                                                                                                                                                                                                          | 200 read-only                                                                       | §Attendance administration                                | `attendance-exceptions` (desktop+mobile, en+id)            |
| `/403`                                                                                                                                                                                                                            | 200 Access denied                                                                   | §Out-of-scope routes and 403, §403 reference              | not captured (capture harness rejects `/403` as final URL) |
| `/people`, `/people/new`, `/people/[id]` (all tabs), `/organization`, `/approvals`, `/payroll`, `/payroll/adjustments`, `/hiring/**`, `/reports`, `/exports`, `/admin/**`, `/corrections/**`, `/performance`, `/performance/team` | 403 Access denied                                                                   | §Out-of-scope routes and 403, §Complete cannot-do list    | —                                                          |
| `/payslips/x`, `/payroll/payslips/x`                                                                                                                                                                                              | 404 Page not found                                                                  | §404 / §Payslip detail                                    | —                                                          |

Content coverage in both locales (identical 82 heading/figure/table anchors per locale):
role facts and cannot-do list; permission matrix (12 tokens); navigation map (16 items); full route
inventory; static + runtime actions; field-by-field screens for every reachable screen; all states and
empty states; validation messages; error code tables with remediation for punch, correction, leave,
profile/settings, performance, payroll/notifications/session; workflows with audit actions and
notification templates; cross-module handoffs; cannot-do list; troubleshooting FAQ; glossary; index of
routes, tokens, actions, error codes and figure anchors.

## Manual pipeline commands and timings

### Build

```sh
node scripts/manual/build.mjs --role employee
# built docs/manual/dist/employee/manual-employee-en.pdf — 80 pages, 7061 KB, 113 bookmarks, 10006 ms
# built docs/manual/dist/employee/manual-employee-id.pdf — 81 pages, 6910 KB, 113 bookmarks, 9267 ms
# done: 2 PDF(s) in 19273 ms
```

Prettier formatted the owned Markdown/JSON (`npx prettier --write` on `docs/manual/src/roles/employee/**`)
before the final build, so `make lint` formatting passes. Rebuilding from identical sources produces
byte-identical PDFs (checked below).

### Verification (`make manual-verify`)

```
verify: 497 checks passed, 0 failed
```

The foundation verifier covers the shared layout, sample-role PDF internals and determinism; its
`checkSourceLayout` asserts the 12 slice roles remain skeletons (see role metadata note). Employee-specific
PDF internals were additionally verified with the shared `inspectPdf` parser: **90 checks passed, 0 failed**
(details in "PDF internals" below, including deterministic rebuild byte-for-byte).

### Coverage

```sh
node scripts/manual/coverage.mjs --role employee
# 12 tokens, 16 nav items, 23 reachable pages (7 direct), 7 of 102 reachable server actions
```

### Screenshots

Production build served with `npm run start` on `http://localhost:3000` (health `200`), then:

```sh
node scripts/manual/capture.mjs --role employee --base-url http://localhost:3000
# db baseline before: tables=87 rowsum=1014 digest=259e8245d76e1296
# signed in as employee@example.com via auth API (session shared across captures)
# ... 84 captured images ...
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1014 digest=259e8245d76e1296
# db baseline: identical before and after capture
# capture: 84 image(s) for employee from docs/manual/src/roles/employee/screenshots.json, 0 failed
```

- Deterministic viewports: `desktop` 1440×900 and `mobile` 390×844; locales `en` and `id` via the
  `locale` cookie; fixed `theme=light`, `color-theme=default`, light colour scheme.
- 84 WebP files under the ignored cache `.manus/manual/screenshots/employee/<locale>/<viewport>/<name>.webp`.
- Mobile-first attendance screens captured on mobile in both locales: `me-attendance`,
  `me-attendance-corrections`, plus `me-leave`, `me-leave-new`; all screens were captured on both viewports.
- The DB baseline (all 87 public tables, row count + row md5 digest) was identical before and after the run;
  the one auth session created by the capture login was deleted by the harness.

Screenshot manifest (21 shots × 2 viewports × 2 locales = 84 images):

| Name                           | Path                         | Viewports       | Locales |
| ------------------------------ | ---------------------------- | --------------- | ------- |
| `dashboard`                    | `/dashboard`                 | desktop, mobile | en, id  |
| `me-profile`                   | `/me/profile`                | desktop, mobile | en, id  |
| `me-attendance`                | `/me/attendance`             | desktop, mobile | en, id  |
| `me-attendance-corrections`    | `/me/attendance/corrections` | desktop, mobile | en, id  |
| `me-leave`                     | `/me/leave`                  | desktop, mobile | en, id  |
| `me-leave-new`                 | `/me/leave/new`              | desktop, mobile | en, id  |
| `me-payslips`                  | `/me/payslips`               | desktop, mobile | en, id  |
| `notifications`                | `/notifications`             | desktop, mobile | en, id  |
| `performance-my`               | `/performance/my`            | desktop, mobile | en, id  |
| `performance-competency`       | `/performance/competency`    | desktop, mobile | en, id  |
| `performance-development`      | `/performance/development`   | desktop, mobile | en, id  |
| `performance-career`           | `/performance/career`        | desktop, mobile | en, id  |
| `settings-profile`             | `/settings/profile`          | desktop, mobile | en, id  |
| `settings-password`            | `/settings/password`         | desktop, mobile | en, id  |
| `settings-appearance`          | `/settings/appearance`       | desktop, mobile | en, id  |
| `settings-security`            | `/settings/security`         | desktop, mobile | en, id  |
| `attendance-admin`             | `/attendance`                | desktop, mobile | en, id  |
| `attendance-days`              | `/attendance/days`           | desktop, mobile | en, id  |
| `attendance-corrections-admin` | `/attendance/corrections`    | desktop, mobile | en, id  |
| `attendance-exceptions`        | `/attendance/exceptions`     | desktop, mobile | en, id  |
| `payroll-payslips`             | `/payroll/payslips`          | desktop, mobile | en, id  |

Not captured by design: `/403` (harness rejects a final `/403` URL — documented as out-of-scope) and the
dynamic payslip detail/printable pages (`/payroll/payslips/[id]`, `/payslips/[id]`), because no payslip row
is seeded and the capture harness is read-only with an unchanged-DB assertion.

## PDF internals

| Check                                | EN                                                                                                      | ID                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| File                                 | `docs/manual/dist/employee/manual-employee-en.pdf`                                                      | `docs/manual/dist/employee/manual-employee-id.pdf`                                      |
| Bytes                                | 7,230,564                                                                                               | 7,075,456                                                                               |
| SHA-256                              | `f7fb81870bc421f6b4611e9246bcc99a9a18eab3c4a0b4bdc30b92a3b9715639`                                      | `f342360c617a664c8e366bb59974a14e1cedd1cbd926eb1046b169760faa5be5`                      |
| Header                               | `%PDF-`                                                                                                 | `%PDF-`                                                                                 |
| Pages                                | 80                                                                                                      | 81                                                                                      |
| Page boxes                           | A4 594.96 × 841.92 pt (all pages)                                                                       | A4 594.96 × 841.92 pt (all pages)                                                       |
| Bookmarks/outline                    | 113, all in range                                                                                       | 113, all in range                                                                       |
| TOC page numbers                     | 0 mismatches vs outline (depth 0–1), no `00` placeholders                                               | 0 mismatches vs outline, no `00` placeholders                                           |
| Embedded images                      | 16 unique (desktop 1440×900 and mobile 390×844)                                                         | 16 unique                                                                               |
| Tagged alt entries                   | 18                                                                                                      | 18                                                                                      |
| Link annotations                     | 244, all internal, 0 external                                                                           | 233, all internal, 0 external                                                           |
| Tagged PDF / Lang                    | yes / `en`                                                                                              | yes / `id`                                                                              |
| Fonts                                | Inter + Instrument Serif embedded; all fonts embedded (header/footer Liberation Sans fallback embedded) | same                                                                                    |
| Metadata Title                       | `Employee Role Manual (EN)`                                                                             | `Panduan Peran Karyawan (ID)`                                                           |
| Metadata Author / Subject / Keywords | `STC HRIS` / real Employee summary / `STC HRIS, role manual, Employee, employee, EN, W9.0`              | `STC HRIS` / ringkasan Karyawan / `STC HRIS, role manual, Karyawan, employee, ID, W9.0` |
| CreationDate / ModDate               | `D:20260101000000+00'00'` both                                                                          | `D:20260101000000+00'00'` both                                                          |
| Deterministic rebuild                | byte-identical (`scripts/manual/build.mjs --role employee --out <tmp>`)                                 | byte-identical                                                                          |
| Running header / footer              | `Employee · EN · W9.0` / `Page X of 80`                                                                 | `Karyawan · ID · W9.0` / `Halaman X dari 81`                                            |
| Text selectability                   | 121,971 chars extracted                                                                                 | 126,451 chars extracted                                                                 |
| PII hygiene                          | 12 seeded demo emails only; no secrets, database URLs, bearer tokens, API keys or long phone numbers    | same                                                                                    |

Text samples confirmed in extraction: EN headings `Employee role overview`, `Role facts`,
`Pages, screens and actions`, `Employee workflows`, `Troubleshooting, FAQ and error reference`,
`Employee glossary`, `Index`, `Table 1`, `Figure 1`; ID headings `Sekilas peran Karyawan`,
`Fakta peran`, `Halaman, layar, dan tindakan`, `Alur kerja Karyawan`,
`Pemecahan masalah, FAQ dan referensi kesalahan`, `Glosarium Karyawan`, `Indeks`, `Tabel 1`,
`Gambar 1`; cover brand `STC HRIS · ROLE MANUAL SERIES` / `STC HRIS · SERI PANDUAN PERAN`.

## Gate results

Exact gate command run verbatim from the repository root (dev DB seeded; 87 public tables):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

| Step              | Result                      | Notes                                                                             |
| ----------------- | --------------------------- | --------------------------------------------------------------------------------- |
| `make db-start`   | exit 0                      | `postgres ready on 127.0.0.1:5432`                                                |
| `make db-migrate` | exit 0                      | no pending migrations                                                             |
| `make db-seed`    | exit 0                      | `Seed complete: 100 permissions, 12 roles, 12 demo users.`                        |
| `make lint`       | exit 0                      | ESLint, i18n parity, Prettier (`All matched files use Prettier code style!`), tsc |
| `make test`       | exit 0                      | 126 test files, 1116 tests passed (86.43 s)                                       |
| `npm run build`   | exit 0                      | Next.js 16.4.6 production build, dynamic routes listed                            |
| **Gate total**    | **exit 0, 297 s (< 300 s)** | `GATE_EXIT=0 ELAPSED=297`                                                         |

DB snapshot after the gate (all public tables, count + row md5 digest via
`scripts/manual/lib/db.mjs` snapshotDatabase):

```json
{
  "tables": 87,
  "rowsum": 1014,
  "digest": "259e8245d76e1296",
  "countsHash": "0f5a11e19f542b364bc5aefbaa6500d8f7c7dc168f416a127a1420392c469a34"
}
```

### Second `make test`

```sh
make test
# Test Files 126 passed (126), Tests 1116 passed (1116), Duration 79.81 s, exit 0 (TEST2_EXIT=0 ELAPSED=80)
```

DB snapshot after the second test run was identical in table count and per-table counts:

```json
{
  "tables": 87,
  "rowsum": 1014,
  "digest": "259e8245d76e1296",
  "countsHash": "0f5a11e19f542b364bc5aefbaa6500d8f7c7dc168f416a127a1420392c469a34"
}
```

`tables=87`, row sum 1014 and counts hash `0f5a11e19f54…` match the post-gate snapshot exactly.

### `make test-e2e`

```
make test-e2e   # Playwright, 10 tests, test database next_boilerplate_test, port 3100
10 passed (1.2m)
E2E_EXIT=0 ELAPSED=77
```

## Notes and limits

- The Employee demo data has no seeded attendance events/days, leave requests, payslips, performance cycles,
  competency gaps, development plans, career paths or notifications, so screenshots and documented empty
  states reflect that baseline (seeded balances: Annual 12, Sick 0, Unpaid 0; site `STC HQ`; shift `DAY`).
- `/403` and dynamic payslip pages cannot be captured by `scripts/manual/capture.mjs` as explained above;
  they are fully documented from source and runtime route checks.
- `scripts/manual/verify.mjs` is sample-role specific (hardcoded sample strings and slice-role `skeleton`
  assertion), so employee PDF internals were verified independently with the shared `inspectPdf` parser
  (90/90 checks) while the foundation `make manual-verify` remains green (497/497).
- No product code, Prisma schema, tests, manual scripts, shared chapters or other role directories were
  modified; the only uncommitted support files created outside git were the git-ignored `.env` and the
  generated Prisma client required to run the local database and build.
