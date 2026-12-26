# W9.1 Platform Admin manual — evidence

- Date: 2026-12-26
- Branch: `w9-1-manual-platform-admin`
- Base: `main` @ `4b7c861b4e4bfb330d985320960c7f1f15a594ea` (W9.0b tooling fix merged to main). The final delivery tip SHA is reported in the handoff.
- Role slice: W9.1 — `platform-admin` (`HRIS-ROLE-001`, `platform@example.com`, scope `GROUP`); `role.json` status **published**
- Canonical ownership path: `docs/manual/src/roles/platform-admin/**` (per W9.0 foundation `docs/manual/README.md` and `docs/manual/src/roles/platform-admin/conventions.md`; the slice brief shorthand `docs/manual/roles/platform-admin/**` is not a foundation convention).
- Diff vs base `4b7c861b4e4bfb330d985320960c7f1f15a594ea`: only role-owned paths — `docs/manual/src/roles/platform-admin/**`, `docs/manual/dist/platform-admin/**`, `docs/manual/evidence/platform-admin.md`.
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.

## Delivered artifacts

| Area                  | Path                                                                                   | Notes                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters           | `docs/manual/src/roles/platform-admin/en/10-role-overview.md` … `18-public-careers.md` | 9 chapters, replaces the `01` skeleton                                                                                                                                    |
| ID chapters           | `docs/manual/src/roles/platform-admin/id/10-role-overview.md` … `18-public-careers.md` | Matching heading anchors                                                                                                                                                  |
| Role metadata         | `docs/manual/src/roles/platform-admin/role.json`                                       | Status `published`; cover summary/audience finalised                                                                                                                      |
| Screenshot manifest   | `docs/manual/src/roles/platform-admin/screenshots.json`                                | 34 shots: 24 plain (desktop+mobile, EN+ID) + 10 annotated (desktop, EN+ID)                                                                                                |
| Committed screenshots | `docs/manual/src/roles/platform-admin/assets/screenshots/<locale>/<viewport>/*.webp`   | **136 tracked WebP files** (5.4 MB), desktop 1440×900 / mobile 390×844, EN + ID; aggregate md5 `c7834345ab36ca317308cf3034948b35`; figures consume these committed assets |
| EN PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`                         | 108 pages, 12,688,796 bytes, 125 bookmarks                                                                                                                                |
| ID PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`                         | 111 pages, 12,582,304 bytes, 125 bookmarks                                                                                                                                |
| Evidence              | `docs/manual/evidence/platform-admin.md`                                               | this file                                                                                                                                                                 |

Figure directives in chapters 12 and 15 reference the committed assets
(`src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"`), not
the ignored `.manus` cache. The cache directories
`.manus/manual/screenshots/platform-admin` and
`.manus/manual/build/platform-admin` were removed before building; two
consecutive `node scripts/manual/build.mjs --role platform-admin` runs produced
byte-identical PDFs matching the committed `dist` PDFs.

### Screenshot determinism for a fixed seeded DB baseline (W9.0b harness)

Determinism is defined for a fixed, unchanged seeded dev database baseline:
the committed 136 assets reproduce byte-for-byte across consecutive captures on
that same baseline (frozen-clock harness, DB baseline digest unchanged). A later
`make db-seed` re-seed is **not** required to reproduce the images byte-for-byte,
because seed generates random ULID identifiers and timestamps that are rendered
by pages such as `reports-detail` (`employeeId`), audit and created-date fields;
cross-seed byte equality would require product/seed changes outside this
slice's role-owned paths and is out of scope.

Documented capture sequence on the final tree:

```sh
# start from the fixed seeded dev baseline (run once, then record its digest)
make db-migrate && make db-seed
NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start
node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000
# copy .manus/manual/screenshots/platform-admin/ into
# docs/manual/src/roles/platform-admin/assets/screenshots/ (committed)
node scripts/manual/capture.mjs --self-test --role platform-admin
```

- On the recorded fixed seeded DB baseline
  (`tables=87 rowsum=1011 digest=ed384a9fc48a05be`), the frozen-clock capture
  produced **116 image reports / 136 WebP files, 0 failed**, 367 s; the baseline
  digest was identical before and after; one session row deleted in `finally`.
