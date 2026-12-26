# W9.1 Platform Admin manual — evidence

- Date: 2026-12-26
- Branch: `w9-1-manual-platform-admin`
- Base: `main` @ `bc9c90693f7f945c73784793f4c0fdd88f881382`
- Role slice: W9.1 — `platform-admin` (`HRIS-ROLE-001`, `platform@example.com`, scope `GROUP`)
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.
- Ownership respected: only `docs/manual/src/roles/platform-admin/**`, `docs/manual/dist/platform-admin/**` and this evidence file were changed. No shared script, style, shared chapter or other role was edited.

## Delivered artifacts

| Area                | Path                                                                          | Notes                                                                      |
| ------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| EN chapters         | `docs/manual/src/roles/platform-admin/en/10-role-overview.md` … `17-index.md` | 8 chapters, replaces the `01` skeleton                                     |
| ID chapters         | `docs/manual/src/roles/platform-admin/id/10-role-overview.md` … `17-index.md` | Matching heading anchors                                                   |
| Role metadata       | `docs/manual/src/roles/platform-admin/role.json`                              | Status kept `skeleton` (see deviations); cover summary/audience finalised  |
| Screenshot manifest | `docs/manual/src/roles/platform-admin/screenshots.json`                       | 34 shots: 24 plain (desktop+mobile, EN+ID) + 10 annotated (desktop, EN+ID) |
| EN PDF              | `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`                | 96 pages, 11,925,766 bytes, 108 bookmarks                                  |
| ID PDF              | `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`                | 99 pages, 11,773,674 bytes, 108 bookmarks                                  |
| Evidence            | `docs/manual/evidence/platform-admin.md`                                      | this file                                                                  |

Screenshots live in the git-ignored cache `.manus/manual/screenshots/platform-admin/`
(136 WebP files, 5.4 MB); 25 distinct figures are embedded per PDF.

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
**Result: zero unexplained gaps.** The requested capability areas are covered:
platform/group admin, tenancy, identity users/roles/access scopes, audit,
configuration, workflow configuration, numbering/masters/org, reports/exports/
saved views, notifications, settings/profile/security/2FA, dashboard and
403/out-of-scope boundaries.

## Manual build and verification

| Step                   | Command                                                  | Result                                                                                                                                  |
| ---------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage               | `node scripts/manual/coverage.mjs --role platform-admin` | 100 tokens, 34 nav items, 51 pages, 86/102 actions, gaps explained                                                                      |
| Manual build           | `node scripts/manual/build.mjs --role platform-admin`    | exit 0; EN 96 pages / ID 99 pages; 108 bookmarks each; 24–31 s (host-load dependent)                                                    |
| Foundation verify      | `node scripts/manual/verify.mjs`                         | exit 0; **497 checks passed, 0 failed** (source layout incl. all 12 skeletons, sample PDF internals, PII, deterministic sample rebuild) |
| Platform PDF internals | dedicated check using `scripts/manual/lib/pdf.mjs`       | exit 0; **58 checks passed, 0 failed**                                                                                                  |
| Determinism            | rebuild to temp dir + SHA-256 compare                    | EN and ID byte-identical to committed PDFs                                                                                              |

### PDF internals check (platform-admin)

