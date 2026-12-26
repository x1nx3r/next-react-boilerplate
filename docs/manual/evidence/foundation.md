# W9.0 Role manual publishing foundation — evidence

- Date: 2026-12-26
- Branch: `w9-0-manual-foundation`
- Base: `main` @ `3404b93904ce7aebea1e19ef0ee543be5d6f46c6`
- Environment: Node v24.24.0, npm 11.x, Playwright 1.65.0 with Chromium
  `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`),
  dev database `next_boilerplate` with migrations + seed applied.

## Delivered artifacts

| Area                                 | Path                                                                                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Generator, harness, coverage, verify | `scripts/manual/{build,capture,coverage,verify}.mjs`, `scripts/manual/lib/{roles,markdown,pdf}.mjs`                                            |
| Shared chapters EN+ID                | `docs/manual/src/shared/{en,id}/00-cover.md` … `06-screenshot-and-annotation-conventions.md`                                                   |
| Shared print CSS                     | `docs/manual/src/shared/styles/manual.css`                                                                                                     |
| Local OFL fonts                      | `docs/manual/src/shared/fonts/` (Inter + Instrument Serif woff2, OFL texts)                                                                    |
| Role conventions + skeletons         | `docs/manual/src/roles/<role>/{role.json,conventions.md,en/*.md,id/*.md}` for 12 slice roles                                                   |
| Sample role                          | `docs/manual/src/roles/sample-role/**` (`role.json`, 3 EN + 3 ID chapters, 2 PNG assets, `screenshots.json`)                                   |
| Sample PDFs                          | `docs/manual/dist/sample-role/manual-sample-role-{en,id}.pdf`                                                                                  |
| Docs                                 | `docs/manual/README.md`, `docs/manual/evidence/foundation.md`                                                                                  |
| Wiring                               | `Makefile` targets `manual-build`, `manual-build-all`, `manual-verify`, `manual-capture`, `manual-coverage`; `package.json` scripts `manual:*` |

No product runtime code, Prisma schema/migrations, `docs/hris/**` or
`tests/e2e/**` files were modified.

## Manual pipeline commands and timings

### Build one role / all published roles

```sh
make manual-build ROLE=sample-role
# built docs/manual/dist/sample-role/manual-sample-role-en.pdf — 16 pages, 848 KB, 41 bookmarks, 1229 ms
# built docs/manual/dist/sample-role/manual-sample-role-id.pdf — 16 pages, 824 KB, 41 bookmarks, 1080 ms
# done: 2 PDF(s) in 2309 ms  (real 0m3.125s)

make manual-build-all
# role.json status "published" -> sample-role only
# built EN + ID, done in 2071 ms  (real 0m2.785s)

node scripts/manual/build.mjs --role platform-admin --out /tmp/manual-preview
# skeleton preview builds without publishing:
# built /tmp/manual-preview/manual-platform-admin-en.pdf — 13 pages, 645 KB, 36 bookmarks, 818 ms
# built /tmp/manual-preview/manual-platform-admin-id.pdf — 13 pages, 615 KB, 36 bookmarks, 735 ms  (real 0m2.119s)
```

Committed sample PDFs:

```
06cee3a5a6f17340f2c82ace4f65b69ae757530d43d9ff6e43894c6d6d55d626  docs/manual/dist/sample-role/manual-sample-role-en.pdf
eb97c8afe8fef473ec3ede5add74b05c3fda17fae47e8d811c34ea02b1dce194  docs/manual/dist/sample-role/manual-sample-role-id.pdf
```

Rebuilding the same sources twice produces byte-identical PDFs (verified by
`scripts/manual/verify.mjs`, which rebuilds into a temp directory and compares
SHA-256; also confirmed manually with two consecutive builds).

### Sample PDF internals (`node scripts/manual/verify.mjs`)

- A4 pages: 16 pages EN and 16 pages ID, every MediaBox 594.96 × 841.92 pt
  (≈ 595 × 842 pt, within 1.5 pt of A4).
- Outline/bookmarks: 41 entries EN, 41 entries ID; every bookmark carries an
  in-range destination page; TOC page numbers match the PDF outline for every
  chapter and section.
- Text extraction (selectable text): contains EN sample strings (cover title,
  shared chapters, `Table 1`–`Table 5`, `Figure 1`–`Figure 2`, callout titles,
  running header `Sample Role · EN · W9.0`, footer `Page 1 of 16`) and ID
  strings (`Panduan Peran Contoh`, shared chapters, `Tabel 1`–`Tabel 5`,
  `Gambar 1`–`Gambar 2`, `Halaman 1 dari 16`).
- Images: 2 embedded images per PDF at 1440 × 900 px; tagged-PDF `/Alt`
  entries carry both figure alt texts.
- Tagged PDF: `/StructTreeRoot` present, `/Lang` = `en` / `id`.
- Fonts: Inter (body/headings) and Instrument Serif (cover) embedded from
  local OFL woff2 files; Chromium header/footer fallback fonts are embedded as
  well; every font reports embedded.
- Links: 53 internal link annotations EN, 51 ID, zero external annotations.
- Metadata (written via deterministic incremental PDF update): Title
  `Sample Role Manual (EN)` / `Panduan Peran Contoh (ID)`, Author `STC HRIS`,
  Subject, Keywords, CreationDate/ModDate `D:20260101000000+00'00'`, content
  hash `/ID`.