- `node scripts/manual/capture.mjs --self-test --role platform-admin` (starts
  its own frozen-clock server): **PASS — 136 files compared, 136 identical
  SHA-256 hashes, 0 failed**, 722 s; DB baseline identical before/after each
  run and across both runs (`tables=87 rowsum=1011 digest=ed384a9fc48a05be`).
- All 136 hashes from self-test run 2 were compared against the committed asset
  files: **0 mismatches, 0 missing**.
- Dashboard desktop shots match the recorded baseline capture:
  EN `4059b3d3c272c1b4950db2f72aa7dc9dae4de15210fcda9942992eadc9027398`,
  ID `91b1eb220016be4f1e076b29a2c65e03c3be9eb7b0a194f58d533121c9b737b2`.
- Public career portal pages/endpoints (chapter 18) have no committed
  screenshots: the seeded baseline has no published (OPEN) vacancies and no
  seeded `CANDIDATE` account; the surfaces are documented field-by-field.

## Table rendering check

Both PDFs render all **65 numbered tables** (shared tables, role tables and the
new public career portal tables). In the delivered PDFs the numbering is:
**Table 60 = `Error codes (1 of 2)`** (`Tabel 60` = `Kode kesalahan (1 dari 2)`),
the error-code pair spans Tables 60–61, **Tables 62–63 are the screenshot manifest
pair `Screenshot manifest (1 of 2)` / `Screenshot manifest (2 of 2)`**
(`Manifes tangkapan layar (1 dari 2)` / `(2 dari 2)`), and Tables 64–65 are the
public endpoint overview and public error summary. The malformed `| ::: |`
closers in `en/id 17-index.md` were replaced with `:::` markers on their own
lines (blank line preserved through Prettier). The last page ends with real
content and no leaked directive row. The only literal `:::` text in the PDFs is
the shared screenshot-conventions chapter's Markdown code example (page 15),
not a rendered directive.

| Check                                             | EN                     | ID                          |
| ------------------------------------------------- | ---------------------- | --------------------------- |
| Max / count of `Table N —` / `Tabel N —` captions | 65 / 65                | 65 / 65                     |
| Table 60 caption                                  | `Error codes (1 of 2)` | `Kode kesalahan (1 dari 2)` |
| Screenshot manifest tables                        | 62–63 present          | 62–63 present               |
| Leaked `\| ::: \|` row                            | none                   | none                        |
| Markdown table cell-count audit                   | 61 tables / 0 bad rows | 61 tables / 0 bad rows      |

Coverage summary cell-count fix: the `tbl-pa-coverage-summary` table in both
`en/id 11-pages-and-actions.md` now has 16 rows × 2 columns; the metrics that
were previously merged with spilled extra cells (`Documented internal page
rows`, the `/settings` redirect row, `Reachable server actions`, `Missing role
codes`; and the ID equivalents) are separate rows matching the two-column
header. Rendered PDF text confirms no unheaded columns: on EN page 37 `86 / 102`
and `Missing role codes` appear on separate lines, and on ID page 38
`86 / 102` and `Kode peran hilang` appear on separate lines.

Table cell-count audit command (run from the repo root; output
`tables 122 badRows 0`):

```sh
node -e "const fs=require('fs');let bad=0,tables=0;for(const loc of ['en','id'])for(const f of fs.readdirSync('docs/manual/src/roles/platform-admin/'+loc).filter(x=>x.endsWith('.md'))){const ls=fs.readFileSync('docs/manual/src/roles/platform-admin/'+loc+'/'+f,'utf8').split('\n');let i=0;while(i<ls.length){if(ls[i].startsWith('|')){const b=[];while(i<ls.length&&ls[i].startsWith('|'))b.push(ls[i++]);if(b.length>1){tables++;const n=b[0].split('|').length;for(const r of b.slice(1))if(r.split('|').length!==n){bad++;console.log(loc,f,n,r.split('|').length)}}}else i++}}console.log('tables',tables,'badRows',bad)"
```

## Coverage matrix — zero unexplained gaps

Command: `node scripts/manual/coverage.mjs --role platform-admin` (JSON also audited).

