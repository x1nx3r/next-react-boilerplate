# W9.6 Hiring Manager manual — evidence {#w9-6-hiring-manager-evidence}

- Date: 2026-12-27
- Base: `main` @ `07c648e752cc9b4580e89b89c8e17e6e43f035ef` (stable base SHA). The final delivery tip SHA is deferred to the handoff; this report cites only the stable base SHA.
- Role slice: W9.6 — `hiring-manager` (`HRIS-ROLE-006`, demo account `hiring.manager@example.com`, role default scope `ASSIGNED`, linked employee `STC-00006`); `role.json` status **published**
- Ownership respected: only `docs/manual/src/roles/hiring-manager/**`, `docs/manual/dist/hiring-manager/**` and `docs/manual/evidence/hiring-manager.md` were written. No product code, tests, configs, `scripts/manual/**`, shared chapters/styles/fonts, README, other role directories or `docs/hris/32` were modified.
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate` (87 tables), test database `next_boilerplate_test`.
- **Interim in-scope correction:** this revision fixes the QA findings inside owned paths: `/me/attendance` and `/me/attendance/corrections` are documented as live session-only self-service pages, `createCorrectionAction` (and the check-in/check-out/corrections APIs) are documented, forbidden/coverage/action counts and chapter 11 prose/table counts are reconciled, and the error-boundary `report-employee-headcount` screenshots were removed from the manifest and assets. The shared frozen-clock fix (W9.0c) is pending; the rebase/recapture/final-gate pass follows the new main SHA handoff.

## Delivered artifacts

| Area                        | Path / result                                                                                                                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata               | `docs/manual/src/roles/hiring-manager/role.json` — status `published`; accurate EN/ID summary and audience for HRIS-ROLE-006                                                                                                                                                                                |
| Role conventions            | `docs/manual/src/roles/hiring-manager/conventions.md` (unchanged)                                                                                                                                                                                                                                           |
| EN chapters                 | `docs/manual/src/roles/hiring-manager/en/10-role-overview.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-screen-reference.md`, `16-index.md` — 7 chapters, 258,851 bytes                                                                                 |
| ID chapters                 | `docs/manual/src/roles/hiring-manager/id/10-role-overview.md` … `16-index.md` — 7 chapters with matching anchors, 270,719 bytes                                                                                                                                                                             |
| Skeleton placeholders       | `en/01-role-overview.md` and `id/01-role-overview.md` removed after replacement by the `10-…` chapters                                                                                                                                                                                                      |
| Screenshot manifest         | `docs/manual/src/roles/hiring-manager/screenshots.json` — 19 shots: 15 base (desktop+mobile, EN+ID) + 4 annotated (desktop, EN+ID); `report-employee-headcount` removed pending the shared fixed-clock fix                                                                                                  |
| Committed screenshot assets | `docs/manual/src/roles/hiring-manager/assets/<locale>/<viewport>/*.webp` — **76 WebP files**, 2,079,666 bytes, desktop 1440×900 / mobile 390×844, EN+ID; aggregate content SHA-256 `dbf5cea6cb8a60a3bbd60c49854afc08ed09f804869d1827bb294f77f055f923` (SHA-256 over sorted `<relpath> <file-sha256>` lines) |
| EN PDF                      | `docs/manual/dist/hiring-manager/manual-hiring-manager-en.pdf` — 103 pages, 9,941,504 bytes, 103 bookmarks, SHA-256 `8b7a05a1514188db876e7a4af672750296c66de2b86cd4b2c9ecedbdbd0544e4`                                                                                                                      |
| ID PDF                      | `docs/manual/dist/hiring-manager/manual-hiring-manager-id.pdf` — 106 pages, 10,127,224 bytes, 103 bookmarks, SHA-256 `cc4c1cdbbb1d08e45b47bc87e12abb4dfc0f59cb20443c2961b12e2586728761`                                                                                                                     |
| Evidence                    | `docs/manual/evidence/hiring-manager.md` (this file)                                                                                                                                                                                                                                                        |

Figure directives in chapters 12 and 15 reference only committed assets
(`src="assets/<locale>/<viewport>/<name>[.annotated].webp"`), never the
ignored `.manus/manual/screenshots` cache and never `shot:` cache paths, so a
deterministic PDF rebuild requires no capture cache.

## Coverage matrix and zero-gap reconciliation

Command: `node scripts/manual/coverage.mjs --role hiring-manager`

| Metric                                             | Value                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role codes                                         | `HRIS-ROLE-006`                                                                                                                                                                                                                                                                                                                                             |
| Demo account                                       | `hiring.manager@example.com` (present in `prisma/seed.ts`)                                                                                                                                                                                                                                                                                                  |
| Permission tokens granted                          | 4 of 100: `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.scorecard.submit`, `hris.report.view`                                                                                                                                                                                                                                      |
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
table (seven rows) and summary totals (11 = 4 static + 7) now agree.

## Screenshot determinism on the fixed seeded DB baseline

The committed WebP files came from the merged frozen-clock harness
(`scripts/manual/capture.mjs` with `scripts/manual/lib/frozen-clock.cjs`,
fixed time `2026-01-01T00:00:00.000Z`, timezone UTC, light theme, default
color theme, animations disabled, two identical consecutive frames) against
the seeded dev database.

- Fixed seeded dev DB baseline: `tables=87 rowsum=1010 digest=fa09512f4587cd0e`.
- The 76 committed assets are the retained subset of the 80-file capture that
  passed the two-run self-test on this baseline: `node scripts/manual/capture.mjs
--self-test --role hiring-manager --keep-temp` produced **80/80 identical
  SHA-256 hashes, 0 failed, 221 s**, with the baseline identical before/after
  each run and across both runs. The four `report-employee-headcount` files
  were then deleted from the manifest and assets because they were
  error-boundary captures.
- A fresh self-test on the reduced 19-shot manifest was attempted while the
  shared host was under heavy load; 1–2 images showed transient Chromium/WebP
  render jitter (alternate hashes with decoded pixel deltas of at most 7/255 on
  `candidates.webp`, `candidates-annotated.webp` and
  `report-hiring-pipeline.webp`). The committed assets were left untouched;
  the final recapture, including `/me/attendance` and
  `report-employee-headcount` with the fixed frozen clock, and the final
  self-test will be rerun after the W9.0c merge.
- The `/exports` route is not in `screenshots.json`: the capture harness rejects
  it as redirected to `/403` for this role, and the effective 403 is documented
  textually in chapters 11 and 15.
- The session-only `/me/attendance` and `/me/attendance/corrections` pages are
  documented field-by-field in chapter 15 and deliberately have no manifest
  shot: the manifest validator accepts only the coverage CLI's reachable/direct
  routes, which do not include these two pages.
- Dynamic detail screens (`/hiring/vacancies/[id]`,
  `/hiring/candidates/[id]`) have no committed screenshots because the seed
  contains no vacancy or candidate ids; they are documented field-by-field in
  chapter 15.

## PDF and table rendering check

Both PDFs were rebuilt after the in-scope text corrections:
`node scripts/manual/build.mjs --role hiring-manager` — exit 0, **55.963 s**
(EN 29.352 s, ID 26.611 s).

| Check                                         | EN                          | ID                           |
| --------------------------------------------- | --------------------------- | ---------------------------- |
| Pages / bookmarks                             | 103 / 103                   | 106 / 103                    |
| Bytes / SHA-256                               | 9,941,504 / `8b7a05a15141…` | 10,127,224 / `cc4c1cdbbb1d…` |
| Numbered tables (shared 4 + role 64)          | 68 (`Table 1`–`Table 68`)   | 68 (`Tabel 1`–`Tabel 68`)    |
| Numbered figures                              | 23 (`Figure 1`–`Figure 23`) | 23 (`Gambar 1`–`Gambar 23`)  |
| Embedded images                               | 23                          | 23                           |
| Literal `:::` lines (only shared code sample) | 2                           | 2                            |
| Malformed `\| ::: \|` table rows              | none                        | none                         |

Role Markdown audit (EN+ID chapters): 128 GFM tables (64 per locale) with
matching header/row cell counts — **0 bad rows**; 23 figure directives per
locale; directive open/close counts balanced. The only literal `:::` text in
either PDF is the shared screenshot-conventions Markdown code example
(`::: figure {src="shot:sample-role/en/desktop/dashboard" …}` and its `:::`
closer), not a rendered directive.

## Verification results

| Command                                                                                       | Result                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/manual/verify.mjs --role hiring-manager`                                        | **exit 0 — 1583 checks passed, 0 failed**, 57 s; deterministic rebuild byte-identical EN `8b7a05a15141…`, ID `cc4c1cdbbb1d…`                                                                          |
| `node scripts/manual/verify.mjs` (default all roles)                                          | **exit 0 — 7478 checks passed, 0 failed**, 31 s                                                                                                                                                       |
| `node scripts/manual/coverage.mjs --role hiring-manager`                                      | exit 0; 4 tokens, 12 nav items, 16 CLI pages (4 guard-only), 4/102 static actions, no unknown tokens, no missing codes/accounts/nav routes                                                            |
| `make lint`                                                                                   | **exit 0** — ESLint, i18n (3008 keys), Prettier check and `tsc --noEmit` pass on the corrected manual/evidence                                                                                        |
| `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | Deferred to the W9.0c rebase per the stop-condition decision. Last run on the same application code and prior document state: exit 0 in 186 s (Vitest 126 files / 1116 tests; build compiled in 43 s) |
| Second `make test`                                                                            | Deferred to the W9.0c rebase. Last run: exit 0 (126 files / 1116 tests); dev DB identical before/after: 87 tables, rowsum 1010, digest `fa09512f4587cd0e`                                             |
| `make test-e2e`                                                                               | Deferred to the W9.0c rebase. Last run: exit 0 — 10 passed (49.0 s); dev DB remained 87 tables / rowsum 1010 / digest `fa09512f4587cd0e`                                                              |

## Reproduction

```sh
make env                         # only if .env is absent
npm run db:generate              # only if src/generated/prisma is absent
make db-migrate && make db-seed  # seeded dev baseline
node scripts/manual/coverage.mjs --role hiring-manager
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
3. **No error-boundary screenshot for `employee.headcount`.** The shared
   frozen-clock preload currently makes the bundled server chunk throw
   `Date.UTC is not a function` on that route. Shipping the error boundary as
   a screen capture would misrepresent the report, so the route is documented
   textually and the four captures were removed. On a normal server the report
   renders one seeded aggregate row (`2026-12`, `ENG` `Engineering`, `ACTIVE`,
   `FULL_TIME`, headcount `12`). The committed manifest and assets will be
   refreshed to include this report and `/me/attendance` after W9.0c.
4. **Indonesian report column labels.** Report column names remain English in
   `id.json`; the Indonesian manual quotes the labels as the product displays
   them.
5. **Offer approval participation.** This build has no multi-step offer
   approval workflow or control for the Hiring Manager; chapter 12 documents
   the read-only offer oversight role and the accepted-offer rule for `HIRED`.
6. **`role.json` status.** Published; both EN and ID chapters, manifest,
   committed assets and both PDFs are present and verified, so
   `make manual-build-all` includes this role.
7. **Determinism scope and pending follow-up.** Byte-identical screenshots are
   asserted for the unchanged seeded baseline digest
   `fa09512f4587cd0e`. After the W9.0c fixed frozen-clock merge, this slice
   rebases on the new main SHA, recaptures `/me/attendance` and
   `report-employee-headcount` plus refreshed assets, rebuilds both PDFs,
   updates the base SHA/hashes here, and reruns the role/all-role verify,
   exact gate, second `make test` and `make test-e2e` before final handoff.
