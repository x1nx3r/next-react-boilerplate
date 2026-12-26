# Finance Analyst role manual conventions (W9.9)

Foundation W9.0 owns the generator (`scripts/manual/**`), shared chapters
(`docs/manual/src/shared/**`), styles, fonts and the build wiring. Slice
W9.9 owns only:

- `docs/manual/src/roles/finance-analyst/**` (this directory)
- `docs/manual/dist/finance-analyst/**` (built PDFs)
- `docs/manual/evidence/finance-analyst.md` (commands, timings, results)

Do not edit shared chapters, scripts, styles or other role directories.

## Role facts

- Role codes: `HRIS-ROLE-009`
- Demo account: `finance@example.com` (password `password`, see `prisma/seed.ts`)
- Default scope: `COMPANY`
- Coverage matrix: `node scripts/manual/coverage.mjs --role finance-analyst`
  Enumerate every reachable page and server action, plus gaps, before writing.
  Use the output for the "Reachable pages and actions" chapter and re-run it
  after product changes to refresh the manual.
- Build one role: `node scripts/manual/build.mjs --role finance-analyst`
  (or `make manual-build ROLE=finance-analyst`) writes
  `docs/manual/dist/finance-analyst/manual-finance-analyst-en.pdf` and
  `manual-finance-analyst-id.pdf`.
- Screenshots: add `docs/manual/src/roles/finance-analyst/screenshots.json` (schema in
  the shared screenshot conventions chapter), run
  `node scripts/manual/capture.mjs --role finance-analyst --base-url http://localhost:3000`,
  then reference images with `src="shot:finance-analyst/<locale>/<viewport>/<name>"`.

## Required chapters

Shared chapters are numbered `00`-`06`; role chapters start at `10`. Every
chapter must exist in `en/` and `id/` with matching heading anchors.

1. `10-role-overview.md` — H1 `{#finance-analyst-overview}`: who the role is, role
   codes, demo account, scope, what the role can and cannot do.
2. `11-pages-and-actions.md` — the coverage matrix: reachable navigation,
   pages, server actions; explain each screen and its permission token.
3. `12-workflows.md` — step-by-step daily tasks with numbered figures and
   callouts for warnings.
4. `13-troubleshooting.md` — role-specific errors, empty lists and 403 cases,
   linking to the shared [Common errors](#common-errors) chapter.
5. Optional `14-glossary.md` — role-specific glossary entries via
   `::: glossary` and links to the shared [Glossary](#glossary).

## Writing checklist

- Every figure has `alt` text, a caption and a `shot:` (or committed asset)
  source; every table has a caption and stays on one page.
- Only seeded demo data appears in text and screenshots; never real names,
  emails, payroll values or credentials.
- Internal links use stable anchors (`#login`, `#glossary`, role anchors) and
  must resolve; the build fails on broken anchors or missing alt text.
- Use callouts (`note`, `tip`, `warning`, `danger`) instead of bare bold notes.
- Keep commands, routes and permission tokens in `code` formatting.

## Definition of done

- `node scripts/manual/coverage.mjs --role finance-analyst` has no unexplained gaps.
- `node scripts/manual/build.mjs --role finance-analyst` builds both PDFs without
  validation errors; check cover, TOC page numbers, running header/footer,
  figures, tables, callouts and glossary.
- Set `"status": "published"` in `role.json` only when both locales are
  complete, then run `make manual-build-all` and commit the PDFs under
  `docs/manual/dist/finance-analyst/` with `docs/manual/evidence/finance-analyst.md`.