| Metric                                               | Value                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Permission tokens granted                            | 100 of 100                                                                                                                      |
| Navigation groups / visible items                    | 9 / 34                                                                                                                          |
| Reachable pages (CLI)                                | 51 (17 via direct guard/in-page detail routes)                                                                                  |
| Documented internal page rows                        | **52** (51 CLI + `/me/attendance/corrections`)                                                                                  |
| Internal page row split                              | 9 Admin/Settings + 7 Home/Work/Reports + 16 People/Me/Organization/Attendance + 20 Payroll/Hiring/Performance                   |
| `/settings` redirect (separate, not a content row)   | `/settings` → `/settings/profile`                                                                                               |
| Public career portal pages (separate public surface) | 3: `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                           |
| Public `/api/v1/public` endpoints                    | 7: vacancies list, vacancy detail, apply, candidate/register, me/profile (GET/PATCH), me/applications, offers/[offerId]/respond |
| Reachable server actions                             | 86 of 102                                                                                                                       |
| Missing role codes in registry                       | 0                                                                                                                               |
| Demo account missing from seed                       | false                                                                                                                           |
| Nav items without a page route                       | 0                                                                                                                               |
| Unknown permission tokens (nav / page / action)      | 0 / 0 / 0                                                                                                                       |
| App pages without a permission token                 | 8 (all intentionally session/self-service guarded)                                                                              |
| Server actions without a literal token check         | 16 (domain-command permission or ownership checks)                                                                              |
| Reachable pages not in navigation                    | 17 (detail and creation routes opened from a screen)                                                                            |

The 8 unguarded internal pages are `/approvals`, `/me/attendance/corrections`,
`/notifications` and the five `/settings*` routes, each relying on the live
session, actor-scoped queries and domain checks (chapter 11
`tbl-pa-gaps-pages`). The 16 actions without a literal permission token are
self-service, ownership or domain-command checks (`createCorrectionAction`,
`cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`,
`setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`,
`completeOnboardingTaskAction`, `waiveOnboardingTaskAction`,
`generateOnboardingTasksAction`, `assignPeerReviewersAction`,
`computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`,
`markNotificationReadAction`, `markAllNotificationsReadAction`), chapter 11
`tbl-pa-gaps-actions`.

Public career portal surfaces are **not** permission-token gated by design
(public reads/registration or candidate-session endpoints); they are documented
in chapter 11 (`#platform-admin-public-portal`, `tbl-pa-public-pages`,
`tbl-pa-public-api-1`, `tbl-pa-public-api-2`) and chapter 18
(`#platform-admin-public-careers`) with session rules, payload fields, response
envelopes and error codes, verified against source: `ApplyForm` maps only
`DUPLICATE_APPLICATION`, `VACANCY_CLOSED`, `UNAUTHORIZED` and `RATE_LIMITED`
(other codes including `FORBIDDEN_SCOPE` fall back to the generic message);
`GET me/applications` returns `MyApplicationView[]` (`applicationId`,
`vacancyId`, `vacancyTitle`, `stageLabel`, `appliedAt`); and paths outside the
proxy public patterns (tenant slug `[A-Za-z0-9][A-Za-z0-9_-]{0,31}`, id slug
`[A-Za-z0-9][A-Za-z0-9_-]{0,63}`) — for example `foo.bar` — redirect 307 to
`/login?next=…`, while format-valid unknown/inactive tenants return
404/NOT_FOUND. Candidate-only endpoints reject HRIS accounts with
`FORBIDDEN_SCOPE`; candidate accounts reject internal endpoints. They add no
unexplained gap. **Result: zero unexplained gaps.** Requested capability areas
covered: platform/group admin, tenancy, identity users/roles/access scopes,
audit, configuration, workflow configuration, numbering/masters/org,
reports/exports/saved views, notifications, settings/profile/security/2FA,
dashboard, public career portal and 403/out-of-scope boundaries.

## Manual build and verification

| Step                      | Command                                                  | Result                                                           |
| ------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| Coverage                  | `node scripts/manual/coverage.mjs --role platform-admin` | 100 tokens, 34 nav items, 51 CLI pages (52 rows), 86/102 actions |
| Manual build (cache-free) | `node scripts/manual/build.mjs --role platform-admin`    | exit 0; EN 108 pages / ID 111 pages; 125 bookmarks each; ~25 s   |
| Rebuild determinism       | second build to `/tmp` + SHA-256 compare                 | EN/ID byte-identical to committed `dist` PDFs                    |
| Role verify (generic)     | `node scripts/manual/verify.mjs --role platform-admin`   | exit 0; **1873 checks passed, 0 failed**                         |
| All-role verify           | `node scripts/manual/verify.mjs`                         | exit 0; **2584 checks passed, 0 failed**                         |
| Platform PDF internals    | dedicated check using `scripts/manual/lib/pdf.mjs`       | exit 0; **58 checks passed, 0 failed**                           |

