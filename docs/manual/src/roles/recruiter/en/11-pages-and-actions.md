# Recruiter pages, actions and permissions {#recruiter-pages-actions}

This chapter is the zero-gap coverage matrix for the Recruiter role. It merges
the static output of `node scripts/manual/coverage.mjs --role recruiter` with a
runtime route, screen and API audit performed while signed in as
`recruiter@example.com` in the seeded demo database.

## Coverage method and results {#recruiter-coverage-method}

Run the static matrix from the repository root:

```sh
node scripts/manual/coverage.mjs --role recruiter
```

The static report returns 9 granted permission tokens, 12 navigation items,
16 reachable pages (12 via navigation and 4 via a direct guard), 18
token-matched server actions and zero unknown tokens, zero missing role codes
and zero navigation items without a route.

The runtime audit visited every route in a browser session, queried the
internal and public API families, and confirmed one static false positive:

- `/exports` is counted statically because its page guard reads
  `hris.report.view`. At runtime the page also requires `hris.report.export`
  or `hris.audit.read`; the Recruiter holds neither, so `/exports` redirects to
  `/403`.
- `/settings` is an unguarded redirect page that immediately redirects to
  `/settings/profile`; it is not a content page and not in navigation.
- `/confirm-password` is an authenticated auth-group utility page that is
  reachable by URL for a signed-in Recruiter and backs the
  `confirmPasswordAction` server action.
- The two dynamic detail routes `/hiring/vacancies/[id]` and
  `/hiring/candidates/[id]` are reachable for any in-scope record; an unknown
  identifier renders the application not-found page.

::: callout {type="warning" title="Static coverage versus runtime guard"}
The coverage CLI records the first permission token in a page source. A page
that checks an additional token can still redirect to `/403`. The matrix below
records the runtime result for that reason.
:::

