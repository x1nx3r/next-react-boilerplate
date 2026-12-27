# W9.8 Employee manual (EN+ID PDF bundle) — evidence

- Date: 2026-12-26
- Branch: `w9-8-manual-employee`
- Base main / handoff tip: `1dbf8df3c1f2cb514e0e7105a7fa5bef0b257cf5` (W9.0b + W9.1; W9.1 only touches platform-admin manual paths — `scripts/manual/**` and this role's paths are unchanged)
- Actor: `employee@example.com` (password `password`, role `HRIS-ROLE-008`, scope `OWN`, employee `STC-00008` — Software Engineer)
- Environment: Node v24.24.0, Playwright 1.65.0 with Chromium `/opt/chromium/chrome` 154.0.8037.92,
  local PostgreSQL 18 cluster (`.manus/postgres`, dev database `next_boilerplate`), Next.js 16.4.6 production build.
- Ownership: only `docs/manual/src/roles/employee/**`, `docs/manual/dist/employee/**` and
  `docs/manual/evidence/employee.md` are added or modified. No shared manual scripts, shared chapters,
  styles, fonts, product code, Prisma schema, tests or other role directories were edited. `.env`
  (git-ignored) was created with `make env` and Prisma Client generated with `npm run db:generate` to run
  the local database and seed.

## Delivered artifacts

| Area                            | Path                                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata + manifest        | `docs/manual/src/roles/employee/role.json` (`status: published`), `screenshots.json` (20 shots)                                     |
| Deterministic Chromium launcher | `docs/manual/src/roles/employee/capture-chromium.sh`                                                                                |
| English chapters                | `docs/manual/src/roles/employee/en/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md` |
| Indonesian chapters             | `docs/manual/src/roles/employee/id/{10-role-overview,11-pages-and-actions,12-workflows,13-troubleshooting,14-glossary,15-index}.md` |
| Committed screenshot assets     | `docs/manual/src/roles/employee/assets/{en,id}/{desktop,mobile}/<shot>.webp` (80 files, 2.1 MB)                                     |
| Built PDFs                      | `docs/manual/dist/employee/manual-employee-en.pdf`, `manual-employee-id.pdf`                                                        |
| This evidence                   | `docs/manual/evidence/employee.md`                                                                                                  |

The W9.0 skeleton chapters `en/01-role-overview.md` and `id/01-role-overview.md` were replaced by the
role chapters starting at `10-`. `role.json` is now `published` (W9.0b generic `verify.mjs` accepts
`skeleton` or `published`; published roles must ship committed EN+ID PDFs and pass the full generic
internals/determinism checks). All chapter figures reference the committed `assets/...` files, so building
the PDFs does not depend on the git-ignored `.manus` screenshot cache.

### Deterministic capture wrapper

`scripts/manual/capture.mjs` is used unchanged (merged W9.0b frozen-clock harness). Its browser clock is
frozen at `2026-01-01T00:00:00.000Z` with timezone UTC, light theme, `color-theme=default`, reduced motion,
animations/transitions disabled and stable-frame waits. The role directory ships a local Chromium launcher
used through the documented `PLAYWRIGHT_CHROMIUM_EXECUTABLE` override:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
  node scripts/manual/capture.mjs --role employee --base-url http://localhost:3000
```

`capture-chromium.sh` execs `/opt/chromium/chrome "$@"` with
`--no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning --num-raster-threads=1 --disable-partial-raster`.
Without these flags the shared harness works but is not exactly reproducible on this host: `--no-zygote`
avoids a headless child-process stall seen under high host CPU load, and the remaining flags prevent
occasional LCD/grayscale glyph antialias, subpixel-positioning and partial-raster tile variants between
browser launches (verified with repeated raw PNG/SHA-256 comparisons). The git-ignored local `.env` also
points `PLAYWRIGHT_CHROMIUM_EXECUTABLE` at this wrapper for harness runs in this workspace (build/verify do
not load `.env`; no tracked config changed).

The optional `frozen-clock.cjs` Node preload cannot be loaded into the Next production server for this app:
it replaces `Date` and the attendance helpers call `Date.UTC`, producing `TypeError: Date.UTC is not a
function` on `/me/attendance` and `/attendance/corrections`. The healthy production server was therefore
started without the preload while the capture harness still froze the browser clock; the server-rendered
"today" is its real date in the seeded site timezone (`2026-12-27 · Asia/Jakarta` for this run), which the
chapters document.

## Coverage matrix (zero unresolved gaps)

Command: `node scripts/manual/coverage.mjs --role employee`

```
Role codes: HRIS-ROLE-008
Demo account: employee@example.com (password password)
Permission tokens granted: 12
Reachable navigation items: 16
Reachable pages: 23 (7 via direct guard, not in nav)
Reachable server actions: 7 of 102
```

Every static gap reported by the CLI is resolved and explained in both locales:

| CLI gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Resolution in the manual                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App pages without a permission token: `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/{appearance,password,profile,security}`                                                                                                                                                                                                                                                                                                                                        | Session/own-scope guard; `/approvals` renders 403 for Employee. All reachable ones are documented field by field (including `/me/attendance/corrections`, which the static coverage CLI omits from its reachable route list because its page source has no permission-token call).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Server actions without a permission check — 16 actions: `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, `assignPeerReviewersAction`, `computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction` | The 8 the Employee can actually invoke are documented under **Runtime-reachable own-scope actions and endpoints**: `createCorrectionAction`, `cancelLeaveAction`, `updateSelfProfileAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`. `updateProfileAction` (`src/lib/settings/actions.ts`, `authActionClient`, used by `/settings/profile` via `profile-form.tsx`) is in the EN+ID chapter 11 action table, the EN+ID chapter 15 action index and the settings-profile screen section: it updates only the actor's own `User` row (name/email/phone/jobTitle), returns `errors.emailInUse` for a duplicate email and sends a verification email when the email changes. The other 8 are unreachable for this role: `moveApplicationStageAction` (hiring application manage), `endMyImpersonationAction` (impersonation context only), `complete/waive/generateOnboardingTasksAction` (HR onboarding routes), `assignPeerReviewersAction`/`computeGapsAction` (cycle/manager/competency manage), `createExportDownloadTokenAction` (report export); no Employee screen exposes them. |
| Reachable pages not in navigation: `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/me/leave/new`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/performance/team`                                                                                                                                                                                                                                                                                                               | All documented; `/performance/team` is runtime 403 because the guard also requires manager/goal tokens (static first-token analysis artifact).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Every reachable route was verified at runtime with the seeded demo account (Playwright against a healthy
production build on `http://localhost:3000`, DOM probe over 21 manifest paths × 2 locales = 42 pages, HTTP
200, no error-boundary text: 42 checked, 0 failures):