### PDF internals check (platform-admin)

| Check                                                                      | EN                                                                 | ID                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pages / bytes                                                              | 108 / 12,688,796                                                   | 111 / 12,582,304                                                   |
| Header / A4 boxes (all pages within 1.5 pt of 595.28 × 841.89)             | pass                                                               | pass                                                               |
| Outline entries, all pages in range                                        | 125                                                                | 125                                                                |
| TOC page numbers match every bookmark                                      | pass                                                               | pass                                                               |
| Metadata Title / Author / Subject / Keywords                               | `Platform Admin Role Manual (EN)`, `STC HRIS`, populated           | `Panduan Peran Admin Platform (ID)`, `STC HRIS`, populated         |
| CreationDate / ModDate fixed                                               | `D:20260101000000+00'00'`                                          | `D:20260101000000+00'00'`                                          |
| Running header `Platform Admin · EN · W9.0` / `Admin Platform · ID · W9.0` | pass                                                               | pass                                                               |
| Footer `Page 1 of 108` / `Halaman 1 dari 111`                              | pass                                                               | pass                                                               |
| Tagged PDF, `/Lang`                                                        | tagged, `en`                                                       | tagged, `id`                                                       |
| Fonts embedded (Inter, Instrument Serif, all embedded)                     | 14 fonts, pass                                                     | 14 fonts, pass                                                     |
| Images and tagged alt text                                                 | 25 images / 25 alt                                                 | 25 images / 25 alt                                                 |
| Internal link annotations only                                             | 149 internal, 0 external                                           | 148 internal, 0 external                                           |
| PII hygiene (only seeded demo emails, no secrets/DB URLs/tokens)           | pass                                                               | pass                                                               |
| Byte-identical deterministic rebuild (SHA-256)                             | `34424f6075cd985d7e247956634575882822558d75a196b5da7329fdf3f06e36` | `7a4842cf773143e4d9dcc8f6e403aa6e9bac9c2bfa023ad935d333fa30ae0284` |

## Screenshot capture

Command: `node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000`
(frozen-clock server as above; theme `light`, color theme `default`, locale
`en`/`id`, timezone UTC, desktop 1440×900 and mobile 390×844; GET-only
navigations).

| Result                          | Value                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Manifest shots                  | 34 (24 plain × 4 variants, 10 annotated × 2 viewports × annotated variant)                                  |
| Images written (normal capture) | 116 image reports, 136 WebP files, 0 failed                                                                 |
| Capture duration                | 367 s                                                                                                       |
| DB baseline before / after      | `tables=87 rowsum=1011 digest=ed384a9fc48a05be` (identical)                                                 |
| Cleanup                         | 1 auth session row deleted in `finally`                                                                     |
| Self-test                       | **PASS** — 136 identical SHA-256, 0 failed, 722 s; DB baseline identical across both runs                   |
| Committed assets                | 136 tracked WebP files under `docs/manual/src/roles/platform-admin/assets/screenshots/<locale>/<viewport>/` |

