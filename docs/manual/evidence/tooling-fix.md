# W9.0b shared manual tooling fix — evidence

- Branch: `w9-0b-manual-tooling-fix` atop `bc9c90693f7f945c73784793f4c0fdd88f881382`
  (`docs(w9.0): clarify capture DB baseline digest semantics`).
- Scope: `scripts/manual/**`, `docs/manual/README.md`,
  `docs/manual/src/shared/{en,id}/06-screenshot-and-annotation-conventions.md`,
  `docs/manual/evidence/tooling-fix.md`, plus rebuilt `sample-role` PDFs under
  `docs/manual/dist/sample-role/` because the shared screenshot-conventions
  chapter changed. No product, Prisma, config or test files changed.

## What changed

### `scripts/manual/verify.mjs`

- Accepts `role.json` status `skeleton` or `published` for every role directory
  (the previous hardcoded `skeleton` requirement for slice roles is gone).
- Verifies every role generically: role metadata/title/summary/audience,
  catalog role codes + demo account, `conventions.md`, EN+ID chapters,
  `coverage.mjs --role <role> --json` consistency and optional
  `screenshots.json` schema/reachable-path validation.
- Published roles must ship committed EN+ID PDFs; skeleton roles may omit them
  (preview PDFs are still verified if present). Generic PDF checks derive the
  expected manual title, running header, headings, summary/audience, figure and
  table numbering/captions, alt text and images from that role's own package.
- Sample-specific assertions (Sample Role Manual title, sample chapters,
  figures/alt text, image dimensions) are scoped to `sample-role`.
- Generic internals checks cover `%PDF-`, A4 page boxes, outline/bookmarks,
  metadata/dates, shared EN+ID strings, running header/footer, TOC page numbers,
  tagged PDF/language, fonts, internal links, determinism rebuild when requested
  and PII.
- Default invocation checks all roles without rebuilding (fast, no redundant
  rebuild); explicit `--role <role>` runs the deterministic rebuild of committed
  PDFs unless `--no-rebuild` is passed (`--rebuild` forces it).
- Determinism dependency detection parses only structured figure directives and
  standalone image sources (`src="shot:..."` / `![...](shot:...)`); prose
  mentions of `shot:` are ignored. If a referenced capture asset is genuinely
  missing from `.manus/manual/screenshots`, the check fails loudly with the full
  missing list instead of silently skipping the rebuild.

### `scripts/manual/capture.mjs` + `scripts/manual/lib/frozen-clock.cjs`

- Browser time is frozen at `2026-01-01T00:00:00.000Z` with Playwright
  `context.clock.setFixedTime` (`--fixed-time` overrides it); timezone is `UTC`,
  locale `en-US`/`id-ID`, theme `light`, `color-theme=default`, colour scheme
  light and reduced motion.
- CSS animations/transitions and caret are disabled by an init script plus an
  injected style tag; `requestAnimationFrame` timestamps are accelerated so
  Recharts animations settle in two frames while preserving final pixels. The
  harness waits for network idle, fonts and decoded images, then waits for two
  identical consecutive frames before encoding WebP and hashes raw WebP bytes
  with SHA-256.
- Login session cleanup remains in a `finally` block; the DB baseline
  (all 87 public tables, row counts + row md5) is snapshotted before and after
  and any difference fails the run.
- `--self-test` captures the role twice into temp directories, compares all
  files (WebP + annotated WebP) by SHA-256, asserts identical DB baselines
  before/after each run and across runs, and cleans the temp directories. If
  the base URL is not serving an app, it starts `next start` (building first if
  `.next` is missing) on the requested local port with
  `scripts/manual/lib/frozen-clock.cjs` preloaded, so server-rendered wall-clock
  text such as `As of {time}` stays fixed. The server process group is stopped
  in `finally`.

### Documentation

- `docs/manual/README.md` and shared EN/ID screenshot conventions document the
  deterministic capture contract, preload usage, self-test command, and the
  generic `verify.mjs` behavior for skeleton/published roles.
- Rebuilt `docs/manual/dist/sample-role/manual-sample-role-{en,id}.pdf` after
  the shared convention chapter update.

## Verification results

### Final stage timings (full contract command)

