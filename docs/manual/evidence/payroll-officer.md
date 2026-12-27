# W9.4 Payroll Officer manual — evidence

- Date: 2026-12-27
- Base: `main` @ `07c648e752cc9b4580e89b89c8e17e6e43f035ef`. The final delivery tip SHA is reported in the handoff.
- Role slice: W9.4 — `payroll-officer` (`HRIS-ROLE-004`, `payroll@example.com`, scope `COMPANY`); `role.json` status **published**
- Ownership path: `docs/manual/src/roles/payroll-officer/**`, `docs/manual/dist/payroll-officer/**`, `docs/manual/evidence/payroll-officer.md`.
- Diff vs base: only owned paths — role chapters/assets/manifest/role metadata, the two dist PDFs, and this evidence file. No scripts, shared chapters/styles/fonts, other roles, product code, tests, configs or `docs/hris/32` were modified.
- Environment: Node v24.24.0, npm 11.21.3, Playwright Chromium `/opt/chromium/chrome`, PostgreSQL 18 local cluster (`.manus/postgres`), dev database `next_boilerplate`, test database `next_boilerplate_test`.

## Delivered artifacts

| Area                                                                                               | Path                                                                                  | Notes                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EN chapters                                                                                        | `docs/manual/src/roles/payroll-officer/en/10-role-overview.md` … `17-index.md`        | 8 chapters, replaces the `01` skeleton                                                                                                                                                                        |
| ID chapters                                                                                        | `docs/manual/src/roles/payroll-officer/id/10-role-overview.md` … `17-index.md`        | Matching heading anchors, table/figure order and counts                                                                                                                                                       |
| Role metadata                                                                                      | `docs/manual/src/roles/payroll-officer/role.json`                                     | Status `published`; cover summary/audience finalised                                                                                                                                                          |
| Screenshot manifest                                                                                | `docs/manual/src/roles/payroll-officer/screenshots.json`                              | 25 shots: 15 base (desktop+mobile, EN+ID) + 10 annotated (desktop, EN+ID)                                                                                                                                     |
| Committed screenshots                                                                              | `docs/manual/src/roles/payroll-officer/assets/screenshots/<locale>/<viewport>/*.webp` | **100 tracked WebP files**, 2,752,520 bytes (2.9 MB); aggregate content SHA-256 `75da5eec7cac0bc81c1dea2f6214d1c161dec860f5f327f618bb35547f49f7f1`; figures reference these committed assets, never the cache |
| EN PDF                                                                                             | `docs/manual/dist/payroll-officer/manual-payroll-officer-en.pdf`                      | 87 pages, 7,839,020 bytes, 106 bookmarks, 16 figures, 57 tables                                                                                                                                               |
| ID PDF                                                                                             | `docs/manual/dist/payroll-officer/manual-payroll-officer-id.pdf`                      | 92 pages, 7,867,552 bytes, 106 bookmarks, 16 figures, 57 tables                                                                                                                                               |
| Evidence                                                                                           | `docs/manual/evidence/payroll-officer.md`                                             | this file                                                                                                                                                                                                     |
| Figure directives reference `src="assets/screenshots/<locale>/<viewport>/<name>[.annotated].webp"` |
| under the role assets directory. The ignored cache directories                                     |
| `.manus/manual/screenshots/payroll-officer` and                                                    |
| `.manus/manual/build/payroll-officer` were removed before the final                                |
| verification; the build consumes only committed assets and two consecutive                         |
| rebuilds are byte-identical.                                                                       |

### Screenshot determinism for a fixed seeded DB baseline

Determinism is defined on one unchanged seeded dev database baseline. The
recorded capture baseline was **tables=87 rowsum=1010 digest
`49173960e59bc2be`**. A later `make db-seed` re-seed regenerates ULIDs,
password hashes and timestamps, so the digest changes between seeds; the
screenshots are asserted against the recorded baseline, not across re-seeds.
Capture sequence on the fixed baseline:

```sh
make db-start && make db-migrate && make db-seed
TZ=UTC MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" \
  NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  npm run start
node scripts/manual/capture.mjs --role payroll-officer --base-url http://localhost:3000
node scripts/manual/capture.mjs --self-test --role payroll-officer
```