| Route                                                                                                                                                                                                                             | Result                                                                              | Manual section                                            | Committed asset(s)                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| `/dashboard`                                                                                                                                                                                                                      | 200 personal dashboard                                                              | `11-pages-and-actions.md` §Dashboard, `12-workflows.md`   | `dashboard` (desktop+mobile, en+id)                        |
| `/me/profile`                                                                                                                                                                                                                     | 200                                                                                 | §My profile                                               | `me-profile` (desktop+mobile, en+id)                       |
| `/me/attendance`                                                                                                                                                                                                                  | 200                                                                                 | §My attendance, WFO/WFH/check-out workflows               | `me-attendance` (desktop+mobile, en+id)                    |
| `/me/attendance/corrections`                                                                                                                                                                                                      | 200 (session + own scope; omitted from static coverage list)                        | §Attendance corrections, §Submit an attendance correction | document only (not in manifest; see note)                  |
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

Content coverage in both locales (identical heading/figure/table anchors per locale): role facts and
cannot-do list; permission matrix (12 tokens); navigation map (16 items); full route inventory; static +
runtime actions (including `updateProfileAction`); field-by-field screens and states; validation messages;
error code tables with remediation for punch, correction, leave, profile/settings, performance,
payroll/notifications/session; workflows with audit actions and notification templates; cross-module
handoffs; cannot-do list; troubleshooting FAQ; glossary; index of routes, tokens, actions, error codes and
figure anchors.

## Manual pipeline commands, capture results and timings

### Environment and healthy server

```sh
# dev DB seeded from a fresh migrate/seed; healthy production build on :3000
npm run start > /tmp/next-start.log 2>&1 &
curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/api/health   # 200
```

