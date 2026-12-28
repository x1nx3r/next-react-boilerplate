# Reachable pages, navigation and actions {#hiring-manager-pages}

The Hiring Manager sees **4 sidebar groups**, **12 visible navigation items**
(8 sidebar items and 4 settings items), reaches **16 pages** listed by the
coverage CLI (12 navigation items plus 4 guard-only or dynamic routes) and
**2 additional session-only self-service pages** (`/me/attendance` and
`/me/attendance/corrections`) that the static CLI does not list as reachable.
The role can invoke **4 of 102 server actions** through a static permission
match; **seven further exported actions** without a static permission token
are reachable through domain rules, own-employee self-service or the
signed-in session: `moveApplicationStageAction`, `createCorrectionAction`,
`updateProfileAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `setLocale` and `confirmPasswordAction` —
**11 documented reachable exported actions** in total.
`/exports` is listed by the static coverage CLI because its first guard token
is `hris.report.view`, but the page then requires `hris.report.export` or
`hris.audit.read` and redirects the Hiring Manager to `/403`. `/settings` is a
redirect to `/settings/profile` and is not counted as a content page.

## Coverage method and results {#hiring-manager-coverage-method}

`node scripts/manual/coverage.mjs --role hiring-manager` reads the navigation
configuration (`src/config/navigation.ts`), the permission registry
(`src/lib/identity/permission-registry.ts`), every `page.tsx` guard and the
`"use server"` action files. The command produces the matrix below; the
remaining sections of this chapter expand each row and reconcile the static
output with the live seeded app.
::: table {#tbl-hm-coverage caption="Coverage CLI results for hiring-manager"}

| Metric                                                 | Value                                                                                                                                                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role codes                                             | `HRIS-ROLE-006`                                                                                                                                                                                      |
| Demo account                                           | `hiring.manager@example.com` (present in `prisma/seed.ts`)                                                                                                                                           |
| Permission tokens granted                              | 4 of 100                                                                                                                                                                                             |
| Visible sidebar groups                                 | 4: Home, Work, Hiring, Reports                                                                                                                                                                       |
| Visible navigation items                               | 12: 8 sidebar items + 4 settings items                                                                                                                                                               |
| Reachable pages (CLI)                                  | 16: 12 navigation items + 4 guard-only/dynamic routes                                                                                                                                                |
| Effective content screens                              | 17: 15 CLI-effective pages plus 2 session-only self-service pages (`/me/attendance`, `/me/attendance/corrections`); the CLI's `/exports` row redirects to `/403`; 3 pages need an existing record id |
| Session-only pages not in CLI list                     | 2: `/me/attendance`, `/me/attendance/corrections`                                                                                                                                                    |
| Reachable server actions (static permission match)     | 4 of 102 (`submitScorecardAction` and the three saved-view actions)                                                                                                                                  |
| Additional reachable exported actions (domain/session) | 7: `moveApplicationStageAction`, `createCorrectionAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`               |
| Total documented reachable exported actions            | 11: 4 static permission-matched + 7 domain/session actions                                                                                                                                           |
| Missing role codes in registry                         | none                                                                                                                                                                                                 |
| Demo account missing from seed                         | no                                                                                                                                                                                                   |
| Navigation items without a page route                  | none                                                                                                                                                                                                 |
| Unknown navigation, page-guard or action tokens        | none                                                                                                                                                                                                 |

:::

## Navigation map {#hiring-manager-navigation}

The sidebar is built from `src/config/navigation.ts`. A group appears only
when at least one of its items passes its permission predicate, and an item
appears only when its own predicate passes. The Hiring Manager's sidebar is
rendered in the order Home, Work, Hiring, Reports; the account menu at the
bottom-left opens the four settings pages. The four visible settings entries
are listed in the second table for completeness.
::: table {#tbl-hm-nav caption="Navigation map — visible groups and items"}

| Group    | Item          | Route                  | Visible when                                                     |
| -------- | ------------- | ---------------------- | ---------------------------------------------------------------- |
| Home     | Dashboard     | `/dashboard`           | no permission token                                              |
| Work     | Notifications | `/notifications`       | no permission token                                              |
| Hiring   | Vacancies     | `/hiring/vacancies`    | `hris.hiring.vacancy.read`                                       |
| Hiring   | Pipeline      | `/hiring/pipeline`     | `hris.hiring.vacancy.read`                                       |
| Hiring   | Candidates    | `/hiring/candidates`   | `hris.hiring.candidate.read`                                     |
| Hiring   | Interviews    | `/hiring/interviews`   | `hris.hiring.candidate.read` OR `hris.hiring.application.manage` |
| Hiring   | Offers        | `/hiring/offers`       | `hris.hiring.offer.manage` OR `hris.hiring.candidate.read`       |
| Reports  | Reports       | `/reports`             | group `hris.report.view`; item `hris.report.view`                |
| Settings | Profile       | `/settings/profile`    | signed-in session (settings list, no token)                      |
| Settings | Password      | `/settings/password`   | signed-in session (settings list, no token)                      |
| Settings | Appearance    | `/settings/appearance` | signed-in session (settings list, no token)                      |
| Settings | Security      | `/settings/security`   | signed-in session (settings list, no token)                      |

:::
The following groups and items are filtered out for this role because the
predicate cannot be satisfied. They are listed so a reader comparing this
manual with another role manual knows what is deliberately absent.
::: table {#tbl-hm-nav-hidden caption="Navigation groups and items hidden from the Hiring Manager"}

| Group          | Hidden items                                                          | Predicate not met                                                                                                                     |
| -------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| People         | Directory, Organization, Attendance                                   | `hris.employee.read`, `hris.org.read`, `hris.attendance.read` absent                                                                  |
| Me             | My profile, My attendance, My leave, My payslips                      | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read` absent                                       |
| Work           | Approvals                                                             | none of the four approval tokens (`leave.approve`, `attendance.correction.approve`, `developmentplan.approve`, `payroll.run.approve`) |
| Payroll        | Periods & runs, Adjustments, Payslips                                 | payroll tokens absent                                                                                                                 |
| Performance    | Cycles, My performance, Team reviews, Competency, Development, Career | performance, competency and career tokens absent                                                                                      |
| Reports        | Exports                                                               | needs `hris.report.export` or `hris.audit.read` (group `hris.report.view` is held)                                                    |
| Administration | Users, Roles, Access scopes, Audit log                                | identity and audit tokens absent                                                                                                      |