- Frozen-clock capture produced **80 image reports / 100 WebP files, 0 failed** in 115.5 s; one auth session row created by capture was deleted in `finally`; DB baseline before and after was identical (`tables=87 rowsum=1010 digest=49173960e59bc2be`).
- `node scripts/manual/capture.mjs --self-test --role payroll-officer` (started its own frozen-clock server): **PASS — 100 files compared, 100 identical SHA-256 hashes, 0 failed**, wall 312 s (log birth 05:08:20 → mtime 05:13:32 UTC); DB baseline identical before/after both runs and across both runs (`tables=87 rowsum=1010 digest=49173960e59bc2be`).
- All 100 self-test hashes were compared against the committed asset files: **0 mismatches, 0 missing**.
- Dashboard desktop hashes (same in both self-test runs and committed assets): EN `bff307ce273fc95f2cf473f17983abd9a03b4a7f87621527a15ec35cbf68bf57`, ID `5ad7a26a52e3d4ebfa78785ec138be45255b1163cfd71071a99b2c747eeba9eb`.
- `/reports/employee.headcount` has no committed screenshot: the frozen-clock preload (foundation-owned `scripts/manual/lib/frozen-clock.cjs`) subclasses `Date` without own static methods, and Next's date extension drops `Date.UTC`, so that report query errors only under the frozen-clock server. The page works normally without the preload and is documented field-by-field in chapter 15. `scripts/manual` was not modified (out of ownership).

## Table rendering check

Both PDFs render **57 numbered tables** (4 shared + 53 role tables) and **16 numbered figures**. The last role tables are **Table 53 = `Error codes (1 of 2)`** / **Table 54 = `Error codes (2 of 2)`**, **Table 55 = `Figure index`**, **Table 56 = `Screenshot manifest — base shots`**, **Table 57 = `Screenshot manifest — annotated desktop shots`** (ID: `Kode kesalahan`, `Indeks gambar`, `Manifes tangkapan layar`). Tables keep caption numbers in source order; figure captions number 1–16 in source order and match the figure index.

- Role-only literal `:::` leaks in the PDFs: **0**. The only `:::` text in either PDF is the intentional shared screenshot-conventions Markdown code example on page 14.
- Table cell-count audit command (role sources; output `tables 106 badRows 0`):

```sh
node -e "const fs=require('fs');let bad=0,tables=0;for(const loc of ['en','id'])for(const f of fs.readdirSync('docs/manual/src/roles/payroll-officer/'+loc).filter(x=>x.endsWith('.md'))){const ls=fs.readFileSync('docs/manual/src/roles/payroll-officer/'+loc+'/'+f,'utf8').split('\n');let i=0;while(i<ls.length){if(ls[i].startsWith('|')){const b=[];while(i<ls.length&&ls[i].startsWith('|'))b.push(ls[i++]);if(b.length>1){tables++;const n=b[0].split('|').length;for(const r of b.slice(1))if(r.split('|').length!==n){bad++;console.log(loc,f,n,r.split('|').length)}}}else i++}}console.log('tables',tables,'badRows',bad)"
```

- Every table directive has a blank line after its header and before its closing marker, so Prettier keeps tables intact; `npx prettier --check` passes on all role Markdown/JSON sources.

## Coverage matrix — zero unexplained gaps

Command: `node scripts/manual/coverage.mjs --role payroll-officer` (JSON also audited).

| Metric                                                                           | Value                                                                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Permission tokens granted                                                        | 21 of 100                                                                                              |
| Navigation groups / visible items                                                | 4 / 12 (8 sidebar + 4 account settings)                                                                |
| Reachable pages (CLI)                                                            | 17 (12 navigation targets + 5 direct routes)                                                           |
| Live reachable pages                                                             | 16; `/me/payslips` redirects to `/403` because it also requires `hris.self.read`                       |
| `/settings` redirect (separate, not a content page)                              | `/settings` → `/settings/profile`                                                                      |
| Reachable server actions                                                         | 13 of 102                                                                                              |
| Session/domain-checked actions usable                                            | 5 (`setLocale`, `updateProfileAction`, notification mark read/all, export download token)              |
| Missing role codes in registry                                                   | 0                                                                                                      |
| Demo account missing from seed                                                   | false                                                                                                  |
| Nav items without a page route                                                   | 0                                                                                                      |
| Unknown permission tokens (nav / page / action)                                  | 0 / 0 / 0                                                                                              |
| App pages without a permission token                                             | 8 (all session-guarded, explained in chapter 11)                                                       |
| Server actions without a literal token check                                     | 16 (domain-command or ownership checked, explained in chapter 11)                                      |
| Reachable pages not in navigation                                                | 5 (`/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/reports/[key]`) |
| Requested capability areas covered: payroll periods and runs, review and         |
| approval, finance handoff boundary, payout, payslips and printable view,         |
| post-final adjustments, report catalog (4 scoped reports), saved views, exports  |
| (Employee headcount only), notifications, approvals boundary, self-service       |
| profile/password/appearance/security/2FA, API surface, cannot-do list,           |
| FAQ/glossary/index. **Result: zero unexplained gaps.** The one live nuance       |
| (`/me/payslips` redirecting to `/403` without `hris.self.read`) is documented in |
| chapters 10, 11, 13 and 15.                                                      |