The required command was run as separate measured stages in order on the final
workspace state (host was loaded; the combined wall time was still under the
300 s quality-gate timeout):

```sh
node scripts/manual/verify.mjs
node scripts/manual/verify.mjs --role sample-role
node scripts/manual/capture.mjs --self-test --role sample-role
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
make test
make test-e2e
```

| Stage                                                            | Exit  | Wall time           |
| ---------------------------------------------------------------- | ----- | ------------------- |
| `node scripts/manual/verify.mjs`                                 | 0     | 1 s                 |
| `node scripts/manual/verify.mjs --role sample-role`              | 0     | 4 s                 |
| `node scripts/manual/capture.mjs --self-test --role sample-role` | 0     | 28 s                |
| Gate (`make db-start && ... && npm run build`)                   | 0     | 130 s (< 300 s)     |
| Second `make test`                                               | 0     | 65 s                |
| `make test-e2e`                                                  | 0     | 45 s                |
| **Combined total**                                               | **0** | **273 s (< 300 s)** |

The exact combined contract command was then re-run verbatim in one shell:

```sh
node scripts/manual/verify.mjs && node scripts/manual/verify.mjs --role sample-role && node scripts/manual/capture.mjs --self-test --role sample-role && make db-start && make db-migrate && make db-seed && make lint && make test && npm run build && make test && make test-e2e
# exit 0 in 215 s (< 300 s quality-gate timeout; an earlier loaded run took 293 s)
```

### Verify commands

```sh
node scripts/manual/verify.mjs
# exit 0 — verify: 793 checks passed, 0 failed

node scripts/manual/verify.mjs --role sample-role
# exit 0 — verify: 627 checks passed, 0 failed

node scripts/manual/verify.mjs --role employee
# exit 0 — verify: 80 checks passed, 0 failed (skeleton, no committed PDFs)

node scripts/manual/verify.mjs --role auditor --no-rebuild
# exit 0 — verify: 80 checks passed, 0 failed (skeleton)
```

Generic published-role proof (temporary local test, reverted so no role
package change remains): set `platform-admin` to `published`, build both PDFs,
run `node scripts/manual/verify.mjs --role platform-admin` →

```text
verify: 509 checks passed, 0 failed
ok - platform-admin deterministic rebuild en byte-identical (…)
ok - platform-admin deterministic rebuild id byte-identical (…)
```

### Deterministic capture self-test

```sh
node scripts/manual/capture.mjs --self-test --role sample-role
# exit 0 (28 s)
# self-test run 1: 6 image(s), 0 failure(s),
#   db before=tables=87 rowsum=1012 digest=1951fdaa1fcb35f7
#   after=tables=87 rowsum=1012 digest=1951fdaa1fcb35f7
# self-test run 2: 6 image(s), 0 failure(s),
#   db before=tables=87 rowsum=1012 digest=1951fdaa1fcb35f7
#   after=tables=87 rowsum=1012 digest=1951fdaa1fcb35f7
# self-test db baseline identical before/after and across runs:
#   tables=87 rowsum=1012 digest=1951fdaa1fcb35f7
# self-test: 12 file(s) compared, 12 identical SHA-256 hash(es), 0 failed
# self-test: PASS
```

Both consecutive runs produced identical raw SHA-256 hashes (6 WebP + 6
annotated WebP, identical across both runs):

