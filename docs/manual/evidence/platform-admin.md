# W9.1 Platform Admin manual — evidence

- Date: 2026-12-26
- Branch: `w9-1-manual-platform-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382`; rebased onto W9.0b `4b7c861b4e4bfb330d985320960c7f1f15a594ea`
- Verified delivery commit: `1311fe24f4b9d059f362ca1f1549ebe3b64351c4` (`git cat-file -t 1311fe24f4b9d059f362ca1f1549ebe3b64351c4` = `commit`; current history commit containing all manual source, tracked screenshots, PDFs and this evidence). The final delivery tip (this evidence-only SHA record) is reported in the handoff.
- Role slice: W9.1 — `platform-admin` (`HRIS-ROLE-001`, `platform@example.com`, scope `GROUP`); `role.json` status **published**
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.
- Ownership respected: only `docs/manual/src/roles/platform-admin/**`, `docs/manual/dist/platform-admin/**` and this evidence file were changed. No shared script, style, shared chapter or other role was edited.
- Ownership path clarification: the canonical role slice path is `docs/manual/src/roles/platform-admin/**` (per the W9.0 foundation `docs/manual/README.md` and `docs/manual/src/roles/platform-admin/conventions.md`); the shorthand `docs/manual/roles/platform-admin/**` is not a foundation convention and is not created.

## Delivered artifacts

| Area                  | Path                                                                                 | Notes                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters           | `docs/manual/src/roles/platform-admin/en/10-role-overview.md` … `17-index.md`        | 8 chapters, replaces the `01` skeleton                                                                                                                                    |
| ID chapters           | `docs/manual/src/roles/platform-admin/id/10-role-overview.md` … `17-index.md`        | Matching heading anchors                                                                                                                                                  |
| Role metadata         | `docs/manual/src/roles/platform-admin/role.json`                                     | Status `published` (allowed by W9.0b generic verify); cover summary/audience finalised                                                                                    |
| Screenshot manifest   | `docs/manual/src/roles/platform-admin/screenshots.json`                              | 34 shots: 24 plain (desktop+mobile, EN+ID) + 10 annotated (desktop, EN+ID)                                                                                                |
| Committed screenshots | `docs/manual/src/roles/platform-admin/assets/screenshots/<locale>/<viewport>/*.webp` | **136 tracked WebP files** (5.4 MB), desktop 1440×900 / mobile 390×844, EN + ID; aggregate md5 `51a4110ddb20eabc2040e15edfb51645`; figures consume these committed assets |
| EN PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`                       | 96 pages, 11,946,885 bytes, 109 bookmarks                                                                                                                                 |
| ID PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`                       | 100 pages, 11,803,984 bytes, 109 bookmarks                                                                                                                                |
| Evidence              | `docs/manual/evidence/platform-admin.md`                                             | this file                                                                                                                                                                 |

Figure directives in chapters 12 and 15 reference the committed assets
(`src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"`), not
the ignored `.manus` cache. The cache directories
`.manus/manual/screenshots/platform-admin` and
`.manus/manual/build/platform-admin` were removed before building; two
consecutive `node scripts/manual/build.mjs --role platform-admin` runs produced
byte-identical PDFs matching the committed `dist` PDFs.

### Screenshot determinism (W9.0b harness)

The full 34-shot manifest was recaptured with the W9.0b frozen-clock capture
harness (browser clock `2026-01-01T00:00:00.000Z`, timezone UTC, CSS/transitions
disabled, requestAnimationFrame-accelerated chart settle, stable-frame wait).
The app server was started with
`NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" TZ=UTC`
so server-rendered `As of` values stay fixed.

- Normal capture on the frozen-clock server: **116 image reports / 136 WebP
  files, 0 failed**, 397 s; DB baseline `tables=87 rowsum=1010 digest=67d12f0df77524e2`
  identical before and after; one session row deleted in `finally`.