| Check                                                                                                                                       | EN                                                                 | ID                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Header / A4 boxes (all pages within 1.5 pt of 595.28 × 841.89)                                                                              | pass (96 pages)                                                    | pass (99 pages)                                                    |
| Outline entries, all pages in range                                                                                                         | 108                                                                | 108                                                                |
| TOC page numbers match every bookmark                                                                                                       | pass                                                               | pass                                                               |
| Metadata Title / Author / Subject / Keywords                                                                                                | `Platform Admin Role Manual (EN)`, `STC HRIS`, populated           | `Panduan Peran Admin Platform (ID)`, `STC HRIS`, populated         |
| CreationDate / ModDate fixed                                                                                                                | `D:20260101000000+00'00'`                                          | `D:20260101000000+00'00'`                                          |
| Running header `Platform Admin · EN · W9.0` / `Admin Platform · ID · W9.0`                                                                  | pass                                                               | pass                                                               |
| Footer `Page 1 of 96` / `Halaman 1 dari 99`                                                                                                 | pass                                                               | pass                                                               |
| Key role strings (overview, pages, workflows, troubleshooting, glossary, screen reference, platform capabilities, index, Table 1, Figure 1) | pass                                                               | pass                                                               |
| Tagged PDF, `/Lang`                                                                                                                         | tagged, `en`                                                       | tagged, `id`                                                       |
| Fonts embedded (Inter, Instrument Serif, all embedded)                                                                                      | 13 fonts, pass                                                     | 13 fonts, pass                                                     |
| Images and tagged alt text                                                                                                                  | 25 images / 25 alt                                                 | 25 images / 25 alt                                                 |
| Internal link annotations only                                                                                                              | 132 internal, 0 external                                           | 132 internal, 0 external                                           |
| PII hygiene (only seeded demo emails, no secrets/DB URLs/tokens)                                                                            | pass                                                               | pass                                                               |
| Byte-identical deterministic rebuild (SHA-256)                                                                                              | `8dfb64d92103a35ab8be3bb2deb44f53bf98363c9189ae85d8e5d4dc9faadfc8` | `73025cc5b1ff7cb659ab4bb86f92fdcd1586690917dd942f53d1670f8cd57dbc` |

`verify.mjs --role platform-admin` is not usable as-is because its PDF checklist
hardcodes the Sample Role strings and a `wireframe` alt-text check; the shared
script was not modified. `make manual-verify` (default sample role + source
layout for all 12 slice roles) passes, and the dedicated internals check above
validates the platform-admin PDFs with the same library.

## Screenshot capture

Command: `node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000`
(app served from the production build; theme `light`, color theme `default`, locale `en`/`id`,
desktop 1440×900 and mobile 390×844; GET-only navigations).

| Result                | Value                                                                      |
| --------------------- | -------------------------------------------------------------------------- |
| Manifest shots        | 34 (24 plain × 4 variants, 10 annotated × 2 viewports × annotated variant) |
| Images written        | 116 image files (136 cache files incl. annotated variants), 0 failed       |
| Capture duration      | 444 s                                                                      |
| DB baseline before    | `tables=87 rowsum=1010 digest=49436892e262dfb3`                            |
| DB baseline after     | `tables=87 rowsum=1010 digest=49436892e262dfb3`                            |
| Cleanup               | 1 auth session row created by capture deleted in `finally`                 |
| DB baseline unchanged | yes                                                                        |

