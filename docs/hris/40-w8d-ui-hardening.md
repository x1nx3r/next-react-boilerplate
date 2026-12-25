# W8.D Accessibility, i18n and permission-aligned UI hardening

Slice W8.D on branch `w8-d-ui-a11y-hardening` atop main
`70e697ffe50dab65e0540c3ebc75940e88bb1f73` (all 32 feature slices merged).
Primary implementation commit: `613ba3348fb6f7ac48a780b86e9520c793f36896`,
plus a follow-up commit for the shared dialog-footer/pagination labels. The
final branch tip SHA is reported in the delivery handoff (a Git commit cannot
embed the SHA of the commit that contains it), matching the W2.6 evidence
convention. `docs/hris/32` is untouched and `tests/e2e` is untouched.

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

| Area                   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Fix                                                                                                                                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nav vs page guards     | `/me/payslips` showed for `hris.self.read` only while the page requires `self.read` + `payroll.payslip.read`; `/exports` showed for `report.export` or `audit.read` while the page also requires `report.view`; `/attendance` showed for `schedule.manage`/`site.manage` while the page and queries require `attendance.read`; `/performance` and `/performance/team` showed for manage/calibrate/assessor tokens while the data queries require `cycle.read`. | `src/config/navigation.ts` gained conjunctive `permissionGroups` (every group needs one token) alongside OR `permissions`; the four items mirror their page guards. `performance/page.tsx`, `performance/cycles/[id]/page.tsx` and `performance/team/page.tsx` now require `cycle.read` as their queries do, removing 403/error dead links. |
| Nav vs page guards     | `/attendance/corrections` linked to the correction decision page for readers without `hris.attendance.correction.approve`.                                                                                                                                                                                                                                                                                                                                     | Review column and link are gated by `canDecide` and only shown for `PENDING` rows (`attendance/corrections/page.tsx`).                                                                                                                                                                                                                      |
| Nav vs page guards     | Hiring pipeline/interviews/offers linked to candidate detail without `candidate.read`; candidate detail linked to vacancy detail without `vacancy.read`.                                                                                                                                                                                                                                                                                                       | Cross-module links render as plain text when the target read token is absent (`hiring/pipeline`, `hiring/interviews`, `hiring/offers`, `hiring/candidates/[id]`).                                                                                                                                                                           |
| Misleading empty state | `/payroll/adjustments` rendered an empty adjustments card and a duplicate "no adjustments" block when the actor only held `hris.payroll.adjust`.                                                                                                                                                                                                                                                                                                               | The list card is omitted entirely when `hris.payroll.adjustment.read` is absent; only the create action remains.                                                                                                                                                                                                                            |
| Dialog/aria            | `DialogContent`/`DialogFooter`/`SheetContent` close controls and `PaginationPrevious`/`Next` labels used hardcoded English; mobile sidebar title/description/toggle and rail were English; theme/locale menus exposed selection only through an `aria-hidden` check icon; Spinner's `role=status` lived on an icon that Altics renders `aria-hidden`, so its label was never announced.                                                                        | Close/toggle/open-menu/loading/previous/next labels come from existing `common.*` keys; theme and locale menus use `DropdownMenuRadioGroup`/`RadioItem` (`aria-checked`); Spinner wraps the icon in a `role=status` span with the localized label.                                                                                          |
| Focus/state            | Active sidebar/settings links, status/filter chips and pagination pages were conveyed visually only; `aria-label` sat on role-less `div`s; approvals detail used `h3` directly under the page `h1`.                                                                                                                                                                                                                                                            | `aria-current="page"` on active nav/filter/pagination links, `role="group"` on filter/selector groups, decorative active bullets `aria-hidden`, and approvals timeline headings changed to `h2`. Radix Dialog focus trap is covered by a jsdom tab-cycle test.                                                                              |
| i18n                   | Attendance corrections list, correction select options and the correction decision page rendered raw codes (`MISSING_IN`, `PENDING`).                                                                                                                                                                                                                                                                                                                          | Reuse existing `approvals.correctionTypes.*` / `approvals.correctionStatuses.*` keys (no key added or removed).                                                                                                                                                                                                                             |
| Loading/error          | `/dashboard` and `/settings/*` had no segment loading/error fallback inside the app shell.                                                                                                                                                                                                                                                                                                                                                                     | Added `src/app/(app)/loading.tsx` (`aria-busy`) and `src/app/(app)/error.tsx` (PageHeader + localized retry); every app page now resolves to a loading and error boundary.                                                                                                                                                                  |
| Mobile overflow        | Dashboard recent-users table sat outside the standard bare `overflow-x-auto rounded-lg border` wrapper.                                                                                                                                                                                                                                                                                                                                                        | Wrapped; the `Table` primitive keeps its own `overflow-x-auto` container.                                                                                                                                                                                                                                                                   |
| Semantic tokens        | `security-settings.tsx` used raw `bg-white` for the QR block.                                                                                                                                                                                                                                                                                                                                                                                                  | Changed to `bg-background`. Shared `ui/` overlay scrims and chart arbitrary values are shadcn defaults rather than app surfaces and were left unchanged.                                                                                                                                                                                    |
| Icons/i18n parity      | No `lucide-react` imports found; `ui/dialog`, `ui/sheet`, `ui/sidebar`, `ui/table` and `data-pagination` etc. audited.                                                                                                                                                                                                                                                                                                                                         | No lucide; all 3005 en/id keys preserved with matching ICU placeholders and no duplicates (`npm run check:i18n` = 3005 keys).                                                                                                                                                                                                               |

## Tests added

- `tests/unit/ui-hardening-w8d.test.ts`
  - exact 3005-key en/id parity, no empty values, ICU placeholder parity, shared labels present;
  - one `PageHeader` h1 per app page (settings layout covers settings pages) and no raw `h1`;
  - every `DialogContent`/`AlertDialogContent` has a title and description, Radix primitives retain the focus trap, localized shared chrome labels, no hardcoded `Close`/`Toggle Sidebar`;
  - active nav/filter/pagination/radio-menu state exposed without color, `role="group"` on labelled control groups;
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

## Verification

Exact gate (run verbatim from the repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Result: `EXIT=0` in 207s on this 4-vCPU sandbox (final code state
`d12edcc5657870e6c2dd9c8dcdadad2217f09540`; subsequent commit is this evidence
doc only). Timings vary with shared-host load (observed 207-337s across
repeated runs): db boot/migrate/seed ~9s, `make lint` ~25s, `make test`
~94-162s (115 files, 1041 tests passed every run), `npm run build` ~110-130s.

Additional separate probes:

- `make test` re-run twice after the gate: 115 files / 1041 tests passed each
  time; `make test` exit 0. Dev database row counts captured before and after
  the test run were byte-identical across all 86 public tables (sha256
  `ca480d29c9072f1f18a3f10c0091368c125f7af25b73699541ae79a3e764d5e9`,
  `diff -q` identical; seeded rows: 12 users, 12 employees, 12 roles,
  3 companies, 105 config entries).
- `make test-e2e`: 10 passed (auth, landing, settings/locale/theme) in 66s.
- `npm run check:i18n`: `i18n OK: 3005 keys across en, id.`
- Tooling/config files (`next.config.ts`, `eslint.config.mjs`,
  `playwright.config.ts`, `vitest.config.ts`, `tsconfig.json`, `Makefile`,
  `package.json`, `package-lock.json`) are byte-identical to main.
- `docs/hris/32-qa-preflight-checklist.md` untouched; `tests/e2e` untouched.
