# W9.6 Hiring Manager manual — evidence {#w9-6-hiring-manager-evidence}

- Date: 2026-12-27
- Base: `main` @ `07c648e752cc9b4580e89b89c8e17e6e43f035ef` (stable base SHA). The final delivery tip SHA is deferred to the handoff; this report cites only the stable base SHA.
- Role slice: W9.6 — `hiring-manager` (`HRIS-ROLE-006`, demo account `hiring.manager@example.com`, role default scope `ASSIGNED`, linked employee `STC-00006`); `role.json` status **published**
- Ownership respected: only `docs/manual/src/roles/hiring-manager/**`, `docs/manual/dist/hiring-manager/**` and `docs/manual/evidence/hiring-manager.md` were written. No product code, tests, configs, `scripts/manual/**`, shared chapters/styles/fonts, README, other role directories or `docs/hris/32` were modified.
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate` (87 tables), test database `next_boilerplate_test`.

## Delivered artifacts

| Area                        | Path / result                                                                                                                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role metadata               | `docs/manual/src/roles/hiring-manager/role.json` — status `published`; accurate EN/ID summary and audience for HRIS-ROLE-006                                                                                                                                                                                |
| Role conventions            | `docs/manual/src/roles/hiring-manager/conventions.md` (unchanged)                                                                                                                                                                                                                                           |
| EN chapters                 | `docs/manual/src/roles/hiring-manager/en/10-role-overview.md`, `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`, `14-glossary.md`, `15-screen-reference.md`, `16-index.md` — 7 chapters, 220,111 bytes                                                                                 |
| ID chapters                 | `docs/manual/src/roles/hiring-manager/id/10-role-overview.md` … `16-index.md` — 7 chapters with matching anchors, 231,041 bytes                                                                                                                                                                             |
| Skeleton placeholders       | `en/01-role-overview.md` and `id/01-role-overview.md` removed after replacement by the `10-…` chapters                                                                                                                                                                                                      |
| Screenshot manifest         | `docs/manual/src/roles/hiring-manager/screenshots.json` — 20 shots: 16 base (desktop+mobile, EN+ID) + 4 annotated (desktop, EN+ID)                                                                                                                                                                          |
| Committed screenshot assets | `docs/manual/src/roles/hiring-manager/assets/<locale>/<viewport>/*.webp` — **80 WebP files**, 2,131,638 bytes, desktop 1440×900 / mobile 390×844, EN+ID; aggregate content SHA-256 `72037bb712b3da6ae4b9d66793cb6404725a028c847fc8faeec9224c0fab5b43` (SHA-256 over sorted `<relpath> <file-sha256>` lines) |
| EN PDF                      | `docs/manual/dist/hiring-manager/manual-hiring-manager-en.pdf` — 94 pages, 9,378,933 bytes, 100 bookmarks, SHA-256 `ea57681fce85e5952e76b7761d3de2e4751669b6f961062c88863d1e97c77c7a`                                                                                                                       |
| ID PDF                      | `docs/manual/dist/hiring-manager/manual-hiring-manager-id.pdf` — 98 pages, 9,443,724 bytes, 100 bookmarks, SHA-256 `73654e5059648e78f6ac969eaa8a31ccd178a0dcd86392f04c96f7f15b70bbec`                                                                                                                       |
| Evidence                    | `docs/manual/evidence/hiring-manager.md` (this file)                                                                                                                                                                                                                                                        |

Figure directives in chapters 12 and 15 reference only committed assets
(`src="assets/<locale>/<viewport>/<name>[.annotated].webp"`), never the
ignored `.manus/manual/screenshots` cache and never `shot:` cache paths, so a
deterministic PDF rebuild requires no capture cache.

## Coverage matrix and zero-gap reconciliation

Command: `node scripts/manual/coverage.mjs --role hiring-manager`

| Metric                                             | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role codes                                         | `HRIS-ROLE-006`                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Demo account                                       | `hiring.manager@example.com` (present in `prisma/seed.ts`)                                                                                                                                                                                                                                                                                                                                                                                                               |
| Permission tokens granted                          | 4 of 100: `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.scorecard.submit`, `hris.report.view`                                                                                                                                                                                                                                                                                                                                                   |
| Visible sidebar groups / navigation items          | 4 groups (Home, Work, Hiring, Reports) / 12 items (8 sidebar + 4 settings)                                                                                                                                                                                                                                                                                                                                                                                               |
| Reachable pages (CLI)                              | 16: 12 navigation items + 4 guard-only/dynamic (`/exports`, `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`, `/reports/[key]`)                                                                                                                                                                                                                                                                                                                                       |
| Effective pages on the seeded baseline             | 15 content screens: `/exports` redirects to `/403` (needs `hris.report.export` or `hris.audit.read` beyond `hris.report.view`); `/settings` redirects to `/settings/profile` and is not a content page                                                                                                                                                                                                                                                                   |
| Reachable server actions (static permission match) | 4 of 102: `submitScorecardAction`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`                                                                                                                                                                                                                                                                                                                                                             |
| Documented reachable exported actions              | 10 total: 4 static permission-matched + `moveApplicationStageAction` (assigned hiring-manager domain rule) + 5 authenticated actions (`updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`)                                                                                                                                                                                                       |
| Visible reports                                    | 4: `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`; other 9 hidden by definition permission                                                                                                                                                                                                                                                                                                                              |
| Unknown navigation, page-guard or action tokens    | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Missing role codes / missing demo account in seed  | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Navigation items without a page route              | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Static-coverage notes (product-wide)               | Unguarded app pages: `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`; only `/notifications` and the four settings pages are reachable for this role and are session-gated. Actions without a static permission token: 16 exported; 6 are reachable for this role through domain checks or the signed-in session, the rest are explained in chapter 11 |

Chapter 11 documents every row and every static-coverage note, including why
`/exports` is listed by the tool yet effectively 403 for this role. Chapter 10
records the scope nuance: the role registry default is `ASSIGNED` while the
seeded demo account also carries a `COMPANY` access-scope row; hiring queries
resolve assigned-only (vacancies with `hiringManagerEmployeeId = STC-00006`)
because no hiring management token is held, while employee/performance report
queries use the seeded access-scope row.

## Screenshot determinism on the fixed seeded DB baseline

The committed 80 WebP files were produced by the merged frozen-clock harness
(`scripts/manual/capture.mjs` with `scripts/manual/lib/frozen-clock.cjs`,
fixed time `2026-01-01T00:00:00.000Z`, timezone UTC, light theme, default
color theme, animations disabled, two identical consecutive frames) against
the seeded dev database after the delivery gate re-seed.

- Fixed seeded dev DB baseline: `tables=87 rowsum=1010 digest=fa09512f4587cd0e`.
- `node scripts/manual/capture.mjs --self-test --role hiring-manager --keep-temp`
  — exit 0, **221 s**.
  - Run 1: 72 capture results (64 base images + 8 annotated base captures;
    annotated shots also emit `.annotated.webp`, giving 80 files), **0
    failures**; DB baseline before/after identical
    `tables=87 rowsum=1010 digest=fa09512f4587cd0e`.
  - Run 2: 72 capture results, **0 failures**; DB baseline before/after
    identical `tables=87 rowsum=1010 digest=fa09512f4587cd0e`.
  - `self-test: 80 file(s) compared, 80 identical SHA-256 hash(es), 0 failed`
    and `self-test: PASS (two consecutive captures produced identical image
hashes and identical DB baseline)`; baseline identical before/after each
    run and across both runs.
  - The harness deleted every auth session row it created in `finally`; the
    baseline digest did not change.
- The 80 committed assets were copied byte-for-byte from self-test run 1
  (`hiring-manager/<locale>/<viewport>/*.webp`), which the self-test proved
  identical to run 2.
- Baseline after the later second `make test` and `make test-e2e`: still
  `tables=87 rowsum=1010 digest=fa09512f4587cd0e`.
- The `/exports` route was deliberately excluded from `screenshots.json`: the
  capture harness rejects it as redirected to `/403` for this role, and the
  effective 403 is documented textually in chapters 11 and 15.
- Dynamic detail screens (`/hiring/vacancies/[id]`,
  `/hiring/candidates/[id]`) have no committed screenshots because the seed
  contains no vacancy or candidate ids; they are documented field-by-field in
  chapter 15.

## PDF and table rendering check

Both PDFs were rebuilt after the final source formatting and asset copy:
`node scripts/manual/build.mjs --role hiring-manager` — exit 0, **32.992 s**
(EN 15.376 s, ID 17.616 s).

| Check                                         | EN                          | ID                          |
| --------------------------------------------- | --------------------------- | --------------------------- |
| Pages / bookmarks                             | 94 / 100                    | 98 / 100                    |
| Bytes / SHA-256                               | 9,378,933 / `ea57681fce85…` | 9,443,724 / `73654e505964…` |
| Numbered tables (shared 4 + role 57)          | 61 (`Table 1`–`Table 61`)   | 61 (`Tabel 1`–`Tabel 61`)   |
| Numbered figures                              | 24 (`Figure 1`–`Figure 24`) | 24 (`Gambar 1`–`Gambar 24`) |
| Embedded images                               | 24                          | 24                          |
| Literal `:::` lines (only shared code sample) | 2                           | 2                           |
| Malformed `\| ::: \|` table rows              | none                        | none                        |

Role Markdown audit (EN+ID chapters): 114 GFM tables (57 per locale) with
matching header/row cell counts — **0 bad rows**; 24 figure directives per
locale; directive open/close counts balanced. The only literal `:::` text in
either PDF is the shared screenshot-conventions Markdown code example
(`::: figure {src="shot:sample-role/en/desktop/dashboard" …}` and its `:::`
closer), not a rendered directive.

## Verification results

| Command                                                                                       | Result                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/manual/verify.mjs --role hiring-manager`                                        | **exit 0 — 1537 checks passed, 0 failed**, 52 s; deterministic rebuild byte-identical EN `ea57681fce85…`, ID `73654e505964…`                                                                                                       |
| `node scripts/manual/verify.mjs` (default all roles)                                          | **exit 0 — 7432 checks passed, 0 failed**, 35 s                                                                                                                                                                                    |
| `node scripts/manual/coverage.mjs --role hiring-manager`                                      | exit 0; 4 tokens, 12 nav items, 16 pages (4 guard-only), 4/102 actions, no unknown tokens, no missing codes/accounts/nav routes                                                                                                    |
| `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **exit 0 in 186 s (< 300 s)**. `make lint` passed ESLint, i18n (3008 keys), Prettier check and `tsc --noEmit`; Vitest: 126 files / 1116 tests passed (92.20 s); production build compiled in 43 s and finished TypeScript in 7.2 s |
| Second `make test`                                                                            | **exit 0** — 126 files / 1116 tests passed (125.62 s); dev DB counts identical before/after: 87 tables, rowsum 1010, digest `fa09512f4587cd0e`                                                                                     |
| `make test-e2e`                                                                               | **exit 0** — 10 passed (49.0 s; command 50 s); test database used; dev DB remained 87 tables / rowsum 1010 / digest `fa09512f4587cd0e`                                                                                             |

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
   reports show 0 rows, and notifications are empty. This is ground truth, not
   a missing capture; chapters 11, 12, 13 and 15 explain how records appear
   once a Recruiter/HR Admin assigns a vacancy to `STC-00006`.
2. **Frozen-clock error state on `employee.headcount`.** The committed
   `report-employee-headcount` capture shows the server error boundary
   (`Something went wrong` / `Terjadi kesalahan`) because the bundled server
   chunk calls `Date.UTC`, unavailable in the fixed-date preload runtime. On a
   normal unfrozen server the page renders one seeded aggregate row
   (`2026-12`, `ENG` `Engineering`, `ACTIVE`, `FULL_TIME`, headcount `12`).
   This is documented in chapters 12, 13 and 15.
3. **Indonesian report column labels.** Report column names remain English in
   `id.json`; the Indonesian manual quotes the labels as the product displays
   them.
4. **Offer approval participation.** This build has no multi-step offer
   approval workflow or control for the Hiring Manager; chapter 12 documents
   the read-only offer oversight role and the accepted-offer rule for `HIRED`.
5. **`role.json` status.** Published; both EN and ID chapters, manifest,
   committed assets and both PDFs are present and verified, so `make
manual-build-all` includes this role.
6. **Determinism scope.** Byte-identical screenshots are asserted for the
   unchanged seeded baseline digest `fa09512f4587cd0e`; a fresh re-seed
   regenerates password hashes, ULIDs and timestamps and produces a new digest,
   which is outside this slice's ownership.
