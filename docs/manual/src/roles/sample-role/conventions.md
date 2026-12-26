# Sample role manual conventions (W9.0)

The Sample Role is the foundation's proof role: it exercises every shared
feature (cover, TOC, running header/footer, numbered figures and tables,
callouts, glossary, internal links, alt text) without depending on a running
application. Role slices copy this structure; they do not edit it.

## Role facts

- Role codes: `HRIS-ROLE-008` (reuses the seeded Employee account)
- Demo account: `employee@example.com` (password `password`)
- Default scope: `OWN`
- Status: `published` — both locales are committed under
  `docs/manual/dist/sample-role/`.
- Coverage matrix: `node scripts/manual/coverage.mjs --role sample-role`

## Chapters

- `en/10-sample-overview.md` and `id/10-sample-overview.md` — overview,
  capabilities table, demo account.
- `en/11-sample-workflow.md` and `id/11-sample-workflow.md` — steps, numbered
  figure, annotated panel, callouts.
- `en/12-sample-glossary.md` and `id/12-sample-glossary.md` — role glossary.
- `assets/sample-dashboard.png` and `assets/sample-annotated-panel.png` —
  committed wireframes so the sample builds offline.
- `screenshots.json` — example capture manifest used to demonstrate the
  harness and annotation manifests. The sample PDFs use the committed assets,
  not the capture cache.

## Verification

- `node scripts/manual/build.mjs --role sample-role` rebuilds both PDFs.
- `node scripts/manual/verify.mjs` checks PDF internals, determinism, source
  layout and PII hygiene against this role.