| File (under `<role>/<locale>/<viewport>/`) | SHA-256                                                            |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `en/desktop/dashboard.webp`                | `dd5116b876258db4b2437bbfb220572d55c95ae91034f8bffc9516557ff86bb7` |
| `en/desktop/dashboard.annotated.webp`      | `45c0e1735b91ebe24db839b73a72aeb45e4194ef6052c25bbec30ec6e54f2bce` |
| `en/desktop/my-profile.webp`               | `40d1fcd53a97e68bc975b1709bf98ccfc0aaaa91a03f626d5c0d61a0ab2c8ef7` |
| `en/desktop/my-profile.annotated.webp`     | `b8266e74f08feeff86024cdf8bac1326e6b3514325654e319557bdbd81a182bf` |
| `en/mobile/dashboard.webp`                 | `10b8dfa35b36248fe73e742181467021d33db105b44037d9fab16656c713d490` |
| `en/mobile/dashboard.annotated.webp`       | `054100934fefbcacafce07d3cc65c8301f13004bf37794dad63c1a58c1c2499d` |
| `id/desktop/dashboard.webp`                | `a432da8fabd36e0603da4dfee530d4f1a14baa4336b75ef6158e1ab19939192b` |
| `id/desktop/dashboard.annotated.webp`      | `119c6354abba7a654be87b9163254a55ad97c2f5e1544c0fa1f5f9158968a6d5` |
| `id/desktop/my-profile.webp`               | `e6e07f7fe55ef80e1538ea61f2934d4de2f37d02ef55fdac2c8e65cca26e1a32` |
| `id/desktop/my-profile.annotated.webp`     | `f126def49c96a711422d55146253ad6428190f232c89965dd85ef6c59b607ec9` |
| `id/mobile/dashboard.webp`                 | `62b8e48c54e6a2d7bf5632050fddefe22f9a3dfc44390c0b45b581f4afb47c87` |
| `id/mobile/dashboard.annotated.webp`       | `a384046f04cc00ee79fae7cbc796b69e4361b16f8c8e4877d885ecbd98517b0d` |

`scripts/manual/lib/frozen-clock.cjs` preload sanity check:

```sh
NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z \
  node -e 'console.log(new Date().toISOString(), Date.now())'
# 2026-01-01T00:00:00.000Z 1767225600000
```

### Gate

Exact gate command (environment prerequisites in the sandbox: ignored `.env`
created with `make env` and git-ignored Prisma client generated with
`npm run db:generate`; no tracked config changed):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- Exit code `0`, elapsed **130 s (< 300 s)**.
- `make db-start`: postgres ready on `127.0.0.1:5432`.
- `make db-migrate`: no pending migrations.
- `make db-seed`: `Seed complete: 100 permissions, 12 roles, 12 demo users.`
- `make lint`: ESLint passed, i18n `3008 keys across en, id`, Prettier matched,
  `tsc --noEmit` passed.
- `make test`: `126 passed (126)` test files, `1116 passed (1116)` tests,
  duration `59.35 s`.
- `npm run build`: Next.js 16.4.6 production build compiled successfully
  (`Compiled successfully in 43s`, TypeScript finished in `5.5s`).

DB baseline snapshots (`tables`, row sum, row-content digest, 87-table count
hash):

| Point                                                        | Snapshot                                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Before final gate (identical before/after capture self-test) | `tables=87 rowsum=1012 digest=1951fdaa1fcb35f7`                         |
| After final gate + tests/E2E                                 | `tables=87 rowsum=1012 digest=1e4b63ccb5cd5a52 counts=ab8be2cf40a878fb` |
| Before second `make test` verification run                   | `tables=87 rowsum=1012 digest=1e4b63ccb5cd5a52 counts=ab8be2cf40a878fb` |
| After second `make test` verification run                    | `tables=87 rowsum=1012 digest=1e4b63ccb5cd5a52 counts=ab8be2cf40a878fb` |

`make db-seed` regenerates password hashes/timestamps, so the row-content
digest changes across a seed; all 87 table row counts are identical before and
after the second `make test`.

Second `make test`:

```sh
make test
# exit 0, 65 s wall (Vitest 64.58 s)
# Test Files  126 passed (126)
# Tests       1116 passed (1116)
# Independent confirmation run: 57.65 s with identical before/after snapshot
# tables=87 rowsum=1012 digest=1e4b63ccb5cd5a52 counts=ab8be2cf40a878fb
```

E2E:

```sh
make test-e2e
# exit 0, 45 s wall; 10 passed (44.2s) on next_boilerplate_test port 3100
```

## Notes and limits

- `capture.mjs` still only issues read-only GET navigations after a single
  sign-in; the auth session row is deleted in `finally` (tracking pre-existing
  session IDs so cleanup also runs when a capture or login fails).
- The self-test starts its own production server only when `--base-url` is not
  already healthy; an already-running server still gets browser clock freezing,
  while server-side wall-clock fields require loading `frozen-clock.cjs`
  (`NODE_OPTIONS=--require ...`) or using the self-test-managed server.
- Default `verify.mjs` checks all roles without a deterministic rebuild; pass
  `--role <role>` (or `--rebuild`) for the byte-identical rebuild comparison,
  and `--no-rebuild` to skip it for an explicit role.