::: table {#tbl-recruiter-coverage caption="Recruiter coverage summary"}

| Metric                                          | Value                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Permission tokens granted                       | 9 of 100                                                                                                                                                     |
| Navigation groups and visible items             | 4 groups (Home, Work, Hiring, Reports); 12 items (8 application items plus 4 settings items)                                                                 |
| Reachable pages (CLI static)                    | 16: 12 via navigation and 4 via direct guard                                                                                                                 |
| Runtime reachable internal app pages            | 15 (the 16 static pages minus `/exports`, which redirects to `/403` at runtime)                                                                              |
| `/settings` redirect (separate row)             | `/settings` redirects to `/settings/profile`                                                                                                                 |
| `/exports` runtime boundary                     | Static guard `hris.report.view`; runtime `/403` because `hris.report.export` and `hris.audit.read` are absent                                                |
| Dynamic record routes                           | 2: `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`                                                                                                       |
| Report detail keys visible                      | 4 of 13 catalog keys: `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`                                        |
| Public career portal pages                      | 3: `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                                                        |
| Public `/api/v1/public` route files             | 7 files and 8 method handlers                                                                                                                                |
| Reachable server actions (token-checked)        | 18 of 102 exported server actions                                                                                                                            |
| Reachable server actions (actor/domain-checked) | 6: `moveApplicationStageAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `setLocale`, `confirmPasswordAction` |
| Missing role codes in registry                  | 0                                                                                                                                                            |
| Demo account missing from seed                  | false                                                                                                                                                        |
| Nav items without a page route                  | 0                                                                                                                                                            |
| Unknown permission tokens (nav/page/action)     | 0 / 0 / 0                                                                                                                                                    |
| App pages without a permission token            | 8, all outside the Recruiter scope except `/notifications` and the four `/settings/*` pages                                                                  |
| Server actions without a literal token          | 16; 6 are reachable for the Recruiter, the rest belong to other modules                                                                                      |
| Reachable pages not in navigation               | 4: `/exports`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/reports/[key]`                                                                         |

:::

## Hiring navigation map {#recruiter-nav-map}

The sidebar is filtered from `src/config/navigation.ts` using the Recruiter's
9 permission tokens. Group labels and item labels are shown in English with
the Indonesian UI label in parentheses.

::: table {#tbl-recruiter-nav-app caption="Recruiter application navigation map"}

| Group (ID)         | Item (ID)                  | Href                 | Permission condition                                             |
| ------------------ | -------------------------- | -------------------- | ---------------------------------------------------------------- |
| Home (Beranda)     | Dashboard (Dasbor)         | `/dashboard`         | none — always shown                                              |
| Work (Pekerjaan)   | Notifications (Notifikasi) | `/notifications`     | none — always shown                                              |
| Hiring (Rekrutmen) | Vacancies (Lowongan)       | `/hiring/vacancies`  | `hris.hiring.vacancy.read`                                       |
| Hiring (Rekrutmen) | Pipeline (Pipeline)        | `/hiring/pipeline`   | `hris.hiring.vacancy.read`                                       |
| Hiring (Rekrutmen) | Candidates (Kandidat)      | `/hiring/candidates` | `hris.hiring.candidate.read`                                     |
| Hiring (Rekrutmen) | Interviews (Wawancara)     | `/hiring/interviews` | `hris.hiring.candidate.read` OR `hris.hiring.application.manage` |
| Hiring (Rekrutmen) | Offers (Penawaran)         | `/hiring/offers`     | `hris.hiring.offer.manage` OR `hris.hiring.candidate.read`       |
| Reports (Laporan)  | Reports (Laporan)          | `/reports`           | `hris.report.view`                                               |

:::

::: table {#tbl-recruiter-nav-settings caption="Recruiter settings navigation (account menu and settings sub-navigation)"}

| Group (ID)            | Item (ID)             | Href                   | Permission condition |
| --------------------- | --------------------- | ---------------------- | -------------------- |
| Settings (Pengaturan) | Profile (Profil)      | `/settings/profile`    | every signed-in user |
| Settings (Pengaturan) | Password (Kata sandi) | `/settings/password`   | every signed-in user |
| Settings (Pengaturan) | Appearance (Tampilan) | `/settings/appearance` | every signed-in user |
| Settings (Pengaturan) | Security (Keamanan)   | `/settings/security`   | every signed-in user |

:::

The header also exposes the sidebar toggle, notifications bell, language
switcher (`English` / `Bahasa Indonesia`), theme toggle and account menu. The
account menu links to Profile, Password, Appearance and Security.

### Hidden navigation items {#recruiter-nav-hidden}

Items the Recruiter cannot use are filtered out so the sidebar never shows a
dead link.

::: table {#tbl-recruiter-nav-hidden-items caption="Navigation groups and items hidden from the Recruiter"}

| Group or item                                                                       | Required permission                                                                                                    | Why hidden                                    |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| People (Directory, Organization, Attendance)                                        | `hris.employee.read`, `hris.org.read`, `hris.attendance.read`                                                          | Recruiter holds none of these tokens          |
| Me (My profile, My attendance, My leave, My payslips)                               | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                               | Recruiter holds none of these tokens          |
| Payroll (Periods and runs, Adjustments, Payslips)                                   | `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.adjustment.read`, `hris.payroll.payslip.read`       | Recruiter holds none                          |
| Performance (Cycles, My performance, Team reviews, Competency, Development, Career) | performance tokens                                                                                                     | Recruiter holds none                          |
| Work → Approvals                                                                    | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | Recruiter holds none                          |
| Reports → Exports                                                                   | `hris.report.export` OR `hris.audit.read`, plus `hris.report.view`                                                     | Recruiter holds neither export nor audit read |
| Administration (Users, Roles, Access scopes, Audit log)                             | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`, `hris.audit.read`                 | Recruiter holds none                          |

:::

## Permission matrix {#recruiter-permissions}

The Recruiter role code `HRIS-ROLE-005` grants exactly nine permission tokens
from `src/lib/identity/permission-registry.ts`.

::: table {#tbl-recruiter-permission-matrix caption="Recruiter permission matrix — token, effect and gates"}

| Token                            | What it unlocks                                                                                                             | Where it is checked                                                                                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`       | Vacancy list, vacancy detail, pipeline board, hiring config read, hiring pipeline report, labels                            | Vacancies, Vacancy detail, Pipeline pages; `listVacancies`, `getVacancy`, `getPipeline`, `getHiringConfig`, `hiringPipelineReport`; nav Vacancies and Pipeline                   |
| `hris.hiring.vacancy.edit`       | Create and edit vacancy; publish, hold, close and archive vacancy; hiring manager label and form options                    | Vacancy create and edit dialogs; lifecycle dialogs; all six vacancy actions; Hiring scope treats holder as company-scoped                                                        |
| `hris.hiring.candidate.read`     | Candidate list, candidate profile, application summaries and stage history, interview/offer lists, hiring candidates report | Candidates and Candidate detail pages; Interviews and Offers pages; `listCandidates`, `getCandidate`, `getApplication`, `listInterviews`, `listOffers`, `hiringCandidatesReport` |
| `hris.hiring.application.manage` | Move application stage; schedule, update and cancel interviews                                                              | Stage move dialog and action; interview dialogs and actions; Interviews nav item; domain check in `moveApplicationStage`                                                         |
| `hris.hiring.scorecard.submit`   | Open and submit the scorecard dialog (subject to interviewer or hiring-manager assignment check)                            | Scorecard dialog and `submitScorecard`; nav not required                                                                                                                         |
| `hris.hiring.offer.manage`       | Create and edit offer templates; create and send offers                                                                     | Offers page buttons and dialogs; offer template actions; offer actions                                                                                                           |
| `hris.hiring.convert`            | Convert a `HIRED` application into an Employee and Employment record                                                        | Convert dialog on candidate profile; `convertApplication`; form options for employment type, org unit and position                                                               |
| `hris.report.view`               | Reports catalog, four visible report pages, private saved views, `/exports` first guard                                     | Reports and Report detail pages; saved view actions; `/exports` guard (still fails second guard)                                                                                 |
| `hris.export`                    | Sensitive export permission flag used by reporting export gates                                                             | Held but insufficient alone: requesting or listing exports also requires `hris.report.export`                                                                                    |

:::

### Permission outcomes for reporting {#recruiter-report-permissions}

The report catalog contains 13 keys. `canViewReport` evaluates each definition
permission, or `anyPermissions` when defined. The Recruiter can open four
reports and receives `403` for the other nine.

::: table {#tbl-recruiter-report-access caption="Report catalog visibility for the Recruiter"}

| Report key                        | Required permission                            | Recruiter result                                                                                  |
| --------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `hris.report.view`                             | Visible and runs; 9 filters                                                                       |
| `hiring.pipeline`                 | `hris.hiring.vacancy.read`                     | Visible and runs; 10 filters; company hiring scope                                                |
| `hiring.candidates`               | `hris.hiring.candidate.read`                   | Visible and runs; 11 filters; name, email and phone visible because the role holds candidate read |
| `performance.rating_distribution` | `hris.report.view`                             | Visible; 4 filters; the `rating` column is masked because `hris.performance.cycle.read` is absent |
| `employee.directory`              | `hris.employee.read`                           | `/403`                                                                                            |
| `attendance.recap`                | `hris.attendance.read`                         | `/403`                                                                                            |
| `leave.balances`                  | `hris.leave.read`                              | `/403`                                                                                            |
| `leave.recap`                     | `hris.leave.read`                              | `/403`                                                                                            |
| `payroll.summary`                 | `hris.payroll.run.read`                        | `/403`                                                                                            |
| `payroll.variance`                | `hris.payroll.run.read`                        | `/403`                                                                                            |
| `performance.competency_gap`      | `hris.competency.gap.read`                     | `/403`                                                                                            |
| `identity.access_review`          | `hris.identity.user.read` OR `hris.audit.read` | `/403`                                                                                            |
| `audit.events`                    | `hris.audit.read`                              | `/403`                                                                                            |

:::

An unknown report key (for example `/reports/not-a-report`) renders the
not-found page; a known key without permission redirects to `/403`.

## Reachable pages {#recruiter-pages}

The table below lists every page counted by the coverage CLI, its page guard,
how it is reached and its runtime result in the seeded baseline.

::: table {#tbl-recruiter-pages caption="Recruiter reachable pages and runtime states"}

| Route                     | Group | Guard permission                                                           | Via          | Runtime result in seeded baseline                                                 |
| ------------------------- | ----- | -------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------- |
| `/dashboard`              | app   | `hris.identity.user.read` (first token; self-service branch for Recruiter) | nav          | 200; renders self-service profile card, three stat cards and settings shortcuts   |
| `/exports`                | app   | `hris.report.view`                                                         | direct guard | Redirects to `/403` because `hris.report.export` and `hris.audit.read` are absent |
| `/hiring/candidates`      | app   | `hris.hiring.candidate.read`                                               | nav + guard  | 200; filters plus empty state _No candidates found_                               |
| `/hiring/candidates/[id]` | app   | `hris.hiring.candidate.read`                                               | direct guard | 200 with an in-scope candidate; 404 for unknown id; 403 outside scope             |
| `/hiring/interviews`      | app   | `hris.hiring.application.manage`                                           | nav + guard  | 200; schedule button disabled, filters and empty state                            |
| `/hiring/offers`          | app   | `hris.hiring.offer.manage`                                                 | nav + guard  | 200; create disabled, filters, empty state and offer templates card               |
| `/hiring/pipeline`        | app   | `hris.hiring.vacancy.read`                                                 | nav + guard  | 200; empty state _No vacancies to show_ with link to vacancies                    |
| `/hiring/vacancies`       | app   | `hris.hiring.vacancy.read`                                                 | nav + guard  | 200; status filters, search field, empty state and **New vacancy** button         |
| `/hiring/vacancies/[id]`  | app   | `hris.hiring.vacancy.read`                                                 | direct guard | 200 with an in-scope vacancy; 404 for unknown id; 403 outside company scope       |
| `/notifications`          | app   | none (session-scoped)                                                      | nav          | 200; All / Unread only filter, Mark all read, empty state _No notifications_      |
| `/reports`                | app   | `hris.report.view`                                                         | nav + guard  | 200; 4 report cards in People, Hiring and Performance sections                    |
| `/reports/[key]`          | app   | `hris.report.view`                                                         | direct guard | 200 for 4 visible keys; `/403` for 9 denied keys; 404 for unknown key             |
| `/settings/appearance`    | app   | none (session-scoped)                                                      | nav          | 200; theme, language and colour theme picker                                      |
| `/settings/password`      | app   | none (session-scoped)                                                      | nav          | 200; current, new and confirm password form                                       |
| `/settings/profile`       | app   | none (session-scoped)                                                      | nav          | 200; name, email, phone and job title form                                        |
| `/settings/security`      | app   | none (session-scoped)                                                      | nav          | 200; two-factor status Disabled and **Enable 2FA**                                |

:::

### Redirects and 403 boundaries {#recruiter-boundaries}

::: table {#tbl-recruiter-boundaries caption="Recruiter redirects and forbidden routes"}

| Route                                                                        | Runtime result                   | Reason                                                                 |
| ---------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------- |
| `/settings`                                                                  | Redirects to `/settings/profile` | Legacy settings entry point                                            |
| `/exports`                                                                   | Redirects to `/403`              | Requires `hris.report.export` or `hris.audit.read` in addition to view |
| `/approvals`                                                                 | Redirects to `/403`              | No approval token held                                                 |
| `/people`, `/people/[id]`, `/people/new`                                     | Redirects to `/403`              | Requires `hris.employee.read` or `hris.employee.create`                |
| `/organization`                                                              | Redirects to `/403`              | Requires `hris.org.read`                                               |
| `/attendance` and sub-pages                                                  | Redirects to `/403`              | Requires attendance permissions                                        |
| `/me/profile`, `/me/payslips`, `/me/leave`, `/me/attendance`                 | Redirects to `/403`              | Requires `hris.self.read` or module read tokens                        |
| `/payroll`, `/payroll/payslips`, `/payroll/adjustments`                      | Redirects to `/403`              | Requires payroll permissions                                           |
| `/performance` and sub-pages                                                 | Redirects to `/403`              | Requires performance or competency tokens                              |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`              | Redirects to `/403`              | Requires identity or audit tokens                                      |
| `/reports/employee.directory`, `/reports/audit.events` and other denied keys | Redirects to `/403`              | Report definition permission not held                                  |
| `/hiring/vacancies/unknown-id`, `/hiring/candidates/unknown-id`              | Not-found page (404)             | Record does not exist in the seeded baseline                           |
| `/careers/stc`, `/careers/tcn` (lowercase)                                   | Not-found page (404)             | Tenant codes are matched exactly; seeded codes are `STC`, `TCN`, `TCL` |

:::

Unknown permission tokens in navigation, page guards and actions: none.
Missing role codes in the registry: none. Visible navigation items without a
route: none. The seeded demo account exists in `prisma/seed.ts` and in the
seeded database.

## Reachable server actions {#recruiter-actions}

Server actions re-check permissions close to the data. Hiding a button is never
the only protection.

### Token-checked server actions {#recruiter-actions-token}

::: table {#tbl-recruiter-actions-token caption="Reachable server actions with a literal permission token"}

| Action                      | File                              | Permission token                 | Used from                                   |
| --------------------------- | --------------------------------- | -------------------------------- | ------------------------------------------- |
| `createVacancyAction`       | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | New vacancy dialog on Vacancies             |
| `updateVacancyAction`       | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Edit vacancy dialog on Vacancies and detail |
| `publishVacancyAction`      | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Publish dialog on Vacancy detail            |
| `holdVacancyAction`         | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Hold dialog on Vacancy detail               |
| `closeVacancyAction`        | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Close dialog on Vacancy detail              |
| `archiveVacancyAction`      | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.vacancy.edit`       | Archive dialog on Vacancy detail            |
| `scheduleInterviewAction`   | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Schedule interview dialog on Interviews     |
| `updateInterviewAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Update interview dialog on Interviews       |
| `cancelInterviewAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.application.manage` | Cancel interview dialog on Interviews       |
| `submitScorecardAction`     | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.scorecard.submit`   | Scorecard dialog on Interviews              |
| `createOfferTemplateAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | New template dialog on Offers               |
| `updateOfferTemplateAction` | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Edit template dialog on Offers              |
| `createOfferAction`         | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | New offer dialog on Offers                  |
| `sendOfferAction`           | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.offer.manage`       | Send offer dialog on Offers                 |
| `convertApplicationAction`  | `src/lib/hiring/ui-actions.ts`    | `hris.hiring.convert`            | Convert dialog on Candidate detail          |
| `createSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Save view dialog on Report detail           |
| `updateSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Edit saved view dialog on Report detail     |
| `deleteSavedViewAction`     | `src/lib/reporting/ui-actions.ts` | `hris.report.view`               | Delete saved view dialog on Report detail   |

:::

### Actor and domain-checked server actions {#recruiter-actions-domain}

::: table {#tbl-recruiter-actions-domain caption="Reachable server actions without a literal permission token"}

| Action                           | File                                       | Gate and behaviour                                                                                                                                          |
| -------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moveApplicationStageAction`     | `src/lib/hiring/ui-actions.ts`             | Authenticated action; domain command requires `hris.hiring.application.manage` OR assigned hiring manager for the vacancy, then validates the stage machine |
| `updateProfileAction`            | `src/lib/settings/actions.ts`              | Authenticated action on own user; validates name, email, phone and job title                                                                                |
| `markNotificationReadAction`     | `src/app/(app)/notifications/actions.ts`   | Authenticated action; notification must belong to the actor                                                                                                 |
| `markAllNotificationsReadAction` | `src/app/(app)/notifications/actions.ts`   | Authenticated action; updates only the actor's unread notifications                                                                                         |
| `setLocale`                      | `src/lib/i18n/locale-actions.ts`           | Accepts `en` or `id`, sets the `locale` cookie and revalidates the layout                                                                                   |
| `confirmPasswordAction`          | `src/lib/auth/confirm-password-actions.ts` | Authenticated action; verifies password and marks a recent password confirmation                                                                            |

:::

Self-service password change and two-factor enable/disable use Better Auth
client endpoints (`/api/auth/*`) rather than Next server actions.

## API families {#recruiter-apis}

Internal endpoints authenticate with the Better Auth session cookie. Mutating
endpoints require a trusted same-origin request, an idempotency key (the
`idempotency-key` header or `client_request_id` body field), and return
`X-Request-Id`. Errors use the envelope
`{"error":{"code":"...","message":"...","requestId":"...","fields":{...}}}`.

### Canonical hiring API {#recruiter-api-hiring}

The canonical internal routes live under `/api/v1/hiring/*`: 24 route files
exposing 32 method handlers.

::: table {#tbl-recruiter-api-hiring caption="Canonical hiring API families reachable by the Recruiter"}

| Family               | Methods and paths                                                                                                                                                     | Permission                                                                                               | Notes                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Vacancies            | `GET` and `POST` `/api/v1/hiring/vacancies`; `GET` and `PATCH` `/api/v1/hiring/vacancies/{vacancyId}`                                                                 | `hris.hiring.vacancy.read`; edit requires `hris.hiring.vacancy.edit`                                     | Filters `companyId`, `status`, `hiringManagerEmployeeId`, `q`, `cursor`, `limit`; POST returns 201                   |
| Vacancy lifecycle    | `POST` `/api/v1/hiring/vacancies/{vacancyId}/publish`, `/hold`, `/close`, `/archive`; `GET` `/api/v1/hiring/vacancies/{vacancyId}/pipeline`                           | `hris.hiring.vacancy.edit`; pipeline read                                                                | Publish validates config; close accepts `reason` and `activeApplications` HOLD or REJECT                             |
| Candidates           | `GET` `/api/v1/hiring/candidates`; `GET` `/api/v1/hiring/candidates/{candidateId}`                                                                                    | `hris.hiring.candidate.read`                                                                             | Filters `vacancyId`, `stage`, `source`, `from`, `to`, `cursor`, `limit`; candidate outside scope is 403              |
| Applications         | `GET` `/api/v1/hiring/applications`; `GET` `/api/v1/hiring/applications/{applicationId}`; `POST` `/stage`; `POST` `/convert`                                          | candidate read; stage move and convert domain-checked                                                    | Stage payload takes exactly one of `stage`, `toStage`, `status`; convert requires `HIRED` and `hris.hiring.convert`  |
| Interviews           | `GET` and `POST` `/api/v1/hiring/interviews`; `GET` and `PATCH` `/api/v1/hiring/interviews/{interviewId}`; `POST` `/cancel`; `POST` `/scorecard`; `GET` `/scorecards` | manage for scheduling and updates; candidate read or manage for reads; scorecard token plus assignment   | Soft `warnings[]` for interviewer conflicts; GET list supports `upcoming=true`                                       |
| Offer templates      | `GET` and `POST` `/api/v1/hiring/offer-templates`; `GET` and `PATCH` `/api/v1/hiring/offer-templates/{templateId}`                                                    | read requires offer manage, config manage or vacancy read; write requires offer manage                   | Active templates feed the offer template picker                                                                      |
| Offers               | `GET` and `POST` `/api/v1/hiring/offers`; `GET` `/api/v1/hiring/offers/{offerId}`; `POST` `/api/v1/hiring/offers/{offerId}/send`                                      | `hris.hiring.offer.manage` or candidate read; send requires offer manage                                 | `offeredSalary` masked without `hris.salary.view`; send accepts EMAIL or PORTAL; WhatsApp returns `CHANNEL_DISABLED` |
| Hiring configuration | `GET` and `PATCH` `/api/v1/hiring/config`                                                                                                                             | GET requires vacancy read, config manage or portal manage; PATCH requires config manage or portal manage | Recruiter GET is 200; PATCH is 403 `FORBIDDEN_SCOPE`                                                                 |

:::

Alias compatibility routes exist for `/api/v1/interviews/*`,
`/api/v1/offers/*` and `/api/v1/applications/{applicationId}/convert`: 8
route files. They delegate to the same domain commands and permissions. There
is no root `/api/v1/vacancies`, `/api/v1/candidates` or
`/api/v1/applications` list route.

### Reporting API {#recruiter-api-reporting}

::: table {#tbl-recruiter-api-reporting caption="Reporting API families reachable by the Recruiter"}

| Endpoint                                                                  | Recruiter result                                                                                                             |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/reports`                                                     | 200; returns the 4 report definitions visible to the role                                                                    |
| `GET /api/v1/reports/{key}`                                               | 200 for `employee.headcount`, `hiring.pipeline`, `hiring.candidates`, `performance.rating_distribution`; 403 for denied keys |
| `GET /api/v1/reports/{key}/export` and `POST /api/v1/reports/{key}/views` | Export requires `hris.report.export` (`403`); saved view actions require `hris.report.view` and work for private views       |
| `GET /api/v1/reports/{key}/views` and report-views endpoints              | Private saved views for the actor; shared views require `hris.report.catalog.manage` to create                               |
| `GET /api/v1/exports` and export job endpoints                            | 403 `FORBIDDEN_SCOPE` (`Missing permission: hris.report.export`)                                                             |

:::

### Public career portal API {#recruiter-api-public}

Public portal endpoints are unauthenticated for reads and require a
`CANDIDATE` session for candidate-owned endpoints. They apply fixed-window
rate limits scoped by normalized tenant code: read 120 requests per minute,
mutation 30 requests per minute. An HRIS Recruiter session calling a
candidate-owned endpoint receives `403 FORBIDDEN_SCOPE` with message
_Candidate portal requires a candidate account._

::: table {#tbl-recruiter-api-public caption="Public portal API endpoints and recruiter session behaviour"}

| Method  | Path                                                      | Auth required     | Recruiter session result and notes                                                        |
| ------- | --------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/public/{tenantCode}/vacancies`                   | none              | 200; lists OPEN vacancies only; `q`, `cursor`, `limit` (max 50); empty in seeded baseline |
| `GET`   | `/api/v1/public/{tenantCode}/vacancies/{vacancyId}`       | none              | 404 for unpublished or unknown vacancy; 200 public fields for OPEN                        |
| `POST`  | `/api/v1/public/{tenantCode}/candidate/register`          | none              | Creates candidate User, IdentityLink, Account and Candidate; idempotency required         |
| `POST`  | `/api/v1/public/{tenantCode}/vacancies/{vacancyId}/apply` | candidate session | 403 `FORBIDDEN_SCOPE` for recruiter; candidate applies once to OPEN vacancy               |
| `GET`   | `/api/v1/public/{tenantCode}/me/profile`                  | candidate session | 403 `FORBIDDEN_SCOPE` for recruiter                                                       |
| `PATCH` | `/api/v1/public/{tenantCode}/me/profile`                  | candidate session | 403 `FORBIDDEN_SCOPE` for recruiter                                                       |
| `GET`   | `/api/v1/public/{tenantCode}/me/applications`             | candidate session | 403 `FORBIDDEN_SCOPE` for recruiter                                                       |
| `POST`  | `/api/v1/public/{tenantCode}/offers/{offerId}/respond`    | candidate session | 403 `FORBIDDEN_SCOPE` for recruiter; candidate accepts or declines a SENT offer           |

:::

Tenant codes are resolved with an exact case-sensitive lookup. The seeded
tenants are `STC`, `TCN` and `TCL`; `/api/v1/public/TCN/vacancies` returns 200
and `/api/v1/public/tcn/vacancies` returns 404 `NOT_FOUND`. Request paths
outside the proxy public patterns (tenant segment `[A-Za-z0-9][A-Za-z0-9_-]{0,31}`,
id segment `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`) redirect to `/login?next=...` when
no session cookie is present.

## Public career portal pages {#recruiter-public-pages}

::: table {#tbl-recruiter-public-pages caption="Public career portal pages reachable without a recruiter permission token"}

| Page                           | Content and behaviour                                                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Open positions list with Candidate area button; shows _No open positions_ in the seeded baseline                                                                                                                              |
| `/careers/[tenant]/jobs/[id]`  | Published vacancy detail with description, requirements, company, openings and employment type; apply card shows _Sign in to apply_ and Candidate area for a recruiter session because the session is not a candidate account |
| `/careers/[tenant]/me/profile` | Candidate profile area; requires session, redirects to `/login?next=...` without one; shows _Candidate account required_ for a recruiter session                                                                              |

:::

A Recruiter session is not a candidate account, so the portal shows the
sign-in prompt rather than the apply form. The recruiter cannot apply to a
vacancy, edit a candidate profile, or respond to an offer from these pages.

## Coverage gaps analysis {#recruiter-gaps}

::: table {#tbl-recruiter-gaps caption="Coverage gaps and their explanation"}

| Gap category                         | Values reported                                                                                                                                                    | Explanation                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Missing role codes in registry       | none                                                                                                                                                               | `HRIS-ROLE-005` exists with 9 permissions                                                                          |
| Demo account missing from seed       | none                                                                                                                                                               | `recruiter@example.com` is seeded                                                                                  |
| Nav items without page route         | none                                                                                                                                                               | Every visible nav href resolves to a page                                                                          |
| Unknown permission tokens            | none in navigation, page guards or actions                                                                                                                         | All tokens exist in the permission registry                                                                        |
| App pages without a permission token | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` | Only `/notifications` and the settings pages are reachable by the Recruiter; the others redirect to `/403`         |
| Server actions without literal token | 16 actions across attendance, auth confirmation, hiring stage move, i18n, identity, people, performance, reporting, settings and notifications                     | Recruiter-reachable subset: stage move, profile update, two notification mark actions, locale and confirm-password |
| Reachable pages not linked from nav  | `/exports`, `/hiring/candidates/[id]`, `/hiring/vacancies/[id]`, `/reports/[key]`                                                                                  | `/exports` is a runtime 403; the other three are detail routes opened from list screens                            |

:::

**Result: zero unexplained gaps.** Every reachable route, server action,
permission token, API family and boundary is documented in this chapter or in
[Recruiter screens and fields](#recruiter-screens).
