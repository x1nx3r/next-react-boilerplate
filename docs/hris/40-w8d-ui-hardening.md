# W8.D Accessibility, i18n and permission-aligned UI hardening

Slice W8.D on branch `w8-d-ui-a11y-hardening`, rebased onto main
`5477b504e9b237b132e38d767087615d2221f4bc` (W8.C data-integrity and W8.E docs
merged after W8.A; all prior feature slices merged). The rebase onto W8.C/W8.E
applied cleanly with no overlapping W8.D files; the earlier
`attendance-navigation-w2-6.test.ts` conflict resolution from the W8.A rebase
(main's `vi.useFakeTimers()` clock stabilization plus W8.D navigation
assertions) is preserved. Earlier round commit SHAs quoted in prior drafts
refer to pre-rebase history and are superseded by the rebased branch history.
The final branch tip SHA is reported in the delivery handoff (a Git commit
cannot embed the SHA of the commit that contains it), matching the W2.6
evidence convention. `docs/hris/32` is untouched and `tests/e2e` is untouched.

**i18n key authorization (contract amendment, Round 7):** the target contract
explicitly authorizes adding `common.pagination`, `common.breadcrumb` and
`common.pageNumber` (en+id) for landmark and active-page labels. The key set
is 3,008 total with **all 3,005 baseline keys preserved unchanged**, en/id
parity, valid ICU and no duplicates; the enforcement test hashes the
3,005-key baseline subset and asserts the 3 authorized keys are the only
additions.

## Audit probes

Read-only probes over `src/app/(app)`, `src/components`, `src/config` and
`src/messages`:

```sh
# one h1 via PageHeader and no raw h1
grep -rn "<h1" src/app/"(app)" src/components
# lucide imports and raw palette classes
grep -rn "lucide" src tests
grep -rnE "(bg|text|border|ring|from|to|via)-(red|orange|amber|yellow|green|blue|slate|gray|white|black)-?[0-9]*" src/app/"(app)" src/components
# status enums rendered without translation
grep -rnE ">\s*\{[a-zA-Z0-9_.?]+\.(status|dayStatus|correctionType|stage|runType)\s*\}<" src/app/"(app)" src/components
# dialog titles/descriptions, aria labels on non-interactive nodes
# every page has a loading.tsx and error.tsx in its segment or an ancestor
# navigation permission tokens compared with each page guard and data query
```

Findings fixed (each was verified by a unit test or contract test):