:::

## Permission matrix {#hiring-manager-permissions}

The role holds exactly `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`,
`hris.hiring.scorecard.submit` and `hris.report.view`. The first table covers
the hiring domain tokens, the second the four reports visible in the catalog,
and the third the tokens that gate surfaces the role must not reach.
::: table {#tbl-hm-perm-hiring caption="Hiring permission matrix for HRIS-ROLE-006"}

| Token                            | Held | Effect for the Hiring Manager                                                                           |
| -------------------------------- | ---- | ------------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | yes  | Lists and reads assigned vacancies, pipeline board, offer templates; required for the vacancy screens   |
| `hris.hiring.vacancy.edit`       | no   | No create/edit/publish/hold/close/archive controls; mutation commands return `FORBIDDEN_SCOPE`          |
| `hris.hiring.config.manage`      | no   | Cannot change hiring configuration; may still read `/api/v1/hiring/config` through `vacancy.read`       |
| `hris.hiring.candidate.read`     | yes  | Lists and reads candidates, applications and stage history; opens interviews and offers read-only lists |
| `hris.hiring.application.manage` | no   | No interview scheduling, update or cancel; stage movement only via the assigned-manager rule            |
| `hris.hiring.scorecard.submit`   | yes  | Scorecard dialog and action; server also requires an assigned interviewer or vacancy hiring manager     |
| `hris.hiring.offer.manage`       | no   | No offer creation, sending or template editing; read-only offers page only                              |
| `hris.hiring.convert`            | no   | No candidate-to-employee conversion control                                                             |
| `hris.hiring.portal.manage`      | no   | No career portal configuration                                                                          |
| `hris.salary.view`               | no   | Offered salary and offer `salary` field are masked; no report in scope exposes salary                   |

:::
::: table {#tbl-hm-perm-reports caption="Report permission matrix for the four visible reports"}

| Report key                        | Catalog title                   | Required permission          | Viewable | Masked columns                                     | Export                             |
| --------------------------------- | ------------------------------- | ---------------------------- | -------- | -------------------------------------------------- | ---------------------------------- |
| `employee.headcount`              | Employee headcount              | `hris.report.view`           | yes      | none                                               | disabled (no `hris.report.export`) |
| `hiring.pipeline`                 | Hiring pipeline                 | `hris.hiring.vacancy.read`   | yes      | none                                               | disabled                           |
| `hiring.candidates`               | Hiring candidates               | `hris.hiring.candidate.read` | yes      | none (email and phone allowed by `candidate.read`) | disabled                           |
| `performance.rating_distribution` | Performance rating distribution | `hris.report.view`           | yes      | `rating` (needs `hris.performance.cycle.read`)     | disabled                           |

:::
The remaining nine catalog reports are hidden because the role lacks their
definition permission: `employee.directory` (`hris.employee.read`),
`attendance.recap` (`hris.attendance.read`), `leave.balances` and `leave.recap`
(`hris.leave.read`), `payroll.summary` and `payroll.variance`
(`hris.payroll.run.read`), `performance.competency_gap`
(`hris.competency.gap.read`), `identity.access_review`
(`hris.identity.user.read`) and `audit.events` (`hris.audit.read`).
::: table {#tbl-hm-perm-unheld caption="Other capability tokens not held by the Hiring Manager"}

| Token family                                                        | Effect of not holding it                                                                                                                                                                                                  |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.identity.*`                                                   | No user, role, access-scope, link or impersonation administration; dashboard shows the personal fallback                                                                                                                  |
| `hris.employee.*`                                                   | No people directory, profile, creation, update or purge screens                                                                                                                                                           |
| `hris.self.read`, `hris.self.update`                                | Not needed for `/settings/*` (session-gated); `/me/profile`, `/me/leave` and `/me/payslips` redirect to `/403`, while `/me/attendance` and `/me/attendance/corrections` stay reachable as session-only self-service pages |
| `hris.attendance.*`, `hris.leave.*`                                 | No attendance administration, leave, correction-decision or approval screens; own attendance and correction-request pages stay reachable by session                                                                       |
| `hris.payroll.*`                                                    | No payroll periods, runs, adjustments or payslips                                                                                                                                                                         |
| `hris.performance.*`, `hris.competency.*`, `hris.careerpath.manage` | No performance cycles, reviews, competency or development screens                                                                                                                                                         |
| `hris.report.export`, `hris.export`                                 | Export button disabled, `/exports` redirects to `/403`, no export artifacts                                                                                                                                               |
| `hris.audit.read`                                                   | No audit log screen, no audit export listing, no direct `/exports` access                                                                                                                                                 |

:::

## Reachable pages {#hiring-manager-pages-table}

The coverage CLI reports **16 reachable pages**. Twelve are visible in the
navigation and four are guard-only or dynamic (`/hiring/vacancies/[id]`,
`/hiring/candidates/[id]`, `/reports/[key]` and the static-only `/exports`).
The tables below split them into hiring screens, reports and exports, and
settings. A guard token shown as `— (session)` is enforced by the signed-in
session rather than a permission token.
::: table {#tbl-hm-pages-hiring caption="Hiring pages reachable by the Hiring Manager"}

| Route                     | Guard permission                                                 | Reached via       | Effective result for this role                                                                                         |
| ------------------------- | ---------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `/hiring/vacancies`       | `hris.hiring.vacancy.read`                                       | nav + guard       | Assigned vacancies list; filters by status and title; read-only; empty on seed                                         |
| `/hiring/vacancies/[id]`  | `hris.hiring.vacancy.read`                                       | guard, dynamic id | Summary, description, requirements, pipeline and scorecard configuration; 403 outside assigned scope, 404 when missing |
| `/hiring/pipeline`        | `hris.hiring.vacancy.read`                                       | nav + guard       | Vacancy selector and stage board; empty state with Go to vacancies when none                                           |
| `/hiring/candidates`      | `hris.hiring.candidate.read`                                     | nav + guard       | Candidate list with filters; scoped to visible vacancies; empty on seed                                                |
| `/hiring/candidates/[id]` | `hris.hiring.candidate.read`                                     | guard, dynamic id | Profile, applications and stage history; 403 outside scope, 404 when missing                                           |
| `/hiring/interviews`      | `hris.hiring.candidate.read` OR `hris.hiring.application.manage` | nav + guard       | Interview list and status filters; Scorecard action only, no schedule/manage controls                                  |
| `/hiring/offers`          | `hris.hiring.offer.manage` OR `hris.hiring.candidate.read`       | nav + guard       | Read-only offer list (salary masked) and offer templates card                                                          |

:::
::: table {#tbl-hm-pages-reports caption="Home, Work, Reports and Exports pages reachable by the Hiring Manager"}

| Route            | Guard permission                                        | Reached via        | Effective result for this role                                                          |
| ---------------- | ------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| `/dashboard`     | `hris.identity.user.read` (not held)                    | nav + guard        | Personal fallback card, stat cards and settings shortcuts                               |
| `/notifications` | — (session)                                             | nav                | Own notification list, All/Unread only filter, Mark read and Mark all read              |
| `/reports`       | `hris.report.view`                                      | nav + guard        | Catalog grouped by module with 4 report cards                                           |
| `/reports/[key]` | `hris.report.view` + report definition permission       | guard, dynamic key | Four report keys render; unknown keys 404; other keys redirect `/403`                   |
| `/exports`       | `hris.report.view` then `report.export` OR `audit.read` | direct URL         | Redirects to `/403` for this role (listed by CLI only because of the first guard token) |

:::
::: table {#tbl-hm-pages-settings caption="Settings pages reachable by the Hiring Manager"}

| Route                  | Guard permission | Reached via                   | Effective result for this role                        |
| ---------------------- | ---------------- | ----------------------------- | ----------------------------------------------------- |
| `/settings/profile`    | — (session)      | settings nav and account menu | Profile form for own name, email, phone and job title |
| `/settings/password`   | — (session)      | settings nav and account menu | Change-password form; revokes other sessions          |
| `/settings/appearance` | — (session)      | settings nav and account menu | Theme, language and color-theme controls              |
| `/settings/security`   | — (session)      | settings nav and account menu | Two-factor authentication enable/disable              |

:::
::: table {#tbl-hm-pages-selfservice caption="Session-only self-service pages reachable by the Hiring Manager (not in the CLI reachable list)"}

| Route                        | Guard permission | Reached via                                                  | Effective result for this role                                                                                                                                                                                                       |
| ---------------------------- | ---------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/me/attendance`             | — (session)      | direct URL                                                   | Punch card with today status, clock-in/out controls, work mode, photo and optional coordinates; correction requests link; attendance history and leave quota hidden (no `hris.attendance.read` / `hris.leave.read`), My leave hidden |
| `/me/attendance/corrections` | — (session)      | direct URL or Correction requests link from `/me/attendance` | Request a correction form (Work date, Correction type, Proposed punch time, Reason) plus My correction requests list                                                                                                                 |

:::
`/settings` itself has no content: it redirects to `/settings/profile`. The `/403` page is the guard destination and is documented under [Forbidden and out-of-scope list](#hiring-manager-boundaries); `/login` and the other auth routes are covered by the shared [Logging in](#login) chapter. The two session-only self-service pages complete the **17 effective pages** (15 CLI-effective + 2). The static CLI does not list them as reachable because `/me/attendance` calls `can(...)` only for conditional history/quota sections without redirecting, and `/me/attendance/corrections` appears only in the unguarded-app-pages note. Live probing confirms both return HTTP 200 for `hiring.manager@example.com` (page titles `My attendance` and `Attendance corrections`).

## Reachable server actions {#hiring-manager-actions}

The coverage CLI matches **4 of 102 server actions** against the tokens held.
`submitScorecardAction` is gated by `hris.hiring.scorecard.submit`; the three
saved-view actions are gated by `hris.report.view`. Seven more exported actions
without a static permission token are reachable: `moveApplicationStageAction`
(assigned hiring-manager domain rule), `createCorrectionAction` (own-employee
correction request), `updateProfileAction`, `markNotificationReadAction`,
`markAllNotificationsReadAction`, `setLocale` and `confirmPasswordAction`.
The tables record each gate; the last table lists exported actions that are
not reachable from the Hiring Manager's screens.
::: table {#tbl-hm-actions-static caption="Server actions matched by a held permission token"}

| Action                  | File                              | Permission                     | Screen entry point                        |
| ----------------------- | --------------------------------- | ------------------------------ | ----------------------------------------- |
| `submitScorecardAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.scorecard.submit` | Scorecard dialog on `/hiring/interviews`  |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Save view dialog on `/reports/[key]`      |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Edit own saved view on `/reports/[key]`   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`             | Delete own saved view on `/reports/[key]` |

:::
::: table {#tbl-hm-actions-domain caption="Server actions reachable through domain rules or the signed-in session"}

| Action                           | File                                       | Gate                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `moveApplicationStageAction`     | `src/lib/hiring/ui-actions.ts`             | Authenticated client; `moveApplicationStage` allows `hris.hiring.application.manage` OR assigned hiring manager of the vacancy                                                                                           |
| `createCorrectionAction`         | `src/lib/attendance/me-actions.ts`         | Authenticated client; `createCorrection` resolves the actor's own employee record (`resolveOwnEmployee`), requires active employment and tenant scope; reachable from the CorrectionForm on `/me/attendance/corrections` |
| `updateProfileAction`            | `src/lib/settings/actions.ts`              | Authenticated client; updates only the signed-in user's own profile                                                                                                                                                      |
| `markNotificationReadAction`     | `src/app/(app)/notifications/actions.ts`   | Authenticated client; only the actor's own notification row                                                                                                                                                              |
| `markAllNotificationsReadAction` | `src/app/(app)/notifications/actions.ts`   | Authenticated client; only the actor's own unread notifications                                                                                                                                                          |
| `setLocale`                      | `src/lib/i18n/locale-actions.ts`           | Validates the locale and sets the `locale` cookie; reachable from the language switcher and Appearance                                                                                                                   |
| `confirmPasswordAction`          | `src/lib/auth/confirm-password-actions.ts` | Signed-in session, rate limit 5 per minute, verifies the current password; used by `/confirm-password`                                                                                                                   |

:::
::: table {#tbl-hm-actions-unreachable caption="Exported server actions not reachable from this role's screens"}

| Action                                                                                                                                  | File                                  | Why it is unreachable                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| `createVacancyAction`, `updateVacancyAction`, `publishVacancyAction`, `holdVacancyAction`, `closeVacancyAction`, `archiveVacancyAction` | `src/lib/hiring/ui-actions.ts`        | Require `hris.hiring.vacancy.edit`                                                |
| `scheduleInterviewAction`, `updateInterviewAction`, `cancelInterviewAction`                                                             | `src/lib/hiring/ui-actions.ts`        | Require `hris.hiring.application.manage`                                          |
| `createOfferTemplateAction`, `updateOfferTemplateAction`, `createOfferAction`, `sendOfferAction`                                        | `src/lib/hiring/ui-actions.ts`        | Require `hris.hiring.offer.manage`                                                |
| `convertApplicationAction`                                                                                                              | `src/lib/hiring/ui-actions.ts`        | Requires `hris.hiring.convert`                                                    |
| `requestExportAction`, `createExportDownloadTokenAction`                                                                                | `src/lib/reporting/ui-actions.ts`     | Require `hris.report.export`; the Export button is disabled and `/exports` is 403 |
| `cancelLeaveAction`                                                                                                                     | `src/lib/attendance/me-actions.ts`    | `/me/leave` redirects to `/403` for this role                                     |
| `updateSelfProfileAction`                                                                                                               | `src/lib/people/ui-actions.ts`        | People self-service screens (`/me/profile`) are not reachable                     |
| `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`                                            | `src/lib/people/ui-record-actions.ts` | HR onboarding screens require `hris.employee.update` / HRD permissions            |
| `assignPeerReviewersAction`, `computeGapsAction`                                                                                        | `src/lib/performance/ui-actions.ts`   | Performance management screens require performance permissions                    |
| `endMyImpersonationAction`                                                                                                              | `src/lib/identity/actions.ts`         | No impersonation session or permission is available to this role                  |

:::

## API surface {#hiring-manager-api-surface}

The internal API routes under `/api/v1/hiring` check the same tokens and
scopes as the screens. The Hiring Manager can call the read endpoints below;
their results are scoped to assigned vacancies. Mutations are refused unless
a held token or the assigned-manager domain rule allows them.
::: table {#tbl-hm-api-read caption="Read endpoints callable by the Hiring Manager"}

| Method and route                                         | Permission gate                                      | Note                                                                            |
| -------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/v1/hiring/vacancies`                           | `hris.hiring.vacancy.read`                           | Filters by `companyId`, `status`, `hiringManagerEmployeeId`, `q`, cursor, limit |
| `GET /api/v1/hiring/vacancies/{vacancyId}`               | `hris.hiring.vacancy.read`                           | Assigned scope enforced; other vacancy returns `FORBIDDEN_SCOPE`                |
| `GET /api/v1/hiring/vacancies/{vacancyId}/pipeline`      | `hris.hiring.vacancy.read`                           | Stage board data for an assigned vacancy                                        |
| `GET /api/v1/hiring/candidates`                          | `hris.hiring.candidate.read`                         | Filters by vacancy, stage, source, dates, cursor, limit                         |
| `GET /api/v1/hiring/candidates/{candidateId}`            | `hris.hiring.candidate.read`                         | Candidate in assigned vacancy scope                                             |
| `GET /api/v1/hiring/applications`                        | `hris.hiring.candidate.read`                         | Application summaries in assigned scope                                         |
| `GET /api/v1/hiring/applications/{applicationId}`        | `hris.hiring.candidate.read`                         | Application detail with stage history                                           |
| `GET /api/v1/hiring/interviews`                          | `hris.hiring.candidate.read` OR `application.manage` | Upcoming/status/date filters                                                    |
| `GET /api/v1/hiring/interviews/{interviewId}`            | `hris.hiring.candidate.read` OR `application.manage` | Interview detail and scorecards                                                 |
| `GET /api/v1/hiring/interviews/{interviewId}/scorecards` | `hris.hiring.candidate.read` OR `application.manage` | Scorecards for the interview                                                    |
| `GET /api/v1/hiring/offers`                              | `hris.hiring.offer.manage` OR `candidate.read`       | Salary fields masked for this role                                              |
| `GET /api/v1/hiring/offers/{offerId}`                    | `hris.hiring.offer.manage` OR `candidate.read`       | Masked offer detail in assigned scope                                           |
| `GET /api/v1/hiring/offer-templates`                     | `offer.manage`, `config.manage` OR `vacancy.read`    | Template list is readable because `vacancy.read` is held                        |
| `GET /api/v1/hiring/config`                              | `vacancy.read`, `config.manage` OR `portal.manage`   | Returns hiring sources, default pipeline and public stage labels                |

:::
::: table {#tbl-hm-api-mutations caption="Mutation endpoints and their result for the Hiring Manager"}

| Method and route                                                                                                                   | Required gate                                                                      | Result for this role                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/hiring/interviews/{interviewId}/scorecard`                                                                           | `hris.hiring.scorecard.submit` plus assigned interviewer or vacancy hiring manager | Allowed only when assigned; `SCORECARD_INCOMPLETE` when criteria are missing                                                |
| `POST /api/v1/hiring/applications/{applicationId}/stage`                                                                           | `hris.hiring.application.manage` OR assigned hiring manager                        | Allowed on an in-progress application of an assigned vacancy; `STAGE_TRANSITION_INVALID` when the pipeline forbids the move |
| `POST /api/v1/hiring/vacancies`, `PATCH /api/v1/hiring/vacancies/{id}`, `POST .../publish`, `.../hold`, `.../close`, `.../archive` | `hris.hiring.vacancy.edit`                                                         | `FORBIDDEN_SCOPE`                                                                                                           |
| `POST /api/v1/hiring/interviews`, `PATCH /api/v1/hiring/interviews/{id}`, `POST .../cancel`                                        | `hris.hiring.application.manage`                                                   | `FORBIDDEN_SCOPE`                                                                                                           |
| `POST /api/v1/hiring/offer-templates`, `PATCH /api/v1/hiring/offer-templates/{id}`, `POST /api/v1/hiring/offers`, `POST .../send`  | `hris.hiring.offer.manage`                                                         | `FORBIDDEN_SCOPE`                                                                                                           |
| `POST /api/v1/hiring/applications/{applicationId}/convert`                                                                         | `hris.hiring.convert`                                                              | `FORBIDDEN_SCOPE`                                                                                                           |
| `PATCH /api/v1/hiring/config`                                                                                                      | `hris.hiring.config.manage`                                                        | `FORBIDDEN_SCOPE`                                                                                                           |

:::
The mutating hiring routes require an idempotency key header or body field;
a missing key is rejected. Public career portal endpoints under
`/api/v1/public/{tenantCode}/*` are a separate, candidate-facing surface: the
vacancy list and detail are public reads, while registration, apply, profile,
my-applications and offer response require a candidate session. An internal
Hiring Manager session is not a candidate session and cannot use the
candidate-area endpoints.
::: table {#tbl-hm-api-selfservice caption="Self-service attendance endpoints callable by the Hiring Manager"}

| Method and route                      | Gate                                                                                | Behaviour for this role                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/attendance/check-in`    | Signed-in session + own active employee (`resolveOwnEmployee`); no permission token | Records a CLOCK_IN event for `STC-00006`; requires an idempotency key; enforces photo, geofence, WFH quota and shift rules                          |
| `POST /api/v1/attendance/check-out`   | Signed-in session + own active employee                                             | Records CLOCK_OUT; requires an open check-in (`NO_OPEN_CHECK_IN`) and an idempotency key                                                            |
| `POST /api/v1/attendance/corrections` | Signed-in session + own employee (others need `hris.attendance.correction.admin`)   | Creates a PENDING correction, starts the `ATTENDANCE_CORRECTION` workflow and writes `ATTENDANCE_CORRECTION_REQUESTED`; requires an idempotency key |
| `GET /api/v1/attendance/corrections`  | `hris.attendance.read`                                                              | Not callable by this role (`FORBIDDEN_SCOPE`)                                                                                                       |

:::

## Coverage summary {#hiring-manager-coverage}

The table below records the metrics printed by the coverage CLI, the static
audit result and the live seeded-app observation. The static CLI flags
"gaps" that are product wiring observations shared by every role (unguarded
app pages and actions without a static token); none of them leaves a route or
action in this manual unexplained.
::: table {#tbl-hm-coverage-summary caption="Coverage summary and reconciliation for hiring-manager"}

| Metric                                                   | Value                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission tokens granted                                | 4                                                                                                                                                                                                                                                                                                                                                                   |
| Visible navigation items                                 | 12 (8 sidebar + 4 settings)                                                                                                                                                                                                                                                                                                                                         |
| Coverage CLI reachable pages                             | 16                                                                                                                                                                                                                                                                                                                                                                  |
| Pages reachable on the seeded baseline                   | 17 effective: 15 CLI-effective pages (including `/reports/[key]` for 4 keys) plus 2 session-only self-service pages (`/me/attendance`, `/me/attendance/corrections`); `/exports` redirects to `/403`                                                                                                                                                                |
| Coverage CLI reachable actions                           | 4 of 102 (static permission match)                                                                                                                                                                                                                                                                                                                                  |
| Documented reachable exported actions                    | 11 (4 static + 7 domain/session actions)                                                                                                                                                                                                                                                                                                                            |
| Unknown tokens in navigation, guards or actions          | none                                                                                                                                                                                                                                                                                                                                                                |
| Missing role codes or demo account in seed               | none                                                                                                                                                                                                                                                                                                                                                                |
| Navigation items without a page route                    | none                                                                                                                                                                                                                                                                                                                                                                |
| Unguarded app pages (product-wide)                       | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`; `/approvals` and `/settings` redirect for this role, while `/notifications`, the four settings pages and `/me/attendance/corrections` (plus `/me/attendance`) are reachable session-gated pages |
| Actions without a static permission check (product-wide) | 16 exported actions; 7 are reachable for this role through a domain check or session (`moveApplicationStageAction`, `createCorrectionAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction`)                                                                                          |
| Reachable pages not linked from navigation               | `/exports` (effective 403), `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`, `/reports/[key]`                                                                                                                                                                                                                                                                   |

:::
::: callout {type="note" title="Why /exports is still documented"}
The static coverage tool reads the first permission token in a page file and
records `/exports` because the page calls `can(actor, "hris.report.view")`.
The page immediately also checks `hris.report.export` and `hris.audit.read`:
`if (!canView || (!canExport && !canAudit)) redirect("/403")`. For this role
`canView` is true and both `canExport` and `canAudit` are false, so a direct
visit lands on `/403`. The capture harness also rejects the route as
unreachable for this role, which is why no screenshot exists for it.
:::

## Forbidden and out-of-scope list {#hiring-manager-boundaries}

The following routes and actions are outside the Hiring Manager's scope. A
route guard redirects to `/403`; an API or server action returns the coded
error shown in [Hiring Manager troubleshooting](#hiring-manager-troubleshooting).
`/me/attendance` and `/me/attendance/corrections` are **not** forbidden: they
are session-only self-service pages listed in
[Session-only self-service pages](#tbl-hm-pages-selfservice).
::: table {#tbl-hm-boundaries-routes caption="Forbidden route areas and the observed boundary"}

| Route area                                                                           | Guard or rule                                               | Result for the Hiring Manager                             |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- | --------------------------------------------------------- |
| `/exports`                                                                           | `report.view` then requires `report.export` or `audit.read` | Redirect to `/403`                                        |
| `/people`, `/people/new`, `/people/[id]`                                             | `hris.employee.read` / `hris.employee.create`               | Redirect to `/403`                                        |
| `/organization`                                                                      | `hris.org.read`                                             | Redirect to `/403`                                        |
| `/attendance`, `/attendance/*`, `/corrections/*`                                     | attendance permission tokens                                | Redirect to `/403`                                        |
| `/me/profile`, `/me/leave`, `/me/payslips`                                           | self, leave and payslip tokens                              | Redirect to `/403`                                        |
| `/approvals`, `/approvals/[id]`                                                      | approval tokens                                             | Redirect to `/403` (nav item hidden)                      |
| `/payroll`, `/payroll/*`, `/payslips/[id]`                                           | payroll tokens                                              | Redirect to `/403`                                        |
| `/performance`, `/performance/*`                                                     | performance, competency and career tokens                   | Redirect to `/403`                                        |
| `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit` | identity and audit tokens                                   | Redirect to `/403`                                        |
| `/hiring/vacancies/[id]` outside assigned scope                                      | assigned vacancy scope                                      | Redirect to `/403`; missing id renders 404                |
| `/hiring/candidates/[id]` outside assigned scope                                     | candidate scope through visible vacancies                   | Redirect to `/403`; missing id renders 404                |
| `/reports/[key]` for a report without its definition permission                      | `canViewReport(actor, definition)`                          | Redirect to `/403`; unknown key renders 404               |
| `/api/v1/hiring/*` mutations without the required token                              | permission and scope checks                                 | Coded error (`FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`) |
| `/api/v1/public/{tenantCode}/me/*`, apply and offer respond                          | candidate session                                           | Not usable by an internal HRIS session                    |
| `/api/internal/jobs/run`                                                             | internal job token                                          | Not a user surface; disabled without a token              |

:::
::: table {#tbl-hm-boundaries-actions caption="Out-of-scope actions and their refusal"}

| Attempt                                                                                               | Result                                                                                                                             |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Open a vacancy that is not assigned to `STC-00006`                                                    | `/403` from `assertVacancyInScope` (`FORBIDDEN_SCOPE`)                                                                             |
| Move an application of an unassigned vacancy                                                          | `FORBIDDEN_SCOPE` from `moveApplicationStage`                                                                                      |
| Submit a scorecard for an interview where the actor is neither interviewer nor vacancy hiring manager | `FORBIDDEN_SCOPE` from `submitScorecard`                                                                                           |
| Create or edit a vacancy                                                                              | `FORBIDDEN_SCOPE` (token missing)                                                                                                  |
| Schedule, update or cancel an interview                                                               | `FORBIDDEN_SCOPE` (token missing)                                                                                                  |
| Create or send an offer, or edit an offer template                                                    | `FORBIDDEN_SCOPE` (token missing)                                                                                                  |
| Convert a hired candidate                                                                             | `FORBIDDEN_SCOPE` (token missing)                                                                                                  |
| Read a record of another tenant                                                                       | `TENANT_SCOPE_VIOLATION` (rendered as `/403` on pages)                                                                             |
| Request an export or download an export artifact                                                      | `FORBIDDEN_SCOPE` (token missing); button disabled                                                                                 |
| Share a saved view with other users                                                                   | The Shared visibility option requires `hris.report.catalog.manage`; only Private is offered                                        |
| View the masked salary of an offer                                                                    | Salary is null and flagged in `maskedFields`; UI renders `••••` with the tooltip `Hidden because your role cannot view this field` |
| View the `rating` value of a performance review                                                       | Column omitted from `visibleReportColumns`; alert lists `Rating` as masked                                                         |

:::
