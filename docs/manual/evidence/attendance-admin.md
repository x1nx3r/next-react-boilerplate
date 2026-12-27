# Attendance Admin manual evidence (slice W9.10)

Base main: `8a9cb5d9934b9438cea8f080a11290a980d7c897`. Evidence in this report
cites only that stable base main commit; the final handoff tip is reported
outside this file. Slice W9.10 owns only
`docs/manual/src/roles/attendance-admin/**`,
`docs/manual/dist/attendance-admin/**` and this evidence file.

**Evidence boundary.** W9.10's own commits touch only
`docs/manual/src/roles/attendance-admin/**`,
`docs/manual/dist/attendance-admin/**` and
`docs/manual/evidence/attendance-admin.md`. On the integrated chain, the full
diff versus base `8a9cb5d9` also contains prior stacked role manuals (W9.12
hr-head, W9.6 hiring-manager, W9.2 tenant-admin); this report does **not** claim
the full diff against base is attendance-admin only.

## Environment

| Item                   | Value                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Node.js                | `v24.24.0`                                                                               |
| Playwright             | `1.65.0`                                                                                 |
| Chromium               | Google Chrome for Testing `154.0.8037.92` at `/opt/chromium/chrome`                      |
| Frozen clock           | `2026-01-01T00:00:00.000Z` (`2026-01-01 07:00` `Asia/Jakarta`)                           |
| Dev database           | `next_boilerplate` on `127.0.0.1:5432`, 87 public tables, rowsum 1010                    |
| Fixed capture baseline | `tables=87 rowsum=1010 digest=d38ae86703673ade`                                          |
| Deterministic launcher | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh` |

`capture-chromium.sh` is the workspace's deterministic launcher
(`--no-zygote --disable-gpu --disable-lcd-text --disable-font-subpixel-positioning
--num-raster-threads=1 --disable-partial-raster`). An initial self-test without
it produced 3 pixel/encoding mismatches out of 120 files; every capture and
self-test below uses the launcher and is fully deterministic.

## Deliverables

| Area                | Path                                                                                   | Notes                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| EN chapters         | `docs/manual/src/roles/attendance-admin/en/10-role-overview.md` … `17-index.md`        | 8 chapters, replaces the `01` skeleton                                                                              |
| ID chapters         | `docs/manual/src/roles/attendance-admin/id/10-role-overview.md` … `17-index.md`        | Same 76 heading anchors per locale                                                                                  |
| Role metadata       | `docs/manual/src/roles/attendance-admin/role.json`                                     | Status `published`; title/summary/audience finalised                                                                |
| Screenshot manifest | `docs/manual/src/roles/attendance-admin/screenshots.json`                              | 30 shots: 22 plain (desktop+mobile, EN+ID) + 8 annotated (desktop, EN+ID)                                           |
| Committed WebP      | `docs/manual/src/roles/attendance-admin/assets/screenshots/<locale>/<viewport>/*.webp` | 120 tracked WebP files, 3,341,688 bytes; per-file md5 sorted list md5 `5610da73bada100e72c9aa896914e427`            |
| EN PDF              | `docs/manual/dist/attendance-admin/manual-attendance-admin-en.pdf`                     | 82 pages, 9,740,157 bytes, 108 bookmarks, sha256 `b7c92ce986e77d7f38a6d7fdf772c9be0b5959ea7b8899f495812579ad8a93c6` |
| ID PDF              | `docs/manual/dist/attendance-admin/manual-attendance-admin-id.pdf`                     | 85 pages, 9,562,660 bytes, 108 bookmarks, sha256 `ddd15086b52efe370e14c3425e36a96d30fc744d3279ba15d861a938f2a905f4` |
| Evidence            | `docs/manual/evidence/attendance-admin.md`                                             | this file                                                                                                           |

## Ground truth and coverage

`node scripts/manual/coverage.mjs --role attendance-admin` reports:

- role code `HRIS-ROLE-010`, demo account `attendance@example.com` (password
  `password`), default scope `COMPANY`;
- 10 permission tokens: `hris.attendance.read`, `hris.attendance.schedule.manage`,
  `hris.attendance.site.manage`, `hris.attendance.policy.manage`,
  `hris.attendance.correction.admin`, `hris.attendance.event.ingest`,
  `hris.employee.read`, `hris.report.view`, `hris.report.export`, `hris.leave.read`;
- 12 reachable navigation items across Home, People, Me, Work, Reports and the
  four Settings items;
- 18 reachable pages (6 reachable only through their page guard and not linked
  from navigation: `/attendance/corrections`, `/attendance/days`,
  `/attendance/exceptions`, `/corrections/bulk`, `/people/[id]`,
  `/reports/[key]`);
- 13 reachable server actions of 102 (9 attendance site/shift/schedule actions
  and 4 reporting export/saved-view actions);
- gaps: no missing role codes, demo account present in `prisma/seed.ts`, no nav
  route gaps, no unknown permission tokens, 8 unguarded app pages, 16 unguarded
  server actions, 6 reachable pages not in navigation.

Live seeded app checks signed in as `attendance@example.com` confirmed the
coverage table and the boundary behavior documented in chapter 11: the
directory shows 12 rows with only the actor's own row (`STC-00010`) unmasked;
`/people/[id]` masks statutory/bank fields on self and every identity/contact/
administrative field on other employees; `/reports` shows exactly six reports
(`employee.directory`, `employee.headcount`, `attendance.recap`,
`leave.balances`, `leave.recap`, `performance.rating_distribution`);
`/attendance` tabs hold the seeded `STC HQ` site, `DAY`/`NIGHT` shifts and
`STC-00008` schedule; `/approvals`, `/corrections/[correctionId]/decision`,
`/me/leave/new`, `/me/profile`, `/me/payslips`, `/people/new`, `/admin/*`,
`/organization`, `/payroll*`, `/hiring*` and `/performance*` redirect to
`/403`; `/settings` redirects to `/settings/profile`; and
`/me/attendance/corrections` is an unguarded session-only page that is
coverage-omitted and therefore excluded from the screenshot manifest and
figures (documented textually instead).

Content coverage requirements map as follows: navigation map, permission
matrix, reachable pages/actions, API surface, coverage summary and
out-of-scope list in chapter 11; field-by-field screens and states in chapter
15; site timezone/day boundary, overnight shifts, recompute priority
(`LEAVE > HOLIDAY > EXCEPTION > LATE > ABSENT > PRESENT`), geofence/WFH/punch
validation, corrections decisions, bulk corrections, exceptions,
workflows/notifications/audit and the policy-token boundary in chapter 16;
QA-corrected facts verified against the seeded baseline: no seeded attendance
events (so `STC HQ` archives), only `DAY` referenced by an active schedule (so
`SHIFT_IN_USE` applies to `DAY`, `NIGHT` archives), exceptions have no 30-day
default or 366-day range cap, EN report detail renders
`As of Jan 1, 2026, 7:00 AM` (ID `Per 1 Jan 2026, 07.00`), and a past working
day without events or schedule computes `ABSENT` with `EXCEPTION` requiring
usable events;
step-by-step workflows and cross-module handoffs in chapter 12; validation
messages, error codes, empty/disabled states, 403 boundaries, FAQ and glossary
in chapters 13–14; route, permission, error-code and screenshot indexes in
chapter 17. No capability was invented: `hris.attendance.policy.manage` is
documented as having no guarded screen or API in this build.

## Screenshots

Manifest `screenshots.json` contains 30 entries: 22 plain shots captured in
desktop 1440×900 and mobile 390×844 for EN and ID, and 8 annotated desktop
shots for EN and ID. All manifest paths match coverage-reachable routes
(`/people/[id]` uses two fixed-baseline seeded employee ULIDs —
`01MAVFCS8Q8AE9P72PW6D4KY7D` for `people-profile-self` and
`01MAVFCS7945XZC6JV303FKENF` for `people-profile-masked` — while `/attendance`
tabs use the `tab` query). Those two `/people/[id]` paths are **pinned to the
recorded fixed baseline** (`tables=87 rowsum=1010 digest=d38ae86703673ade`) and
**would 404 on a different or fresh seed**; the harness only performs static
GET navigations, so the dynamic route cannot be expressed without a concrete
id and the pinning is documented instead. Coverage-omitted pages are not in the
manifest.

Capture sequence on the fixed seeded baseline:

```sh
# fresh seed recorded at tables=87 rowsum=1010 digest=d38ae86703673ade
NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
  node scripts/manual/capture.mjs --role attendance-admin --base-url http://localhost:3000
# copy .manus/manual/screenshots/attendance-admin/ into
# docs/manual/src/roles/attendance-admin/assets/screenshots/ (committed)
PLAYWRIGHT_CHROMIUM_EXECUTABLE=$PWD/docs/manual/src/roles/employee/capture-chromium.sh \
  node scripts/manual/capture.mjs --self-test --role attendance-admin --keep-temp
```

- Final full capture: **104 image reports, 120 WebP files, 0 failed, 172 s**;
  DB baseline before and after identical (`tables=87 rowsum=1010
digest=d38ae86703673ade`); one auth session row created by capture was
  deleted in `finally`.
- Self-test (two consecutive captures): **PASS — 104 image reports per run, 0
  failures, 120 files compared, 120 identical SHA-256 hashes, 0 failed, 360 s**;
  DB baseline identical before/after each run and across both runs
  (`tables=87 rowsum=1010 digest=d38ae86703673ade`); session cleanup removed
  the capture session.
- All 120 hashes from self-test run 2 were compared byte-for-byte against the
  committed asset files: **0 mismatches, 0 missing**.
- No screenshots of error boundaries, 403/404 pages, dialogs or the
  coverage-omitted `/me/attendance/corrections` page are included.
- Determinism scope is the **fixed seeded database baseline** above. A later
  `make db-seed` rewrites seed timestamps/password hashes (dev DB digest after
  the gate re-seed was `445f4b8758c398a9`, same 87 tables and rowsum 1010), so
  cross-reseed byte equality is not claimed; the two `/people/[id]` screenshot
  paths embed seed-generated ULIDs pinned to this baseline and would 404 on a
  different/fresh seed (fixed-baseline determinism only).

## PDFs, tables and figures

`node scripts/manual/build.mjs --role attendance-admin` builds both PDFs:
EN 82 pages / 108 bookmarks (14.3 s), ID 85 pages / 108 bookmarks (11.4 s),
total 25.7 s. Both embed Inter and Instrument Serif, are tagged, carry the
normalized fixed creation/modification dates, contain internal links and pass
the PII checks in `verify.mjs`.

| Check                                          | EN                                 | ID                                 |
| ---------------------------------------------- | ---------------------------------- | ---------------------------------- |
| Page count                                     | 82                                 | 85                                 |
| Bookmarks                                      | 108                                | 108                                |
| Numbered tables (`Table N —` / `Tabel N —`)    | 34 (1–34, no gaps)                 | 34 (1–34, no gaps)                 |
| Numbered figures (`Figure N —` / `Gambar N —`) | 28 (1–28, no gaps)                 | 28 (1–28, no gaps)                 |
| Embedded images detected                       | 28                                 | 28                                 |
| `Table 19` / `Tabel 19` caption                | 403 and not-found cases            | Kasus 403 dan tidak ditemukan      |
| `Table 32` / `Tabel 32` caption                | Error code index                   | Indeks kode kesalahan              |
| `Tables 33–34` / `Tabel 33–34` captions        | Screenshot manifest pair           | Manifes tangkapan layar pair       |
| Markdown table cell-count audit (role files)   | 30 tables / 0 malformed rows       | 30 tables / 0 malformed rows       |
| Leaked `\| ::: \|` closer rows                 | none                               | none                               |
| Literal `:::` in PDF                           | 2, shared conventions page 13 only | 2, shared conventions page 13 only |
| Leaked `{#anchor}` text                        | none                               | none                               |

The markdown table audit covers 30 role markdown tables per locale (60
combined), each with 0 malformed rows. Heading anchors match across locales (76
headings in each) and every internal link resolves. Three additional fresh EN builds (`TZ=UTC`, `TZ=Asia/Jakarta`
and `TZ=America/New_York`) produced the committed sha256
`b7c92ce986e77d7f38a6d7fdf772c9be0b5959ea7b8899f495812579ad8a93c6`, matching
the `verify.mjs` rebuild (`b7c92ce986e7…` EN; `ddd15086b52e…` ID), confirming
the rebuild is deterministic. The only literal `:::` text in either PDF is the
shared screenshot-conventions chapter's Markdown code example on page 13; no
directive text, `| ::: |` row, or malformed table row renders in any role
chapter.

## Verification results

- `node scripts/manual/verify.mjs --role attendance-admin`: **exit 0 — 1631
  checks passed, 0 failed**, including deterministic rebuild byte-identical
  for EN (`b7c92ce986e7…`) and ID (`ddd15086b52e…`).
- `node scripts/manual/verify.mjs` (all roles, default): **exit 0** — 11932
  checks passed, 0 failed, measured on **base `8a9cb5d9` + W9.10 only** (base
  10383 + attendance-admin 1549). Counts on the integrated chain include the
  stacked sibling role manuals (actual on the integrated chain was 16984 at
  audit time); 11932 is therefore not claimed for the integrated tree.
- Coverage command: `node scripts/manual/coverage.mjs --role attendance-admin`
  (no unexplained gaps beyond the documented product-wide lists).

## Gate

Exact gate command:

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- First run on a cold Turbopack/TypeScript build cache: exit 0 in **424 s**
  (ESLint, i18n 3008 keys, Prettier, `tsc --noEmit`, Vitest 126 files / 1116
  tests, `next build`).
- Rerun on the unchanged tree (warmed `.tsbuildinfo`/ESLint/Prettier caches,
  no code change): **exit 0 in 287 s (< 300 s)**.
- Full contract gate (`make db-start && make db-migrate && make db-seed &&
make lint && make test && npm run build && node scripts/manual/verify.mjs
--role attendance-admin && node scripts/manual/verify.mjs && make test-e2e`):
  **exit 0 in 332 s** (includes verify + E2E; earlier identical run 249 s) —
  role verify 1631/0 (deterministic rebuild byte-identical both locales),
  all-role verify 11932/0 measured on base `8a9cb5d9` + W9.10 only (integrated
  chain 16984 includes stacked sibling manuals), E2E 10/10 passed (33.0 s).
- Second `make test` after the gate: exit 0 in 174 s (126 test files, 1116
  tests passed); dev database counts identical before and after
  (**87 tables, rowsum 1010**, digest `445f4b8758c398a9` unchanged).
- `make test-e2e`: **exit 0** — 10 Playwright tests passed on
  `next_boilerplate_test` (142 s on the first run after global setup; 39.9 s on
  the final full-gate rerun).

## Handoff notes

All owned files are committed; the tree is clean; no capture or Next.js server
processes are left running. Final head SHA is reported in the handoff message
(not in this evidence file, which cites only the stable base main commit).