## Manual build and verification

| Step                       | Command                                                   | Result                                                                                                                                                                                     |
| -------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Coverage                   | `node scripts/manual/coverage.mjs --role payroll-officer` | 21 tokens, 4 groups/12 items, 17 pages, 13/102 actions, 0 unknown tokens, 0 missing codes                                                                                                  |
| Manual build               | `node scripts/manual/build.mjs --role payroll-officer`    | exit 0; EN 87 pages / ID 92 pages; 106 bookmarks each; 25,081 ms                                                                                                                           |
| Role verify (with rebuild) | `node scripts/manual/verify.mjs --role payroll-officer`   | exit 0; **1595 checks passed, 0 failed**; deterministic rebuild EN/ID byte-identical; 37 s                                                                                                 |
| All-role verify            | `node scripts/manual/verify.mjs`                          | exit 0; **7490 checks passed, 0 failed**; 34 s                                                                                                                                             |
| PDF internals              | `scripts/manual/lib/pdf.mjs` inspection                   | EN/ID A4, 106 bookmarks each, 16 embedded figures, 57 table captions, tagged structure, `lang`, Inter + Instrument Serif embedded, internal links only, normalized cover/header/footer/TOC |

### PDF internals check (payroll-officer)

| Check                                | EN                               | ID                               |
| ------------------------------------ | -------------------------------- | -------------------------------- |
| Pages                                | 87                               | 92                               |
| Bytes                                | 7,839,020                        | 7,867,552                        |
| Bookmarks                            | 106                              | 106                              |
| Figure captions / embedded images    | 16 / 16                          | 16 / 16                          |
| Table captions                       | 57                               | 57                               |
| Literal `:::` outside shared example | 0                                | 0                                |
| Metadata dates                       | `D:20260101000000+00'00'`        | `D:20260101000000+00'00'`        |
| Deterministic rebuild                | byte-identical (`216891bb982b…`) | byte-identical (`feafa7050ccb…`) |

## Repository gate, DB baseline, second test and E2E

### Exact gate

Command (run from repository root after `make env` created the git-ignored `.env` and `npm run db:generate` generated the Prisma client once):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

- **Measured run: exit 0, `GATE_SECONDS=268` (< 300 s target).**
- Breakdown: db-start/migrate/seed succeeded (`Seed complete: 100 permissions, 12 roles, 12 demo users`); lint passed (ESLint, `i18n OK: 3008 keys across en, id`, Prettier check clean, `tsc --noEmit`); Vitest **126 files / 1116 tests passed in 70.66 s**; `next build` compiled in 53 s + TypeScript 10.5 s + 53 static pages 590 ms.

### Second `make test` and identical 87-table dev DB counts

| Snapshot                  | Tables | Row sum | Digest             |
| ------------------------- | ------ | ------- | ------------------ |
| Before second `make test` | 87     | 1010    | `57d9729292277435` |
| After second `make test`  | 87     | 1010    | `57d9729292277435` |

- Second `make test`: **exit 0**, 126 files / 1116 tests passed, 128.79 s test duration, 130 s wall; snapshot via `scripts/manual/lib/db.mjs` `snapshotDatabase` matches identically before and after.
- PostgreSQL public table count: **87** before and after.

### `make test-e2e`

- Result: **exit 0**, 10 passed (wall 77 s, Playwright reported 1.3 m), 10 tests using 1 worker; uses `next_boilerplate_test` on port 3100. No server left running.

## Deviations and notes

