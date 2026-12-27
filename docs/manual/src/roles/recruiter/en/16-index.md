# Recruiter index {#recruiter-index}

Quick lookup for the Recruiter manual. Every anchor points inside this PDF;
every figure asset is committed under
`docs/manual/src/roles/recruiter/assets/`.

## Route and page index {#recruiter-index-routes}

::: table {#tbl-recruiter-index-routes caption="Route and page index for the Recruiter"}

| Route                                          | Access result                                         | Manual anchor                           |
| ---------------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| `/dashboard`                                   | 200; self-service dashboard                           | `#recruiter-screen-dashboard`           |
| `/notifications`                               | 200; notification list                                | `#recruiter-screen-notifications`       |
| `/hiring/vacancies`                            | 200; vacancy list and create                          | `#recruiter-screen-vacancies`           |
| `/hiring/vacancies/[id]`                       | 200 for in-scope vacancy; 404 unknown                 | `#recruiter-screen-vacancy-detail`      |
| `/hiring/pipeline`                             | 200; pipeline board                                   | `#recruiter-screen-pipeline`            |
| `/hiring/candidates`                           | 200; candidate list                                   | `#recruiter-screen-candidates`          |
| `/hiring/candidates/[id]`                      | 200 for in-scope candidate; 404 unknown               | `#recruiter-screen-candidate-detail`    |
| `/hiring/interviews`                           | 200; interviews list                                  | `#recruiter-screen-interviews`          |
| `/hiring/offers`                               | 200; offers list and templates                        | `#recruiter-screen-offers`              |
| `/reports`                                     | 200; four report cards                                | `#recruiter-screen-reports`             |
| `/reports/[key]`                               | 200 for four keys; 403 for denied; 404 unknown        | `#recruiter-screen-report-detail`       |
| `/settings/profile`                            | 200; profile form                                     | `#recruiter-screen-settings-profile`    |
| `/settings/password`                           | 200; password form                                    | `#recruiter-screen-settings-password`   |
| `/settings/appearance`                         | 200; theme, language, colour theme                    | `#recruiter-screen-settings-appearance` |
| `/settings/security`                           | 200; two-factor settings                              | `#recruiter-screen-settings-security`   |
| `/settings`                                    | Redirects to `/settings/profile`                      | `#recruiter-boundaries`                 |
| `/exports`                                     | Runtime redirect to `/403`                            | `#recruiter-boundaries`                 |
| `/confirm-password`                            | 200; recent password confirmation utility             | `#recruiter-wf-self-service`            |
| `/careers/STC`, `/careers/TCN`, `/careers/TCL` | 200 public list; empty in seeded baseline             | `#recruiter-screen-careers`             |
| `/careers/[tenant]/jobs/[id]`                  | 200 for OPEN vacancy; 404 otherwise                   | `#recruiter-screen-careers`             |
| `/careers/[tenant]/me/profile`                 | Candidate area; 200 with notice for recruiter session | `#recruiter-screen-careers`             |

:::

## Server action index {#recruiter-index-actions}

::: table {#tbl-recruiter-index-actions caption="Recruiter-reachable server actions and their screens"}

| Action                           | Screen or surface                                 |
| -------------------------------- | ------------------------------------------------- |
| `createVacancyAction`            | Vacancies — New vacancy dialog                    |
| `updateVacancyAction`            | Vacancies and Vacancy detail — Edit dialog        |
| `publishVacancyAction`           | Vacancy detail — Publish dialog                   |
| `holdVacancyAction`              | Vacancy detail — Hold dialog                      |
| `closeVacancyAction`             | Vacancy detail — Close dialog                     |
| `archiveVacancyAction`           | Vacancy detail — Archive dialog                   |
| `moveApplicationStageAction`     | Pipeline board and Candidate detail — Move dialog |
| `scheduleInterviewAction`        | Interviews — Schedule interview dialog            |
| `updateInterviewAction`          | Interviews — Update interview dialog              |
| `cancelInterviewAction`          | Interviews — Cancel interview dialog              |
| `submitScorecardAction`          | Interviews — Scorecard dialog                     |
| `createOfferTemplateAction`      | Offers — New template dialog                      |
| `updateOfferTemplateAction`      | Offers — Edit template dialog                     |
| `createOfferAction`              | Offers — New offer dialog                         |
| `sendOfferAction`                | Offers — Send offer dialog                        |
| `convertApplicationAction`       | Candidate detail — Convert to employee dialog     |
| `createSavedViewAction`          | Report detail — Save view dialog                  |
| `updateSavedViewAction`          | Report detail — Edit saved view dialog            |
| `deleteSavedViewAction`          | Report detail — Delete saved view dialog          |
| `updateProfileAction`            | Settings Profile — Save profile                   |
| `markNotificationReadAction`     | Notifications — Mark read                         |
| `markAllNotificationsReadAction` | Notifications — Mark all read                     |
| `setLocale`                      | Header language switcher and Settings Appearance  |
| `confirmPasswordAction`          | Confirm password utility page                     |

:::

## Permission index {#recruiter-index-permissions}

::: table {#tbl-recruiter-index-permissions caption="Recruiter permission tokens and primary surfaces"}

| Token                            | Primary surfaces                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | Vacancies, Vacancy detail, Pipeline, hiring config read, hiring pipeline report                   |
| `hris.hiring.vacancy.edit`       | Vacancy create and edit, lifecycle dialogs, vacancy form options                                  |
| `hris.hiring.candidate.read`     | Candidates, Candidate detail, Interviews and Offers reads, hiring candidates report               |
| `hris.hiring.application.manage` | Pipeline stage moves, interview scheduling, updates and cancellation                              |
| `hris.hiring.scorecard.submit`   | Scorecard dialog and action (assignment check enforced server-side)                               |
| `hris.hiring.offer.manage`       | Offer create and send, offer templates create and edit                                            |
| `hris.hiring.convert`            | Candidate detail Convert to employee dialog and action                                            |
| `hris.report.view`               | Reports catalog, four report detail pages, private saved views                                    |
| `hris.export`                    | Sensitive export permission flag; no recruiter reachable export path without `hris.report.export` |

:::

## Figure index {#recruiter-index-figures}

::: table {#tbl-recruiter-index-figures caption="Figure index with committed assets and manual anchors"}

| Figure | Asset (English locale)                                         | Anchor                                           |
| ------ | -------------------------------------------------------------- | ------------------------------------------------ |
| 1      | `assets/en/desktop/dashboard-annotated.annotated.webp`         | `#fig-recruiter-dashboard`                       |
| 2      | `assets/en/desktop/hiring-vacancies-annotated.annotated.webp`  | `#fig-recruiter-vacancies`                       |
| 3      | `assets/en/desktop/hiring-pipeline-annotated.annotated.webp`   | `#fig-recruiter-pipeline`                        |
| 4      | `assets/en/desktop/hiring-interviews-annotated.annotated.webp` | `#fig-recruiter-interviews`                      |
| 5      | `assets/en/desktop/hiring-offers-annotated.annotated.webp`     | `#fig-recruiter-offers`                          |
| 6      | `assets/en/desktop/reports-annotated.annotated.webp`           | `#fig-recruiter-reports`                         |
| 7      | `assets/en/desktop/dashboard.webp`                             | `#fig-recruiter-screen-dashboard`                |
| 8      | `assets/en/desktop/notifications.webp`                         | `#fig-recruiter-screen-notifications`            |
| 9      | `assets/en/desktop/hiring-vacancies.webp`                      | `#fig-recruiter-screen-vacancies`                |
| 10     | `assets/en/desktop/hiring-pipeline.webp`                       | `#fig-recruiter-screen-pipeline`                 |
| 11     | `assets/en/desktop/hiring-interviews.webp`                     | `#fig-recruiter-screen-interviews`               |
| 12     | `assets/en/desktop/hiring-offers.webp`                         | `#fig-recruiter-screen-offers`                   |
| 13     | `assets/en/desktop/reports.webp`                               | `#fig-recruiter-screen-reports`                  |
| 14     | `assets/en/desktop/report-hiring-pipeline.webp`                | `#fig-recruiter-screen-report-hiring-pipeline`   |
| 15     | `assets/en/desktop/report-hiring-candidates.webp`              | `#fig-recruiter-screen-report-hiring-candidates` |
| 16     | `assets/en/desktop/report-performance-rating.webp`             | `#fig-recruiter-screen-report-performance`       |
| 17     | `assets/en/desktop/settings-password.webp`                     | `#fig-recruiter-screen-settings-password`        |
| 18     | `assets/en/desktop/settings-security.webp`                     | `#fig-recruiter-screen-settings-security`        |

:::

The Indonesian locale uses the same figure order with the `assets/id/desktop/`
and `assets/id/mobile/` assets. Mobile desktop-width companions exist for all
12 plain shots under `assets/<locale>/mobile/`.

## Cross-chapter index {#recruiter-index-chapters}

- Role facts and boundaries: [Recruiter role overview](#recruiter-overview).
- Navigation, permissions, routes, actions and APIs:
  [Recruiter pages, actions and permissions](#recruiter-pages-actions).
- Task walkthroughs: [Recruiter workflows](#recruiter-workflows).
- Errors, validation, FAQ and handoffs:
  [Recruiter troubleshooting](#recruiter-troubleshooting).
- Terms: [Recruiter glossary](#recruiter-glossary) and
  [Glossary](#glossary).
- Shared guidance: [How to use this manual](#how-to-use),
  [Logging in](#login), [Navigation and permission model](#navigation-and-permissions),
  [Common errors](#common-errors) and
  [Screenshot and annotation conventions](#screenshot-conventions).
