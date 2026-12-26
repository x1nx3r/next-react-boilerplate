# Payroll Officer role manual conventions (W9.4)

Foundation W9.0 owns the generator (`scripts/manual/**`), shared chapters
(`docs/manual/src/shared/**`), styles, fonts and the build wiring. Slice
W9.4 owns only:

- `docs/manual/src/roles/payroll-officer/**` (this directory)
- `docs/manual/dist/payroll-officer/**` (built PDFs)
- `docs/manual/evidence/payroll-officer.md` (commands, timings, results)

Do not edit shared chapters, scripts, styles or other role directories.

## Role facts

- Role codes: `HRIS-ROLE-004`
- Demo account: `payroll@example.com` (password `password`, see `prisma/seed.ts`)
- Default scope: `COMPANY`
- Coverage matrix: `node scripts/manual/coverage.mjs --role payroll-officer`
  Enumerate every reachable page and server action, plus gaps, before writing.
  Use the output for the "Reachable pages and actions" chapter and re-run it
  after product changes to refresh the manual.
- Build one role: `node scripts/manual/build.mjs --role payroll-officer`
  (or `make manual-build ROLE=payroll-officer`) writes
  `docs/manual/dist/payroll-officer/manual-payroll-officer-en.pdf` and
  `manual-payroll-officer-id.pdf`.
- Screenshots: add `docs/manual/src/roles/payroll-officer/screenshots.json` (schema in
  the shared screenshot conventions chapter), run
  `node scripts/manual/capture.mjs --role payroll-officer --base-url http://localhost:3000`,
  then reference images with `src="shot:payroll-officer/<locale>/<viewport>/<name>"`.

## Required chapters

Shared chapters are numbered `00`-`06`; role chapters start at `10`. Every
chapter must exist in `en/` and `id/` with matching heading anchors.

1. `10-role-overview.md` — H1 `{#payroll-officer-overview}`: who the role is, role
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

- `node scripts/manual/coverage.mjs --role payroll-officer` has no unexplained gaps.
- `node scripts/manual/build.mjs --role payroll-officer` builds both PDFs without
  validation errors; check cover, TOC page numbers, running header/footer,
  figures, tables, callouts and glossary.
- Set `"status": "published"` in `role.json` only when both locales are
  complete, then run `make manual-build-all` and commit the PDFs under
  `docs/manual/dist/payroll-officer/` with `docs/manual/evidence/payroll-officer.md`.
