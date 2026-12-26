# W9.1 Platform Admin manual — evidence

- Date: 2026-12-26
- Branch: `w9-1-manual-platform-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382`
- Verified delivery commit: `60efabc8d68643b78440af95805b94687e7d1c47` (`git cat-file -t 60efabc8d68643b78440af95805b94687e7d1c47` = `commit`; current history commit containing all manual source, tracked screenshots, PDFs and this evidence). The final delivery tip (this evidence-only SHA record) is reported in the handoff.
- Role slice: W9.1 — `platform-admin` (`HRIS-ROLE-001`, `platform@example.com`, scope `GROUP`)
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.
- Ownership respected: only `docs/manual/src/roles/platform-admin/**`, `docs/manual/dist/platform-admin/**` and this evidence file were changed. No shared script, style, shared chapter or other role was edited.
- Ownership path clarification: the canonical role slice path is `docs/manual/src/roles/platform-admin/**` (per the W9.0 foundation `docs/manual/README.md` and `docs/manual/src/roles/platform-admin/conventions.md`); the shorthand `docs/manual/roles/platform-admin/**` is not a foundation convention and is not created.

## Delivered artifacts

| Area                  | Path                                                                                 | Notes                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| EN chapters           | `docs/manual/src/roles/platform-admin/en/10-role-overview.md` … `17-index.md`        | 8 chapters, replaces the `01` skeleton                                                                                                                                   |
| ID chapters           | `docs/manual/src/roles/platform-admin/id/10-role-overview.md` … `17-index.md`        | Matching heading anchors                                                                                                                                                 |
| Role metadata         | `docs/manual/src/roles/platform-admin/role.json`                                     | Status kept `skeleton` (see deviations); cover summary/audience finalised                                                                                                |
| Screenshot manifest   | `docs/manual/src/roles/platform-admin/screenshots.json`                              | 24 deterministic shots: 18 plain (desktop+mobile, EN+ID) + 6 annotated (desktop, EN+ID)                                                                                  |
| Committed screenshots | `docs/manual/src/roles/platform-admin/assets/screenshots/<locale>/<viewport>/*.webp` | **96 tracked WebP files** (3.1 MB), desktop 1440×900 / mobile 390×844, EN + ID; aggregate md5 `24c217363c83ae83e61aeed363a58410`; figures consume these committed assets |
| EN PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`                       | 90 pages, 9,298,165 bytes, 108 bookmarks                                                                                                                                 |
| ID PDF                | `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`                       | 93 pages, 9,126,828 bytes, 108 bookmarks                                                                                                                                 |
| Evidence              | `docs/manual/evidence/platform-admin.md`                                             | this file                                                                                                                                                                |

Figure directives in chapters 12 and 15 reference the committed assets
(`src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"`), not
the ignored `.manus` cache. The screenshot harness writes its capture cache
under `.manus/manual/screenshots/platform-admin/`; the verified 96-file set was
copied into the tracked assets directory and the cache directories
`.manus/manual/screenshots/platform-admin` and
`.manus/manual/build/platform-admin` were removed before building. Two
consecutive `node scripts/manual/build.mjs --role platform-admin` runs from
that cache-free state produced byte-identical PDFs matching the committed
dist PDFs.

### Screenshot determinism

The capture is deterministic for the 24 committed shots:

- A fresh full capture on the unchanged DB baseline produced **84 image
  reports / 96 WebP files, 0 failed**, and every one of the 96 files matched
  the committed asset byte-for-byte (0 differing files).
- An earlier independent full capture of the same 24 shots also matched the
  committed set byte-for-byte. Combined with the committed capture set this is
  three independent captures on unchanged DB state with identical hashes.
- DB baseline during capture: `tables=87 rowsum=1010 digest=c205425d1c3a1c3b`
  before and after; one harness session row deleted in `finally`.

Screens whose pixels are not reproducible under the current W9.0 harness were
removed from the deterministic manifest and remain documented in the text:

- `/reports/employee.directory` (report detail): renders a live server-clock
  `As of` timestamp, so every capture differs (the QA finding).
- `/dashboard`: Recharts JS chart animation is still in progress on screenshot.
- `/admin/users`, `/admin/roles`, `/admin/access`, `/organization?tab=positions`
  and their annotated variants: Chromium sub-pixel anti-aliasing varies
  between captures (tiny 1–21/255 channel deltas on text edges).

These screens are still covered field-by-field in chapter 15 and in the page/
action matrices in chapter 11; when the upstream W9.0b frozen-clock/self-test
harness merges, the excluded shots can be re-enabled.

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

