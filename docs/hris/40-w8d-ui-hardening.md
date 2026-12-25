# W8.D Accessibility, i18n and permission-aligned UI hardening

Slice W8.D on branch `w8-d-ui-a11y-hardening` atop main
`70e697ffe50dab65e0540c3ebc75940e88bb1f73` (all 32 feature slices merged).
Primary implementation commit: `613ba3348fb6f7ac48a780b86e9520c793f36896`,
follow-ups for shared dialog-footer/pagination labels, Round 1 QA
(`69cd779c442ff089680e036dd3ac6ec784001069`: clock-stable W2.6 fixture,
sequential candidate headings, heading-skip scan) and Round 2 QA
(`351f90fb46e472b7959a069c8e032a00f804ed3a`: translated payroll enums,
ICU-valid messages with a full ICU parser test, lighter test audits), and
Round 3 QA (`bce8cce9ce7fae4061fcb20004ce8011ca7d6b4e`: localized run month,
wired pagination primitives in real pages, removed dead footer control) and
Round 4 QA (`d73a5886395305a2e1118d68550a404a6596c8b4`: localized pagination
and breadcrumb landmarks, current-page `aria-current` rendered by real pages,
shared pagination wrappers in hiring). The final branch tip SHA is reported in
the delivery handoff (a Git commit cannot embed the SHA of the commit that
contains it), matching the W2.6 evidence convention. `docs/hris/32` is
untouched and `tests/e2e` is untouched.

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

