# STC HRIS Role Manuals

Foundation for the role manual series (slice **W9.0**). The generator turns
Markdown sources under `docs/manual/src/` into A4 PDFs using Chromium's
`page.pdf` — no TeX toolchain. Every role manual shares the same cover,
table of contents, running header/footer, typography, fonts and PDF metadata.

| Role slice | Role id            | Demo account                 |
| ---------- | ------------------ | ---------------------------- |
| W9.1       | `platform-admin`   | `platform@example.com`       |
| W9.2       | `tenant-admin`     | `tenant.admin@example.com`   |
| W9.3       | `hr-admin`         | `hrd@example.com`            |
| W9.4       | `payroll-officer`  | `payroll@example.com`        |
| W9.5       | `recruiter`        | `recruiter@example.com`      |
| W9.6       | `hiring-manager`   | `hiring.manager@example.com` |
| W9.7       | `manager`          | `manager@example.com`        |
| W9.8       | `employee`         | `employee@example.com`       |
| W9.9       | `finance-analyst`  | `finance@example.com`        |
| W9.10      | `attendance-admin` | `attendance@example.com`     |
| W9.11      | `auditor`          | `auditor@example.com`        |
| W9.12      | `hr-head`          | `hr.head@example.com`        |

All demo accounts use the password `password` from `prisma/seed.ts`.
`sample-role` is the foundation proof role, not a product role.

## Layout

```
docs/manual/
  README.md                      this file
  evidence/foundation.md         W9.0 commands, timings, results
  evidence/tooling-fix.md        W9.0b shared verify/capture tooling fixes
  evidence/<role>.md             written by each role slice
  src/
    shared/
      fonts/                     Inter + Instrument Serif (OFL, committed)
      styles/manual.css          shared print stylesheet
      en/00-cover.md … 06-*.md   shared chapters (English)
      id/00-cover.md … 06-*.md   shared chapters (Bahasa Indonesia)
    roles/
      <role>/role.json           metadata, status (skeleton|published)
      <role>/conventions.md      slice ownership + role-specific rules
      <role>/en/*.md             role chapters (English, numbered 10+)
      <role>/id/*.md             role chapters (Bahasa Indonesia)
      <role>/assets/             committed images (optional)
      <role>/screenshots.json    capture manifest (optional)
  dist/<role>/manual-<role>-en.pdf
  dist/<role>/manual-<role>-id.pdf

scripts/manual/
  build.mjs                      Markdown -> HTML -> PDF generator
  capture.mjs                    screenshot + annotation harness
  coverage.mjs                   completeness matrix CLI
  verify.mjs                     PDF internals / determinism / PII checks
  lib/{roles,markdown,pdf,db}.mjs shared modules
  lib/frozen-clock.cjs           optional fixed-time preload for captures

.manus/manual/                   ignored cache (screenshots, HTML, intermediates)
```

## Commands

Run from the repository root. Optional env:
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` overrides the Chromium binary (defaults to
`/opt/chromium/chrome` when present, otherwise Playwright's bundled browser).

```sh
# Build one role manual (both EN and ID PDFs) — works for any role directory
make manual-build ROLE=sample-role
node scripts/manual/build.mjs --role employee --locale en --out /tmp/manual

# Build every published role (role.json "status": "published")
make manual-build-all
node scripts/manual/build.mjs --all

# Verify all role packages: source layout + published PDFs, determinism, PII
make manual-verify
node scripts/manual/verify.mjs
# Verify one role (skeleton or published)
node scripts/manual/verify.mjs --role sample-role
node scripts/manual/verify.mjs --role employee

# Enumerate reachable pages/actions and gaps for a role
make manual-coverage ROLE=platform-admin
node scripts/manual/coverage.mjs --role platform-admin --json

# Capture screenshots for a role (app must be running with seeded demo data)
make manual-capture ROLE=sample-role
node scripts/manual/capture.mjs --role sample-role --base-url http://localhost:3000
# Prove deterministic captures: two runs, identical SHA-256 hashes + DB baseline
node scripts/manual/capture.mjs --self-test --role sample-role