- PII hygiene: all emails in text/metadata are billed seeded demo accounts
  (`@example.com` demo list); no secrets, database URLs, tokens or phone
  numbers.
- Result (after this evidence file is present):
  `verify: 497 checks passed, 0 failed` (real ≈ 3.2 s including the
  deterministic rebuild).

### Coverage matrix generator

```sh
make manual-coverage ROLE=sample-role     # real 0m0.347s
# Permission tokens granted: 12; navigation items: 16; reachable pages: 23
# (7 via direct guard, not in nav); reachable server actions: 7 of 102.
# Gaps reported: 8 app pages without a permission token, 16 server actions
# without a permission check, 0 unknown tokens / missing nav routes / missing
# role codes. --json emits the structured report.
```

`node scripts/manual/coverage.mjs --all --json` succeeds for all 12 slice
roles (12 reports, 318 reachable pages, 282 reachable actions across roles).

### Screenshot harness

Run against the production build on the seeded dev database (`npm run build`
then `next start -p 3000`, health check `/api/health`, server stopped by PID
after capture):

```sh
node scripts/manual/capture.mjs --role sample-role --base-url http://localhost:3000
# db baseline before: tables=87 rowsum=1028 digest=5f370f23fabb1b7f
# signed in as employee@example.com via auth API (session shared across captures)
# captured .manus/manual/screenshots/sample-role/en/desktop/dashboard.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/en/desktop/my-profile.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/en/mobile/dashboard.webp (390x844)
# captured .manus/manual/screenshots/sample-role/id/desktop/dashboard.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/id/desktop/my-profile.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/id/mobile/dashboard.webp (390x844)
# db cleanup: deleted 1 auth session row(s) created by capture
# db baseline after: tables=87 rowsum=1028 digest=5f370f23fabb1b7f
# db baseline: identical before and after capture
# capture: 6 image(s) for sample-role from docs/manual/src/roles/sample-role/screenshots.json, 0 failed
# real 0m9.863s
```

- Fixed viewports desktop 1440×900 and mobile 390×844; locales `en` and `id`
  via the `locale` cookie; fixed `theme=light`, `color-theme=default`,
  `colorScheme: light`, reduced motion and animations disabled.
- Annotation manifests (`screenshots.json`: box / arrow / label) produce
  `<name>.annotated.webp` via SVG overlay + sharp; no hand-edited images.
- Output cache is `.manus/manual/screenshots/**` (already git-ignored).
- Read-only: only GET navigations after a single login. The auth session row
  created by that login is deleted via Prisma in a `finally` block (session ids
  before/after sign-in are tracked, so cleanup also runs on failure). The
  harness then snapshots every public table (row count + row md5) and asserts
  the seeded dev DB baseline is identical before and after: `tables=87`,
  `rowsum=1028`, `digest=5f370f23fabb1b7f` in both snapshots, `sessions` table
  count 7 before and 7 after; any difference fails the capture (exit non-zero
  listing the changed tables). The row-md5 digest is tied to that database
  state (re-seeding regenerates password hashes/timestamps); a later probe on
  the reseeded DB printed `digest=04ffb89e8697141b` before and after with
  `tables=87 rowsum=1028 sessions=7 -> 7`, still identical within the run. Use
  `--no-db-check` only for a remote URL with no reachable database.
- Screenshots contain seeded demo data only (`employee@example.com`,
  "Software Engineer").

## Gate results

Baseline dev DB snapshot (`tables=87`, per-table row counts hash
`sha256:9f4a83ad73677bd7`, row sum 1028):

| Step | Command           | Result                                                                                        | Time               |
| ---- | ----------------- | --------------------------------------------------------------------------------------------- | ------------------ |
| 1    | `make db-start`   | exit 0, postgres ready                                                                        | 0 s                |
| 2    | `make db-migrate` | exit 0                                                                                        | 1 s                |
| 3    | `make db-seed`    | exit 0, "Seed complete: 100 permissions, 12 roles, 12 demo users."                            | 2 s                |
| 4    | `make lint`       | exit 0 (ESLint, i18n 3008 keys, Prettier, tsc)                                                | 8 s                |
| 5    | `make test`       | exit 0 (Vitest)                                                                               | 46 s               |
| 6    | `npm run build`   | exit 0 (Next.js production build)                                                             | 32 s               |
|      | **Gate total**    | `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **89 s (< 300 s)** |

- After the gate, dev DB snapshot identical: `tables=87`,
  `rowsum=1028`, `hash=9f4a83ad73677bd7`.
- Second `make test`: exit 0, 45 s; dev DB snapshot still identical
  (`tables=87`, `rowsum=1028`, `hash=9f4a83ad73677bd7`).
- `make test-e2e`: exit 0, 28 s, 10 Playwright tests passed on
  `next_boilerplate_test` port 3100.

## Notes and limits

- The header/footer templates rendered by Chromium use its embedded fallback
  sans-serif (Liberation Sans); body and cover fonts are the local Inter and
  Instrument Serif OFL files.
- `scripts/manual/verify.mjs` asserts sample-role strings; role slices verify
  their own PDFs by building and inspecting them, and keep their evidence in
  `docs/manual/evidence/<role>.md`.
- `--all` builds roles whose `role.json` has `"status": "published"`;
  slice roles ship as `skeleton` and build on demand with `--role <role>`.