| Step                      | Command                                                  | Result                                                             |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| Coverage                  | `node scripts/manual/coverage.mjs --role platform-admin` | 100 tokens, 34 nav items, 51 pages, 86/102 actions, gaps explained |
| Manual build (cache-free) | `node scripts/manual/build.mjs --role platform-admin`    | exit 0; EN 90 pages / ID 93 pages; 108 bookmarks each; ~22 s       |
| Rebuild determinism       | second build to `/tmp/pa-final` + SHA-256 compare        | EN/ID byte-identical to committed `dist` PDFs                      |
| Foundation verify         | `node scripts/manual/verify.mjs`                         | exit 0; **497 checks passed, 0 failed**                            |
| Platform PDF internals    | dedicated check using `scripts/manual/lib/pdf.mjs`       | exit 0; **58 checks passed, 0 failed**                             |

### PDF internals check (platform-admin)

| Check                                                                                                                                       | EN                                                                 | ID                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pages / bytes                                                                                                                               | 90 / 9,298,165                                                     | 93 / 9,126,828                                                     |
| Header / A4 boxes (all pages within 1.5 pt of 595.28 × 841.89)                                                                              | pass                                                               | pass                                                               |
| Outline entries, all pages in range                                                                                                         | 108                                                                | 108                                                                |
| TOC page numbers match every bookmark                                                                                                       | pass                                                               | pass                                                               |
| Metadata Title / Author / Subject / Keywords                                                                                                | `Platform Admin Role Manual (EN)`, `STC HRIS`, populated           | `Panduan Peran Admin Platform (ID)`, `STC HRIS`, populated         |
| CreationDate / ModDate fixed                                                                                                                | `D:20260101000000+00'00'`                                          | `D:20260101000000+00'00'`                                          |
| Running header `Platform Admin · EN · W9.0` / `Admin Platform · ID · W9.0`                                                                  | pass                                                               | pass                                                               |
| Footer `Page 1 of 90` / `Halaman 1 dari 93`                                                                                                 | pass                                                               | pass                                                               |
| Key role strings (overview, pages, workflows, troubleshooting, glossary, screen reference, platform capabilities, index, Table 1, Figure 1) | pass                                                               | pass                                                               |
| Tagged PDF, `/Lang`                                                                                                                         | tagged, `en`                                                       | tagged, `id`                                                       |
| Fonts embedded (Inter, Instrument Serif, all embedded)                                                                                      | 13 fonts, pass                                                     | 13 fonts, pass                                                     |
| Images and tagged alt text                                                                                                                  | 18 images / 18 alt                                                 | 18 images / 18 alt                                                 |
| Internal link annotations only                                                                                                              | 132 internal, 0 external                                           | 132 internal, 0 external                                           |
| PII hygiene (only seeded demo emails, no secrets/DB URLs/tokens)                                                                            | pass                                                               | pass                                                               |
| Byte-identical deterministic rebuild (SHA-256)                                                                                              | `ec3015d6d749b36736693a696f35873414f19a6b8a5e5ae4bda618ae02bfddd1` | `45ab73a5047033b5424b5fc9647df3757c0318edba57d5bdd4f8c13492462328` |

`verify.mjs --role platform-admin` is not usable as-is because its PDF checklist
hardcodes the Sample Role strings and a `wireframe` alt-text check; the shared
script was not modified. `make manual-verify` (default sample role + source
layout for all 12 slice roles) passes, and the dedicated internals check above
validates the platform-admin PDFs with the same library.

## Screenshot capture

Command: `node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000`
(app served from the production build; theme `light`, color theme `default`, locale `en`/`id`,
desktop 1440×900 and mobile 390×844; GET-only navigations).

| Result                     | Value                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Manifest shots             | 24 (18 plain × 4 variants, 6 annotated × 2 viewports × annotated variant)                                             |
| Images written (final run) | 84 image reports, 96 WebP files, 0 failed                                                                             |
| Capture duration           | 179 s                                                                                                                 |
| DB baseline before         | `tables=87 rowsum=1010 digest=c205425d1c3a1c3b`                                                                       |
| DB baseline after          | `tables=87 rowsum=1010 digest=c205425d1c3a1c3b`                                                                       |
| Cleanup                    | 1 auth session row created by capture deleted in `finally`                                                            |
| DB baseline unchanged      | yes                                                                                                                   |
| Determinism                | fresh full capture matched all 96 committed assets byte-for-byte (0 diffs); repeated independent capture also matched |
| Committed assets           | 96 tracked WebP files under `docs/manual/src/roles/platform-admin/assets/screenshots/<locale>/<viewport>/`            |

