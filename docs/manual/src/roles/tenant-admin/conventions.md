# Tenant Admin role manual conventions (W9.2)

Foundation W9.0 owns the generator (`scripts/manual/**`), shared chapters
(`docs/manual/src/shared/**`), styles, fonts and the build wiring. Slice
W9.2 owns only:

- `docs/manual/src/roles/tenant-admin/**` (this directory)
- `docs/manual/dist/tenant-admin/**` (built PDFs)
- `docs/manual/evidence/tenant-admin.md` (commands, timings, results)
  Do not edit shared chapters, scripts, styles or other role directories.

## Role facts

- Role codes: `HRIS-ROLE-002` (Tenant Admin)
- Demo account: `tenant.admin@example.com` (password `password`, see `prisma/seed.ts`)
- Default scope: `TENANT` (tenant `STC`; company `STC`)
- Permission tokens: 23 of 100 registered tokens
- Linked employee: `STC-00002`
- Coverage matrix: `node scripts/manual/coverage.mjs --role tenant-admin`
  Enumerate every reachable page and server action, plus gaps, before writing.
  Use the output for the "Reachable pages and actions" chapter and re-run it
  after product changes to refresh the manual.
- Build one role: `node scripts/manual/build.mjs --role tenant-admin`
  (or `make manual-build ROLE=tenant-admin`) writes
  `docs/manual/dist/tenant-admin/manual-tenant-admin-en.pdf` and
  `manual-tenant-admin-id.pdf`.
- Screenshots: the manifest is
  `docs/manual/src/roles/tenant-admin/screenshots.json` (schema in the shared
  screenshot conventions chapter). The supplementary manifest
  `docs/manual/src/roles/tenant-admin/screenshots-me-attendance.json` holds
  the desktop+mobile EN+ID `/me/attendance` captures for the session-only
  direct page, which is absent from the static coverage reachable/direct list.
  Run
  `node scripts/manual/capture.mjs --role tenant-admin --base-url http://localhost:3000`
  (or `--manifest docs/manual/src/roles/tenant-admin/screenshots-me-attendance.json`
  for the supplementary shot) against a frozen-clock seeded server, copy the
  produced WebP files into
  `docs/manual/src/roles/tenant-admin/assets/screenshots/<locale>/<viewport>/`,
  and reference committed assets with
  `src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"` so the
  deterministic rebuild needs no git-ignored cache. Prove capture determinism
  with `node scripts/manual/capture.mjs --self-test --role tenant-admin`.

## Role-specific boundaries

- Tenant Admin is tenant-scoped: it cannot cross into `TCN`/`TCL`, cannot grant
  a `GROUP` scope, and cannot impersonate (`hris.identity.impersonate` is not
  granted).
- Positions (`hris.position.*`) are out of scope: the Positions tab and
  `/api/v1/positions` are not reachable.
- `/me/attendance` and `/me/attendance/corrections` are direct session-only
  self-service pages for the linked employee; `/approvals` redirects to `/403`
  despite the CLI's static "unguarded" finding.
- Public career pages and `/api/v1/public` endpoints are documented in
  chapter 18; the Tenant Admin session is refused on candidate-only endpoints.

## Required chapters

Shared chapters are numbered `00`-`06`; role chapters start at `10`. Every
chapter must exist in `en/` and `id/` with matching heading anchors.

1. `10-role-overview.md` — H1 `{#tenant-admin-overview}`: who the role is, role
   codes, demo account, scope, what the role can and cannot do.
2. `11-pages-and-actions.md` — the coverage matrix: navigation map, permission
   matrix (granted and not granted), reachable pages including direct pages,
   server actions, APIs, coverage summary and 403 boundaries.
3. `12-workflows.md` — step-by-step daily tasks with numbered figures and
   callouts for warnings.
4. `13-troubleshooting.md` — role-specific errors, empty lists, validation,
   error codes and FAQ, linking to the shared [Common errors](#common-errors).
5. `14-glossary.md` — role-specific glossary entries via `::: glossary` and
   links to the shared [Glossary](#glossary).
6. `15-screen-reference.md` — field-by-field tour and states for every screen,
   including direct self-service and public career pages.
7. `16-tenant-capabilities.md` — tenant scope, configuration, workflow,
   hiring-portal, organization/master/document APIs, notifications/audit and
   service-only surfaces.
8. `17-index.md` — document map, route index, all 100 tokens with held status,
   error-code index and screenshot manifest.
9. `18-public-careers.md` — public career portal pages, API conventions,
   endpoint reference, errors and seeded baseline.

## Writing checklist

- Every figure has `alt` text, a caption and a committed asset source; every
  table has a caption and cell counts matching its header.
- Only seeded demo data appears in text and screenshots; never real names,
  emails, payroll values or credentials.
- Internal links use stable anchors (`#login`, `#glossary`, role anchors) and
  must resolve; the build fails on broken anchors or missing alt text.
- Use callouts (`note`, `tip`, `warning`, `danger`) instead of bare bold notes.
- Keep commands, routes and permission tokens in `code` formatting.
- Format owned Markdown and JSON with Prettier; do not leave `:::` directive
  lines indented or without blank-line separation around tables.

## Definition of done

- `node scripts/manual/coverage.mjs --role tenant-admin` has no unexplained gaps.
- `node scripts/manual/build.mjs --role tenant-admin` builds both PDFs without
  validation errors; check cover, TOC page numbers, running header/footer,
  figures, tables, callouts and glossary.
- Set `"status": "published"` in `role.json` only when both locales are
  complete, build both PDFs, commit the PDFs under
  `docs/manual/dist/tenant-admin/` and commit
  `docs/manual/evidence/tenant-admin.md`.
