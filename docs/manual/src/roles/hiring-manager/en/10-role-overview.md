# Hiring Manager role overview {#hiring-manager-overview}

The **Hiring Manager** is the requisition owner role of STC HRIS. It holds the
system role `HRIS-ROLE-006` (_Hiring Manager_, described in the registry as
_assigned requisitions_) with a default `ASSIGNED` access scope. The role reads
the vacancies it is assigned to, follows their candidates through the pipeline,
submits interview scorecards, reads offers with salary fields masked, and runs
the reports its permission set allows. This manual documents every reachable
screen, action, permission and boundary for that role at base version `W9.0`.

## Who this role is {#hiring-manager-who}

A Hiring Manager is the business owner of one or more open requisitions. In
the seeded demo the role holds **4 permission tokens** out of the 100 tokens
in `src/lib/identity/permission-registry.ts`: `hris.hiring.vacancy.read`,
`hris.hiring.candidate.read`, `hris.hiring.scorecard.submit` and
`hris.report.view`. When a Recruiter or HR Admin sets the **Hiring manager**
field of a vacancy to the employee linked to this account, the vacancy and its
pipeline, applications, interviews and offers become visible to the Hiring
Manager. Hiring operations that change the requisition, schedule interviews,
issue offers or convert candidates stay with the recruiting and HR roles.
::: callout {type="note" title="Assigned, not company-wide"}
The role's default data scope is `ASSIGNED`. In hiring queries the absence of
a hiring management token puts the actor in assigned-only scope: a vacancy is
visible only when its `hiringManagerEmployeeId` equals the employee record
linked to the signed-in user (`STC-00006` for the demo account). Holding
`hris.hiring.vacancy.read` alone shows nothing until a vacancy is assigned.
:::

## Role facts at a glance {#hiring-manager-facts}

