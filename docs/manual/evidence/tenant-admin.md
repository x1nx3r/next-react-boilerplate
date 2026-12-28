# W9.2 Tenant Admin manual — evidence

- Date: 2026-12-27
- Base: `8a9cb5d9934b9438cea8f080a11290a980d7c897` (stable base main full SHA after W9.0c; the delivery tip is reported in the handoff, not here)
- Role slice: W9.2 — `tenant-admin` (`HRIS-ROLE-002`, `tenant.admin@example.com`, scope `TENANT`); `role.json` status **published**
- Canonical ownership paths: `docs/manual/src/roles/tenant-admin/**`, `docs/manual/dist/tenant-admin/manual-tenant-admin-en.pdf`, `docs/manual/dist/tenant-admin/manual-tenant-admin-id.pdf`, `docs/manual/evidence/tenant-admin.md`
- Scope of this evidence: only the role-owned paths above were changed; scripts, shared chapters/styles/fonts, other roles, product code/tests/configs and `docs/hris/32` were not touched.

## Delivered artifacts

| Area                                                                                                                                                                | Path                                                                                    | Notes                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters                                                                                                                                                         | `docs/manual/src/roles/tenant-admin/en/10-role-overview.md` … `18-public-careers.md`    | 9 chapters replacing the `01` skeleton                                                                                                                                       |
| ID chapters                                                                                                                                                         | `docs/manual/src/roles/tenant-admin/id/10-role-overview.md` … `18-public-careers.md`    | Matching anchors, tables, figures and localized UI text                                                                                                                      |
| Role metadata                                                                                                                                                       | `docs/manual/src/roles/tenant-admin/role.json`                                          | Status `published`; title/summary/audience finalised                                                                                                                         |
| Conventions                                                                                                                                                         | `docs/manual/src/roles/tenant-admin/conventions.md`                                     | W9.2 ownership, role facts, boundaries, chapters and DoD                                                                                                                     |
| Screenshot manifests                                                                                                                                                | `docs/manual/src/roles/tenant-admin/screenshots.json`, `screenshots-me-attendance.json` | 24 shots in the main manifest: 15 plain (desktop+mobile, EN+ID) + 9 annotated (desktop, EN+ID); supplementary manifest adds `/me/attendance` (desktop+mobile, EN+ID)         |
| Committed screenshots                                                                                                                                               | `docs/manual/src/roles/tenant-admin/assets/screenshots/**/*.webp`                       | **100 tracked WebP files**, 3,672,456 bytes, aggregate md5 `78d7e4d50a0cc1af567840bed3ce8f2f`, desktop 1440×900 / mobile 390×844, EN + ID; figures use committed assets only |
| EN PDF                                                                                                                                                              | `docs/manual/dist/tenant-admin/manual-tenant-admin-en.pdf`                              | 110 pages, 10,739,912 bytes, 120 bookmarks, sha256 `51877cf31ab79188454acfd8b42b8070e4ffc6fa0317539ddbfa96c985d15625`, 17 figures, 64 numbered tables                        |
| ID PDF                                                                                                                                                              | `docs/manual/dist/tenant-admin/manual-tenant-admin-id.pdf`                              | 113 pages, 10,728,729 bytes, 120 bookmarks, sha256 `ed157c9b1b188da42190a7944a19ab74bef77677f70b4786f308fdd6477c8761`, 17 figures, 64 numbered tables                        |
| Evidence                                                                                                                                                            | `docs/manual/evidence/tenant-admin.md`                                                  | this file                                                                                                                                                                    |
| Figures in chapters 12 and 15 reference committed assets (`src="assets/screenshots/**/<name>[.annotated].webp"`), never the ignored `.manus` cache. Two consecutive |
| `node scripts/manual/build.mjs --role tenant-admin` runs produced byte-identical PDFs (deterministic rebuild passes in `verify.mjs` for both locales).              |

## Source and live ground truth