# npm equivalents
npm run manual:build -- --role sample-role
npm run manual:build:all
npm run manual:verify
npm run manual:coverage -- --role sample-role
npm run manual:capture -- --role sample-role
```

`--all` only builds roles whose `role.json` has `"status": "published"`.
Explicit `--role <id>` builds any role, including `skeleton` roles, so a slice
author can preview work in progress without publishing it. `verify.mjs`
accepts `role.json` status `skeleton` or `published` for every role: skeleton
packages are checked for source/manifest consistency and may omit committed
PDFs (or preview PDFs if present), while published packages must ship both
committed PDFs and pass the full generic PDF/content/determinism checks.

## Outputs and PDF internals

- Output paths: `docs/manual/dist/<role>/manual-<role>-en.pdf` and
  `manual-<role>-id.pdf` (override with `--out <dir>`).
- Page size: A4 (595 × 842 pt) from `@page { size: 210mm 297mm; }` with
  24/18/22/18 mm margins.
- Cover page, then a table of contents with dotted leaders and page numbers,
  then chapters starting on new pages.
- Running header: manual title on the left, `role · locale · base version` on
  the right. Footer: `STC HRIS · role` and `Page X of Y` / `Halaman X dari Y`.
- Bookmarks/outline are generated from every `h1`/`h2` heading; the TOC page
  numbers are resolved from the PDF outline in a second pass, so they match
  the bookmarks exactly.
- Fonts: Inter (body/headings) and Instrument Serif (cover) are embedded from
  the local OFL files in `src/shared/fonts/`; no network access is required at
  build time. Header/footer templates use Chromium's fallback sans-serif.
- Figures and tables are numbered automatically (`Figure 1 — …`,
  `Table 1 — …`) with captions; images carry alt text into the tagged PDF.
- Metadata (`Title`, `Author`, `Subject`, `Keywords`, `CreationDate`,
  `ModDate`, `/ID`) is written deterministically via an incremental PDF
  update. Rebuilds are byte-identical.
- Internal links become PDF link annotations; broken anchors fail the build.

## Authoring syntax

Chapters are Markdown files named `NN-name.md`. Shared chapters `00-06` are
common to every role; role chapters start at `10-`. Headings are `#`/`##`/`###`
(level 1 chapter title; level 2 sections appear in the TOC). Give shared and
cross-referenced headings an explicit anchor:

```md
# Logging in {#login}

## Sign-in steps {#sign-in-steps}
```

Inline syntax: paragraphs, **bold**, _italic_, `code`, links
(`[text](#anchor)` or https URLs), ordered/unordered lists, tables, fenced
code, blockquotes and horizontal rules. Directives:

```md
::: callout {type="warning" title="No real data"}
Callout body. Types: note, tip, warning, danger.
:::

::: figure {#fig-dashboard src="shot:sample-role/en/desktop/dashboard" alt="Dashboard with summary cards" caption="Dashboard overview"}
:::

::: table {#accounts caption="Seeded demo accounts"}

| Role     | Email                |
| -------- | -------------------- |
| Employee | employee@example.com |
| :::      |

::: glossary
Access scope :: The records a user may touch.
:::
```

Figures require `alt` (build fails without it). Images resolve relative to
the chapter, the role directory, the role `assets/` folder, shared and
`src/`; or via `shot:<role>/<locale>/<viewport>/<name>` from the capture
cache. Standalone `![alt](src "caption")` images also become numbered figures.

## How a role slice adds content

Role slices are file-isolated. A slice owns **only**:

- `docs/manual/src/roles/<role>/**`
- `docs/manual/dist/<role>/**`
- `docs/manual/evidence/<role>.md`

The foundation owns `scripts/manual/**`, shared chapters/styles/fonts, the
build wiring and every other role directory. Do not edit shared files; open a
change against the foundation if a shared chapter needs work.

1. Read `docs/manual/src/roles/<role>/conventions.md` and the sample role
   chapters (`docs/manual/src/roles/sample-role/`).
2. Run the coverage matrix and paste/expand it into `11-pages-and-actions.md`:
   ```sh
   node scripts/manual/coverage.mjs --role <role>
   ```
3. Write the required chapters in both locales (`10-role-overview.md`,
   `11-pages-and-actions.md`, `12-workflows.md`, `13-troubleshooting.md`,
   optional `14-glossary.md`). Keep heading anchors identical across `en/`
   and `id/`.
4. For screenshots, add `docs/manual/src/roles/<role>/screenshots.json`, run
   the capture harness against the seeded demo app (dev or test DB), then
   reference `shot:<role>/<locale>/desktop/<name>` / `orig` or `.annotated`.
   The committed assets are only needed if the slice wants offline builds.
5. Build and inspect:
   ```sh
   node scripts/manual/build.mjs --role <role>
   ```
   Check cover, TOC page numbers, header/footer, figures, tables, callouts,
   glossary, links and text selectability in both PDFs.
6. Record commands, timings and results in `docs/manual/evidence/<role>.md`.
7. Set `"status": "published"` in `role.json`, run
   `make manual-build-all`, and commit the PDFs under
   `docs/manual/dist/<role>/`. Because the build is deterministic, rebuilding
   the same sources reproduces the committed bytes.

## Screenshot harness and annotations

`scripts/manual/capture.mjs` signs in with the role's seeded demo account
through the auth API (falling back to the login form), fixes `theme=light`,
`color-theme=default`, `locale`, `timezone=UTC` and the browser clock
(`2026-01-01T00:00:00.000Z`, override with `--fixed-time`), disables CSS
animations/transitions and the caret, waits for network idle, fonts, decoded
images and stable consecutive frames, and visits the read-only pages listed in
the manifest. It writes optimised WebP images into the ignored cache:

```
.manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.webp
.manus/manual/screenshots/<role>/<locale>/<viewport>/<name>.annotated.webp
```

Viewports are `desktop` 1440×900 and `mobile` 390×844; locales are `en` and
`id`. Manifest schema (`docs/manual/src/roles/<role>/screenshots.json`):

```json
{
  "role": "<role>",
  "shots": [
    {
      "name": "dashboard",
      "path": "/dashboard",
      "viewports": ["desktop", "mobile"],
      "locales": ["en", "id"],
      "annotations": [
        { "type": "box", "x": 304, "y": 32, "w": 1088, "h": 72, "label": "1" },
        { "type": "arrow", "from": [640, 420], "to": [420, 300], "label": "2" },
        { "type": "label", "x": 1090, "y": 470, "text": "Self-service fields" }
      ]
    }
  ]
}
```

Annotations are applied by the harness with SVG overlays — never edit images
by hand. Coordinates are image pixels at device scale factor 1. The harness
only performs GET navigations after sign-in. Signing in creates an auth session
row; in a `finally` block the harness deletes every session row it created via
Prisma (tracked by session id before/after sign-in, so this also holds when a
capture fails) and then asserts the database baseline is unchanged. With
`DATABASE_URL` set, it snapshots every public table (row count + row md5)
before capture, prints the before/after digests and exits non-zero if any table
differs after cleanup. The seeded dev database has 87 tables and an identical
row-md5 digest before and after a capture run (the row sum and digest are
recorded in each tooling evidence report and change between re-seeds because
seed regenerates password hashes and timestamps). Pass `--no-db-check` when
capturing against a remote URL without a reachable database. Screenshots must
contain only seeded demo data.

`node scripts/manual/capture.mjs --self-test --role sample-role` captures the
role twice into temporary directories and asserts both runs produce identical
raw SHA-256 hashes for every image (WebP and annotated WebP), the DB baseline is
identical before/after each run and across runs, and the login session cleanup
has removed every session row created by the harness. When `--base-url` is not
already serving an app, the self-test starts a local production server with
`scripts/manual/lib/frozen-clock.cjs` preloaded so server-rendered wall-clock
values such as `As of {time}` stay fixed between runs; load the same preload
with `NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs"` and
`MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z` for a manually started server.

## Verification

`node scripts/manual/verify.mjs` checks the foundation contract for every role
directory by default (or one role with `--role <role>`):

- source layout: shared chapters in EN+ID, fonts/OFL files, stylesheet, every
  role package (`role.json` with status `skeleton` or `published`, EN+ID
  titles/summary/audience, catalog role codes/demo account, `conventions.md`,
  EN+ID chapters), sample manifest, README and evidence;
- manifest/coverage consistency: `coverage.mjs --role <role> --json` metadata
  matches the package; optional `screenshots.json` has valid shots, annotations
  and reachable paths for that role;
- published PDFs: both committed dist PDFs exist; generic internals checks
  (`%PDF-`, A4 page boxes, page count, outline/bookmarks with in-range pages,
  metadata/Title matching the role's manual title, deterministic dates, shared
  EN+ID strings, role headings/summary/audience/figures/tables derived from
  that role's actual source, running header/footer, TOC page numbers matching
  every bookmark, embedded images/alt text for that role's figures, tagged
  structure/language, embedded Inter and Instrument Serif fonts, internal
  links only); skeleton roles skip PDF requirements unless preview PDFs exist;
- sample-specific assertions (Sample Role Manual title, sample chapters,
  figures/alt text, image sizes) remain scoped to `sample-role`;
- PII hygiene: only seeded demo emails, no secrets/database URLs/tokens/phone
  numbers;
- determinism: explicit `--role <role>` runs a deterministic rebuild of roles
  with committed PDFs into a temp directory and compares byte-for-byte (`--no-rebuild`
  skips it; default all-role verification skips the redundant rebuild for speed,
  while the verification run also checks `--role sample-role`). The rebuild guard
  parses only actual figure/standalone-image `shot:` sources (not prose mentions)
  and fails loudly with the missing list if a referenced capture asset is absent.

## Troubleshooting

- **`Missing .../fonts/...`** — keep the OFL woff2 files committed under
  `docs/manual/src/shared/fonts/`; the build inlines them as data URIs.
- **Chromium missing** — set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` or install
  Playwright's Chromium (`npx playwright install chromium`). The repo's
  container ships `/opt/chromium/chrome`.
- **`Screenshot "shot:…" not found`** — run the capture harness first or point
  the figure at a committed asset.
- **Capture redirects to `/403`** — the demo account cannot reach that page;
  use the coverage matrix to pick reachable pages for that role.
- **Broken internal link / missing alt** — the build fails with the chapter
  name; fix the anchor or add `alt`.
- **Prettier/ESLint gate** — run `make format` for Markdown/JSON formatting;
  `make lint` runs Prettier, ESLint, i18n and typecheck.