| Shot                          | Route                         | Variants                | Annotated | Used as                     |
| ----------------------------- | ----------------------------- | ----------------------- | --------- | --------------------------- |
| `dashboard`                   | `/dashboard`                  | desktop, mobile; en, id | no        | captured, not embedded      |
| `admin-users`                 | `/admin/users`                | desktop, mobile; en, id | no        | captured, not embedded      |
| `admin-roles`                 | `/admin/roles`                | desktop, mobile; en, id | no        | captured, not embedded      |
| `admin-access`                | `/admin/access`               | desktop, mobile; en, id | no        | captured, not embedded      |
| `admin-audit`                 | `/admin/audit`                | desktop, mobile; en, id | no        | captured, not embedded      |
| `organization-tree`           | `/organization`               | desktop, mobile; en, id | no        | captured, not embedded      |
| `organization-positions`      | `/organization?tab=positions` | desktop, mobile; en, id | no        | `fig-pa-screen-positions`   |
| `organization-masters`        | `/organization?tab=masters`   | desktop, mobile; en, id | no        | `fig-pa-screen-masters`     |
| `reports-catalog`             | `/reports`                    | desktop, mobile; en, id | no        | captured, not embedded      |
| `reports-detail`              | `/reports/employee.directory` | desktop, mobile; en, id | no        | `fig-pa-report-detail`      |
| `exports`                     | `/exports`                    | desktop, mobile; en, id | no        | captured, not embedded      |
| `notifications`               | `/notifications`              | desktop, mobile; en, id | no        | captured, not embedded      |
| `approvals`                   | `/approvals`                  | desktop, mobile; en, id | no        | `fig-pa-approvals`          |
| `settings-profile`            | `/settings/profile`           | desktop, mobile; en, id | no        | `fig-pa-screen-profile`     |
| `settings-security`           | `/settings/security`          | desktop, mobile; en, id | no        | captured, not embedded      |
| `settings-password`           | `/settings/password`          | desktop, mobile; en, id | no        | `fig-pa-screen-password`    |
| `settings-appearance`         | `/settings/appearance`        | desktop, mobile; en, id | no        | `fig-pa-screen-appearance`  |
| `people-directory`            | `/people`                     | desktop, mobile; en, id | no        | `fig-pa-screen-people`      |
| `attendance-overview`         | `/attendance`                 | desktop, mobile; en, id | no        | `fig-pa-screen-attendance`  |
| `payroll-periods`             | `/payroll`                    | desktop, mobile; en, id | no        | `fig-pa-screen-payroll`     |
| `hiring-vacancies`            | `/hiring/vacancies`           | desktop, mobile; en, id | no        | `fig-pa-screen-hiring`      |
| `performance-cycles`          | `/performance`                | desktop, mobile; en, id | no        | `fig-pa-screen-performance` |
| `me-profile`                  | `/me/profile`                 | desktop, mobile; en, id | no        | `fig-pa-screen-me-profile`  |
| `me-payslips`                 | `/me/payslips`                | desktop, mobile; en, id | no        | `fig-pa-screen-me-payslips` |
| `dashboard-annotated`         | `/dashboard`                  | desktop; en, id         | yes       | `fig-pa-dashboard`          |
| `admin-users-annotated`       | `/admin/users`                | desktop; en, id         | yes       | `fig-pa-users`              |
| `admin-roles-annotated`       | `/admin/roles`                | desktop; en, id         | yes       | `fig-pa-roles`              |
| `admin-access-annotated`      | `/admin/access`               | desktop; en, id         | yes       | `fig-pa-access`             |
| `admin-audit-annotated`       | `/admin/audit`                | desktop; en, id         | yes       | `fig-pa-audit`              |
| `organization-annotated`      | `/organization`               | desktop; en, id         | yes       | `fig-pa-org`                |
| `reports-catalog-annotated`   | `/reports`                    | desktop; en, id         | yes       | `fig-pa-report-catalog`     |
| `settings-security-annotated` | `/settings/security`          | desktop; en, id         | yes       | `fig-pa-security`           |
| `notifications-annotated`     | `/notifications`              | desktop; en, id         | yes       | `fig-pa-notifications`      |
| `exports-annotated`           | `/exports`                    | desktop; en, id         | yes       | `fig-pa-exports`            |

Only seeded demo data appears in the screenshots. No two figures share a
screenshot asset (25 distinct referenced images per locale). PDF rebuilds from
committed assets are byte-identical (verified above). Public career portal
surfaces have no committed screenshots (no OPEN vacancies or candidate account
in the seeded baseline; see chapter 18).

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run from repository root after `make env` created the git-ignored
`.env` and `npm run db:generate` generated the Prisma client once):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Measured run: exit 0, `GATE_SECONDS=94` (< 300 s target).**
- Breakdown: db-start/migrate/seed ≈ 11 s, lint ≈ 22 s (ESLint, i18n 3008 keys,
  Prettier, `tsc --noEmit`), Vitest **126 files / 1116 tests passed in
  45.74 s**, `next build` compiled in 22.2 s + TypeScript 5.7 s.