The browser-frozen DOM probe over every manifest path and both locales returned HTTP 200 with no error
text (42 pages, 0 failures) before capture.

### Capture (recapture matches committed assets)

```sh
PGPASSWORD=postgres psql -h 127.0.0.1 -U postgres -d next_boilerplate -c 'delete from sessions'
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
  node scripts/manual/capture.mjs --role employee --base-url http://localhost:3000 --out /tmp/recap-w91
# db baseline before: tables=87 rowsum=1010 digest=49950a9b835f4da9
# signed in as employee@example.com via auth API (session shared across captures)
# ... 80 captured images ...
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1010 digest=49950a9b835f4da9
# db baseline: identical before and after capture
# capture: 80 image(s) for employee from docs/manual/src/roles/employee/screenshots.json, 0 failed
# RECAP_EXIT=0 ELAPSED=130
```

- `diff -rq /tmp/recap-w91/employee docs/manual/src/roles/employee/assets` → no differences (exit 0).
- Committed asset bundle: **80 WebP files**, **80 unique SHA-256 hashes**, 2.1 MB, file sizes 8,550–51,432
  bytes; path-stripped aggregate hash
  `2df65d1799764e2c1fb0b90300357269d0cf9fe74409c4f202e0270913c6fe96`.
- Manifest: 20 shots × desktop 1440×900 / mobile 390×844 × locales `en` / `id` = 80 images; all figures
  reference these committed assets and the git-ignored `.manus/manual/screenshots/employee` cache was absent
  for the rebuilds.
- Mobile-first attendance screens captured on mobile in both locales: `me-attendance`, `me-leave`,
  `me-leave-new`, plus all screens on both viewports.
- Manifest/verify note: `me-attendance-corrections` is not in `screenshots.json` because the generic
  `verify.mjs` validates every manifest path against `coverage.mjs` reachable routes and the static coverage
  scan omits `/me/attendance/corrections` (no page-guard token). The screen remains documented field by
  field in chapter 11 and its behavior in chapter 12. Three duplicate workflow figures (which reused chapter
  11 images) and their index rows were also removed because Chromium deduplicates identical embedded image
  data while generic verify requires embedded images ≥ figure directives; both locales now use 14 unique
  figures/images.

Screenshot manifest (20 shots × 2 viewports × 2 locales = 80 committed WebP files):

| Name                           | Path                       | Viewports       | Locales |
| ------------------------------ | -------------------------- | --------------- | ------- |
| `dashboard`                    | `/dashboard`               | desktop, mobile | en, id  |
| `me-profile`                   | `/me/profile`              | desktop, mobile | en, id  |
| `me-attendance`                | `/me/attendance`           | desktop, mobile | en, id  |
| `me-leave`                     | `/me/leave`                | desktop, mobile | en, id  |
| `me-leave-new`                 | `/me/leave/new`            | desktop, mobile | en, id  |
| `me-payslips`                  | `/me/payslips`             | desktop, mobile | en, id  |
| `notifications`                | `/notifications`           | desktop, mobile | en, id  |
| `performance-my`               | `/performance/my`          | desktop, mobile | en, id  |
| `performance-competency`       | `/performance/competency`  | desktop, mobile | en, id  |
| `performance-development`      | `/performance/development` | desktop, mobile | en, id  |
| `performance-career`           | `/performance/career`      | desktop, mobile | en, id  |
| `settings-profile`             | `/settings/profile`        | desktop, mobile | en, id  |
| `settings-password`            | `/settings/password`       | desktop, mobile | en, id  |
| `settings-appearance`          | `/settings/appearance`     | desktop, mobile | en, id  |
| `settings-security`            | `/settings/security`       | desktop, mobile | en, id  |
| `attendance-admin`             | `/attendance`              | desktop, mobile | en, id  |
| `attendance-days`              | `/attendance/days`         | desktop, mobile | en, id  |
| `attendance-corrections-admin` | `/attendance/corrections`  | desktop, mobile | en, id  |
| `attendance-exceptions`        | `/attendance/exceptions`   | desktop, mobile | en, id  |
| `payroll-payslips`             | `/payroll/payslips`        | desktop, mobile | en, id  |