| Shot                          | Route                       | Variants                | Annotated | Used as                     |
| ----------------------------- | --------------------------- | ----------------------- | --------- | --------------------------- |
| `admin-audit`                 | `/admin/audit`              | desktop, mobile; en, id | no        | captured, not embedded      |
| `organization-tree`           | `/organization`             | desktop, mobile; en, id | no        | captured, not embedded      |
| `organization-masters`        | `/organization?tab=masters` | desktop, mobile; en, id | no        | `fig-pa-screen-masters`     |
| `reports-catalog`             | `/reports`                  | desktop, mobile; en, id | no        | captured, not embedded      |
| `exports`                     | `/exports`                  | desktop, mobile; en, id | no        | captured, not embedded      |
| `notifications`               | `/notifications`            | desktop, mobile; en, id | no        | captured, not embedded      |
| `approvals`                   | `/approvals`                | desktop, mobile; en, id | no        | `fig-pa-approvals`          |
| `settings-profile`            | `/settings/profile`         | desktop, mobile; en, id | no        | `fig-pa-screen-profile`     |
| `settings-security`           | `/settings/security`        | desktop, mobile; en, id | no        | captured, not embedded      |
| `settings-password`           | `/settings/password`        | desktop, mobile; en, id | no        | `fig-pa-screen-password`    |
| `settings-appearance`         | `/settings/appearance`      | desktop, mobile; en, id | no        | `fig-pa-screen-appearance`  |
| `people-directory`            | `/people`                   | desktop, mobile; en, id | no        | `fig-pa-screen-people`      |
| `attendance-overview`         | `/attendance`               | desktop, mobile; en, id | no        | `fig-pa-screen-attendance`  |
| `payroll-periods`             | `/payroll`                  | desktop, mobile; en, id | no        | `fig-pa-screen-payroll`     |
| `hiring-vacancies`            | `/hiring/vacancies`         | desktop, mobile; en, id | no        | `fig-pa-screen-hiring`      |
| `performance-cycles`          | `/performance`              | desktop, mobile; en, id | no        | `fig-pa-screen-performance` |
| `me-profile`                  | `/me/profile`               | desktop, mobile; en, id | no        | `fig-pa-screen-me-profile`  |
| `me-payslips`                 | `/me/payslips`              | desktop, mobile; en, id | no        | `fig-pa-screen-me-payslips` |
| `admin-audit-annotated`       | `/admin/audit`              | desktop; en, id         | yes       | `fig-pa-audit`              |
| `organization-annotated`      | `/organization`             | desktop; en, id         | yes       | `fig-pa-org`                |
| `reports-catalog-annotated`   | `/reports`                  | desktop; en, id         | yes       | `fig-pa-report-catalog`     |
| `settings-security-annotated` | `/settings/security`        | desktop; en, id         | yes       | `fig-pa-security`           |
| `notifications-annotated`     | `/notifications`            | desktop; en, id         | yes       | `fig-pa-notifications`      |
| `exports-annotated`           | `/exports`                  | desktop; en, id         | yes       | `fig-pa-exports`            |

Only seeded demo data appears in the screenshots. Report "As of" timestamps and
animated chart frames are excluded from the deterministic manifest; layout,
theme, viewport, locale and data are fixed. No two figures share a screenshot
asset (18 distinct referenced images per locale). PDF rebuilds from committed
assets are byte-identical (verified above).

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run from repository root after `make env` created the git-ignored
`.env` and `npm run db:generate` generated the Prisma client once):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Final measured run: exit 0, `GATE_SECONDS=108` (< 300 s target).**
- Breakdown: db-start/migrate/seed ≈ 11 s, lint ≈ 22 s (ESLint, i18n 3008 keys,
  Prettier, `tsc --noEmit`), Vitest **126 files / 1116 tests passed in
  51.23 s**, `next build` compiled in 26.7 s + TypeScript 6.1 s.
- One earlier attempt hit a pre-existing parallel DB-isolation flake in
  `tests/unit/w8c-data-integrity-db.test.ts` (outbox lease probe saw 35 pending
  events); the immediate rerun passed 126/1116 and is the accepted measurement.

