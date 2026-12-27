# W9.5 Recruiter manual — evidence

- Date: 2026-12-27
- Base main: `07c648e752cc9b4580e89b89c8e17e6e43f035ef`
- Role slice: W9.5 — `recruiter` (`HRIS-ROLE-005`, `recruiter@example.com`, scope
  `COMPANY` STC); `role.json` status **published**
- Ownership paths: `docs/manual/src/roles/recruiter/**`,
  `docs/manual/dist/recruiter/**`, `docs/manual/evidence/recruiter.md`
- Environment: Node v24.24.0, npm 11.21.3, PostgreSQL 18.7 (local cluster in
  `.manus/postgres`, dev database `next_boilerplate`, test database
  `next_boilerplate_test`), Playwright 1.65.0 with Chromium
  `/opt/chromium/chrome`.

## Delivered artifacts

| Area                  | Path                                                                     | Notes                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters           | `docs/manual/src/roles/recruiter/en/10-role-overview.md` … `16-index.md` | 7 chapters; the foundation skeleton `en/01-role-overview.md` was removed                                                                                          |
| ID chapters           | `docs/manual/src/roles/recruiter/id/10-role-overview.md` … `16-index.md` | Matching heading anchors, table and figure IDs; skeleton `id/01-role-overview.md` was removed                                                                     |
| Role metadata         | `docs/manual/src/roles/recruiter/role.json`                              | Status `published`; finalised EN/ID title, summary and audience                                                                                                   |
| Screenshot manifest   | `docs/manual/src/roles/recruiter/screenshots.json`                       | 18 shots: 12 plain (`desktop`+`mobile`, `en`+`id`) and 6 annotated (`desktop`, `en`+`id`)                                                                         |
| Committed screenshots | `docs/manual/src/roles/recruiter/assets/<locale>/<viewport>/*.webp`      | **72 tracked WebP files**, 1,907,588 bytes; desktop 1440×900, mobile 390×844, EN + ID; manifest ↔ assets exact match (expected 72, actual 72, missing 0, extra 0) |
| EN PDF                | `docs/manual/dist/recruiter/manual-recruiter-en.pdf`                     | 88 pages, 7,961,319 bytes, 129 bookmarks, SHA-256 `35cfc7be07814f3d7df2006de6c9d0def718b04af758a2f66671fab44738f5ad`, MD5 `1bbd92f7e876aad1f2cbe3ff1221d94f`      |
| ID PDF                | `docs/manual/dist/recruiter/manual-recruiter-id.pdf`                     | 92 pages, 7,886,791 bytes, 129 bookmarks, SHA-256 `3c8317ee8349dfe6bb4d00b655d27e30fedcfbe842d49a36f22882db3b444a8c`, MD5 `4011b40b098fd9f763c6277b0df3420f`      |
| Evidence              | `docs/manual/evidence/recruiter.md`                                      | This file                                                                                                                                                         |

All 18 figure directives and both locale indexes reference committed assets
under `assets/<locale>/<viewport>/`; there are zero `shot:` cache references.
The figure set is 6 annotated workflow figures (Figures 1–6) and 12 plain
screen figures (Figures 7–18). The candidate filter, settings profile and
settings appearance screens are documented field-by-field in
`15-screen-reference.md` without figures. Mobile companions exist for all 12
plain shots. Aggregate asset list hash (72 WebP files, `<sha256>  <path>` lines
sorted by path): MD5 `6c74909c7b2a4da5eab15cd8b79cf3fd`; SHA-256
`e708e782a049d5e59da83e919a11aa222e7bd9e01c72e94093575f63784dbe06`.
Reproduce both from the same byte string:

```sh
find docs/manual/src/roles/recruiter/assets -type f -name '*.webp' -print0 \
  | sort -z | xargs -0 sha256sum > /tmp/recruiter-assets.sha256
md5sum /tmp/recruiter-assets.sha256
sha256sum /tmp/recruiter-assets.sha256
```