Not captured by design: `/403` (harness rejects a final `/403` URL — documented as out-of-scope) and the
dynamic payslip detail/printable pages (`/payroll/payslips/[id]`, `/payslips/[id]`), because no payslip row
is seeded and the capture harness is read-only with an unchanged-DB assertion.

### Capture self-test (two-run determinism)

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
  node scripts/manual/capture.mjs --self-test --role employee --base-url http://localhost:3000
# self-test: using existing app at http://localhost:3000 (server wall-clock is not controlled by self-test)
# self-test run 1: 80 image(s), 0 failure(s), db before=tables=87 rowsum=1010 digest=49950a9b835f4da9 after=tables=87 rowsum=1010 digest=49950a9b835f4da9
# self-test run 2: 80 image(s), 0 failure(s), db before=tables=87 rowsum=1010 digest=49950a9b835f4da9 after=tables=87 rowsum=1010 digest=49950a9b835f4da9
# self-test db baseline identical before/after and across runs: tables=87 rowsum=1010 digest=49950a9b835f4da9
# self-test: 80 file(s) compared, 80 identical SHA-256 hash(es), 0 failed
# self-test: PASS (two consecutive captures produced identical image hashes and identical DB baseline)
# SELFTEST_EXIT=0 ELAPSED=185
```

### Build

```sh
node scripts/manual/build.mjs --role employee
# built docs/manual/dist/employee/manual-employee-en.pdf — 75 pages, 6462 KB, 114 bookmarks, 9921 ms
# built docs/manual/dist/employee/manual-employee-id.pdf — 77 pages, 6340 KB, 114 bookmarks, 9058 ms
# done: 2 PDF(s) in 18979 ms
```

Built with the `.manus/manual/screenshots/employee` cache removed; all figures resolve from committed
`docs/manual/src/roles/employee/assets/**.webp`. Prettier formatted the owned Markdown/JSON before the
final build.

### Verify (`node scripts/manual/verify.mjs --role employee`)

```
verify: 1444 checks passed, 0 failed
ok - employee deterministic rebuild en byte-identical (01ea09b1c834…)
ok - employee deterministic rebuild id byte-identical (7a3db3b16d23…)
```

Exit 0. The generic W9.0b verifier checks source layout, role.json (published), conventions, EN+ID
chapters, coverage consistency, manifest schema/reachable paths, published PDF internals (A4, outline,
bookmarks in range, TOC page numbers matching outline, tagged PDF/language, fonts, images/alt text, internal
links only, metadata/dates, shared and role strings, PII hygiene), and rebuilds both PDFs into a temp
directory from the committed assets, comparing byte-for-byte. `make manual-verify` (default all-role run) is
also exercised by the final verification sequence.

### Coverage

```sh
node scripts/manual/coverage.mjs --role employee
# 12 tokens, 16 nav items, 23 reachable pages (7 direct), 7 of 102 reachable server actions
```

## PDF internals

| Check                                | EN                                                                                                | ID                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| File                                 | `docs/manual/dist/employee/manual-employee-en.pdf`                                                | `docs/manual/dist/employee/manual-employee-id.pdf`                                      |
| Bytes                                | 6,617,416                                                                                         | 6,492,513                                                                               |
| SHA-256                              | `01ea09b1c834cbe5dc7e4e3fee44fe5a0aebff201e7e239875064e41105f09c6`                                | `7a3db3b16d23a6e1fe267dd11edec9b414f70e947843d7e3c8f5571014133b7`                       |
| Header                               | `%PDF-`                                                                                           | `%PDF-`                                                                                 |
| Pages                                | 75                                                                                                | 77                                                                                      |
| Page boxes                           | A4 594.96 × 841.92 pt (all pages)                                                                 | A4 594.96 × 841.92 pt (all pages)                                                       |
| Bookmarks/outline                    | 114, all in range                                                                                 | 114, all in range                                                                       |
| TOC page numbers                     | 0 mismatches vs outline (depth 0–1), no `00` placeholders                                         | 0 mismatches vs outline, no `00` placeholders                                           |
| Embedded images                      | 14 unique (desktop 1440×900 and mobile 390×844)                                                   | 14 unique                                                                               |
| Tagged alt entries                   | 14                                                                                                | 14                                                                                      |
| Link annotations                     | 237, all internal, 0 external                                                                     | 226, all internal, 0 external                                                           |
| Tagged PDF / Lang                    | yes / `en`                                                                                        | yes / `id`                                                                              |
| Fonts                                | Inter + Instrument Serif embedded; all fonts embedded                                             | same                                                                                    |
| Metadata Title                       | `Employee Role Manual (EN)`                                                                       | `Panduan Peran Karyawan (ID)`                                                           |
| Metadata Author / Subject / Keywords | `STC HRIS` / Employee summary / `STC HRIS, role manual, Employee, employee, EN, W9.0`             | `STC HRIS` / ringkasan Karyawan / `STC HRIS, role manual, Karyawan, employee, ID, W9.0` |
| CreationDate / ModDate               | `D:20260101000000+00'00'` both                                                                    | `D:20260101000000+00'00'` both                                                          |
| Deterministic rebuild                | byte-identical to committed hash via `verify.mjs --role employee` (cache absent)                  | byte-identical, same conditions                                                         |
| Running header / footer              | `Employee · EN · W9.0` / `Page X of 75`                                                           | `Karyawan · ID · W9.0` / `Halaman X dari 77`                                            |
| Text selectability                   | 123,953 chars extracted                                                                           | 128,583 chars extracted                                                                 |
| PII hygiene                          | seeded demo emails only; no secrets, database URLs, bearer tokens, API keys or long phone numbers | same                                                                                    |

Text samples confirmed by the verifier: EN headings `Employee role overview`, `Role facts`,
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
| `make test`       | exit 0                      | 126 test files, 1116 tests passed (Duration 63.14 s)                              |
| `npm run build`   | exit 0                      | Next.js 16.4.6 production build (`Compiled successfully in 42s`)                  |
| **Gate total**    | **exit 0, 140 s (< 300 s)** | `GATE_G2_EXIT=0 ELAPSED=140`                                                      |

DB snapshot after the gate (all public tables, count + row md5 digest via
`scripts/manual/lib/db.mjs` snapshotDatabase):

```json
{
  "tables": 87,
  "rowsum": 1010,
  "digest": "651b0556a25a94f8",
  "countsHash": "73d4b2b8f078d16cec0340c1784169d66558985903d768184eb6a1e07e416366"
}
```

### Second `make test`

```sh
make test
# Test Files 126 passed (126), Tests 1116 passed (1116), Duration 80.57 s, exit 0 (TEST2_EXIT=0 ELAPSED=81)
```

DB snapshot after the second test run was identical in table count, row sum, row-content digest and
per-table counts hash:

```json
{
  "tables": 87,
  "rowsum": 1010,
  "digest": "651b0556a25a94f8",
  "countsHash": "73d4b2b8f078d16cec0340c1784169d66558985903d768184eb6a1e07e416366"
}
```

`tables=87`, row sum 1010 and counts hash `73d4b2b8f078…` match the post-gate snapshot exactly (the
row-content digest changes across a `db-seed` because seed regenerates password hashes/timestamps).

### `make test-e2e`

```
make test-e2e   # Playwright, 10 tests, test database next_boilerplate_test, port 3100
10 passed (47.4s)
E2E_EXIT=0 ELAPSED=49
```

## Notes and limits

- The Employee demo data has no seeded attendance events/days, leave requests, payslips, performance cycles,
  competency gaps, development plans, career paths or notifications, so screenshots and documented empty
  states reflect that baseline (seeded balances: Annual 12, Sick 0, Unpaid 0; site `STC HQ`; shift `DAY`).
- `/403` and dynamic payslip pages cannot be captured by `scripts/manual/capture.mjs` as explained above;
  they are fully documented from source and runtime route checks.
- The manifest omits `/me/attendance/corrections` only because generic `verify.mjs` requires manifest paths
  to be in `coverage.mjs`'s static reachable route list, which skips that session-guarded page without a
  permission token; the page, its form, states and errors remain documented in both locales.
- The `.manus/manual/screenshots/employee` capture cache is intentionally absent from the evidence state;
  the committed `assets/**` files are what the PDF build and verify rebuild consume.
- No product code, Prisma schema, tests, manual scripts, shared chapters or other role directories were
  modified; the only uncommitted support files created outside git were the git-ignored `.env` and the
  generated Prisma client required to run the local database and build.