| Shot                          | Route                         | Variants                | Annotated | Used as                               |
| ----------------------------- | ----------------------------- | ----------------------- | --------- | ------------------------------------- |
| `dashboard`                   | `/dashboard`                  | desktop, mobile; en, id | no        | captured, not embedded                |
| `admin-users`                 | `/admin/users`                | desktop, mobile; en, id | no        | `fig-pa-mobile-users` (ch 12, mobile) |
| `admin-roles`                 | `/admin/roles`                | desktop, mobile; en, id | no        | captured, not embedded                |
| `admin-access`                | `/admin/access`               | desktop, mobile; en, id | no        | captured, not embedded                |
| `admin-audit`                 | `/admin/audit`                | desktop, mobile; en, id | no        | captured, not embedded                |
| `organization-tree`           | `/organization`               | desktop, mobile; en, id | no        | captured, not embedded                |
| `organization-positions`      | `/organization?tab=positions` | desktop, mobile; en, id | no        | `fig-pa-screen-positions` (ch 15)     |
| `organization-masters`        | `/organization?tab=masters`   | desktop, mobile; en, id | no        | `fig-pa-screen-masters` (ch 15)       |
| `reports-catalog`             | `/reports`                    | desktop, mobile; en, id | no        | captured, not embedded                |
| `reports-detail`              | `/reports/employee.directory` | desktop, mobile; en, id | no        | `fig-pa-report-detail` (ch 12)        |
| `exports`                     | `/exports`                    | desktop, mobile; en, id | no        | captured, not embedded                |
| `notifications`               | `/notifications`              | desktop, mobile; en, id | no        | captured, not embedded                |
| `approvals`                   | `/approvals`                  | desktop, mobile; en, id | no        | `fig-pa-approvals` (ch 12)            |
| `settings-profile`            | `/settings/profile`           | desktop, mobile; en, id | no        | `fig-pa-screen-profile` (ch 15)       |
| `settings-security`           | `/settings/security`          | desktop, mobile; en, id | no        | captured, not embedded                |
| `settings-password`           | `/settings/password`          | desktop, mobile; en, id | no        | `fig-pa-screen-password` (ch 15)      |
| `settings-appearance`         | `/settings/appearance`        | desktop, mobile; en, id | no        | `fig-pa-screen-appearance` (ch 15)    |
| `people-directory`            | `/people`                     | desktop, mobile; en, id | no        | `fig-pa-screen-people` (ch 15)        |
| `attendance-overview`         | `/attendance`                 | desktop, mobile; en, id | no        | `fig-pa-screen-attendance` (ch 15)    |
| `payroll-periods`             | `/payroll`                    | desktop, mobile; en, id | no        | `fig-pa-screen-payroll` (ch 15)       |
| `hiring-vacancies`            | `/hiring/vacancies`           | desktop, mobile; en, id | no        | `fig-pa-screen-hiring` (ch 15)        |
| `performance-cycles`          | `/performance`                | desktop, mobile; en, id | no        | `fig-pa-screen-performance` (ch 15)   |
| `me-profile`                  | `/me/profile`                 | desktop, mobile; en, id | no        | `fig-pa-screen-me-profile` (ch 15)    |
| `me-payslips`                 | `/me/payslips`                | desktop, mobile; en, id | no        | `fig-pa-screen-me-payslips` (ch 15)   |
| `dashboard-annotated`         | `/dashboard`                  | desktop; en, id         | yes       | `fig-pa-dashboard` (ch 12)            |
| `admin-users-annotated`       | `/admin/users`                | desktop; en, id         | yes       | `fig-pa-users` (ch 12)                |
| `admin-roles-annotated`       | `/admin/roles`                | desktop; en, id         | yes       | `fig-pa-roles` (ch 12)                |
| `admin-access-annotated`      | `/admin/access`               | desktop; en, id         | yes       | `fig-pa-access` (ch 12)               |
| `admin-audit-annotated`       | `/admin/audit`                | desktop; en, id         | yes       | `fig-pa-audit` (ch 12)                |
| `organization-annotated`      | `/organization`               | desktop; en, id         | yes       | `fig-pa-org` (ch 12)                  |
| `reports-catalog-annotated`   | `/reports`                    | desktop; en, id         | yes       | `fig-pa-report-catalog` (ch 12)       |
| `settings-security-annotated` | `/settings/security`          | desktop; en, id         | yes       | `fig-pa-security` (ch 12)             |
| `notifications-annotated`     | `/notifications`              | desktop; en, id         | yes       | `fig-pa-notifications` (ch 12)        |
| `exports-annotated`           | `/exports`                    | desktop; en, id         | yes       | `fig-pa-exports` (ch 12)              |

Only seeded demo data appears in the screenshots. Report "As of" timestamps
reflect the capture time; layout, theme, viewport, locale and data are fixed.
PDF rebuilds from a fixed capture cache are byte-identical (verified above).

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run from repository root after `make env` created the git-ignored
`.env` and `npm run db:generate` generated the Prisma client once):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- Result: **exit 0**, `GATE_SECONDS=335`.
- Breakdown on this host: db-start ≈ 0.5 s, db-migrate ≈ 3.4 s, db-seed ≈ 7.4 s,
  lint ≈ 22 s (ESLint, i18n 3008 keys, Prettier, `tsc --noEmit`), Vitest
  **126 files / 1116 tests passed in 176.18 s**, `next build` compiled in 98 s
  - TypeScript 17.3 s.
- The run exceeded the 300 s target on this host (335 s); the dominant cost is
  the pre-existing Vitest suite (142–176 s across runs) plus the cold Turbopack
  build (~115 s). No test or build files were modified to shorten it.