- Capture self-test (`node scripts/manual/capture.mjs --self-test --role platform-admin`):
  **PASS — 136 files compared, 136 identical SHA-256 hashes, 0 failed**, 755 s;
  DB baseline identical before/after each run and across both runs
  (`tables=87 rowsum=1010 digest=67d12f0df77524e2`).
- A fresh capture run therefore reproduces the committed 136-file asset set
  byte-for-byte, including the previously unstable `reports-detail`,
  `dashboard`, `admin-users`, `admin-roles`, `admin-access` and
  `organization-positions` shots.

## Table rendering check

Both PDFs render all **60 numbered tables** (4 shared + 56 role tables),
including **Table 60 — Screenshot manifest (2 of 2)** /
**Tabel 60 — Manifes tangkapan layar (2 dari 2)**. The malformed `| ::: |`
closers in `en/id 17-index.md` were replaced with proper `:::` markers on their
own lines (with a blank line so Prettier preserves them). The last page ends
with the real manifest rows and no leaked directive row. A text scan of both
PDFs finds no leaked table marker; the only literal `:::` text is the shared
screenshot-conventions chapter's Markdown code example (page 14).

| Check                                             | EN      | ID      |
| ------------------------------------------------- | ------- | ------- |
| Max / count of `Table N —` / `Tabel N —` captions | 60 / 60 | 60 / 60 |
| Table 60 present                                  | yes     | yes     |
| Leaked `\| ::: \|` row                            | none    | none    |

## Coverage matrix — zero unexplained gaps

Command: `node scripts/manual/coverage.mjs --role platform-admin` (JSON also audited).

| Metric                                               | Value                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| Permission tokens granted                            | 100 of 100                                                                   |
| Navigation groups / visible items                    | 9 / 34                                                                       |
| Reachable pages (CLI)                                | 51 (17 via direct guard/in-page detail routes)                               |
| Additional documented session-only / redirect routes | `/me/attendance/corrections`, `/settings` (redirects to `/settings/profile`) |
| Reachable server actions                             | 86 of 102                                                                    |
| Missing role codes in registry                       | 0                                                                            |
| Demo account missing from seed                       | false                                                                        |
| Nav items without a page route                       | 0                                                                            |
| Unknown permission tokens (nav / page / action)      | 0 / 0 / 0                                                                    |
| App pages without a permission token                 | 8 (all intentionally session/self-service guarded)                           |
| Server actions without a literal token check         | 16 (domain-command permission or ownership checks)                           |
| Reachable pages not in navigation                    | 17 (detail and creation routes opened from a screen)                         |

The 8 unguarded pages are `/approvals`, `/me/attendance/corrections`,
`/notifications` and the five `/settings*` routes. Each relies on the live
session, actor-scoped queries and domain checks; they are explained in chapter
11 (`tbl-pa-gaps-pages`). The 16 actions without a literal permission token in
the action wrapper are self-service, ownership or domain-command checks
(`createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`,
`moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`,
`updateSelfProfileAction`, `completeOnboardingTaskAction`,
`waiveOnboardingTaskAction`, `generateOnboardingTasksAction`,
`assignPeerReviewersAction`, `computeGapsAction`,
`createExportDownloadTokenAction`, `updateProfileAction`,
`markNotificationReadAction`, `markAllNotificationsReadAction`); each is
explained in chapter 11 (`tbl-pa-gaps-actions`). Chapter 11 also lists the full
navigation map, permission matrix, 51 reachable pages, 86 reachable server
actions, API surface, coverage summary and 403 boundary table.
**Result: zero unexplained gaps.** Requested capability areas covered:
platform/group admin, tenancy, identity users/roles/access scopes, audit,
configuration, workflow configuration, numbering/masters/org, reports/exports/
saved views, notifications, settings/profile/security/2FA, dashboard and
403/out-of-scope boundaries.

## Manual build and verification

