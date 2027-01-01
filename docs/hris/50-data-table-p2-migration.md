# 50 — Data table P2: Attendance, Hiring and P1 follow-ups

- Date: 2027-01-01
- Status: deployed to trial (`f35f923`); production not deployed yet
- Builds on: [`48-data-table-p0.md`](48-data-table-p0.md),
  [`49-data-table-p1-migration.md`](49-data-table-p1-migration.md), ADR 0026
- Survey: [`47-table-redesign-survey.md`](47-table-redesign-survey.md)

## 1. P1 follow-ups completed

- **Users pagination:** `listIdentityUsers` now returns `{ data, nextCursor }`
  using a 20-row cursor page (max 100), a validated cursor row lookup, and the
  existing sort allowlist with an `id` tie-breaker. The Users page shows the
  shared Pagination controls, preserves filters and the `search` quick search
  in cursor/history links, and resets to an invalid-cursor banner + first page
  when a cursor expires. `normalizeUserListFilters` accepts `cursor`/`limit`
  and drops malformed values.
- **Access dialog cleanup:** the Access page no longer mounts one full
  `AccessScopeFormDialog` (and one copy of the user/company/org-unit option
  lists) per scope row. `AccessScopeDialogProvider` owns one shared edit dialog
  and passes an `openEdit(scope)` callback through context; each row renders a
  lightweight `AccessScopeEditButton`. The create dialog still uses the
  existing `AccessScopeFormDialog` with its internal trigger. The form dialog
  now supports controlled `open`/`onOpenChange`/`hideTrigger` props.
- New i18n key `users.invalidCursor`; total catalogue count is now `4026`
  (`hiring.candidates.columns.stage` was added for the Candidates stage column).

## 2. Attendance migration

| Page                        | Typed filters                                                                                                      | Sort keys                                                                     | Query mode                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `/attendance` (`tab=sites`) | name, company (ref), address, timezone, geofence (boolean), status (enum)                                          | name, company label, timezone, geofence, status                               | in-memory over scoped sites                             |
| `/attendance?tab=shifts`    | code, name, company (ref), time (text), break (number), late tolerance (number), status                            | code, name, company label, start minute, break, late tolerance, status        | in-memory over scoped shifts                            |
| `/attendance?tab=schedules` | company (ref), applies-to (text), scope (enum), shift (ref), effective from/to (date), status; work days read-only | company label, applies-to, scope type, shift label, effective from/to, status | in-memory over scoped schedules                         |
| `/attendance/days`          | employee (ref), work date range, clock-in/out date ranges, worked/late number ranges, status (enum)                | workDate, clockIn, clockOut, worked, late, status                             | `listAttendanceDays` DB filters + sort allowlist        |
| `/attendance/corrections`   | employee (ref), work date range, type (enum), status (enum), reason (text)                                         | employee name, workDate, type, status, createdAt                              | `listAttendanceCorrections` DB filters + sort allowlist |
| `/attendance/exceptions`    | employee (ref), work date range, type (enum), status (enum), detected date range                                   | workDate, type, status, detectedAt                                            | `listAttendanceExceptions` DB filters + sort allowlist  |

Legacy redirects:

- Days: `employeeId` → `f.employee`, `from`/`to` → `f.workDate.from`/`f.workDate.to`,
  `status` → `f.status`.
- Corrections: `status` → `f.status`.
- Exceptions: `employeeId` → `f.employee`, `workDate` →
  `f.workDate.from` + `f.workDate.to`, `status` → `f.status`.

Attendance day/correction/exception query functions keep their existing
single-value filter fields for API/DB-test compatibility while adding array,
range and sort fields used by the page.

## 3. Hiring migration

| Page                           | Typed filters                                                                                                                                       | Sort keys                                                                                     | Query mode                                                    |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `/hiring/vacancies`            | title, company (ref), headcount range, status (enum), published date range; quick search `q` preserved                                              | title, company, headcount, status, publishedAt                                                | `listVacancies` DB filters + sort allowlist + cursor history  |
| `/hiring/candidates`           | name, email, phone, stage (enum), applications (text over vacancy id/title/stage), source (enum), applied date range                                | name, email, phone, applications count, appliedAt (candidate createdAt)                       | `listCandidates` DB filters + sort allowlist + cursor history |
| `/hiring/interviews`           | candidate name, vacancy title, scheduled date range, duration range, mode (enum), interviewers (ref), status (enum); Upcoming quick toggle retained | scheduledAt, duration, mode, status                                                           | `listInterviews` DB filters + sort allowlist                  |
| `/hiring/offers`               | candidate name, vacancy title, status (enum), salary range (only with salary permission), start/expiry date ranges, channel (enum), sent date range | candidate, vacancy, status, salary (permission-gated), startDate, expiryDate, channel, sentAt | `listOffers` DB filters + sort allowlist                      |
| `/hiring/offers?tab=templates` | name, active (boolean), updated date range                                                                                                          | name, active, updatedAt                                                                       | in-memory over templates                                      |

Hiring notes:

- Candidates adds a **Stage** column (latest application stage) so legacy
  `stage` filters have an explicit typed column; the existing Applications
  column remains the multi-application summary/search field.
- Offers salary filter/sort is masked unless the actor has
  `hris.salary.view`; `listOffers` also rejects salary filter/sort requests
  without that permission. The masked-salary hint is retained.
- Legacy redirects:
  - Vacancies: `status` → `f.status` (`q` stays quick search).
  - Candidates: `vacancyId` → `f.applications`, `stage` → `f.stage`,
    `source` → `f.source`, `from`/`to` → `f.appliedAt.from`/`f.appliedAt.to`.
  - Interviews: `status` → `f.status`; `upcoming=true` remains a quick toggle
    whose links preserve the current typed filters/sort.
  - Offers: `status` → `f.status` on the offers tab (`tab=templates` preserved).
- Old filter bars removed: `candidate-filters` plus the status quick pills on
  vacancies/offers/interviews (interviews keeps its Upcoming/all group).
- Cursor pagination is retained for Vacancies and Candidates; Interviews and
  Offers keep their existing fixed limits (50) and Days/Corrections keep their
  existing 100-row page limits.

## 4. Verification

- `make lint` passes (ESLint, i18n parity, Prettier, TypeScript).
- `npm run build` passes.
- 152 targeted tests passed across DataTable, UI hardening, identity schema,
  attendance and hiring suites (`attendance.test`, `hiring-vacancies`,
  `hiring-applications`, `hiring-pagination-pages`, `hiring-ui-contract`, and
  the attendance/hiring UI suites).
- Browser smoke on the local dev server:
  - all attendance tabs, days/corrections/exceptions and hiring list pages
    loaded without server or console errors;
  - typed filters, header sorting, clear filters, quick search, upcoming
    toggle, offers/templates tab and legacy redirects verified;
  - Access edit button opens the single shared dialog after hydration;
  - Users page shows 20 rows, next/previous cursor links, page number and the
    invalid-cursor translation.
- Trial release `f35f923` verified with `/api/health`, `/login` and a static
  chunk returning HTTP 200.

## 5. Deferred

- Payroll and reporting tables (P3).
- Detail/subtables and performance tables (P4).
- Saved views and multi-column sort.
- Access page still has ~768 rows for large tenants; the shared dialog removes
  per-row form hydration but a paginated/virtualized list would be the next
  performance step.
- Candidates `appliedAt` sorting uses the candidate `createdAt` order because
  the latest per-application applied time is not a direct Prisma sort column.