## Coverage matrix — zero unexplained gaps

Command: `node scripts/manual/coverage.mjs --role recruiter` (JSON also audited).

| Metric                                         | Value                                                                                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role codes / missing codes                     | `HRIS-ROLE-005` / 0                                                                                                                                          |
| Demo account present in seed                   | yes (`recruiter@example.com`; employee `STC-00005`, account type `RECRUITER`, company STC)                                                                   |
| Permission tokens granted                      | 9 of 100                                                                                                                                                     |
| Navigation groups and visible items            | 4 groups (Home, Work, Hiring, Reports) and 12 items (8 application items plus 4 settings items)                                                              |
| Reachable pages (CLI static)                   | 16 (12 via navigation, 4 via direct guard)                                                                                                                   |
| Runtime reachable internal app pages           | 15; `/exports` redirects to `/403` at runtime (`hris.report.export` and `hris.audit.read` absent); `/settings` redirects to `/settings/profile`              |
| Dynamic detail routes                          | 2: `/hiring/vacancies/[id]`, `/hiring/candidates/[id]` (404 for unknown id in the seed)                                                                      |
| Report detail keys visible                     | 4 of 13: `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution` (Rating masked)                                     |
| Public career portal pages                     | 3: `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                                                        |
| Public `/api/v1/public` route files / handlers | 7 / 8                                                                                                                                                        |
| Canonical hiring API route files / handlers    | 24 / 32 (plus 8 alias route files for interviews, offers and convert)                                                                                        |
| Reachable server actions with token            | 18 of 102                                                                                                                                                    |
| Reachable server actions actor/domain-checked  | 6: `moveApplicationStageAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction` |
| Nav items without route / unknown tokens       | 0 / (0 nav, 0 page, 0 action)                                                                                                                                |
| App pages without permission token             | 8; recruiter-reachable subset `/notifications` and four `/settings/*` pages, others redirect to `/403`                                                       |
| Reachable pages not in navigation              | 4: `/exports`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/reports/[key]`                                                                         |

Runtime verification in a recruiter browser session confirmed the page matrix,
the four visible reports, the nine denied report keys returning `/403`, the
`/exports` 403 boundary, exact case-sensitive tenant codes (`/careers/TCN`
200, `/careers/tcn` 404), recruiter session rejection on candidate endpoints
(`403 FORBIDDEN_SCOPE`), `PATCH /api/v1/hiring/config` `403 FORBIDDEN_SCOPE`,
read-only hiring API lists returning 200, and `GET /api/v1/reports` returning
the four visible definitions. The only `:::` text in either PDF is the shared
screenshot-conventions chapter's Markdown code example; no role directive
leaks and no `| ::: |` rows remain.

**Result: zero unexplained gaps.** The manual covers the hiring navigation
map, permission matrix, field-by-field screens and states, vacancy lifecycle,
candidate pipeline and stage machine, interviews and scorecards, offers and
candidate approval flow, validation and error codes, notifications and audit
actions, public careers surfaces and API families, self-service surfaces,
cannot-do list with handoffs, FAQ, glossary and index.

## Manual build and verification

| Step                        | Command                                             | Result                                                                                                                                                                                            |
| --------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage                    | `node scripts/manual/coverage.mjs --role recruiter` | 9 tokens, 12 nav items, 16 static pages, 18/102 token actions, zero unexplained gaps                                                                                                              |
| Manual build                | `node scripts/manual/build.mjs --role recruiter`    | exit 0; EN 88 pages / 7,961,319 bytes, ID 92 pages / 7,886,791 bytes; 129 bookmarks; ~18.2 s                                                                                                      |
| Role verify (incl. rebuild) | `node scripts/manual/verify.mjs --role recruiter`   | exit 0; **1611 checks passed, 0 failed**; EN/ID deterministic rebuild byte-identical                                                                                                              |
| All-role verify             | `node scripts/manual/verify.mjs`                    | exit 0; **7506 checks passed, 0 failed**                                                                                                                                                          |
| Source table audit          | Markdown cell-count + EN/ID parity scripts          | 116 tables, **0 malformed rows**; 58 table IDs and 18 figure IDs match EN/ID with zero row-count differences; dialog quick-reference table has 18 rows in both locales; directives balanced 32/32 |
| Lint after final docs       | `make lint`                                         | exit 0; ESLint, i18n 3008 keys, Prettier, `tsc --noEmit`; 33.6 s                                                                                                                                  |

### PDF internals check

| Check                                                                      | EN                                                                 | ID                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pages / bytes / bookmarks                                                  | 88 / 7,961,319 / 129                                               | 92 / 7,886,791 / 129                                               |
| A4 page boxes and outline page range                                       | pass (verify)                                                      | pass (verify)                                                      |
| TOC page numbers match every bookmarked heading                            | pass (verify)                                                      | pass (verify)                                                      |
| Metadata Title / Author / Subject / Keywords                               | `Recruiter Role Manual (EN)`, `STC HRIS`, populated                | `Panduan Peran Recruiter (ID)`, `STC HRIS`, populated              |
| CreationDate / ModDate                                                     | `D:20260101000000+00'00'`                                          | `D:20260101000000+00'00'`                                          |
| Numbered tables (shared 4 + role 58)                                       | 62, sequential 1–62; Table 62 = Figure index                       | 62, sequential `Tabel 1`–`62`; `Tabel 62` = Indeks gambar          |
| Numbered figures                                                           | 18, sequential 1–18; Figure 18 = Settings Security                 | 18, sequential `Gambar 1`–`18`; `Gambar 18` = Keamanan             |
| Embedded images / tagged alt text                                          | 18 / 18                                                            | 18 / 18                                                            |
| Fonts embedded (Inter, Instrument Serif, all embedded)                     | 16 fonts, pass                                                     | 16 fonts, pass                                                     |
| Internal / external link annotations                                       | 133 / 0                                                            | 133 / 0                                                            |
| Tagged PDF / language                                                      | tagged, `en`                                                       | tagged, `id`                                                       |
| Pipe/table leaks / `\| ::: \|` rows                                        | 0 / 0                                                              | 0 / 0                                                              |
| Literal `:::` text                                                         | only shared conventions code example (2 lines)                     | only shared conventions code example (2 lines)                     |
| PII hygiene (seeded demo emails only; no secrets, DB URLs, tokens, phones) | pass                                                               | pass                                                               |
| Deterministic rebuild SHA-256                                              | `35cfc7be07814f3d7df2006de6c9d0def718b04af758a2f66671fab44738f5ad` | `3c8317ee8349dfe6bb4d00b655d27e30fedcfbe842d49a36f22882db3b444a8c` |

## Screenshot capture and determinism

Capture harness: `scripts/manual/capture.mjs` with the frozen clock
(`MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z`, `TZ=UTC`, theme `light`, colour
theme `default`, locale `en`/`id`, timezone UTC, desktop 1440×900 and mobile
390×844, GET-only navigations). The self-test starts its own production server
with `scripts/manual/lib/frozen-clock.cjs` preloaded. Final manifest and
assets: 18 shots, 60 image reports per run, 72 WebP files.

| Result                           | Value                                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Self-test command                | `node scripts/manual/capture.mjs --self-test --role recruiter`                                           |
| Self-test result                 | **PASS** — two consecutive captures, **72 files compared, 72 identical SHA-256 hashes, 0 failed**; 202 s |
| DB baseline before / after run 1 | `tables=87 rowsum=1010 digest=32c6c62f07690275` (identical)                                              |
| DB baseline before / after run 2 | `tables=87 rowsum=1010 digest=32c6c62f07690275` (identical)                                              |
| DB baseline across runs          | identical (`tables=87 rowsum=1010 digest=32c6c62f07690275`)                                              |
| Run 1 / run 2 images             | 60 image reports, 0 failures each; DB snapshot identical before and after each run                       |
| Committed assets vs self-test    | all 72 logged SHA-256 hashes matched committed assets: **72 checked, 0 mismatches, 0 missing**           |
| Capture cleanup                  | harness deletes the auth session row it creates in `finally`; baseline unchanged                         |

### Screenshot inventory

| Shot                          | Route                                      | Variants                | Annotated | Used as   |
| ----------------------------- | ------------------------------------------ | ----------------------- | --------- | --------- |
| `dashboard`                   | `/dashboard`                               | desktop, mobile; en, id | no        | Figure 7  |
| `notifications`               | `/notifications`                           | desktop, mobile; en, id | no        | Figure 8  |
| `hiring-vacancies`            | `/hiring/vacancies`                        | desktop, mobile; en, id | no        | Figure 9  |
| `hiring-pipeline`             | `/hiring/pipeline`                         | desktop, mobile; en, id | no        | Figure 10 |
| `hiring-interviews`           | `/hiring/interviews`                       | desktop, mobile; en, id | no        | Figure 11 |
| `hiring-offers`               | `/hiring/offers`                           | desktop, mobile; en, id | no        | Figure 12 |
| `reports`                     | `/reports`                                 | desktop, mobile; en, id | no        | Figure 13 |
| `report-hiring-pipeline`      | `/reports/hiring.pipeline`                 | desktop, mobile; en, id | no        | Figure 14 |
| `report-hiring-candidates`    | `/reports/hiring.candidates`               | desktop, mobile; en, id | no        | Figure 15 |
| `report-performance-rating`   | `/reports/performance.rating_distribution` | desktop, mobile; en, id | no        | Figure 16 |
| `settings-password`           | `/settings/password`                       | desktop, mobile; en, id | no        | Figure 17 |
| `settings-security`           | `/settings/security`                       | desktop, mobile; en, id | no        | Figure 18 |
| `dashboard-annotated`         | `/dashboard`                               | desktop; en, id         | yes       | Figure 1  |
| `hiring-vacancies-annotated`  | `/hiring/vacancies`                        | desktop; en, id         | yes       | Figure 2  |
| `hiring-pipeline-annotated`   | `/hiring/pipeline`                         | desktop; en, id         | yes       | Figure 3  |
| `hiring-interviews-annotated` | `/hiring/interviews`                       | desktop; en, id         | yes       | Figure 4  |
| `hiring-offers-annotated`     | `/hiring/offers`                           | desktop; en, id         | yes       | Figure 5  |
| `reports-annotated`           | `/reports`                                 | desktop; en, id         | yes       | Figure 6  |

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run after `make env` and `npm run db:generate` created the local `.env`
and generated Prisma client):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Measured run: exit 0, `GATE_SECONDS=251` (<300 s target).**
- Breakdown: `db-start`/`db-migrate`/`db-seed` completed (`Seed complete: 100
permissions, 12 roles, 12 demo users`); lint passed (ESLint, `i18n OK: 3008
keys across en, id`, Prettier, `tsc --noEmit`); Vitest **126 files / 1116
  tests passed**, duration 66.33 s; `next build` compiled in 42 s, TypeScript
  6.8 s, 53 static pages generated.

### Second `make test` and identical 87-table counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1010    | `32c6c62f07690275` |
| After second `make test`  | 87     | 1010    | `32c6c62f07690275` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, duration
  88.36 s, 89 s wall clock.
- PostgreSQL public table count: **87** before and after; `snapshotDatabase`
  digests identical before and after.
- Final workspace dev database after the self-test cleanup:
  `tables=87 rowsum=1010 digest=32c6c62f07690275`.

### `make test-e2e`

- Result: **exit 0**, 10 passed (46.3 s), 48 s wall clock.
- Uses `next_boilerplate_test` on port 3100 (`playwright.config.ts`); no server
  left running.

## Deviations and notes

1. **Status is `published`.** `role.json` has both locales complete; the two
   skeleton `01-role-overview.md` files were removed (replaced by
   `10-role-overview.md`).
2. **DB baseline is a fixed seeded dev state (87 tables, rowsum 1010,
   digest `32c6c62f07690275`).** A later `make db-seed` regenerates random ULID
   identifiers and password hashes, so the digest changes between independent
   re-seeds; screenshot determinism is asserted for the unchanged baseline
   recorded above. The harness cleans its own auth session row in `finally`.
3. **Screenshot set and frozen-clock limitation for `employee.headcount`.**
   `employee.headcount` works on a normal application server (API 200 with
   rows; page renders with `h1` Employee headcount) and is documented
   field-by-field. Under the frozen-clock preload its server-side `Date.UTC`
   call raises `TypeError: Date.UTC is not a function`, so it is documented
   without a committed figure. The candidate filter, settings profile and
   settings appearance screens are also documented field-by-field without
   figures; the committed deterministic set is 18 shots (12 plain × 4 variants
   - 6 annotated desktop × 2 annotated files × 2 locales = 72 WebP). Public
     career portal pages have no committed screenshots because the seeded
     baseline has no published vacancies and no `CANDIDATE` account.
4. **No cache-only assets.** All figures use committed `assets/` paths, not
   `shot:` cache paths; the manifest and assets are an exact 72 ↔ 72 match.
5. **No product code, Prisma schema/migrations, shared manual scripts/styles,
   shared chapters, README, other role directories or `docs/hris/32` were
   modified.** Only owned paths appear in the working tree diff.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role recruiter
make env && npm run db:generate                 # if .env / Prisma client are absent
make db-start && make db-migrate && make db-seed
node scripts/manual/capture.mjs --self-test --role recruiter
node scripts/manual/build.mjs --role recruiter
node scripts/manual/verify.mjs --role recruiter
node scripts/manual/verify.mjs
```

## File inventory

| Path                                                         | Bytes              |
| ------------------------------------------------------------ | ------------------ |
| `docs/manual/src/roles/recruiter/en/10-role-overview.md`     | 9,449              |
| `docs/manual/src/roles/recruiter/en/11-pages-and-actions.md` | 46,541             |
| `docs/manual/src/roles/recruiter/en/12-workflows.md`         | 47,181             |
| `docs/manual/src/roles/recruiter/en/13-troubleshooting.md`   | 37,349             |
| `docs/manual/src/roles/recruiter/en/14-glossary.md`          | 5,379              |
| `docs/manual/src/roles/recruiter/en/15-screen-reference.md`  | 50,979             |
| `docs/manual/src/roles/recruiter/en/16-index.md`             | 11,613             |
| `docs/manual/src/roles/recruiter/id/10-role-overview.md`     | 10,062             |
| `docs/manual/src/roles/recruiter/id/11-pages-and-actions.md` | 48,048             |
| `docs/manual/src/roles/recruiter/id/12-workflows.md`         | 49,000             |
| `docs/manual/src/roles/recruiter/id/13-troubleshooting.md`   | 38,700             |
| `docs/manual/src/roles/recruiter/id/14-glossary.md`          | 5,748              |
| `docs/manual/src/roles/recruiter/id/15-screen-reference.md`  | 54,859             |
| `docs/manual/src/roles/recruiter/id/16-index.md`             | 11,823             |
| `docs/manual/src/roles/recruiter/screenshots.json`           | 5,521              |
| `docs/manual/src/roles/recruiter/role.json`                  | 1,016              |
| `docs/manual/src/roles/recruiter/assets/**`                  | 72 WebP, 1,907,588 |
| `docs/manual/dist/recruiter/manual-recruiter-en.pdf`         | 7,961,319          |
| `docs/manual/dist/recruiter/manual-recruiter-id.pdf`         | 7,886,791          |
| `docs/manual/evidence/recruiter.md`                          | this file          |