| Step                      | Command                                                  | Result                                                                    |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| Coverage                  | `node scripts/manual/coverage.mjs --role platform-admin` | 100 tokens, 34 nav items, 51 pages, 86/102 actions, gaps explained        |
| Manual build (cache-free) | `node scripts/manual/build.mjs --role platform-admin`    | exit 0; EN 96 pages / ID 100 pages; 109 bookmarks each; ~34 s             |
| Rebuild determinism       | second build to `/tmp` + SHA-256 compare                 | EN/ID byte-identical to committed `dist` PDFs                             |
| Role verify (generic)     | `node scripts/manual/verify.mjs --role platform-admin`   | exit 0; **1738 checks passed, 0 failed** (includes deterministic rebuild) |
| All-role verify           | `node scripts/manual/verify.mjs`                         | exit 0; **2449 checks passed, 0 failed**                                  |
| Platform PDF internals    | dedicated check using `scripts/manual/lib/pdf.mjs`       | exit 0; **58 checks passed, 0 failed**                                    |

### PDF internals check (platform-admin)

| Check                                                                      | EN                                                                 | ID                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pages / bytes                                                              | 96 / 11,946,885                                                    | 100 / 11,803,984                                                   |
| Header / A4 boxes (all pages within 1.5 pt of 595.28 × 841.89)             | pass                                                               | pass                                                               |
| Outline entries, all pages in range                                        | 109                                                                | 109                                                                |
| TOC page numbers match every bookmark                                      | pass                                                               | pass                                                               |
| Metadata Title / Author / Subject / Keywords                               | `Platform Admin Role Manual (EN)`, `STC HRIS`, populated           | `Panduan Peran Admin Platform (ID)`, `STC HRIS`, populated         |
| CreationDate / ModDate fixed                                               | `D:20260101000000+00'00'`                                          | `D:20260101000000+00'00'`                                          |
| Running header `Platform Admin · EN · W9.0` / `Admin Platform · ID · W9.0` | pass                                                               | pass                                                               |
| Footer `Page 1 of 96` / `Halaman 1 dari 100`                               | pass                                                               | pass                                                               |
| Tagged PDF, `/Lang`                                                        | tagged, `en`                                                       | tagged, `id`                                                       |
| Fonts embedded (Inter, Instrument Serif, all embedded)                     | 14 fonts, pass                                                     | 14 fonts, pass                                                     |
| Images and tagged alt text                                                 | 25 images / 25 alt                                                 | 25 images / 25 alt                                                 |
| Internal link annotations only                                             | 132 internal, 0 external                                           | 132 internal, 0 external                                           |
| PII hygiene (only seeded demo emails, no secrets/DB URLs/tokens)           | pass                                                               | pass                                                               |
| Byte-identical deterministic rebuild (SHA-256)                             | `c85c7eb4cc342a9420b441f7a09e09ec2c15ef0c20ed4470da39abe1c3b620c5` | `22cdd7d1cf24abf5ab0710acbecaa25c7fe7960ef6b30bf713289255213295f0` |

## Screenshot capture

Command: `node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000`
(frozen-clock server as described above; theme `light`, color theme `default`,
locale `en`/`id`, timezone UTC, desktop 1440×900 and mobile 390×844; GET-only
navigations).

| Result                          | Value                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Manifest shots                  | 34 (24 plain × 4 variants, 10 annotated × 2 viewports × annotated variant)                                  |
| Images written (normal capture) | 116 image reports, 136 WebP files, 0 failed                                                                 |
| Capture duration                | 397 s                                                                                                       |
| DB baseline before / after      | `tables=87 rowsum=1010 digest=67d12f0df77524e2` (identical)                                                 |
| Cleanup                         | 1 auth session row created by capture deleted in `finally`                                                  |
| Self-test                       | **PASS** — 136 files identical SHA-256, 0 failed, 755 s; DB baseline identical across both runs             |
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
committed assets are byte-identical (verified above).

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run from repository root after `make env` created the git-ignored
`.env` and `npm run db:generate` generated the Prisma client once):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Measured run: exit 0, `GATE_SECONDS=145` (< 300 s target).**
- Breakdown: db-start/migrate/seed ≈ 11 s, lint ≈ 22 s (ESLint, i18n 3008 keys,
  Prettier, `tsc --noEmit`), Vitest **126 files / 1116 tests passed in
  68.38 s**, `next build` compiled in 35.3 s + TypeScript 8.8 s.

