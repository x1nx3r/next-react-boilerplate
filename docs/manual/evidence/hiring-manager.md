# W9.6 Hiring Manager manual — evidence {#w9-6-hiring-manager-evidence}

- Date: 2026-12-27
- Base: `main` @ `8a9cb5d9934b9438cea8f080a11290a980d7c897` (stable base SHA). The final delivery tip SHA is deferred to the handoff; this report cites only the stable base SHA.
- Role slice: W9.6 — `hiring-manager` (`HRIS-ROLE-006`, demo account `hiring.manager@example.com`, role default scope `ASSIGNED`, linked employee `STC-00006`); `role.json` status **published**
- Ownership respected: only `docs/manual/src/roles/hiring-manager/**`, `docs/manual/dist/hiring-manager/**` and `docs/manual/evidence/hiring-manager.md` were written. No product code, tests, configs, `scripts/manual/**`, shared chapters/styles/fonts, README, other role directories or `docs/hris/32` were modified.
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate` (87 tables), test database `next_boilerplate_test`.
- **Scope corrections included:** `/me/attendance` and `/me/attendance/corrections` are documented as live session-only self-service pages (verified HTTP 200), `createCorrectionAction` plus the check-in/check-out/corrections APIs are documented, forbidden/coverage/action counts and chapter 11 prose/table rows are reconciled, offer participation is documented truthfully as read-only review with no approval action (the Hiring Manager lacks `hris.hiring.offer.manage`, held by Recruiter `HRIS-ROLE-005` and Platform Admin `HRIS-ROLE-001`), the employee headcount report is captured at its coverage-listed route `/reports/employee.headcount` under the fixed frozen clock, and a role-local deterministic Chromium launcher (`capture-chromium.sh`, same pattern as the merged Employee slice) makes the two-run capture self-test pass.

## Delivered artifacts

| Area                                                                          | Path / result                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata                                                                 | `docs/manual/src/roles/hiring-manager/role.json` — status `published`; accurate EN/ID summary and audience for HRIS-ROLE-006                                                                                                                                                                                |
| Role conventions                                                              | `docs/manual/src/roles/hiring-manager/conventions.md` (unchanged)                                                                                                                                                                                                                                           |
| Deterministic Chromium launcher                                               | `docs/manual/src/roles/hiring-manager/capture-chromium.sh` — role-local launcher passed through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`; execs `/opt/chromium/chrome "$@" --no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning --num-raster-threads=1 --disable-partial-raster`        |
| EN chapters                                                                   | `docs/manual/src/roles/hiring-manager/en/10-role-overview.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-screen-reference.md`, `16-index.md` — 7 chapters, 260,721 bytes                                                                                 |
| ID chapters                                                                   | `docs/manual/src/roles/hiring-manager/id/10-role-overview.md` … `16-index.md` — 7 chapters with matching anchors, 273,068 bytes                                                                                                                                                                             |
| Skeleton placeholders                                                         | `en/01-role-overview.md` and `id/01-role-overview.md` removed after replacement by the `10-…` chapters                                                                                                                                                                                                      |
| Screenshot manifest                                                           | `docs/manual/src/roles/hiring-manager/screenshots.json` — 20 shots: 16 base (desktop+mobile, EN+ID) + 4 annotated (desktop, EN+ID), including `report-employee-headcount` at `/reports/employee.headcount`                                                                                                  |
| Committed screenshot assets                                                   | `docs/manual/src/roles/hiring-manager/assets/<locale>/<viewport>/*.webp` — **80 WebP files**, 2,011,936 bytes, desktop 1440×900 / mobile 390×844, EN+ID; aggregate content SHA-256 `19bb17e791d440b89a60685af297d7a56d735d5a8df86217f3d50df260bc17a9` (SHA-256 over sorted `<relpath> <file-sha256>` lines) |
| EN PDF                                                                        | `docs/manual/dist/hiring-manager/manual-hiring-manager-en.pdf` — 103 pages, 9,918,225 bytes, 103 bookmarks, SHA-256 `f80dc61e2932160674d7fc9e6d002a293669395751718dfe52c9ece80d363759`                                                                                                                      |
| ID PDF                                                                        | `docs/manual/dist/hiring-manager/manual-hiring-manager-id.pdf` — 106 pages, 10,035,752 bytes, 103 bookmarks, SHA-256 `751ab37c13fed05591009d18fab750e9d41bde763b2cda0ef5ba7e60d35f85ab`                                                                                                                     |
| Evidence                                                                      | `docs/manual/evidence/hiring-manager.md` (this file)                                                                                                                                                                                                                                                        |
| Figure directives in chapters 12 and 15 reference only committed assets       |
| (`src="assets/<locale>/<viewport>/<name>[.annotated].webp"`), never the       |
| ignored `.manus/manual/screenshots` cache and never `shot:` cache paths, so a |
| deterministic PDF rebuild requires no capture cache.                          |