- `node scripts/manual/coverage.mjs --role tenant-admin --json` reports: 23 permission tokens granted of 100; **13 navigation items** (9 sidebar items in 5 groups + 4 settings links); **15 reachable CLI pages**; **21 of 102 reachable server actions**; gaps: 0 missing role codes, 0 nav routes missing, 0 unknown nav/page/action tokens, demo account present in seed, 8 unguarded app pages, 16 actions without literal token check, 2 reachable pages not in nav (`/admin/roles/[id]`, `/reports/[key]`).
- Live browser checks with `tenant.admin@example.com` on the seeded app verified: dashboard cards 12 / 12 / 0 / 12 and 5 recent users; `/admin/users` 12 rows with masked `••••` employee cells except own `STC-00002`; `/admin/roles` 12 roles (11 System + `LEAVE_HR_HEAD` tenant role) with Create/Edit/Delete gating; `/admin/access` 12 scopes; `/admin/audit` empty state with 12 actor options; `/organization` 5 units (Engineering 12 employees) and 2 tabs (Positions tab hidden; `?tab=positions` redirects `/403`); `/organization?tab=masters` 2 Job family values; `/reports` exactly 4 visible reports (`employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events`); `identity.access_review` returns 12 rows; `/exports` and `/notifications` empty states; `/settings/*` forms and 2FA disabled; `/me/attendance` and `/me/attendance/corrections` reachable by direct URL for linked `STC-00002`; `/approvals`, `/people`, `/attendance`, `/payroll`, `/hiring/vacancies`, `/performance`, `/me/profile`, `/me/leave`, `/me/payslips`, `/reports/employee.directory` redirect `/403`; unknown role/report render 404.
- Live API checks verified: `GET /api/v1/config` 200 (35 current keys across 9 areas), `GET /api/v1/workflow-definitions` 200 (5 for `STC`), `GET /api/v1/hiring/config` 200, `GET /api/v1/reports` 200 (4), `GET /api/v1/reports/employee.directory` 403 `FORBIDDEN_SCOPE`, `GET /api/v1/reports/nope` 404 `REPORT_NOT_FOUND`, `GET /api/v1/organization/tree` 200, `GET /api/v1/job-definitions?type=JOB_FAMILY` 200 (2), `GET /api/v1/documents` 200 (0), `GET /api/v1/notifications` 200 (0), `GET /api/v1/approvals` 200 (0), `GET /api/v1/workflows/does-not-exist` 404 `NOT_FOUND`, `GET /api/v1/positions` 403, `GET /api/v1/employees` 403, `GET /api/v1/attendance/days` 403, `GET /api/v1/leave/requests` 403, `GET /api/v1/payroll/periods` 403, `GET /api/v1/performance/cycles` 403, `GET /api/v1/hiring/vacancies` 403, `GET /api/v1/notification-templates` 403, `GET /api/v1/public/STC/vacancies` 200 (empty OPEN list), `GET /api/v1/public/Unknown/vacancies` 404 `NOT_FOUND`, `GET /api/v1/public/STC/me/profile` 403 `FORBIDDEN_SCOPE` with staff session, anonymous 401 `UNAUTHORIZED`, `/careers/foo.bar` 307 to `/login?next=…`, `/api/v1/files/does-not-exist` 401 `UNAUTHORIZED`.
- EN/ID md validation: all 120 role tables (60 per locale) have row cell counts matching their header; anchors, directive IDs, table/figure counts match EN↔ID; internal links resolve; all referenced figure assets exist; no role-owned `:::` directive appears in PDF output (the only `:::` text in both PDFs is the two-line fenced example in shared chapter 06, identical to the platform-admin PDF baseline).
- Frozen-clock live check on base main with W9.0c merged: the preloaded server rendered `/me/attendance` with HTTP 200 in both EN and ID, the **Today** / **Hari ini** card showed `2026-01-01 · Asia/Jakarta`, and there was no error-boundary marker or server error; the page rendered for the linked employee `STC-00002` with the Me navigation hidden.

## Screenshot determinism (fixed seeded dev DB baseline)

- Capture sequence: on the fixed seeded dev DB baseline `tables=87 rowsum=1010 digest=1a508b54496722b7`,
  `NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start` plus
  `node scripts/manual/capture.mjs --role tenant-admin --base-url http://localhost:3000` finished with **78 image reports / 96 WebP files, 0 failed**, wall time ~299 s (log birth 04:24:08 → mtime 04:29:07 UTC), DB baseline identical before and after, 1 session row deleted in `finally`.
