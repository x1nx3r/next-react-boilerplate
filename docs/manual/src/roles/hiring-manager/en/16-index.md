# Hiring Manager index {#hiring-manager-index}

Quick-reference indexes for the Hiring Manager manual: the chapter map, every
reachable route, the permission and action lookup, error codes, figure
anchors and the screenshot manifest. Anchors in this chapter are stable and
shared by the English and Indonesian editions.

## Document map {#hiring-manager-doc-map}

::: table {#tbl-hm-index-doc-map caption="Manual chapter map"}

| Chapter | Title                                                             | What it answers                                                                      |
| ------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 10      | [Hiring Manager role overview](#hiring-manager-overview)          | Who the role is, role facts, scope, can and cannot do, tokens, before you start      |
| 11      | [Reachable pages, navigation and actions](#hiring-manager-pages)  | Navigation map, permission matrix, reachable pages, actions, API surface, boundaries |
| 12      | [Daily workflows](#hiring-manager-workflows)                      | Step-by-step tasks, figures, rules, handoffs, audit and notifications                |
| 13      | [Hiring Manager troubleshooting](#hiring-manager-troubleshooting) | 403 cases, empty states, validation rules, error codes, FAQ, checklist               |
| 14      | [Hiring Manager glossary](#hiring-manager-glossary)               | Role-specific terms                                                                  |
| 15      | [Screen reference](#hiring-manager-screens)                       | Field-by-field screens, dialogs and states with figures                              |
| 16      | [Hiring Manager index](#hiring-manager-index)                     | This quick-reference index                                                           |

:::
Shared chapters: [How to use this manual](#how-to-use), [Logging in](#login),
[Navigation and permission model](#navigation-and-permissions),
[Common errors](#common-errors), [Glossary](#glossary) and
[Screenshot and annotation conventions](#screenshot-conventions).

## Route index {#hiring-manager-route-index}

::: table {#tbl-hm-index-routes caption="Route index with guard, effective access and documentation"}

| Route                        | Guard or rule                                      | Effective result                                              | Documented in                                                                                                                 |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`                 | `hris.identity.user.read` (not held)               | Personal fallback dashboard                                   | [Dashboard](#hiring-manager-screen-dashboard), [Sign in and orient](#hiring-manager-wf-start)                                 |
| `/hiring/vacancies`          | `hris.hiring.vacancy.read`                         | Assigned vacancies list, read-only                            | [Vacancies list](#hiring-manager-screen-vacancies), [Review assigned vacancies](#hiring-manager-wf-vacancies)                 |
| `/hiring/vacancies/[id]`     | `hris.hiring.vacancy.read` + assigned scope        | Read-only vacancy detail                                      | [Vacancy detail](#hiring-manager-screen-vacancy-detail)                                                                       |
| `/hiring/pipeline`           | `hris.hiring.vacancy.read`                         | Stage board; move for assigned manager                        | [Pipeline board](#hiring-manager-screen-pipeline), [Move an application](#hiring-manager-wf-pipeline)                         |
| `/hiring/candidates`         | `hris.hiring.candidate.read`                       | Candidate list in assigned scope                              | [Candidates list](#hiring-manager-screen-candidates), [Review candidates](#hiring-manager-wf-candidates)                      |
| `/hiring/candidates/[id]`    | `hris.hiring.candidate.read` + assigned scope      | Candidate profile and stage history                           | [Candidate detail](#hiring-manager-screen-candidate-detail)                                                                   |
| `/hiring/interviews`         | `candidate.read` OR `application.manage`           | Interview list; scorecard action                              | [Interviews](#hiring-manager-screen-interviews), [Interviews workflow](#hiring-manager-wf-interviews)                         |
| `/hiring/offers`             | `offer.manage` OR `candidate.read`                 | Read-only offers and templates; salary masked                 | [Offers](#hiring-manager-screen-offers), [Offers workflow](#hiring-manager-wf-offers)                                         |
| `/reports`                   | `hris.report.view`                                 | Four report cards                                             | [Reports catalog](#hiring-manager-screen-reports)                                                                             |
| `/reports/[key]`             | `report.view` + report permission                  | Four report keys; others 403                                  | [Report detail](#hiring-manager-screen-report-detail), [Run reports](#hiring-manager-wf-reports)                              |
| `/exports`                   | `report.view` then `report.export` OR `audit.read` | Redirect to `/403`                                            | [Forbidden routes](#hiring-manager-boundaries)                                                                                |
| `/notifications`             | session                                            | Own notifications                                             | [Notifications](#hiring-manager-screen-notifications), [Notifications workflow](#hiring-manager-wf-notifications)             |
| `/settings/profile`          | session                                            | Own profile                                                   | [Profile settings](#hiring-manager-screen-settings-profile)                                                                   |
| `/settings/password`         | session                                            | Change password                                               | [Password settings](#hiring-manager-screen-settings-password)                                                                 |
| `/settings/appearance`       | session                                            | Theme, language, color theme                                  | [Appearance settings](#hiring-manager-screen-settings-appearance)                                                             |
| `/settings/security`         | session                                            | Two-factor authentication                                     | [Security settings](#hiring-manager-screen-settings-security)                                                                 |
| `/me/attendance`             | — (session)                                        | Punch card for own attendance; history and leave quota hidden | [My attendance](#hiring-manager-screen-my-attendance), [Attendance workflow](#hiring-manager-wf-attendance)                   |
| `/me/attendance/corrections` | — (session)                                        | Own correction request form and list                          | [Attendance corrections](#hiring-manager-screen-attendance-corrections), [Attendance workflow](#hiring-manager-wf-attendance) |
| `/settings`                  | redirect                                           | Redirects to `/settings/profile`                              | [Reachable pages](#tbl-hm-pages-settings)                                                                                     |
| `/403`                       | global guard destination                           | Access denied page                                            | [403 and access boundaries](#hiring-manager-403)                                                                              |

:::

## Permission and action index {#hiring-manager-permission-index}

::: table {#tbl-hm-index-permissions caption="Permission token and action index"}

| Token or action                  | Type          | Screens or entry points                                                                                                                                                     |
| -------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | permission    | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, offer templates card, `GET /api/v1/hiring/vacancies*`, `GET .../config`, `GET .../offer-templates`       |
| `hris.hiring.candidate.read`     | permission    | `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`, hiring candidate/pipeline reports, `GET` candidates/applications/interviews/offers |
| `hris.hiring.scorecard.submit`   | permission    | Scorecard dialog on `/hiring/interviews`; `submitScorecardAction`; `POST .../scorecard`                                                                                     |
| `hris.report.view`               | permission    | `/reports`, `/reports/[key]`, saved views, `/exports` guard                                                                                                                 |
| `submitScorecardAction`          | server action | Scorecard dialog on `/hiring/interviews`                                                                                                                                    |
| `createSavedViewAction`          | server action | Save view dialog on `/reports/[key]`                                                                                                                                        |
| `updateSavedViewAction`          | server action | Edit saved view on `/reports/[key]`                                                                                                                                         |
| `deleteSavedViewAction`          | server action | Delete saved view on `/reports/[key]`                                                                                                                                       |
| `moveApplicationStageAction`     | server action | Stage move dialog on `/hiring/pipeline` and `/hiring/candidates/[id]` (assigned manager only)                                                                               |
| `createCorrectionAction`         | server action | CorrectionForm on `/me/attendance/corrections`; own employee only                                                                                                           |
| `updateProfileAction`            | server action | `/settings/profile`                                                                                                                                                         |
| `markNotificationReadAction`     | server action | `Mark read` on `/notifications`                                                                                                                                             |
| `markAllNotificationsReadAction` | server action | `Mark all read` on `/notifications`                                                                                                                                         |
| `setLocale`                      | server action | Language switcher in the header and Language select on `/settings/appearance`                                                                                               |
| `confirmPasswordAction`          | server action | `/confirm-password` auth route                                                                                                                                              |

:::

## Error and status index {#hiring-manager-error-index}

::: table {#tbl-hm-index-errors caption="Error code and state quick index"}

| Code or state                   | Where it appears                                                                                 | Reference                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `FORBIDDEN_SCOPE`               | Page redirects to `/403`, action and API refusals                                                | [Error code reference](#hiring-manager-error-codes), [403 cases](#hiring-manager-403)            |
| `TENANT_SCOPE_VIOLATION`        | Page redirects to `/403`, API refusals, conversion                                               | [Error code reference](#hiring-manager-error-codes)                                              |
| `UNAUTHORIZED`                  | Session expired on actions and API                                                               | [Error code reference](#hiring-manager-error-codes)                                              |
| `VALIDATION_FAILED`             | Report filter alert, form field validation, cursor invalid                                       | [Validation rules](#hiring-manager-validation)                                                   |
| `NOT_FOUND`                     | Unknown record id renders 404                                                                    | [Error code reference](#hiring-manager-error-codes)                                              |
| `CONFLICT_STATE`                | Stale stage move, cancelled/no-show scorecard, notification already read                         | [Stage rules](#tbl-hm-wf-stage-rules)                                                            |
| `STAGE_TRANSITION_INVALID`      | Stage move dialog and API                                                                        | [Stage rules](#tbl-hm-wf-stage-rules)                                                            |
| `SCORECARD_INCOMPLETE`          | Scorecard dialog and API                                                                         | [Scorecard validation](#tbl-hm-ts-validation-stage)                                              |
| `REPORT_VIEW_CONFLICT`          | Saved view dialog                                                                                | [Saved views](#hiring-manager-screen-saved-views)                                                |
| `RANGE_TOO_LARGE`               | Report filter alert                                                                              | [Validation rules](#hiring-manager-validation)                                                   |
| `FILTER_NOT_ALLOWED`            | Report filter alert                                                                              | [Validation rules](#hiring-manager-validation)                                                   |
| `RATE_LIMITED`                  | Login, confirm-password and API throttling                                                       | [Error code reference](#hiring-manager-error-codes)                                              |
| Empty states                    | All hiring lists and reports on the seeded baseline                                              | [Empty states](#hiring-manager-empty)                                                            |
| Session-only pages              | `/me/attendance` and `/me/attendance/corrections` reachable by session                           | [Session-only pages](#tbl-hm-pages-selfservice)                                                  |
| Frozen-clock capture limitation | `/reports/employee.headcount` has no committed capture while the shared preload lacks `Date.UTC` | [Employee headcount state and capture limitation](#hiring-manager-screen-report-headcount-error) |
| Attendance self-service errors  | Check-in/out and correction form alerts                                                          | [Attendance error codes](#tbl-hm-ts-errors-3)                                                    |

:::

## Figure index {#hiring-manager-figure-index}

::: table {#tbl-hm-index-figures caption="Figure anchor and caption index"}

| Anchor                                       | Caption                                                                                                       | Chapter |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------- |
| `#fig-hm-wf-dashboard`                       | Dashboard with the personal fallback profile, stat cards and settings shortcuts                               | 12      |
| `#fig-hm-wf-vacancies`                       | Vacancies list on the seeded baseline with status filters and empty state                                     | 12      |
| `#fig-hm-wf-candidates`                      | Candidates list with vacancy, stage, source and date filters                                                  | 12      |
| `#fig-hm-wf-pipeline`                        | Pipeline board empty state with the Go to vacancies action                                                    | 12      |
| `#fig-hm-wf-interviews`                      | Interviews list with status filters and no scheduling controls                                                | 12      |
| `#fig-hm-wf-offers`                          | Offers list with read-only offer templates card                                                               | 12      |
| `#fig-hm-wf-report`                          | Hiring candidates report with filters, disabled Export and empty result                                       | 12      |
| `#fig-hm-wf-notifications`                   | Notifications page with All and Unread only filters and empty state                                           | 12      |
| `#fig-hm-screen-dashboard-annotated`         | Annotated dashboard: 1 visible sidebar groups, 2 personal fallback profile, 3 role, status and security cards | 15      |
| `#fig-hm-screen-vacancies-annotated`         | Annotated vacancies list: 1 status filter and search, 2 empty state                                           | 15      |
| `#fig-hm-screen-candidates-annotated`        | Annotated candidates list: 1 filters, 2 empty state                                                           | 15      |
| `#fig-hm-screen-reports-catalog`             | Reports catalog showing the four reports visible to the Hiring Manager                                        | 15      |
| `#fig-hm-screen-report-hiring-pipeline`      | Hiring pipeline report filters, empty saved views and empty result                                            | 15      |
| `#fig-hm-screen-report-candidates-annotated` | Annotated hiring candidates report: 1 disabled Export, 2 filter panel                                         | 15      |
| `#fig-hm-screen-report-rating`               | Performance rating distribution report with the Rating column masked                                          | 15      |
| `#fig-hm-screen-settings-profile`            | Profile settings form                                                                                         | 15      |
| `#fig-hm-screen-settings-password`           | Password settings form                                                                                        | 15      |
| `#fig-hm-screen-settings-appearance`         | Appearance settings with theme, language and color theme controls                                             | 15      |
| `#fig-hm-screen-settings-security`           | Security settings with two-factor authentication disabled                                                     | 15      |
| `#fig-hm-screen-mobile-dashboard`            | Mobile dashboard with collapsed navigation and stacked cards                                                  | 15      |
| `#fig-hm-screen-mobile-vacancies`            | Mobile vacancies page with wrapped filters and empty state                                                    | 15      |
| `#fig-hm-screen-mobile-notifications`        | Mobile notifications page with filters and empty state                                                        | 15      |
| `#fig-hm-screen-mobile-appearance`           | Mobile appearance settings with stacked controls                                                              | 15      |

:::

## Screenshot manifest {#hiring-manager-index-shots}

The manifest at `docs/manual/src/roles/hiring-manager/screenshots.json`
defines **19 shots**: 15 base shots captured at desktop and mobile in EN and
ID, plus 4 annotated desktop shots in EN and ID. All resulting 76 WebP files
are committed under
`docs/manual/src/roles/hiring-manager/assets/<locale>/<viewport>/`.
::: table {#tbl-hm-index-shots-1 caption="Screenshot manifest (1 of 2): base shots"}

| Shot name                    | Path                                       | Viewports       | Locales |
| ---------------------------- | ------------------------------------------ | --------------- | ------- |
| `dashboard`                  | `/dashboard`                               | desktop, mobile | en, id  |
| `vacancies`                  | `/hiring/vacancies`                        | desktop, mobile | en, id  |
| `pipeline`                   | `/hiring/pipeline`                         | desktop, mobile | en, id  |
| `candidates`                 | `/hiring/candidates`                       | desktop, mobile | en, id  |
| `interviews`                 | `/hiring/interviews`                       | desktop, mobile | en, id  |
| `offers`                     | `/hiring/offers`                           | desktop, mobile | en, id  |
| `reports-catalog`            | `/reports`                                 | desktop, mobile | en, id  |
| `report-hiring-pipeline`     | `/reports/hiring.pipeline`                 | desktop, mobile | en, id  |
| `report-hiring-candidates`   | `/reports/hiring.candidates`               | desktop, mobile | en, id  |
| `report-rating-distribution` | `/reports/performance.rating_distribution` | desktop, mobile | en, id  |
| `notifications`              | `/notifications`                           | desktop, mobile | en, id  |
| `settings-profile`           | `/settings/profile`                        | desktop, mobile | en, id  |
| `settings-password`          | `/settings/password`                       | desktop, mobile | en, id  |
| `settings-appearance`        | `/settings/appearance`                     | desktop, mobile | en, id  |
| `settings-security`          | `/settings/security`                       | desktop, mobile | en, id  |

:::
::: table {#tbl-hm-index-shots-2 caption="Screenshot manifest (2 of 2): annotated desktop shots"}

| Shot name                     | Path                         | Viewports | Locales | Annotations                       |
| ----------------------------- | ---------------------------- | --------- | ------- | --------------------------------- |
| `dashboard-annotated`         | `/dashboard`                 | desktop   | en, id  | 3 boxes (sidebar, profile, stats) |
| `vacancies-annotated`         | `/hiring/vacancies`          | desktop   | en, id  | 2 boxes (filters, empty state)    |
| `candidates-annotated`        | `/hiring/candidates`         | desktop   | en, id  | 2 boxes (filters, empty state)    |
| `report-candidates-annotated` | `/reports/hiring.candidates` | desktop   | en, id  | 2 boxes (export action, filters)  |

:::
The `report-employee-headcount` shot is intentionally not in the manifest while the shared frozen-clock preload makes that route render an error boundary; the report is documented textually in [Employee headcount state and capture limitation](#hiring-manager-screen-report-headcount-error). The session-only pages `/me/attendance` and `/me/attendance/corrections` are also documented textually; the manifest validator accepts only CLI reachable/direct routes.
The annotated shots are referenced only by the screen reference's annotated
figures; the base `report-candidates-annotated.annotated.webp` variant shows
the disabled Export action and the filter panel, while
`report-hiring-candidates.webp` (base shot) is the figure used in the
workflows chapter. All figure sources resolve to committed assets, not to the
ignored `.manus/manual/screenshots` cache, so a deterministic PDF rebuild
needs no capture cache.