1. **Status is `published`.** Both committed PDFs pass the generic `verify.mjs` internal checks and deterministic rebuild.
2. **Capture baseline is a fixed seeded state.** Screenshots are deterministic on the recorded `tables=87 rowsum=1010 digest=49173960e59bc2be` baseline; the gate `make db-seed` ran afterwards and produced `tables=87 rowsum=1010 digest=57d9729292277435`, which is expected because seed regenerates ULIDs/timestamps. The second `make test` left that post-gate digest unchanged.
3. **`/me/payslips` nuance.** Coverage lists it reachable/direct because the first guard `hris.payroll.payslip.read` is held, but the live page also requires `hris.self.read` (not held), so it redirects to `/403` and the sidebar item is hidden; documented explicitly.
4. **Finance sign-off boundary.** `HRIS-ROLE-004` lacks `hris.payroll.finance.signoff`, so the step is hidden and finalize waits for a finance actor; documented across chapters 10–16.
5. **Frozen-clock tooling limitation.** The foundation preload drops inherited `Date.UTC` under Next's date extension, so the `employee.headcount` report query errors only under the frozen-clock server; it works normally without the preload, is documented field-by-field, and has no committed screenshot. `scripts/manual` was not modified.
6. **Prettier table stability.** All role tables keep a blank line after the directive header and before the closing `:::` so Prettier does not absorb closing markers into table rows; `make lint` Prettier check passed and no `| ::: |` rows remain.
7. No product code, Prisma schema/migrations, shared manual scripts/styles, shared chapters, other role directories or `docs/hris/32` were modified.

## Reproduction

```sh
node scripts/manual/coverage.mjs --role payroll-officer
make env                         # if .env is absent
npm run db:generate              # if src/generated/prisma is absent
make db-migrate && make db-seed
TZ=UTC MANUAL_FIXED_TIME="2026-01-01T00:00:00.000Z" \
  NODE_OPTIONS="--require ./scripts/manual/lib/frozen-clock.cjs" \
  npm run start
node scripts/manual/capture.mjs --role payroll-officer --base-url http://localhost:3000
node scripts/manual/capture.mjs --self-test --role payroll-officer
node scripts/manual/build.mjs --role payroll-officer
node scripts/manual/verify.mjs --role payroll-officer
node scripts/manual/verify.mjs
```

## File inventory

| Path                                                               | Bytes                     |
| ------------------------------------------------------------------ | ------------------------- |
| `docs/manual/src/roles/payroll-officer/en/10-role-overview.md`     | 16,012                    |
| `docs/manual/src/roles/payroll-officer/en/11-pages-and-actions.md` | 45,984                    |
| `docs/manual/src/roles/payroll-officer/en/12-workflows.md`         | 24,501                    |
| `docs/manual/src/roles/payroll-officer/en/13-troubleshooting.md`   | 24,798                    |
| `docs/manual/src/roles/payroll-officer/en/14-glossary.md`          | 3,906                     |
| `docs/manual/src/roles/payroll-officer/en/15-screen-reference.md`  | 30,236                    |
| `docs/manual/src/roles/payroll-officer/en/16-payroll-lifecycle.md` | 29,172                    |
| `docs/manual/src/roles/payroll-officer/en/17-index.md`             | 18,248                    |
| `docs/manual/src/roles/payroll-officer/id/10-role-overview.md`     | 16,763                    |
| `docs/manual/src/roles/payroll-officer/id/11-pages-and-actions.md` | 47,865                    |
| `docs/manual/src/roles/payroll-officer/id/12-workflows.md`         | 25,898                    |
| `docs/manual/src/roles/payroll-officer/id/13-troubleshooting.md`   | 27,042                    |
| `docs/manual/src/roles/payroll-officer/id/14-glossary.md`          | 4,111                     |
| `docs/manual/src/roles/payroll-officer/id/15-screen-reference.md`  | 31,929                    |
| `docs/manual/src/roles/payroll-officer/id/16-payroll-lifecycle.md` | 30,348                    |
| `docs/manual/src/roles/payroll-officer/id/17-index.md`             | 18,244                    |
| `docs/manual/src/roles/payroll-officer/screenshots.json`           | 6,955                     |
| `docs/manual/src/roles/payroll-officer/role.json`                  | 1,167                     |
| `docs/manual/src/roles/payroll-officer/assets/screenshots/**`      | 100 WebP, 2,752,520 bytes |
| `docs/manual/dist/payroll-officer/manual-payroll-officer-en.pdf`   | 7,839,020                 |
| `docs/manual/dist/payroll-officer/manual-payroll-officer-id.pdf`   | 7,867,552                 |
| `docs/manual/evidence/payroll-officer.md`                          | this file                 |