- `node scripts/manual/capture.mjs --self-test --role tenant-admin` (starts its own frozen-clock server): **PASS — 96 files compared, 96 identical SHA-256 hashes, 0 failed**, wall time ~581 s (04:31:21 → 04:41:01 UTC); each run reported 78 images / 0 failures and DB baseline identical before/after and across both runs (`tables=87 rowsum=1010 digest=1a508b54496722b7`).
- All 96 committed WebP assets match self-test run-2 SHA-256 hashes: **0 missing, 0 mismatches**. One first-capture asset (`en/desktop/settings-appearance.webp`) was refreshed by a single-shot capture on the same baseline; its hash `caa0b2a6864638c3328368e4ef968daa1451fbcf554299dc7f17a36fc25d2b26` matches self-test run 1 and run 2.
- Supplementary `/me/attendance` recapture on base main `8a9cb5d9` (W9.0c frozen-clock fix merged): fixed seeded dev DB baseline `tables=87 rowsum=1029 digest=57d454a12df83942`, preloaded server command `NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start`, and two consecutive runs of `node scripts/manual/capture.mjs --role tenant-admin --manifest docs/manual/src/roles/tenant-admin/screenshots-me-attendance.json --out .manus/me-attendance-run{1,2} --base-url http://localhost:3000`. Each run reported **4 images / 0 failed** (EN+ID, desktop 1440×900 and mobile 390×844), the DB baseline was identical before/after and across both runs (`tables=87 rowsum=1029 digest=57d454a12df83942`), and all four files had identical SHA-256 hashes across run 1 and run 2: `en/desktop` `19de88eee4770f2e3e3e5f61ad062afd5ae9cf85d5575ff0957fbe1479cabd87`, `en/mobile` `794f037fc40449888c4701ecf90467f90303d54e1b7f5086e83cadc975d3f99e`, `id/desktop` `ce71c54893dcef0df65e05aa8fb0a05f0f0f0a850b17d3433fc5c9f1cfcb92ed`, `id/mobile` `1cf82eecbb903defcaedee5dfbf8b9bd0c8afc181ced6c71278b54b872154ffe`. The four committed files match those hashes. `/me/attendance` is a session-only direct page absent from the static coverage reachable/direct page list, so its manifest lives in the supplementary file rather than `screenshots.json`; the two desktop/mobile figures in chapters 12 and 15 reference the committed assets.
- Determinism scope: all 96 main-manifest assets were captured on fixed baseline `tables=87 rowsum=1010 digest=1a508b54496722b7`; the four supplementary `/me/attendance` assets were captured on fixed baseline `tables=87 rowsum=1029 digest=57d454a12df83942`. Later re-seeds (`make db-seed` in the gate) regenerate ULIDs, password hashes and timestamps and change the digest; committed images depend on their fixed capture baselines, matching the W9.1 precedent.

## PDF internals, numbering and verification

- `node scripts/manual/verify.mjs --role tenant-admin`: **exit 0, 1743 checks passed, 0 failed** (includes deterministic rebuild byte-identical for EN `51877cf31ab7…` and ID `ed157c9b1b18…`).
- Default all-role verification `node scripts/manual/verify.mjs`: **exit 0, 12044 checks passed, 0 failed**.
- Table numbering in both PDFs is continuous **1–64** (shared Tables 1–4 + 60 role tables Tables 5–64) with no gaps; figure numbering is continuous **1–17** (`Figure 1–17` / `Gambar 1–17`), all with alt text and captions; each PDF embeds 17 images, 120 bookmarks, A4 pages, tagged structure, language `en`/`id`, embedded Inter and Instrument Serif fonts, deterministic metadata dates and no unexpected emails/secrets/database URLs.
- Role-owned Markdown table cell-count check: **0 mismatches** across all tables in EN and ID. No malformed table rows.

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command run from the repository root on the rebased tree (base main `8a9cb5d9`) after `.env` and the generated Prisma client were present:

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Measured run: exit 0, wall time 260 s (< 300 s target).**
- Breakdown observed: db-start/migrate/seed completed successfully (5 migrations found, no pending; seed 100 permissions, 12 roles, 12 demo users); lint passed (ESLint, i18n 3008 keys, Prettier, `tsc --noEmit`); Vitest **126 files / 1116 tests passed**, duration 126.58 s; `next build` compiled in 44 s and finished TypeScript in 9.9 s.