### Second `make test` and identical 87-table counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1010    | `dc7536e21a6d9716` |
| After second `make test`  | 87     | 1010    | `dc7536e21a6d9716` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, 58 s.
- PostgreSQL public table count: **87** before and after; snapshot via
  `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically.

### `make test-e2e`

- Result: **exit 0**, 10 passed (29.2 s), 30 s wall clock.
- Uses `next_boilerplate_test` on port 3100 (`playwright.config.ts`), includes
  "platform admin signs in and sees the dashboard". No server left running.

## Deviations and notes

1. **Status is `published`.** W9.0b's generic `verify.mjs` accepts `skeleton`
   and `published`; the role is published and both committed PDFs pass the
   generic checks.
2. **Observed clean seed baseline is `tables=87 rowsum=1010`**; the digest
   changes between re-seeds because seed regenerates password hashes/timestamps.
3. **Frozen-clock server and auth rate limiting.** With the frozen-clock
   preload, Better Auth's in-memory sign-in rate limit also sees frozen time;
   keep logins to the documented self-test (2) or restart the server between
   capture sessions.
4. **Rebase.** Branch was rebased onto W9.0b `4b7c861b` keeping all slice
   commits; shared tooling changes were not modified.
5. No product code, Prisma schema/migrations, shared manual scripts/styles,
   shared chapters or other role directories were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role platform-admin
make env                         # if .env is absent
npm run db:generate              # if src/generated/prisma is absent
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
| `docs/manual/src/roles/platform-admin/en/11-pages-and-actions.md`     | 47,869           |
| `docs/manual/src/roles/platform-admin/en/12-workflows.md`             | 20,553           |
| `docs/manual/src/roles/platform-admin/en/13-troubleshooting.md`       | 23,748           |
| `docs/manual/src/roles/platform-admin/en/14-glossary.md`              | 3,770            |
| `docs/manual/src/roles/platform-admin/en/15-screen-reference.md`      | 40,802           |
| `docs/manual/src/roles/platform-admin/en/16-platform-capabilities.md` | 18,947           |
| `docs/manual/src/roles/platform-admin/en/17-index.md`                 | 22,291           |
| `docs/manual/src/roles/platform-admin/id/10-role-overview.md`         | 10,918           |
| `docs/manual/src/roles/platform-admin/id/11-pages-and-actions.md`     | 48,925           |
| `docs/manual/src/roles/platform-admin/id/12-workflows.md`             | 21,462           |
| `docs/manual/src/roles/platform-admin/id/13-troubleshooting.md`       | 25,084           |
| `docs/manual/src/roles/platform-admin/id/14-glossary.md`              | 3,826            |
| `docs/manual/src/roles/platform-admin/id/15-screen-reference.md`      | 42,250           |
| `docs/manual/src/roles/platform-admin/id/16-platform-capabilities.md` | 19,546           |
| `docs/manual/src/roles/platform-admin/id/17-index.md`                 | 22,243           |
| `docs/manual/src/roles/platform-admin/screenshots.json`               | 8,818            |
| `docs/manual/src/roles/platform-admin/role.json`                      | 1,244            |
| `docs/manual/src/roles/platform-admin/assets/screenshots/**`          | 136 WebP, 5.4 MB |
| `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`        | 11,946,885       |
| `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`        | 11,803,984       |
| `docs/manual/evidence/platform-admin.md`                              | this file        |