| Area                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nav vs page guards     | `/me/payslips` showed for `hris.self.read` only while the page requires `self.read` + `payroll.payslip.read`; `/exports` showed for `report.export` or `audit.read` while the page also requires `report.view`; `/attendance` showed for `schedule.manage`/`site.manage` while the page and queries require `attendance.read`; `/performance` and `/performance/team` showed for manage/calibrate/assessor tokens while the data queries require `cycle.read`.                                                                                                                            | `src/config/navigation.ts` gained conjunctive `permissionGroups` (every group needs one token) alongside OR `permissions`; the four items mirror their page guards. `performance/page.tsx`, `performance/cycles/[id]/page.tsx` and `performance/team/page.tsx` now require `cycle.read` as their queries do, removing 403/error dead links.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Nav vs page guards     | `/attendance/corrections` linked to the correction decision page for readers without `hris.attendance.correction.approve`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Review column and link are gated by `canDecide` and only shown for `PENDING` rows (`attendance/corrections/page.tsx`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Nav vs page guards     | Hiring pipeline/interviews/offers linked to candidate detail without `candidate.read`; candidate detail linked to vacancy detail without `vacancy.read`.                                                                                                                                                                                                                                                                                                                                                                                                                                  | Cross-module links render as plain text when the target read token is absent (`hiring/pipeline`, `hiring/interviews`, `hiring/offers`, `hiring/candidates/[id]`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Misleading empty state | `/payroll/adjustments` rendered an empty adjustments card and a duplicate "no adjustments" block when the actor only held `hris.payroll.adjust`.                                                                                                                                                                                                                                                                                                                                                                                                                                          | The list card is omitted entirely when `hris.payroll.adjustment.read` is absent; only the create action remains.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Dialog/aria            | `DialogContent`/`DialogFooter`/`SheetContent` close controls and `PaginationPrevious`/`Next` labels used hardcoded English; mobile sidebar title/description/toggle and rail were English; theme/locale menus exposed selection only through an `aria-hidden` check icon; Spinner's `role=status` lived on an icon that Altics renders `aria-hidden`, so its label was never announced.                                                                                                                                                                                                   | Close/toggle/open-menu/loading/previous/next labels come from existing `common.*` keys; theme and locale menus use `DropdownMenuRadioGroup`/`RadioItem` (`aria-checked`); Spinner wraps the icon in a `role=status` span with the localized label.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Focus/state            | Active sidebar/settings links, status/filter chips and pagination pages were conveyed visually only; `aria-label` sat on role-less `div`s; approvals detail used `h3` directly under the page `h1`; the hiring candidate detail timeline used `h3` whose only preceding `h2` was inside a conditional profile block, so heading order skipped `h1 -> h3` when the profile had no entries.                                                                                                                                                                                                 | `aria-current="page"` on active nav/filter/pagination links, `role="group"` on filter/selector groups, decorative active bullets `aria-hidden`, approvals timeline headings changed to `h2`, and hiring candidate timelines changed to `h2`. Radix Dialog focus trap is covered by a jsdom tab-cycle test; a source scan enforces sequential headings (no `h3+`, first app heading is `h1`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| i18n                   | Attendance corrections list, correction select options and the correction decision page rendered raw codes (`MISSING_IN`, `PENDING`).                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Reuse existing `approvals.correctionTypes.*` / `approvals.correctionStatuses.*` keys (no key added or removed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Loading/error          | `/dashboard` and `/settings/*` had no segment loading/error fallback inside the app shell.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Added `src/app/(app)/loading.tsx` (`aria-busy`) and `src/app/(app)/error.tsx` (PageHeader + localized retry); every app page now resolves to a loading and error boundary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Mobile overflow        | Dashboard recent-users table sat outside the standard bare `overflow-x-auto rounded-lg border` wrapper.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Wrapped; the `Table` primitive keeps its own `overflow-x-auto` container.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Semantic tokens        | `security-settings.tsx` used raw `bg-white` for the QR block.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Changed to `bg-background`. Shared `ui/` overlay scrims and chart arbitrary values are shadcn defaults rather than app surfaces and were left unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Icons/i18n parity      | No `lucide-react` imports found; `ui/dialog`, `ui/sheet`, `ui/sidebar`, `ui/table` etc. audited; landmark and current-page labels had no existing message key.                                                                                                                                                                                                                                                                                                                                                                                                                            | No lucide; all 3,005 baseline en/id keys remain present (verified by key-list hash), with 3 authorized accessibility keys (`common.pagination`, `common.breadcrumb`, `common.pageNumber`, 3,008 total), parity, valid ICU and no duplicates (`npm run check:i18n` = 3008 keys).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Payroll enum i18n      | `create-run-dialog` rendered raw `period.status`; `listAdjustableRunOptions` baked raw `${run.runType}` / `${run.status}` into the option label shown by `adjustment-dialog`; the first helper version then rendered raw `YYYY-MM` instead of the localized month (`Desember 2026` in id).                                                                                                                                                                                                                                                                                                | `formatPayrollPeriodOptionLabel` / `formatAdjustableRunOptionLabel` map `statuses.*` / `runTypes.*` and format the month through `periodMonthLabel(periodMonth, locale)`; `AdjustableRunOption` carries structured fields; `adjustment-dialog` receives `locale` from both real callers (`payroll/adjustments` and `payroll/runs/[id]`). Label tests assert `December 2026` / `Desember 2026` and no raw `YYYY-MM` or enum codes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Reachable controls     | `DataPagination`, `PaginationPrevious`/`Next` and `DialogFooter showCloseButton` were only referenced in their definitions; real pages rendered inline previous/next links, so aria-current and footer close were inert. Pagination/Breadcrumb landmarks hardcoded English `aria-label`, and the active `PaginationLink` branch had no page caller. `exports` hardcoded page 2 for every cursor and `admin/audit` kept stale history after an invalid-cursor reset; hiring history helpers dropped the root marker so candidates/vacancies page 2 stayed on page 1 with no Previous link. | Wired `Pagination`/`PaginationContent`/`PaginationItem`/`PaginationLink`/`PaginationPrevious`/`PaginationNext` into `exports`, `admin/audit`, `notifications`, `people`, `hiring/candidates` and `hiring/vacancies`, with localized landmark labels and active page `aria-label` via the 3 authorized keys. `exports` computes page position from the accepted cursor plus history (`page = cursor ? history.length + 2 : 1`; direct cursor URL is page 2, previous `/exports`, next history appends the current cursor); `admin/audit` resets history/cursor on invalid cursor; hiring `parseHistoryParam`/`serializeHistoryParam` preserve the `_` root marker so candidates/vacancies page 2+ derive the correct page and Previous/Next links. Deleted unused `data-pagination.tsx`, trimmed unused `PaginationEllipsis`, removed the dead `DialogFooter showCloseButton` branch, and kept the reachable `DialogContent` close button covered by tests. |
| ICU validity           | `attendance.bulkCorrections.rowsHint` (INVALID_ARGUMENT_TYPE) and `performance.competencies.levelsPlaceholder` (MALFORMED_ARGUMENT) failed ICU parsing in both locales because JSON/brace examples were unquoted.                                                                                                                                                                                                                                                                                                                                                                         | Escaped the literal braces with ICU quoting (`'{'` / `'}'`) in en/id, preserving rendered text; added `@formatjs/icu-messageformat-parser` test that parses all 6,016 en/id messages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Tests added

- `tests/unit/ui-hardening-w8d.test.ts`
  - en/id parity with all 3,005 baseline keys verified present via a key-list SHA-256 plus the 3 authorized landmark keys (3,008 total), no empty values, ICU placeholder parity, no duplicate keys, shared labels present;
  - parses every en/id message value (6,016 messages) with the real `@formatjs/icu-messageformat-parser` and fails on invalid ICU;
  - payroll label helpers map `statuses.*` / `runTypes.*` and never display raw enum codes; source assertions cover create-run/adjustment dialogs and queries;
  - one `PageHeader` h1 per app page (settings layout covers settings pages) and no raw `h1`;
  - heading scan across app pages and components: no `<h3+>`, first app heading is `h1`, and every heading advances by at most one level;
  - every `DialogContent`/`AlertDialogContent` has a title and description, Radix primitives retain the focus trap, localized shared chrome labels, no hardcoded `Close`/`Toggle Sidebar`;
  - active nav/filter/radio-menu state exposed without color, `role="group"` on labelled control groups, and all six real paginated pages pass `isActive` from history-derived page state so the active page link renders `aria-current="page"` with the correct page number;
  - app tables wrapped for mobile overflow; semantic tokens only; no lucide anywhere in `src`;
  - loading and error boundaries resolve for every app route segment;
  - behavioral `canSeeNavItem`/`filterNavItems` cases for `/me/payslips`, `/attendance`, `/exports`, `/performance`, `/performance/team` plus page-guard source assertions;
  - correction review gating and translated enums, hiring cross-link gating, and adjustments empty-state omission.
- `tests/unit/ui-primitives-a11y.test.ts` (jsdom)
  - dialog close button has the i18n label; Tab/Shift+Tab stay inside the dialog focus trap; spinner announces the localized `role=status` label while the icon stays `aria-hidden`.
- Updated existing contract tests: `tests/unit/navigation.test.ts`,
  `tests/unit/attendance-navigation-w2-6.test.ts`,
  `tests/unit/reporting-ui.test.ts` — dead-link expectations replaced with the
  aligned guards and new non-dead-link cases.
- Pagination/dialog reachability tests:
  - `ui-primitives-a11y.test.ts` renders `PaginationPrevious`/`Next` with
    localized labels, hrefs, disabled fallback and active `PaginationLink`
    with `aria-current="page"`; it asserts Indonesian `Navigasi halaman` and
    `Jejak navigasi` landmarks (never English `pagination`/`breadcrumb`).
  - `reporting-ui-pages.test.ts` renders the real `/exports` page with
    `renderToStaticMarkup` in en and id, asserting localized labels and
    landmarks (`Pagination`/`Navigasi halaman`, `Page 2`/`Halaman 2`,
    `Newer jobs`/`Older jobs`, `Pekerjaan lebih baru`/`Pekerjaan lebih lama`),
    no English `aria-label="pagination"`/`"breadcrumb"` in id, direct cursor
    URL as page 2 with previous `/exports` and next history `cursor-1`, and
    page 3 from `history=cursor-1` (active 3, never 2, previous
    `/exports?cursor=cursor-1`); source assertions cover all six pages.
  - `audit-page-state.test.ts` renders `/admin/audit` with an invalid cursor +
    stale history and asserts the invalid-cursor alert and page-1 active link
    (no stale cursor/history remain).
  - `hiring-pagination-pages.test.ts` renders the real `/hiring/candidates`
    and `/hiring/vacancies` pages, follows the page-1 Next href (including
    `history=_`) to page 2, asserts active Page 2 with `aria-current="page"`
    and a working Previous link back to the base page, then follows Previous
    back to Page 1.
  - `payroll-ui-dialog.test.ts` opens the real create-run dialog and asserts
    its reachable `DialogContent` close button has the localized label;
    `ui-hardening-w8d.test.ts` helper tests assert translated run-option
    months (`December 2026` / `Desember 2026`) in both locales.
- Round 1 QA remediation:
  - `tests/unit/attendance-navigation-w2-6.test.ts` now pins the clock with
    `vi.useFakeTimers({ toFake: ["Date"] })` /
    `vi.setSystemTime(new Date("2026-12-25T12:00:00.000Z"))` and restores real
    timers in `afterEach`; the assertion remains
    `clockInAt === "2026-12-25T07:30:00.000Z"` and no longer depends on the
    wall-clock date rolling past 2026-12-25 in Asia/Jakarta.
  - Scanned `tests/unit` for other `2026-12-25` fixtures:
    `attendance-punch-corrections-db.test.ts` passes explicit `now` values
    (`AT_0800`/`CORRECTION_NOW`) to domain functions, and the time helpers in
    `attendance-day-computation.test.ts` / `payroll-ui.test.ts` take explicit
    date arguments, so they are date-independent. Only the navigation fixture
    used the wall clock (`getOwnAttendanceContext` uses `new Date()`).
  - `hiring/candidates/[id]` timeline heading raised `h3 -> h2`; the heading
    scanner test above covers all app pages and shared product components.
- Round 2 QA remediation:
  - Payroll enum codes are translated through existing `payroll.statuses.*`
    and `payroll.runTypes.*` keys in the component/i18n layer
    (`formatPayrollPeriodOptionLabel`, `formatAdjustableRunOptionLabel`);
    `listAdjustableRunOptions` and the run detail page return structured
    `periodMonth/companyName/runType/status` fields instead of raw labels.
  - `attendance.bulkCorrections.rowsHint` and
    `performance.competencies.levelsPlaceholder` now use ICU-quoted braces;
    all 3,005 messages per locale parse with the real ICU parser.
  - New tests were lightened (module-level file/message cache); the two W8.D
    test files run 24 tests in **1.37s** total and use no DB fixtures, sleeps
    or retries (fake timers only in the W2.6 clock fixture).
- Round 4/5/6 QA remediation:
  - Authorized 3 localized keys (`common.pagination`, `common.breadcrumb`,
    `common.pageNumber`, 3,008 total while all 3,005 baseline keys stay
    present) restore named Breadcrumb/Pagination landmarks and active-page
    labels on every app page; Indonesian pages emit `Navigasi halaman`,
    `Jejak navigasi` and `Halaman N` (no English landmark labels).
  - Real pages (`exports`, `admin/audit`, `notifications`, `people`,
    `hiring/candidates`, `hiring/vacancies`) derive the current page from the
    accepted cursor + history and pass `PaginationLink isActive`; hiring pages
    use the shared `Pagination`/`PaginationContent`/`PaginationItem` wrappers.
    `exports` direct cursor URL is page 2 (previous `/exports`, next history
    appends `cursor-1`); page 3 from `history=cursor-1` shows active 3;
    `admin/audit` resets history/cursor after an invalid cursor so the alert
    and active page link agree.
  - Documentation claims were reconciled with tests: month assertions live in
    `ui-hardening-w8d.test.ts`, the real dialog test covers the close button,
    and real-page render tests cover pagination labels, `aria-current`,
    direct-cursor page 2/page 3 history and invalid-cursor reset.
- Round 7 QA remediation:
  - Goal contract amended to explicitly authorize the 3 landmark/page keys
    while preserving all 3,005 baseline keys; enforcement test now checks the
    3,005-key baseline subset hash, en/id parity, no duplicate keys and the 3
    authorized additions.
  - Hiring `parseHistoryParam`/`serializeHistoryParam` now use the shared
    cursor-history codec so the empty root marker is preserved as `_` instead
    of filtered; page 2 from `cursor=cursor-1&history=_` derives currentPage 2,
    marks aria-current on Page 2, and links Previous back to the base list.
    Real candidates/vacancies page render tests follow Next then Previous.
- Round 3 QA remediation:
  - `formatAdjustableRunOptionLabel` now takes `locale` and formats the month
    with `periodMonthLabel`; `AdjustmentDialog` receives `locale` from both
    real callers. Tests assert `December 2026` / `Desember 2026` and reject
    raw `YYYY-MM`/enum output.
  - Pagination primitives are used by the six real cursor-paginated pages;
    unused `data-pagination.tsx`/`PaginationEllipsis` and the uncalled
    `DialogFooter showCloseButton` branch were removed; the reachable dialog
    close control and real-page localized pagination output are tested.

- Rebase verification (main `5477b504`): W8.C/W8.E files did not overlap W8.D
  changes, so the rebase applied cleanly; the prior W8.A attendance-fixture
  conflict resolution was retained. Re-ran the exact gate, second `make test`
  and `make test-e2e` on the rebased branch.
- Docs-accuracy revision: current-state docs (`README.md`,
  `docs/architecture.md`, `docs/hris/20-ui-and-navigation.md`,
  `docs/internationalization.md`) now record the authorized 3008 key total and
  126 test files / 1108 tests; point-in-time base inventories
  `docs/hris/39`/`41` were left untouched.
- Cross-file test isolation: W8.C export/outbox probes now run inside rollback
  transactions scoped to their tenant (no committed QUEUED jobs, stale RUNNING
  leases or outbox rows for parallel workers to claim); job-runner tests use
  no-op stubs for unrelated built-in jobs; W8.C cleanup runs in `finally`.
  Exact gate + second `make test` repeated 3 times with identical 87-table
  row counts (sha256
  `921d8e7836e0a28914c442072439449dfb3d55348b5c74f45fc71ff140cb13ef`, all
  three runs `IDENTICAL`); the W8.C file passes both alone (13/13) and in the
  full suite.

## Verification

Exact gate (run verbatim from the repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Exact gate and second `make test` were each repeated 3 times on the final
branch state; all exited 0 and all row counts matched the initial 87-table
baseline (sha256
`921d8e7836e0a28914c442072439449dfb3d55348b5c74f45fc71ff140cb13ef`; `diff -q`
IDENTICAL after every gate and every test run):

- Cycle 1: gate `EXIT=0` 109s; `make test` `EXIT=0` 51s.
- Cycle 2: gate `EXIT=0` 103s; `make test` `EXIT=0` 53s.
- Cycle 3: gate `EXIT=0` 94s; `make test` `EXIT=0` 52s.
  Each gate run reported `i18n OK: 3008 keys across en, id.`, 126 test files /
  1108 tests passed, and a successful production build. New W8.D tests: 24 tests
  in 2.87s total; `tests/unit/w8c-data-integrity-db.test.ts` passes in isolation
  (13/13) and inside the full suite.
  Additional separate probe:
- `make test-e2e`: `EXIT=0`, 10 passed (auth, landing, settings/locale/theme)
  in 32s.
- Tooling/config files (`next.config.ts`, `eslint.config.mjs`,
  `playwright.config.ts`, `vitest.config.ts`, `tsconfig.json`, `Makefile`,
  `package.json`, `package-lock.json`) are byte-identical to main.
- `docs/hris/32-qa-preflight-checklist.md` untouched; `tests/e2e` untouched.