::: table {#tbl-hm-facts caption="Hiring Manager role facts"}

| Fact                      | Value                                                        |
| ------------------------- | ------------------------------------------------------------ |
| Role id                   | `hiring-manager` (manual slice W9.6)                         |
| Role code                 | `HRIS-ROLE-006` — Hiring Manager                             |
| Role description          | assigned requisitions                                        |
| Account type              | `HIRING_MANAGER`                                             |
| Demo account              | `hiring.manager@example.com` / password `password`           |
| Demo display name         | Hiring Manager                                               |
| Demo job title            | Hiring Manager                                               |
| Linked employee           | `STC-00006` (Hiring Manager, linked by personal email)       |
| Role default access scope | `ASSIGNED`                                                   |
| Seeded access-scope row   | `COMPANY` on company `STC`, effective 1 January 2024, no end |
| Permission tokens         | 4 of 100 registered tokens                                   |
| Base version              | `W9.0`                                                       |

:::

## Demo account and scope {#hiring-manager-demo}

Sign in with `hiring.manager@example.com` and the password `password`. On
success the app opens `/dashboard`. Because the role does not hold
`hris.identity.user.read`, the dashboard renders the personal fallback view:
a profile card with the display name, email, role badge `Hiring Manager` and
status badge `Active`, the job title `Hiring Manager`, an empty phone value
(`—`), three stat cards (Role `Hiring Manager`, Status `Active`, Security
`Disabled`) and shortcut buttons to Profile, Password and Security. The
sidebar shows only the groups the role can reach (Home, Work, Hiring, Reports)
and the account menu links to the four settings pages.
The role registry declares `ASSIGNED` as the default scope, while the seed
also writes an effective `COMPANY` access-scope row for the demo account. The
two facts are reconciled by the hiring scope resolver, which treats this role
as assigned-only for hiring data because none of the hiring management tokens
is held. Report queries that rely on the access-scope row (such as employee
headcount and performance rating distribution) still resolve the seeded
company scope. The table below records how each surface resolves scope for
`hiring.manager@example.com`.
::: table {#tbl-hm-scope caption="How hiring and report scope resolve for hiring.manager@example.com"}

| Dimension                   | Resolution                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home tenant                 | `STC` (company `STC`)                                                                                                                                         |
| Linked employee             | `STC-00006` — matched through `persons.personal_email = hiring.manager@example.com`                                                                           |
| Hiring list scope           | Assigned-only: vacancies where `hiringManagerEmployeeId = STC-00006`; no hiring management token means the company scope row does not widen hiring lists      |
| Vacancy detail              | Visiting another vacancy id or a vacancy outside the assigned set redirects to `/403` (`FORBIDDEN_SCOPE`)                                                     |
| Candidate and application   | Visible only through applications on visible vacancies; another candidate id redirects to `/403`                                                              |
| Stage movement              | Allowed on an in-progress application when the actor is the assigned hiring manager of the vacancy, even without `hris.hiring.application.manage`             |
| Interview scorecard         | Allowed with `hris.hiring.scorecard.submit` when the actor is an assigned interviewer on the interview or the hiring manager of the vacancy                   |
| Offers                      | Read-only list and detail filtered to visible vacancies; `offeredSalary` and the `salary` offer field are masked without `hris.salary.view`                   |
| Reports                     | Catalog and detail require `hris.report.view` plus the report permission; hiring reports filter by assigned vacancies, employee/performance reports use scope |
| Notifications and settings  | Personal to the signed-in session; no extra permission token                                                                                                  |
| Own attendance self-service | Session-gated; punch and correction actions resolve the linked employee record (`STC-00006`) and need no permission token                                     |

:::
::: callout {type="warning" title="The seeded baseline has no hiring records"}
`prisma/seed.ts` creates permissions, roles, demo users, employees,
organization data, attendance, leave, payroll, configuration, workflow
definitions, documents and notification templates, but it does not create
vacancies, candidates, applications, interviews, offers or offer templates.
On the seeded baseline the Hiring Manager therefore sees the documented empty
states on every hiring list, `0 rows` on the hiring reports and no
notifications. A Recruiter or HR Admin creates a vacancy from `/hiring/vacancies`
and assigns `STC-00006` as its hiring manager to populate these screens.
:::

## What the Hiring Manager can do {#hiring-manager-can}

The role combines read access to assigned requisitions with two operational
participations: moving stages on assigned vacancies and submitting interview
scorecards. The table groups its capabilities; chapter
[Reachable pages, navigation and actions](#hiring-manager-pages) lists every
route, action and permission token, and chapter
[Screen reference](#hiring-manager-screens) documents each field and state.
::: table {#tbl-hm-capabilities caption="Hiring Manager capability areas"}

| Area                        | What the role does                                                                                                                                            | Main surfaces                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Assigned vacancies          | Read assigned vacancies, their summary fields, description, requirements, pipeline stages and scorecard rules                                                 | `/hiring/vacancies`, `/hiring/vacancies/[id]`   |
| Pipeline tracking           | View the stage board for an assigned vacancy and move in-progress applications forward or to a terminal status                                                | `/hiring/pipeline`                              |
| Candidate review            | Browse candidates and applications of assigned vacancies; open a candidate profile and stage history                                                          | `/hiring/candidates`, `/hiring/candidates/[id]` |
| Interview feedback          | Submit one scorecard per interview as assigned interviewer or vacancy hiring manager; resubmit as a new version                                               | `/hiring/interviews`, Scorecard dialog          |
| Offer visibility            | Read offers for assigned vacancies, offer status and dates; salary is masked; read offer templates                                                            | `/hiring/offers`                                |
| Reports and views           | Open the four reports in scope, apply supported filters, save, edit and delete own private saved views                                                        | `/reports`, `/reports/[key]`                    |
| Notifications               | Read own notifications, filter unread, mark one or all notifications read                                                                                     | `/notifications`                                |
| Self-service                | Update own profile, change password, choose appearance and language, enable or disable two-factor authentication                                              | `/settings/*`                                   |
| Own attendance self-service | Check in and out from the punch card and request corrections for own attendance; attendance history and leave quota stay hidden without attendance/leave read | `/me/attendance`, `/me/attendance/corrections`  |
| Dashboard                   | See the personal profile card, account status, security state and settings shortcuts                                                                          | `/dashboard`                                    |

:::

## What the Hiring Manager cannot do {#hiring-manager-cannot}

Permissions still enforce every invariant for this role. The following actions
are hidden or refused even when a screen is reachable; the server re-checks
each rule close to the data.
::: table {#tbl-hm-cannot caption="Actions the Hiring Manager cannot perform"}

| Cannot do                                                                                                 | Reason or error code                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create, edit, publish, hold, close or archive a vacancy                                                   | Requires `hris.hiring.vacancy.edit`; the New vacancy and Edit controls are not rendered                                                                                                  |
| Configure pipeline, scorecard, sources or career portal                                                   | Requires `hris.hiring.config.manage` or `hris.hiring.vacancy.edit`                                                                                                                       |
| Schedule, update or cancel an interview                                                                   | Requires `hris.hiring.application.manage`; no Schedule interview or row manage buttons                                                                                                   |
| Move an application outside an assigned vacancy                                                           | `FORBIDDEN_SCOPE` from `moveApplicationStage`                                                                                                                                            |
| Create, send, approve or expire offers; create or edit offer templates                                    | Requires `hris.hiring.offer.manage` (held by Recruiter `HRIS-ROLE-005` and Platform Admin `HRIS-ROLE-001`); only the read-only list and templates card appear; no approval action exists |
| Convert a hired candidate to an employee                                                                  | Requires `hris.hiring.convert`; the Convert control is not rendered                                                                                                                      |
| Request an export or download an export artifact                                                          | Requires `hris.report.export`; the Export button is disabled and `/exports` redirects to `/403`                                                                                          |
| Open `/exports` for any purpose                                                                           | The page requires `hris.report.export` or `hris.audit.read` in addition to `hris.report.view`                                                                                            |
| Read offered salary or offer salary fields                                                                | `hris.salary.view` is not held; offered salary renders as `••••` (`Hidden because your role cannot view this field`)                                                                     |
| Read the Performance rating value in the rating distribution                                              | `hris.performance.cycle.read` is not held; the `rating` column is masked (`Rating`)                                                                                                      |
| Open admin, people, payroll, performance, approvals or `/me/profile`, `/me/leave`, `/me/payslips` screens | Missing page permission tokens; guards redirect to `/403` (own attendance pages stay reachable by session)                                                                               |
| Manage users, roles, access scopes or impersonate                                                         | Identity and audit tokens are not held                                                                                                                                                   |
| Use the candidate career portal as a candidate                                                            | Portal apply/profile endpoints require a candidate session, not an internal HRIS user                                                                                                    |
| Approve leave, attendance corrections, plans or payroll runs                                              | No approval permission token; the Approvals navigation item is hidden                                                                                                                    |

:::

## Permission tokens {#hiring-manager-tokens}

The role holds exactly four tokens. Chapter
[Permission matrix](#hiring-manager-permissions) maps each token to the
screens and actions it gates, and chapter
[Permission and action index](#hiring-manager-permission-index) provides the
reverse lookup.
::: table {#tbl-hm-tokens caption="Permission tokens granted to the Hiring Manager"}

| Token                          | Registry label                   | What it gates                                                                           |
| ------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| `hris.hiring.vacancy.read`     | read vacancies and pipeline      | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, templates list       |
| `hris.hiring.candidate.read`   | read candidates and applications | `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` |
| `hris.hiring.scorecard.submit` | submit interview scorecards      | Scorecard button and `submitScorecardAction` (with interviewer/manager check)           |
| `hris.report.view`             | view reports in scope            | `/reports`, `/reports/[key]`, saved views, and the `/exports` page guard                |

:::

## Scope, tenancy and boundaries {#hiring-manager-scope}

Every hiring command is tenant-bound and fail-closed. The demo account lives
in tenant `STC`; a vacancy, candidate, application, interview or offer that
belongs to another tenant is refused with `TENANT_SCOPE_VIOLATION` (rendered
as a `/403` redirect by page helpers). A record in the same tenant but outside
the assigned vacancies is refused with `FORBIDDEN_SCOPE`. Page guards redirect
to `/403`; server actions and API handlers return coded errors such as
`FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION` or `UNAUTHORIZED`.
The [Forbidden and out-of-scope list](#hiring-manager-boundaries) enumerates
the routes and areas this role must not reach, and chapter
[Hiring Manager troubleshooting](#hiring-manager-troubleshooting) explains the
messages you will meet.
::: callout {type="tip" title="Hiding a button is not the guard"}
A missing button only reflects the permission check in the UI. Every page,
server action and API route re-checks the token and the data scope on the
server, so a typed URL or a crafted request still fails with `/403` or a coded
error.
:::

## Before you start {#hiring-manager-before-start}

1. Read [How to use this manual](#how-to-use), [Logging in](#login) and
   [Navigation and permission model](#navigation-and-permissions).
2. Sign in as `hiring.manager@example.com` with the password `password` and
   confirm the sidebar shows Home, Work, Hiring and Reports only.
3. Read [Daily workflows](#hiring-manager-workflows) for the tasks this role
   performs, and keep [Hiring Manager troubleshooting](#hiring-manager-troubleshooting)
   open while learning the screens.
4. Use [Screen reference](#hiring-manager-screens) for field-by-field
   descriptions and [Hiring Manager glossary](#hiring-manager-glossary) for
   domain terms. The shared [Glossary](#glossary) covers vocabulary common to
   all roles.