### Second `make test` and identical 87-table counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1010    | `c205425d1c3a1c3b` |
| After second `make test`  | 87     | 1010    | `c205425d1c3a1c3b` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, 110 s.
- PostgreSQL public table count: **87** before and after; snapshot via
  `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically (tables,
  rowsum and digest).

### `make test-e2e`

- Result: **exit 0**, 10 passed (45.6 s), 46 s wall clock.
- Uses `next_boilerplate_test` on port 3100 (`playwright.config.ts`), includes
  "platform admin signs in and sees the dashboard". No server left running.

### Separate DB-state check after capture

Capture ran on the clean seeded baseline
(`tables=87 rowsum=1010 digest=c205425d1c3a1c3b`) and left it identical. The
gate then re-ran seed inside `make db-seed` (idempotent seed regenerates
password hashes/timestamps, which changes the row digest) and the second test
left the snapshot identical to its before-state.

## Deviations and notes

1. **`role.json` status remains `skeleton`.** `scripts/manual/verify.mjs`
   hard-asserts `role.json.status === "skeleton"` for every slice role; setting
   `published` makes `make manual-verify` fail. Per the scoping decision, the
   status was kept `skeleton` so the executable verification passes, while the
   cover summary/audience were finalised and explicit
   `--role platform-admin` builds produce both PDFs. `make manual-build-all`
   therefore still builds only the sample role.
2. **`verify.mjs --role <slice>` hardcodes Sample Role expectations**
   (`Sample Role Manual`, `wireframe` alt text, sample header/footer strings).
   It was left untouched; platform-admin internals were verified with the same
   `lib/pdf.mjs` helpers (58 checks).
3. **Observed clean seed baseline is `tables=87 rowsum=1010`**, not the 1028
   quoted in the W9.0 evidence; the fresh `migrate + seed` database on this
   base SHA produced 1010 rows across 87 tables and the capture harness
   asserted that before/after digest.
4. **Deterministic screenshot scope.** To satisfy byte-reproducible captures
   with the current (pre-W9.0b) harness, the manifest excludes the live-clock
   report detail shot, the animated dashboard shot and four text pages where
   Chromium sub-pixel anti-aliasing varies between captures. All 24 remaining
   shots are verified hash-stable; excluded screens stay fully documented in
   text. Re-enable them after the W9.0b harness fix merges.
5. No product code, Prisma schema/migrations, shared manual scripts/styles,
   shared chapters or other role directories were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role platform-admin
make env                         # if .env is absent
npm run db:generate              # if src/generated/prisma is absent
make db-migrate && make db-seed
node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000
# mirror .manus/manual/screenshots/platform-admin/ into
# docs/manual/src/roles/platform-admin/assets/screenshots/ (already committed)
node scripts/manual/build.mjs --role platform-admin
node scripts/manual/verify.mjs
make manual-build ROLE=platform-admin
```

## File inventory

| Path                                                                  | Bytes           |
| --------------------------------------------------------------------- | --------------- |
| `docs/manual/src/roles/platform-admin/en/10-role-overview.md`         | 10,306          |
| `docs/manual/src/roles/platform-admin/en/11-pages-and-actions.md`     | 47,869          |
| `docs/manual/src/roles/platform-admin/en/12-workflows.md`             | 18,874          |
| `docs/manual/src/roles/platform-admin/en/13-troubleshooting.md`       | 23,748          |
| `docs/manual/src/roles/platform-admin/en/14-glossary.md`              | 3,770           |
| `docs/manual/src/roles/platform-admin/en/15-screen-reference.md`      | 40,574          |
| `docs/manual/src/roles/platform-admin/en/16-platform-capabilities.md` | 18,947          |
| `docs/manual/src/roles/platform-admin/en/17-index.md`                 | 21,310          |
| `docs/manual/src/roles/platform-admin/id/10-role-overview.md`         | 10,918          |
| `docs/manual/src/roles/platform-admin/id/11-pages-and-actions.md`     | 48,925          |
| `docs/manual/src/roles/platform-admin/id/12-workflows.md`             | 19,744          |
| `docs/manual/src/roles/platform-admin/id/13-troubleshooting.md`       | 25,084          |
| `docs/manual/src/roles/platform-admin/id/14-glossary.md`              | 3,826           |
| `docs/manual/src/roles/platform-admin/id/15-screen-reference.md`      | 42,036          |
| `docs/manual/src/roles/platform-admin/id/16-platform-capabilities.md` | 19,546          |
| `docs/manual/src/roles/platform-admin/id/17-index.md`                 | 21,252          |
| `docs/manual/src/roles/platform-admin/screenshots.json`               | 5,777           |
| `docs/manual/src/roles/platform-admin/role.json`                      | 1,243           |
| `docs/manual/src/roles/platform-admin/assets/screenshots/**`          | 96 WebP, 3.1 MB |
| `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`        | 9,298,165       |
| `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`        | 9,126,828       |
| `docs/manual/evidence/platform-admin.md`                              | this file       |
