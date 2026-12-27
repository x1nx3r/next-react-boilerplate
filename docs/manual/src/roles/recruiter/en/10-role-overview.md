# Recruiter role overview {#recruiter-overview}

The Recruiter is the hiring operations role in STC HRIS. It runs the day-to-day
recruitment pipeline inside one company: creating and publishing vacancies,
configuring pipelines and scorecards, moving candidates through stages,
scheduling interviews, collecting scorecards, creating and sending offers, and
converting hired candidates into employees. This manual documents every route,
screen, field, permission token, API family, validation rule and error state
reachable with the seeded Recruiter account.

::: callout {type="note" title="Seeded demo account"}
All examples in this manual use the seeded demo account
`recruiter@example.com` with password `password` from `prisma/seed.ts`. Every
name, email and identifier in the text and figures is seeded demo data and is
safe to publish.
:::

## What this manual covers {#recruiter-what-covers}

- The role facts for `HRIS-ROLE-005`: account type `RECRUITER`, default scope
  `COMPANY`, the STC company and tenant, and the nine granted permission
  tokens.
- The complete hiring navigation map, permission matrix and coverage report
  for the Recruiter role.
- Field-by-field reference for all 15 runtime-reachable application screens,
  the two dynamic detail routes, the `/settings` redirect and the `/exports`
  403 boundary.
- The vacancy lifecycle, stage machine, interview and scorecard rules, offer
  and approval flow, conversion rules, reporting, notifications, audit actions
  and self-service surfaces.
- The public career portal pages and public API families the seeded baseline
  exposes, with the recruiter session rules.
- Validation rules, field-level error keys, module error codes, 403 causes,
  empty states, FAQ, cannot-do list and index.