### Second `make test` and identical 87-table counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1010    | `3d644dbff5404341` |
| After second `make test`  | 87     | 1010    | `3d644dbff5404341` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, 79 s.
- PostgreSQL public table count: **87** before and after; snapshot via
  `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically.

### `make test-e2e`

- Result: **exit 0**, 10 passed (1.3 m), 80 s wall clock.
- Uses `next_boilerplate_test` on port 3100 (`playwright.config.ts`), includes
  "platform admin signs in and sees the dashboard". No server left running.

### Separate DB-state check after capture

Capture ran before the gate on the clean seeded baseline
(`tables=87 rowsum=1010 digest=49436892e262dfb3`) and left it identical. The
gate then re-ran seed inside `make db-seed` (idempotent seed regenerates
password hashes/timestamps, which changes the row digest) and the second test
left the snapshot identical to its before-state.

## Deviations and notes

1. **`role.json` status remains `skeleton`.** `scripts/manual/verify.mjs`
   hard-asserts `role.json.status === "skeleton"` for every slice role; setting
   `published` makes `make manual-verify` fail. Per the scoping decision, the
   status was kept `skeleton` so the executable verification passes, while the
   cover summary/audience were finalised and explicit `--role platform-admin`
   builds produce both PDFs. `make manual-build-all` therefore still builds
   only the sample role.
2. **`verify.mjs --role <slice>` hardcodes Sample Role expectations**
   (`Sample Role Manual`, `wireframe` alt text, sample header/footer strings).
   It was left untouched; platform-admin internals were verified with the same
   `lib/pdf.mjs` helpers (58 checks).
3. **Observed clean seed baseline is `tables=87 rowsum=1010`**, not the 1028
   quoted in the W9.0 evidence; the fresh `migrate + seed` database on this
   base SHA produced 1010 rows across 87 tables and the capture harness
   asserted that before/after digest.
4. **Gate duration 335 s > 300 s target** on this host; see breakdown above.
5. No product code, Prisma schema/migrations, shared manual scripts/styles,
   shared chapters or other role directories were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role platform-admin
make env                         # if .env is absent
npm run db:generate              # if src/generated/prisma is absent
make db-migrate && make db-seed
node scripts/manual/build.mjs --role platform-admin
node scripts/manual/verify.mjs
node scripts/manual/capture.mjs --role platform-admin --base-url http://localhost:3000
make manual-build ROLE=platform-admin
```

## File inventory

| Path                                                                  | Bytes      |
| --------------------------------------------------------------------- | ---------- |
| `docs/manual/src/roles/platform-admin/en/10-role-overview.md`         | 10,306     |
| `docs/manual/src/roles/platform-admin/en/11-pages-and-actions.md`     | 47,869     |
| `docs/manual/src/roles/platform-admin/en/12-workflows.md`             | 20,501     |
| `docs/manual/src/roles/platform-admin/en/13-troubleshooting.md`       | 23,748     |
| `docs/manual/src/roles/platform-admin/en/14-glossary.md`              | 3,770      |
| `docs/manual/src/roles/platform-admin/en/15-screen-reference.md`      | 40,754     |
| `docs/manual/src/roles/platform-admin/en/16-platform-capabilities.md` | 18,947     |
| `docs/manual/src/roles/platform-admin/en/17-index.md`                 | 22,291     |
| `docs/manual/src/roles/platform-admin/id/10-role-overview.md`         | 10,918     |
| `docs/manual/src/roles/platform-admin/id/11-pages-and-actions.md`     | 48,925     |
| `docs/manual/src/roles/platform-admin/id/12-workflows.md`             | 21,410     |
| `docs/manual/src/roles/platform-admin/id/13-troubleshooting.md`       | 25,084     |
| `docs/manual/src/roles/platform-admin/id/14-glossary.md`              | 3,826      |
| `docs/manual/src/roles/platform-admin/id/15-screen-reference.md`      | 42,202     |
| `docs/manual/src/roles/platform-admin/id/16-platform-capabilities.md` | 19,546     |
| `docs/manual/src/roles/platform-admin/id/17-index.md`                 | 22,243     |
| `docs/manual/src/roles/platform-admin/screenshots.json`               | 8,818      |
| `docs/manual/src/roles/platform-admin/role.json`                      | 1,243      |
| `docs/manual/dist/platform-admin/manual-platform-admin-en.pdf`        | 11,925,766 |
| `docs/manual/dist/platform-admin/manual-platform-admin-id.pdf`        | 11,773,674 |
| `docs/manual/evidence/platform-admin.md`                              | this file  |