| Area                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nav vs page guards     | `/me/payslips` showed for `hris.self.read` only while the page requires `self.read` + `payroll.payslip.read`; `/exports` showed for `report.export` or `audit.read` while the page also requires `report.view`; `/attendance` showed for `schedule.manage`/`site.manage` while the page and queries require `attendance.read`; `/performance` and `/performance/team` showed for manage/calibrate/assessor tokens while the data queries require `cycle.read`. | `src/config/navigation.ts` gained conjunctive `permissionGroups` (every group needs one token) alongside OR `permissions`; the four items mirror their page guards. `performance/page.tsx`, `performance/cycles/[id]/page.tsx` and `performance/team/page.tsx` now require `cycle.read` as their queries do, removing 403/error dead links.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Nav vs page guards     | `/attendance/corrections` linked to the correction decision page for readers without `hris.attendance.correction.approve`.                                                                                                                                                                                                                                                                                                                                     | Review column and link are gated by `canDecide` and only shown for `PENDING` rows (`attendance/corrections/page.tsx`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Nav vs page guards     | Hiring pipeline/interviews/offers linked to candidate detail without `candidate.read`; candidate detail linked to vacancy detail without `vacancy.read`.                                                                                                                                                                                                                                                                                                       | Cross-module links render as plain text when the target read token is absent (`hiring/pipeline`, `hiring/interviews`, `hiring/offers`, `hiring/candidates/[id]`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Misleading empty state | `/payroll/adjustments` rendered an empty adjustments card and a duplicate "no adjustments" block when the actor only held `hris.payroll.adjust`.                                                                                                                                                                                                                                                                                                               | The list card is omitted entirely when `hris.payroll.adjustment.read` is absent; only the create action remains.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Dialog/aria            | `DialogContent`/`DialogFooter`/`SheetContent` close controls and `PaginationPrevious`/`Next` labels used hardcoded English; mobile sidebar title/description/toggle and rail were English; theme/locale menus exposed selection only through an `aria-hidden` check icon; Spinner's `role=status` lived on an icon that Altics renders `aria-hidden`, so its label was never announced.                                                                        | Close/toggle/open-menu/loading/previous/next labels come from existing `common.*` keys; theme and locale menus use `DropdownMenuRadioGroup`/`RadioItem` (`aria-checked`); Spinner wraps the icon in a `role=status` span with the localized label.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Focus/state            | Active sidebar/settings links, status/filter chips and pagination pages were conveyed visually only; `aria-label` sat on role-less `div`s; approvals detail used `h3` directly under the page `h1`; the hiring candidate detail timeline used `h3` whose only preceding `h2` was inside a conditional profile block, so heading order skipped `h1 -> h3` when the profile had no entries.                                                                      | `aria-current="page"` on active nav/filter/pagination links, `role="group"` on filter/selector groups, decorative active bullets `aria-hidden`, approvals timeline headings changed to `h2`, and hiring candidate timelines changed to `h2`. Radix Dialog focus trap is covered by a jsdom tab-cycle test; a source scan enforces sequential headings (no `h3+`, first app heading is `h1`).                                                                                                                                                                                                                                                                                                                                                                                  |
| i18n                   | Attendance corrections list, correction select options and the correction decision page rendered raw codes (`MISSING_IN`, `PENDING`).                                                                                                                                                                                                                                                                                                                          | Reuse existing `approvals.correctionTypes.*` / `approvals.correctionStatuses.*` keys (no key added or removed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Loading/error          | `/dashboard` and `/settings/*` had no segment loading/error fallback inside the app shell.                                                                                                                                                                                                                                                                                                                                                                     | Added `src/app/(app)/loading.tsx` (`aria-busy`) and `src/app/(app)/error.tsx` (PageHeader + localized retry); every app page now resolves to a loading and error boundary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Mobile overflow        | Dashboard recent-users table sat outside the standard bare `overflow-x-auto rounded-lg border` wrapper.                                                                                                                                                                                                                                                                                                                                                        | Wrapped; the `Table` primitive keeps its own `overflow-x-auto` container.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Semantic tokens        | `security-settings.tsx` used raw `bg-white` for the QR block.                                                                                                                                                                                                                                                                                                                                                                                                  | Changed to `bg-background`. Shared `ui/` overlay scrims and chart arbitrary values are shadcn defaults rather than app surfaces and were left unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Icons/i18n parity      | No `lucide-react` imports found; `ui/dialog`, `ui/sheet`, `ui/sidebar`, `ui/table` and `data-pagination` etc. audited.                                                                                                                                                                                                                                                                                                                                         | No lucide; all 3005 en/id keys preserved with matching ICU placeholders and no duplicates (`npm run check:i18n` = 3005 keys).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Payroll enum i18n      | `create-run-dialog` rendered raw `period.status`; `listAdjustableRunOptions` baked raw `${run.runType}` / `${run.status}` into the option label shown by `adjustment-dialog`; the first helper version then rendered raw `YYYY-MM` instead of the localized month (`Desember 2026` in id).                                                                                                                                                                     | `formatPayrollPeriodOptionLabel` / `formatAdjustableRunOptionLabel` map `statuses.*` / `runTypes.*` and format the month through `periodMonthLabel(periodMonth, locale)`; `AdjustableRunOption` carries structured fields; `adjustment-dialog` receives `locale` from both real callers (`payroll/adjustments` and `payroll/runs/[id]`). Label tests assert `December 2026` / `Desember 2026` and no raw `YYYY-MM` or enum codes.                                                                                                                                                                                                                                                                                                                                             |
| Reachable controls     | `DataPagination`, `PaginationPrevious`/`Next` and `DialogFooter showCloseButton` were only referenced in their definitions; real pages rendered inline previous/next links, so localized labels, aria-current and footer close were inert. Pagination/Breadcrumb landmarks also hardcoded English `aria-label`, and the active `PaginationLink` branch had no page caller.                                                                                     | Wired `Pagination`/`PaginationContent`/`PaginationItem`/`PaginationLink`/`PaginationPrevious`/`PaginationNext` (Next `Link`, localized labels, disabled fallback) into `exports`, `admin/audit`, `notifications`, `people`, `hiring/candidates` and `hiring/vacancies` with unchanged URLs; each page passes a real current-page `PaginationLink isActive` so `aria-current="page"` renders in app code. Added `common.pagination` / `common.breadcrumb` / `common.pageNumber` en/id keys (3,005 baseline keys preserved, 3,008 total) and localized both landmarks. Deleted unused `data-pagination.tsx`, trimmed unused `PaginationEllipsis`, removed the dead `DialogFooter showCloseButton` branch, and kept the reachable `DialogContent` close button covered by tests. |
| ICU validity           | `attendance.bulkCorrections.rowsHint` (INVALID_ARGUMENT_TYPE) and `performance.competencies.levelsPlaceholder` (MALFORMED_ARGUMENT) failed ICU parsing in both locales because JSON/brace examples were unquoted.                                                                                                                                                                                                                                              | Escaped the literal braces with ICU quoting (`'{'` / `'}'`) in en/id, preserving rendered text; added `@formatjs/icu-messageformat-parser` test that parses all 6,010 en/id messages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Tests added

- `tests/unit/ui-hardening-w8d.test.ts`
  - en/id parity for the 3,005 baseline keys plus the 3 added landmark keys (3,008 total), no empty values, ICU placeholder parity, shared labels present;
  - parses every en/id message value (6,016 messages) with the real `@formatjs/icu-messageformat-parser` and fails on invalid ICU;
  - payroll label helpers map `statuses.*` / `runTypes.*` and never display raw enum codes; source assertions cover create-run/adjustment dialogs and queries;
  - one `PageHeader` h1 per app page (settings layout covers settings pages) and no raw `h1`;
  - heading scan across app pages and components: no `<h3+>`, first app heading is `h1`, and every heading advances by at most one level;
  - every `DialogContent`/`AlertDialogContent` has a title and description, Radix primitives retain the focus trap, localized shared chrome labels, no hardcoded `Close`/`Toggle Sidebar`;
  - active nav/filter/radio-menu state exposed without color, `role="group"` on labelled control groups, and all six real paginated pages pass `isActive`/`pageNumber` so the active page link renders `aria-current="page"`;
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
    localized labels, hrefs, disabled fallback, active `PaginationLink` with
    `aria-current="page"`, Indonesian nav landmark `Navigasi halaman` and
    breadcrumb landmark `Jejak navigasi`.
  - `reporting-ui-pages.test.ts` renders the real `/exports` page with
    `renderToStaticMarkup` in en and id, asserting localized labels
    (`Newer jobs`/`Older jobs`, `Pekerjaan lebih baru`/`Pekerjaan lebih lama`),
    localized `Pagination`/`Navigasi halaman` landmarks (no English
    `aria-label="pagination"` in id), `aria-current="page"` and the unchanged
    hrefs; source assertions cover all six paginated pages including the
    `Pagination`/`PaginationContent`/`PaginationItem` wrappers in hiring.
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
    test files run 22 tests in **2.23s** total and use no DB fixtures, sleeps
    or retries (fake timers only in the W2.6 clock fixture).
- Round 4 QA remediation:
  - Localized `Pagination` and `Breadcrumb` landmark labels via new
    `common.pagination` / `common.breadcrumb` keys (Indonesian pages now emit
    `Navigasi halaman` / `Jejak navigasi`, never English `pagination` /
    `breadcrumb`), with `common.pageNumber` for the active page label.
  - Real pages (`exports`, `admin/audit`, `notifications`, `people`,
    `hiring/candidates`, `hiring/vacancies`) compute the current page and pass
    `PaginationLink isActive`, so the active page link renders
    `aria-current="page"` in the running app; hiring pages now use the shared
    `Pagination`/`PaginationContent`/`PaginationItem` wrappers for nav and
    list semantics.
  - Documentation claims were reconciled with tests: month assertions live in
    `ui-hardening-w8d.test.ts`, the real dialog test covers the close button,
    and the locale render test covers Indonesian landmark output.
- Round 3 QA remediation:
  - `formatAdjustableRunOptionLabel` now takes `locale` and formats the month
    with `periodMonthLabel`; `AdjustmentDialog` receives `locale` from both
    real callers. Tests assert `December 2026` / `Desember 2026` and reject
    raw `YYYY-MM`/enum output.
  - Pagination primitives are used by the six real cursor-paginated pages;
    unused `data-pagination.tsx`/`PaginationEllipsis` and the uncalled
    `DialogFooter showCloseButton` branch were removed; the reachable dialog
    close control and real-page localized pagination output are tested.

## Verification

Exact gate (run verbatim from the repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Final code commit verified: `d73a5886395305a2e1118d68550a404a6596c8b4`.
Exact gate run: `EXIT=0` in **194s** (below the 300s bound; host load average
5-17 during the run). `make lint` passed with `i18n OK: 3008 keys across en,
id.`; `make test` passed 115 files / 1049 tests in 90.9s; `npm run build`
compiled successfully in 50s. New W8.D tests: 23 tests in 1.37s total.
Additional separate probes on the same code:

- `make test`: `EXIT=0`, 79s, 115 files / 1049 tests passed. Dev database row
  counts captured before and after were byte-identical across all 86 public
  tables (sha256
  `32fb9a28ea5cafee6afad65e0ca802db8279883635b31fbe4071ac14142e4caa`,
  `diff -q` identical).
- `make test-e2e`: `EXIT=0`, 10 passed (auth, landing, settings/locale/theme)
  in 47s.
- Tooling/config files (`next.config.ts`, `eslint.config.mjs`,
  `playwright.config.ts`, `vitest.config.ts`, `tsconfig.json`, `Makefile`,
  `package.json`, `package-lock.json`) are byte-identical to main.
- `docs/hris/32-qa-preflight-checklist.md` untouched; `tests/e2e` untouched.