### Second `make test` and identical 87-table dev DB counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1029    | `067901226132a5d6` |
| After second `make test`  | 87     | 1029    | `067901226132a5d6` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, duration 93.73 s (95 s wall). Snapshot via `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically before and after (post-gate seeded baseline `tables=87 rowsum=1029 digest=067901226132a5d6`).

### `make test-e2e`

- Result: **exit 0**, 10 passed (51.4 s), 52 s wall clock. Uses the test database on port 3100; no server left running.

## Deviations and notes

1. **Status is `published`.** Both committed PDFs pass all generic verify checks and deterministic rebuilds.
2. **Direct self-service pages.** `/me/attendance` and `/me/attendance/corrections` are reachable by direct URL for the linked employee `STC-00002` even though the Me sidebar group is hidden; `/approvals` is flagged unguarded by the static CLI but redirects `/403` live. Both facts are documented in chapters 11, 13 and 15 and reflected in coverage explanations.
3. **Frozen-clock preload and `Date.UTC` queries (W9.0c merged).** Base main `8a9cb5d9` includes W9.0c's `FixedDate`/preload fix. On the preloaded server `/me/attendance` now renders HTTP 200 in EN and ID with `2026-01-01 · Asia/Jakarta` and no error boundary; the four supplementary `/me/attendance` WebP assets were captured from that fixed server and are committed under the role assets. This slice does not edit shared scripts. The main screenshot manifest still uses captured pages that avoid the report query (`identity.access_review` for reports detail).
4. **Report column labels.** Report column labels in `src/messages/id.json` are seeded in English; the Indonesian manual quotes the actual Indonesian UI text, including those English column headings, so operators can match the screen exactly.
5. No product code, tests, Prisma schema/migrations, shared manual scripts/styles/chapters, other role directories or `docs/hris/32` were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role tenant-admin
# fixed seeded dev baseline (record baseline digest before capture)
make db-start && make db-migrate && make db-seed
NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start
node scripts/manual/capture.mjs --role tenant-admin --base-url http://localhost:3000
# mirror .manus/manual/screenshots/tenant-admin/ into role assets/screenshots/
node scripts/manual/capture.mjs --self-test --role tenant-admin
node scripts/manual/build.mjs --role tenant-admin
node scripts/manual/verify.mjs --role tenant-admin
node scripts/manual/verify.mjs
```

## File inventory (role-owned EN/ID chapters)

| Path                                                              | Bytes  |
| ----------------------------------------------------------------- | ------ |
| `docs/manual/src/roles/tenant-admin/en/10-role-overview.md`       | 16,429 |
| `docs/manual/src/roles/tenant-admin/en/11-pages-and-actions.md`   | 66,182 |
| `docs/manual/src/roles/tenant-admin/en/12-workflows.md`           | 29,317 |
| `docs/manual/src/roles/tenant-admin/en/13-troubleshooting.md`     | 36,692 |
| `docs/manual/src/roles/tenant-admin/en/14-glossary.md`            | 6,448  |
| `docs/manual/src/roles/tenant-admin/en/15-screen-reference.md`    | 32,268 |
| `docs/manual/src/roles/tenant-admin/en/16-tenant-capabilities.md` | 25,174 |
| `docs/manual/src/roles/tenant-admin/en/17-index.md`               | 23,776 |
| `docs/manual/src/roles/tenant-admin/en/18-public-careers.md`      | 18,003 |
| `docs/manual/src/roles/tenant-admin/id/10-role-overview.md`       | 17,202 |
| `docs/manual/src/roles/tenant-admin/id/11-pages-and-actions.md`   | 67,240 |
| `docs/manual/src/roles/tenant-admin/id/12-workflows.md`           | 30,517 |
| `docs/manual/src/roles/tenant-admin/id/13-troubleshooting.md`     | 38,404 |
| `docs/manual/src/roles/tenant-admin/id/14-glossary.md`            | 6,551  |
| `docs/manual/src/roles/tenant-admin/id/15-screen-reference.md`    | 33,159 |
| `docs/manual/src/roles/tenant-admin/id/16-tenant-capabilities.md` | 25,713 |
| `docs/manual/src/roles/tenant-admin/id/17-index.md`               | 24,500 |
| `docs/manual/src/roles/tenant-admin/id/18-public-careers.md`      | 18,219 |