### Second `make test` and identical 87-table counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1011    | `e9059b3de6bcbc4b` |
| After second `make test`  | 87     | 1011    | `e9059b3de6bcbc4b` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, 41 s.
- PostgreSQL public table count: **87** before and after; snapshot via
  `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically.

### `make test-e2e`

- Result: **exit 0**, 10 passed (29.1 s), 30 s wall clock.
- Uses `next_boilerplate_test` on port 3100 (`playwright.config.ts`), includes
  "platform admin signs in and sees the dashboard". No server left running.

## Deviations and notes

1. **Status is `published`.** W9.0b's generic `verify.mjs` accepts `skeleton`
   and `published`; both committed PDFs pass the generic checks.
2. **DB baseline is a fixed seeded state (87 tables; recorded digest).** The
   first seed creates 1010 rows; a repeated `make db-seed` keeps 87 tables with
   rowsum 1011. The digest changes between re-seeds because seed regenerates
   password hashes, ULIDs and timestamps. Screenshot determinism is therefore
   asserted for the unchanged baseline digest recorded above, not across
   independent re-seeds; `reports-detail` renders `employeeId` ULIDs that differ
   after every fresh seed, which is outside role-owned paths to control.
3. **Frozen-clock server and auth rate limiting.** With the frozen-clock
   preload, Better Auth's in-memory sign-in rate limit also sees frozen time;
   keep logins to the documented self-test (2) or restart the server between
   capture sessions.
4. **Rebase.** Branch rebased onto W9.0b base `4b7c861b4e4bfb330d985320960c7f1f15a594ea`
   keeping all slice commits; shared tooling changes were not modified by this
   slice.
5. No product code, Prisma schema/migrations, shared manual scripts/styles,
   shared chapters or other role directories were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role platform-admin
make env                         # if .env is absent
npm run db:generate              # if src/generated/prisma is absent
# seed once; record the DB baseline digest for the capture session
make db-migrate && make db-seed
NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC npm run start
node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000
# mirror .manus/manual/screenshots/platform-admin/ into
# docs/manual/src/roles/platform-admin/assets/screenshots/ (already committed)
node scripts/manual/capture.mjs --self-test --role platform-admin
node scripts/manual/build.mjs --role platform-admin
node scripts/manual/verify.mjs --role platform-admin
```

## File inventory

| Path                                                                  | Bytes            |
| --------------------------------------------------------------------- | ---------------- |
| `docs/manual/src/roles/platform-admin/en/10-role-overview.md`         | 10,306           |
| `docs/manual/src/roles/platform-admin/en/11-pages-and-actions.md`     | 59,728           |
| `docs/manual/src/roles/platform-admin/en/12-workflows.md`             | 20,553           |
| `docs/manual/src/roles/platform-admin/en/13-troubleshooting.md`       | 23,748           |
| `docs/manual/src/roles/platform-admin/en/14-glossary.md`              | 3,770            |
| `docs/manual/src/roles/platform-admin/en/15-screen-reference.md`      | 40,802           |
| `docs/manual/src/roles/platform-admin/en/16-platform-capabilities.md` | 18,947           |
| `docs/manual/src/roles/platform-admin/en/17-index.md`                 | 22,636           |
| `docs/manual/src/roles/platform-admin/en/18-public-careers.md`        | 17,977           |
| `docs/manual/src/roles/platform-admin/id/10-role-overview.md`         | 10,918           |
| `docs/manual/src/roles/platform-admin/id/11-pages-and-actions.md`     | 61,024           |
| `docs/manual/src/roles/platform-admin/id/12-workflows.md`             | 21,462           |
| `docs/manual/src/roles/platform-admin/id/13-troubleshooting.md`       | 25,084           |
| `docs/manual/src/roles/platform-admin/id/14-glossary.md`              | 3,826            |
| `docs/manual/src/roles/platform-admin/id/15-screen-reference.md`      | 42,250           |
| `docs/manual/src/roles/platform-admin/id/16-platform-capabilities.md` | 19,546           |
| `docs/manual/src/roles/platform-admin/id/17-index.md`                 | 22,585           |
| `docs/manual/src/roles/platform-admin/id/18-public-careers.md`        | 18,028           |
| `docs/manual/src/roles/platform-admin/screenshots.json`               | 8,818            |
| `docs/manual/src/roles/platform-admin/role.json`                      | 1,244            |
| `docs/manual/src/roles/platform-admin/assets/screenshots/**`          | 136 WebP, 5.4 MB |
| `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`        | 12,688,796       |
| `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`        | 12,582,304       |
| `docs/manual/evidence/platform-admin.md`                              | this file        |