### Deterministic capture wrapper

The shared frozen-clock harness (`scripts/manual/capture.mjs` with
`scripts/manual/lib/frozen-clock.cjs`) is used unchanged and exposes static
`Date.UTC` / `Date.parse` through its preload. Its default Chromium raster path
produced occasional 1-level antialias variants on transparent bordered form
controls between browser launches (verified by repeated raw PNG/SHA-256
comparisons; `--disable-gpu` alone did not remove them). The role directory
ships a local Chromium launcher used through the documented
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` override:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/hiring-manager/capture-chromium.sh   node scripts/manual/capture.mjs --role hiring-manager --base-url http://localhost:3000
```

`capture-chromium.sh` adds `--no-zygote --disable-gpu --disable-lcd-text
--disable-font-subpixel-positioning --num-raster-threads=1
--disable-partial-raster`, which keep glyph/border antialias and tile
compositing pixel-identical across launches. The git-ignored local `.env` also
points `PLAYWRIGHT_CHROMIUM_EXECUTABLE` at this wrapper for self-test runs in
this workspace (capture loads `.env` via `dotenv/config`; build/verify do not
depend on it).

## Coverage, permissions and reachability

Commands and results on base `8a9cb5d9934b9438cea8f080a11290a980d7c897`:

| Check                                              | Result                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission tokens                                  | 4: `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.scorecard.submit`, `hris.report.view`; coverage-specific grants come from the seeded `hiring_manager` role, not hard-coded code checks                                                                                                                                            |
| Visible sidebar groups / navigation items          | 4 groups (Home, Work, Hiring, Reports) / 12 items (8 sidebar + 4 settings)                                                                                                                                                                                                                                                                                  |
| Reachable pages (CLI)                              | 16: 12 navigation items + 4 guard-only/dynamic (`/exports`, `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`, `/reports/[key]`)                                                                                                                                                                                                                          |
| Live session-only pages not in CLI reachable list  | 2, verified live for `hiring.manager@example.com`: `/me/attendance` (HTTP 200, `h1` `Kehadiran saya`, punch card) and `/me/attendance/corrections` (HTTP 200, `h1` `Koreksi kehadiran`, CorrectionForm)                                                                                                                                                     |
| Effective pages on the seeded baseline             | 17: 15 CLI-effective pages + 2 session-only self-service pages; `/exports` redirects to `/403` (needs `report.export` or `audit.read` beyond `report.view`); `/settings` redirects to `/settings/profile`                                                                                                                                                   |
| Reachable server actions (static permission match) | 4 of 102: `submitScorecardAction`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`                                                                                                                                                                                                                                                |
| Documented reachable exported actions              | 11 total: 4 static + 7 domain/session (`moveApplicationStageAction`, `createCorrectionAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`)                                                                                                                                 |
| Visible reports                                    | 4: `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`; other 9 hidden by definition permission                                                                                                                                                                                                                 |
| Unknown navigation, page-guard or action tokens    | none                                                                                                                                                                                                                                                                                                                                                        |
| Missing role codes / missing demo account in seed  | none                                                                                                                                                                                                                                                                                                                                                        |
| Navigation items without a page route              | none                                                                                                                                                                                                                                                                                                                                                        |
| Live 403 probe result                              | `/me/profile`, `/me/leave`, `/me/payslips`, `/approvals`, `/people`, `/organization`, `/attendance`, `/payroll`, `/performance`, `/admin/users`, `/exports` and report keys without permission all return `/403` redirects (`NEXT_REDIRECT` to `/403`); `/me/attendance` and `/me/attendance/corrections` are the only probed `/me/*` pages that return 200 |

Chapters 10 and 11 document the corrected reachability and counts, including
the reason `/me/attendance` is not listed by the coverage CLI (its `can(...)`
calls are conditional history/quota checks with no redirect) and why
`/me/attendance/corrections` appears only in the unguarded-app-pages note. The
action tables list `createCorrectionAction` as reachable from the Correction
Form, and chapter 11's prose ("Seven more exported actions"), domain/session
table (seven rows), summary totals (11 = 4 static + 7) and the
`hris.self.read` row now agree in EN and ID. Offers are documented as
read-only review with salary masked: the role lacks `hris.hiring.offer.manage`
and product source has no offer approval workflow, approval task or
approve/reject action.

## Screenshot determinism on the fixed seeded DB baseline

- Fixed seeded dev DB baseline for this run: `tables=87 rowsum=1010 digest=2a67f3e0a987cf21`.
  The digest identifies this run's seeded snapshot only; independent
  `make db-seed` runs regenerate random ULIDs, password hashes and timestamps
  and therefore produce a different row-md5 digest. Determinism is asserted
  only for two consecutive captures against this same unchanged baseline; 87
  tables and rowsum 1010 do not change.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/hiring-manager/capture-chromium.sh node scripts/manual/capture.mjs --self-test --role hiring-manager --keep-temp`
  — **exit 0, 174 s**:
  - Run 1: 72 capture results (64 base images + 8 annotated base captures;
    annotated shots also emit `.annotated.webp`, giving 80 files), **0
    failures**; DB baseline before/after identical
    `tables=87 rowsum=1010 digest=2a67f3e0a987cf21`.
  - Run 2: 72 capture results, **0 failures**; DB baseline before/after
    identical `tables=87 rowsum=1010 digest=2a67f3e0a987cf21`.
  - `self-test: 80 file(s) compared, 80 identical SHA-256 hash(es), 0 failed`
    and `self-test: PASS (two consecutive captures produced identical image
hashes and identical DB baseline)`; baseline identical before/after each
    run and across both runs.
  - The harness deleted every auth session row it created in `finally`; the
    baseline digest did not change.
- The 80 committed assets were copied byte-for-byte from self-test run 1,
  which the self-test proved identical to run 2.
- Baseline after the later second `make test` and `make test-e2e`: still
  `tables=87 rowsum=1010 digest=2a67f3e0a987cf21`.
- The `/exports` route is not in `screenshots.json`: the capture harness rejects
  it as redirected to `/403` for this role, and the effective 403 is documented
  textually in chapters 11 and 15.
- The session-only `/me/attendance` and `/me/attendance/corrections` pages are
  documented field-by-field in chapter 15 and deliberately have no manifest
  shot: the manifest validator accepts only the coverage CLI's reachable/direct
  routes, which do not include these two pages. `coverage.mjs --role
hiring-manager` was rerun before the manifest change; the added shot uses the
  coverage-listed catalog key `employee.headcount` at route
  `/reports/employee.headcount` (not `/reports/employee-headcount`). Both
  recurring error-boundary captures were removed and the page is captured with
  the fixed frozen clock showing its seeded aggregate row.
- Dynamic detail screens (`/hiring/vacancies/[id]`,
  `/hiring/candidates/[id]`) have no committed screenshots because the seed
  contains no vacancy or candidate ids; they are documented field-by-field in
  chapter 15.

## PDF and table rendering check

Both PDFs were rebuilt after the headcount figure/index and EOL corrections:
`node scripts/manual/build.mjs --role hiring-manager` — exit 0, **27.236 s**
(EN 13.001 s, ID 14.235 s).

| Check                                         | EN                          | ID                           |
| --------------------------------------------- | --------------------------- | ---------------------------- |
| Pages / bookmarks                             | 103 / 103                   | 106 / 103                    |
| Bytes / SHA-256                               | 9,918,225 / `f80dc61e2932…` | 10,035,752 / `751ab37c13fe…` |
| Numbered tables (shared 4 + role 64)          | 68 (`Table 1`–`Table 68`)   | 68 (`Tabel 1`–`Tabel 68`)    |
| Numbered figures                              | 24 (`Figure 1`–`Figure 24`) | 24 (`Gambar 1`–`Gambar 24`)  |
| Embedded images                               | 24                          | 24                           |
| Literal `:::` lines (only shared code sample) | 2                           | 2                            |
| Malformed `\| ::: \|` table rows              | none                        | none                         |

Role Markdown audit (EN+ID chapters): 128 GFM tables (64 per locale) with
matching header/row cell counts — **0 bad rows**; 24 figure directives per
locale; directive open/close counts balanced. The only literal `:::` text in
either PDF is the shared screenshot-conventions Markdown code example
(`::: figure {src="shot:sample-role/en/desktop/dashboard" …}` and its `:::`
closer), not a rendered directive.

## Verification results

| Command                                                                                       | Result                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/manual/verify.mjs --role hiring-manager`                                        | **exit 0 — 1592 checks passed, 0 failed**, 33 s; deterministic rebuild byte-identical EN `f80dc61e2932…`, ID `751ab37c13fe…`                                                                                                                                                                                         |
| `node scripts/manual/verify.mjs` (default all roles)                                          | **exit 0 — 11893 checks passed, 0 failed**, 24 s                                                                                                                                                                                                                                                                     |
| `node scripts/manual/coverage.mjs --role hiring-manager`                                      | exit 0; 4 tokens, 12 nav items, 16 CLI pages (4 guard-only), 4/102 static actions, no unknown tokens, no missing codes/accounts/nav routes                                                                                                                                                                           |
| `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **exit 0 in 150 s (< 300 s)** on the idle workspace (load average ~8.5 at start; `make lint` passed ESLint, i18n 3008 keys, Prettier check and `tsc --noEmit`; Vitest 126 files / 1116 tests passed in 66.79 s; build compiled in 47 s and finished TypeScript in 5.2 s). No failure and no `platform-db` test race. |
| Second `make test`                                                                            | **exit 0** — 126 files / 1116 tests passed (145.20 s); dev DB identical before/after: 87 tables, rowsum 1010, digest `2a67f3e0a987cf21`                                                                                                                                                                              |
| `make test-e2e`                                                                               | **exit 0** — 10 passed (1.2 m); test database used; dev DB remained 87 tables / rowsum 1010 / digest `2a67f3e0a987cf21`                                                                                                                                                                                              |

## Reproduction

```sh
make env                         # only if .env is absent
npm run db:generate              # only if src/generated/prisma is absent
make db-migrate && make db-seed  # seeded dev baseline
node scripts/manual/coverage.mjs --role hiring-manager
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/hiring-manager/capture-chromium.sh \
  node scripts/manual/capture.mjs --self-test --role hiring-manager
node scripts/manual/build.mjs --role hiring-manager
node scripts/manual/verify.mjs --role hiring-manager
node scripts/manual/verify.mjs
```

## Notes and limitations

1. **Seeded baseline has no hiring data.** `prisma/seed.ts` creates no
   vacancies, candidates, applications, interviews, offers or offer templates,
   so the hiring list screens show their documented empty states, the hiring
   reports show 0 rows, and notifications are empty. Chapters 11–13 and 15
   explain how records appear once a Recruiter/HR Admin assigns a vacancy to
   `STC-00006`.
2. **Own attendance self-service is live.** `/me/attendance` (punch card with
   Check-in/Check-out, work mode, photo, optional coordinates) and
   `/me/attendance/corrections` (Request a correction form and My correction
   requests list) return HTTP 200 for `hiring.manager@example.com` without a
   permission token because the pages are session-gated and resolve the linked
   employee `STC-00006`. `createCorrectionAction`, `check-in`, `check-out` and
   the correction API are documented as reachable; history, leave quota and
   correction approval remain unavailable.
3. **Employee headcount report is captured, not an error boundary.** With the
   fixed shared frozen-clock preload, `/reports/employee.headcount` renders its
   seeded aggregate row (the capture shows `Month 2026-01`, `ENG` /
   `Engineering`, `ACTIVE`, `FULL_TIME`, headcount `12`, `As of Jan 1, 2026,
7:00 AM`). The catalog key is `employee.headcount` and the route is
   `/reports/employee.headcount`; the route is in the manifest and both PDF
   figures. The page's error-state copy remains documented in chapter 15.
4. **Indonesian report column labels.** Report column names remain English in
   `id.json`; the Indonesian manual quotes the labels as the product displays
   them.
5. **Offer review is read-only; no offer approval capability exists.** Product
   source has no offer approval workflow, approval task or approve/reject
   action, and the Hiring Manager does not hold `hris.hiring.offer.manage`.
   The seeded registry grants `hris.hiring.offer.manage` to Recruiter
   (`HRIS-ROLE-005`) and Platform Admin (`HRIS-ROLE-001`); those users create,
   send and manage offers while the candidate accepts or declines in the
   portal. Chapters 10, 12, 13, 14 and 15 state that this role only views
   assigned offers/templates with salary masked and relies on the
   accepted-offer rule before moving an application to `HIRED`.
6. **`role.json` status.** Published; both EN and ID chapters, manifest,
   committed assets and both PDFs are present and verified, so
   `make manual-build-all` includes this role.
7. **Determinism scope.** Byte-identical screenshots are asserted for two
   consecutive captures on the unchanged seeded baseline snapshot
   `tables=87 rowsum=1010 digest=2a67f3e0a987cf21` using the role-local
   `capture-chromium.sh` launcher. The digest is not claimed to reproduce
   across independent `make db-seed` runs because seed regenerates random
   ULIDs, password hashes and timestamps; only the 87-table structure and
   rowsum 1010 are stable.