Shared chapters apply to every role and should be read first:
[How to use this manual](#how-to-use), [Logging in](#login),
[Navigation and permission model](#navigation-and-permissions),
[Common errors](#common-errors), [Glossary](#glossary) and
[Screenshot and annotation conventions](#screenshot-conventions).

## Role facts {#recruiter-facts}

::: table {#tbl-recruiter-facts caption="Recruiter role facts and defaults"}

| Attribute                         | Value                                                             |
| --------------------------------- | ----------------------------------------------------------------- |
| Role manual                       | `recruiter` (slice W9.5)                                          |
| Role code                         | `HRIS-ROLE-005`                                                   |
| Registry role name / summary      | Recruiter — hiring operations                                     |
| Account type                      | `RECRUITER`                                                       |
| Demo account                      | `recruiter@example.com`                                           |
| Demo password                     | `password`                                                        |
| Default scope                     | `COMPANY` (assigned to the STC company in the STC tenant)         |
| Seeded employee link              | `STC-00005` — Recruiter (`ACTIVE`)                                |
| Company timezone                  | `Asia/Jakarta` (used for date and offer-expiry calculations)      |
| Granted permission tokens         | 9                                                                 |
| Navigation items (incl. settings) | 12                                                                |
| Static coverage pages             | 16 (12 via navigation, 4 via direct guard)                        |
| Runtime reachable app pages       | 15, plus `/settings` redirect and `/exports` runtime 403 boundary |
| Reachable server actions          | 18 token-checked actions plus 5 actor/domain-checked actions      |
| Base version                      | `W9.0`                                                            |

:::

The `COMPANY` scope limits every hiring query and command to the STC company
inside the STC tenant. The Recruiter never sees TCN, TCL or another tenant's
records. Company scope does not bypass field masking: the role does not hold
`hris.salary.view`, so offered salary values are masked in offer responses and
screens.

## What the Recruiter can do {#recruiter-can}

- Open the dashboard self-service view with own profile card, role, account
  status, two-factor status and shortcuts to **Profile**, **Password** and
  **Security**.
- List, filter, search and paginate vacancies inside company scope; create a
  `DRAFT` vacancy; edit vacancy content, pipeline stages and scorecard criteria;
  publish, hold, close and archive vacancies.
- Read every vacancy's pipeline configuration and scorecard configuration,
  including stage order, `allowSkip`, `terminal`, criterion weights and maximum
  scores.
- Open the pipeline board for a vacancy, review stage columns and application
  counts, and move in-progress applications forward through the configured
  stages or to `REJECTED`/`WITHDRAWN`.
- Browse candidate profiles and their applications inside hiring scope; filter
  by vacancy, stage, source and applied date; open a candidate profile with
  profile fields, applications and stage history; convert a `HIRED`
  application into an employee.
- Schedule, update and cancel interviews for in-progress applications, choose
  active employees as interviewers and receive soft interviewer-conflict
  warnings.
- Submit or resubmit a scorecard for an interview when the Recruiter is an
  assigned interviewer or the vacancy hiring manager (the token alone is not
  sufficient).
- Create and edit offer templates, create offers for applications in the
  `OFFER` stage, and send `READY_TO_SEND` offers over `EMAIL` or `PORTAL`.
- View the report catalog entries allowed by the role, run them, filter them,
  and save private saved views.
- Read and manage own notifications; update own profile, password, two-factor
  authentication, appearance, colour theme and locale.
- Observe the public career portal pages and public vacancy endpoints in the
  seeded baseline.

## What the Recruiter cannot do {#recruiter-cannot}

- **No hiring configuration or portal configuration.** The role holds neither
  `hris.hiring.config.manage` nor `hris.hiring.portal.manage`. It can read
  `GET /api/v1/hiring/config`, but `PATCH /api/v1/hiring/config` is rejected
  with `FORBIDDEN_SCOPE`; hiring sources, default pipeline and public stage
  labels cannot be changed.
- **No salary visibility.** The role lacks `hris.salary.view`, so offered
  salary and `fields.salary` are masked in offer screens and API responses.
- **No report exports or export job center.** The role holds `hris.export` but
  not `hris.report.export` or `hris.audit.read`. Report detail **Export** is
  disabled with _You need permission to request exports._ and `/exports`
  redirects to `/403`; the Exports navigation item is hidden.
- **No identity, audit, organisation, people, attendance, leave, payroll,
  performance, approvals or self-service `/me/*` screens.** Those guards fail
  and redirect to `/403` (see
  [Recruiter pages, actions and permissions](#recruiter-pages-actions)).
- **No raw audit log access.** The role has no `hris.audit.read`; audit events
  are written server-side but the Recruiter cannot open `/admin/audit` or the
  `audit.events` report. Stage history for an application is visible on the
  candidate profile through `APPLICATION_STAGE_CHANGED` events.
- **No direct candidate account actions.** The Recruiter cannot register as a
  candidate, apply to vacancies, respond to offers or edit a candidate portal
  profile; those endpoints require a `CANDIDATE` account and return
  `FORBIDDEN_SCOPE` for an HRIS session.
- **No employee record administration.** Conversion creates the employee and
  employment record through the people module command, but the Recruiter has
  no `hris.employee.read` or employee management screen; after conversion the
  HR Admin or People team owns the record.
- **No password or account-type administration for other users.** Only own
  profile, own password and own 2FA settings are available.

## Who uses this manual {#recruiter-who-uses}

Talent acquisition recruiters, recruitment coordinators, hiring operations
specialists, implementation consultants and support engineers who reproduce a
Recruiter session in the seeded demo environment. Every screen section states
the permission token or scope rule that explains what is visible, so a reviewer
can predict the effect of a role or field change.

## Reading order {#recruiter-reading-order}

1. [Recruiter pages, actions and permissions](#recruiter-pages-actions) — the
   complete navigation, permission, page, action, API and coverage matrix.
2. [Recruiter workflows](#recruiter-workflows) — task-by-task walkthroughs for
   vacancies, pipelines, interviews, offers, reporting, notifications and
   self-service.
3. [Recruiter troubleshooting](#recruiter-troubleshooting) — validation rules,
   error codes, 403 boundaries, empty states, cannot-do list and FAQ.
4. [Recruiter glossary](#recruiter-glossary) — role-specific terminology.
5. [Recruiter screens and fields](#recruiter-screens) — field-by-field reference
   for every reachable screen and dialog.
6. [Recruiter index](#recruiter-index) — route, action, permission and figure
   indexes.