## W9.0c — FixedDate static Date methods (preload fix)

- Base: `72166cdae681d22216ee2ff899797761cdb28ac7` (`main`).
- Scope: `scripts/manual/lib/frozen-clock.cjs` only, plus this note. No product,
  Prisma, config, test, role or shared-chapter files changed.

### Root cause and change

- `class FixedDate extends RealDate` only overrode `static now()`. In the Next
  server/production runtime the inherited statics were not reachable, so
  `Date.UTC(...)` in `src/lib/attendance/time.ts` (`parseDateOnlyString`) threw
  `TypeError: Date.UTC is not a function` on `/me/attendance`, and report pages
  such as `/reports/employee.headcount` rendered the error boundary during
  captures.
- `FixedDate` now defines explicit own static `UTC(...args)` and
  `parse(...args)` delegating to `RealDate.UTC` / `RealDate.parse`. The static `now()` still returns the frozen `MANUAL_FIXED_TIME` (default
  `2026-01-01T00:00:00.000Z`), and the constructor still freezes zero-argument
  `new Date()` while forwarding explicit arguments.

### Verification results

- Node preload smoke (`NODE_OPTIONS=--require ./scripts/manual/lib/frozen-clock.cjs`):
  `typeof Date.UTC/parse === "function"`, `Date.UTC(2024,0,1) === 1704067200000`,
  `Date.parse("2024-01-01T00:00:00Z")` finite,
  `new Date().toISOString() === "2026-01-01T00:00:00.000Z"`.
- Preloaded `next start` on `:3000` (`TZ=UTC`, `MANUAL_FIXED_TIME=2026-01-01T00:00:00.000Z`):
  authenticated employee `GET /me/attendance` returned `200` with `2026-01-01`
  visible (EN and ID locales) and no `Date.UTC` error. Authenticated platform
  admin `GET /reports/employee.headcount` returned `200` with the report heading
  (`Employee headcount` / `Jumlah karyawan`) and no error-boundary markers; the
  server log had no errors. (`/reports/employee-headcount` is not a catalog key;
  the route uses the catalog key `employee.headcount`.)
- `node scripts/manual/capture.mjs --self-test --role sample-role`: exit 0 in
  37 s; 12/12 files had identical SHA-256 hashes across two consecutive runs,
  and the DB baseline was identical before/after and across runs:
  `tables=87 rowsum=1012 digest=b591e7fd87f94918`.
- `node scripts/manual/verify.mjs --role sample-role`: exit 0 in 8 s —
  `verify: 627 checks passed, 0 failed`.
- Gate `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`:
  exit 0 in **298 s (< 300 s)** with host load average ~13–20. `make lint` passed
  (i18n 3008 keys), `make test` 126 files / 1116 tests in 76.37 s; the Next production build compiled in 79 s plus TypeScript 15.9 s. An earlier run under heavier
  host load (~29) also exited 0 but took 544 s. Final exact-gate re-run on the
  committed tree: exit 0 in **293 s (< 300 s)** at host load ~17–22 (`make test`
  139.06 s; build 87 s + TypeScript 9.5 s).
- Second `make test`: exit 0 in 85 s (126 files / 1116 tests); snapshots before
  and after were identical: `tables=87 rowsum=1012 digest=b591e7fd87f94918`.
- `make test-e2e`: exit 0 in 46 s — 10 passed (44.3 s) on the test database.
- Full verification chain (gate → preload smoke → capture self-test → `verify.mjs --role sample-role` → `make test-e2e`) re-run verbatim under `/bin/sh` with the quoted `NODE_OPTIONS` value: exit 0 in 268 s.
- Blocked-findings rerun with no leftover server (port 3000 free): `node scripts/manual/capture.mjs --self-test --role sample-role` exited 0 in 29 s after starting its own fresh preloaded server — 12/12 identical SHA-256 hashes, DB baseline `tables=87 rowsum=1021 digest=57dfdf87d866f5a2` unchanged before/after and across runs.
- Second `make test` rerun on the idle workspace: exit 0 in 107 s (126 files / 1116 tests); snapshots before and after identical (`tables=87 rowsum=1021 digest=57dfdf87d866f5a2`).
