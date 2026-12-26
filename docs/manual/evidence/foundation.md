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
# built docs/manual/dist/sample-role/manual-sample-role-en.pdf — 16 pages, 844 KB, 41 bookmarks, 1122 ms
# built docs/manual/dist/sample-role/manual-sample-role-id.pdf — 16 pages, 820 KB, 41 bookmarks, 963 ms
# done: 2 PDF(s) in 2085 ms  (real 0m2.691s)

make manual-build-all
# role.json status "published" -> sample-role only
# built EN + ID, done in 2073 ms  (real 0m2.641s)

node scripts/manual/build.mjs --role platform-admin --out /tmp/manual-preview
# skeleton preview builds without publishing:
# built /tmp/manual-preview/manual-platform-admin-en.pdf — 13 pages, 645 KB, 36 bookmarks, 818 ms
# built /tmp/manual-preview/manual-platform-admin-id.pdf — 13 pages, 615 KB, 36 bookmarks, 735 ms  (real 0m2.119s)
```

Committed sample PDFs:

```
ef298391d33d73e121a96433858216c8db863c83d167cdfd5ee926341c436a13  docs/manual/dist/sample-role/manual-sample-role-en.pdf
b7193bc440fba3e065a20ef15887a5afb208c63353ca0ae6c9d8f77b209fb423  docs/manual/dist/sample-role/manual-sample-role-id.pdf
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
  `verify: 497 checks passed, 0 failed` (real ≈ 3.1 s including the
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
# signed in as employee@example.com via auth API (session shared across captures)
# captured .manus/manual/screenshots/sample-role/en/desktop/dashboard.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/en/desktop/my-profile.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/en/mobile/dashboard.webp (390x844)
# captured .manus/manual/screenshots/sample-role/id/desktop/dashboard.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/id/desktop/my-profile.webp (1440x900)
# captured .manus/manual/screenshots/sample-role/id/mobile/dashboard.webp (390x844)
# capture: 6 image(s) for sample-role from docs/manual/src/roles/sample-role/screenshots.json, 0 failed
# real 0m8.850s
```

- Fixed viewports desktop 1440×900 and mobile 390×844; locales `en` and `id`
  via the `locale` cookie; fixed `theme=light`, `color-theme=default`,
  `colorScheme: light`, reduced motion and animations disabled.
- Annotation manifests (`screenshots.json`: box / arrow / label) produce
  `<name>.annotated.webp` via SVG overlay + sharp; no hand-edited images.
- Output cache is `.manus/manual/screenshots/**` (already git-ignored).
- Read-only: only GET navigations after a single login; the sole DB write is
  the auth session row for the seeded demo account. Screenshots contain seeded
  demo data only (`employee@example.com`, "Software Engineer").
- Capture ran before the DB baseline snapshot below; all later counts are
  unchanged.

## Gate results

Baseline dev DB snapshot (`tables=87`, per-table row counts hash
`sha256:9f4a83ad73677bd7`, row sum 1028):

| Step | Command           | Result                                                                                        | Time               |
| ---- | ----------------- | --------------------------------------------------------------------------------------------- | ------------------ |
| 1    | `make db-start`   | exit 0, postgres ready                                                                        | 0 s                |
| 2    | `make db-migrate` | exit 0                                                                                        | 1 s                |
| 3    | `make db-seed`    | exit 0, "Seed complete: 100 permissions, 12 roles, 12 demo users."                            | 2 s                |
| 4    | `make lint`       | exit 0 (ESLint, i18n 3008 keys, Prettier, tsc)                                                | 9 s                |
| 5    | `make test`       | exit 0 (Vitest)                                                                               | 42 s               |
| 6    | `npm run build`   | exit 0 (Next.js production build)                                                             | 40 s               |
|      | **Gate total**    | `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build` | **94 s (< 300 s)** |

- After the gate, dev DB snapshot identical: `tables=87`,
  `rowsum=1028`, `hash=9f4a83ad73677bd7`.
- Second `make test`: exit 0, 40 s; dev DB snapshot still identical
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
