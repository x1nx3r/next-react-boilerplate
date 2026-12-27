# Finance Analyst role overview {#finance-analyst-overview}

The **Finance Analyst** is the financial control and payout recorder of STC
HRIS. It holds the system role `HRIS-ROLE-009` (_Finance_, described in the
registry as "financial verification and payout") with a default `COMPANY`
access scope. In the seeded demo the role can read payroll periods and runs,
record the separate **finance sign-off** on an approved payroll run, record the
payout of a finalized run, read company payslips without masking, run and save
scoped reports, request and download the exports its permissions allow, and
read the company-scoped audit trail, user directory and role permission
mappings. This manual documents every screen, action, permission token and
boundary for that role at base version `W9.0`.

## Who this role is {#finance-analyst-who}

The Finance Analyst closes the payroll loop. A payroll run moves from draft to
review to verified to approved under the Payroll Officer; the Finance Analyst
then records **finance sign-off** on the approved run so the run can be
finalized, and later records the **payout** (payment reference, paid amount and
attempt status) against the finalized run. In addition the role reviews
payroll, headcount, performance, identity and audit reports, reads the
company-scoped audit log and checks user and role configuration without being
able to change it. In the seeded demo the role holds **12 permission tokens of
the 100 registered tokens** and is bound to company `STC` inside tenant `STC`.

::: table {#tbl-fin-facts caption="Finance Analyst role facts"}

| Fact              | Value                                                   |
| ----------------- | ------------------------------------------------------- |
| Role id           | `finance-analyst` (manual slice W9.9)                   |
| Role code         | `HRIS-ROLE-009` — Finance                               |
| Role description  | financial verification and payout                       |
| Account type      | `FINANCE`                                               |
| Demo account      | `finance@example.com` / password `password`             |
| Demo display name | Finance Analyst                                         |
| Demo job title    | Finance Analyst                                         |
| Linked employee   | `STC-00009` (seeded employee record)                    |
| Home tenant       | `STC`                                                   |
| Company scope     | `STC` (`COMPANY`, effective 1 January 2024, open ended) |
| Permission tokens | 12 of 100 registered tokens                             |
| Base version      | `W9.0`                                                  |

:::

## Demo account and scope {#finance-analyst-demo}

Sign in with `finance@example.com` and the password `password`. On success the
app opens `/dashboard`. The account is **active**, has two-factor
authentication disabled, holds the `COMPANY` access scope granted on
1 January 2024 with no end date, and carries the `HRIS-ROLE-009` role
assignment effective from the same date. The same account appears as
`STC-00009 — Finance Analyst` in payroll employee labels and owns the seeded
employee record `STC-00009` in company `STC` (currency `IDR`, timezone
`Asia/Jakarta`).

::: callout {type="note" title="Seeded demo data only"}
Every name, email, company, code and value in this manual comes from
`prisma/seed.ts`. The seed creates one group (`STC Group`), three tenants
(`STC`, `TCN`, `TCL`) with one company each (`STC`, `TCN`, `TCL`, all `IDR` /
`Asia/Jakarta`), twelve demo users, twelve employees `STC-00001` to `STC-00012`,
five organization units, 100 permissions, 12 roles, and an empty operational
baseline: **no payroll periods, runs, payslips, adjustments, audit events,
notifications, export jobs or saved views**. Screens that depend on those
records open in their empty state until records are created by other roles or
API clients.
:::

## What this manual covers {#finance-analyst-what-it-covers}

- The seeded account, `HRIS-ROLE-009`, `COMPANY` scope and every reachable route.
- The 12 permission tokens held, the 13 visible navigation items, the 19
  reachable pages and the 7 permission-gated server actions reported by the
  coverage matrix, plus the session-only actions used by the screens.
- Navigation map, permission matrix, field-by-field screens and their states.
- The finance sign-off and payout workflow, including separation of duties,
  amount validation and audit/event side effects.
- Report catalog (six visible reports), filters, columns, saved views,
  export eligibility, download tokens and masking rules.
- Audit log, user directory, role permission mappings and the identity access
  review report.
- Notifications, self-service settings, FAQ, glossary and index.
  Read [Logging in](#login), [Navigation and permission model](#navigation-and-permissions),
  [Common errors](#common-errors) and the shared [Glossary](#glossary) alongside
  the role chapters.

## What the Finance Analyst can do {#finance-analyst-can}

Every capability below is gated by a permission token the role holds; chapter
[Reachable pages, navigation and actions](#finance-analyst-pages) lists every
route, action and token. Chapter [Screen reference](#finance-analyst-screens)
describes each screen field by field, and chapter
[Reports, saved views and exports](#finance-analyst-reporting) covers the
reporting surface.

::: table {#tbl-fin-capabilities caption="Finance Analyst capability areas"}

| Area                      | What the role does                                                                                                 | Main screens or actions                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Dashboard                 | Read user totals, active/pending counts, role count, role distribution chart, 30-day signup chart and recent users | `/dashboard`                                                                                            |
| Payroll read              | List company payroll periods and runs; open a run detail with population, review, variance and workflow controls   | `/payroll`, `/payroll/runs/[id]`                                                                        |
| Finance sign-off          | Record finance sign-off on an `APPROVED` run that has no sign-off yet                                              | `/payroll/runs/[id]`, `financeSignOffAction`                                                            |
| Payout recording          | Record a `SUCCEEDED`, `FAILED` or `RETURNED` payment attempt against a `FINALIZED` run                             | `/payroll/runs/[id]`, `recordPayoutAction`                                                              |
| Payslips                  | List company payslips unmasked, open payslip detail and the printable view                                         | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                         |
| Reports and saved views   | Read six scoped reports, filter them, save private views, update and delete own views                              | `/reports`, `/reports/[key]`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction` |
| Exports                   | Request CSV or HTML exports for the two non-sensitive reports the role can view; track and download company jobs   | `/exports`, `/reports/employee.headcount`, `/reports/identity.access_review`, `requestExportAction`     |
| Audit log                 | Read the company-scoped, append-only audit trail and filter it                                                     | `/admin/audit`                                                                                          |
| Users and roles (read)    | Read tenant users and masked employee codes; read roles and each role's permission mapping by module               | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `refreshIdentityUsersAction`                       |
| Notifications             | Read own in-app notifications, filter unread, mark one or all read                                                 | `/notifications`                                                                                        |
| Self-service and security | Update own profile, password, appearance/language/theme and two-factor authentication                              | `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                 |

:::

## What the Finance Analyst cannot do {#finance-analyst-cannot}

Permissions, company scope and separation of duties enforce the following
boundaries. Each row is refused by a guard, hidden by the UI or absent from the
role's token list.

::: table {#tbl-fin-cannot caption="Actions the Finance Analyst cannot perform"}

| Cannot do                                                                                                    | Reason, guard or error code                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open, close or manage payroll periods                                                                        | `hris.payroll.period.manage` is not held; the **Open period** and **Close period** controls are absent                                                 |
| Create, calculate, verify, approve or finalize a payroll run                                                 | `hris.payroll.run.execute`, `hris.payroll.run.verify`, `hris.payroll.run.approve` and `hris.payroll.finalize` are not held                             |
| Sign off a run the same account created, verified or approved                                                | `SEPARATION_OF_DUTIES_VIOLATION` (blocked in the UI); `SELF_APPROVAL_FORBIDDEN` when the actor created the run                                         |
| Sign off a run that is not `APPROVED` or already signed off                                                  | `CONFLICT_STATE` (`run_not_approved`, `already_signed_off`)                                                                                            |
| Record a payout before finalization or with an amount that differs from the run net total                    | `CONFLICT_STATE` (`run_not_finalized`); `AMOUNT_MISMATCH` (422, `paidAmount: must_equal_total_net`)                                                    |
| Open `/payroll/adjustments`, read or create adjustments                                                      | `hris.payroll.adjustment.read` and `hris.payroll.adjust` are not held; the navigation item and run-detail adjustments card are absent                  |
| Read the monthly value block on a run                                                                        | `hris.payroll.monthlyvalue.read` is not held; the block is not rendered                                                                                |
| Open `/me/payslips` or any `/me/*` self-service route                                                        | Page also requires `hris.self.read`, which is not held, so it redirects to `/403`                                                                      |
| Open `/approvals` or decide leave, correction or development approvals                                       | None of the `APPROVAL_PERMISSIONS` tokens is held, so the page redirects to `/403` and the navigation item is hidden                                   |
| Export a sensitive report (Payroll summary, Payroll variance, Performance rating distribution, Audit events) | Requires `hris.export`; the Export button is disabled with `requiresSensitivePermission` and the report is not offered on `/exports`                   |
| Read the masked `Rating` column of Performance rating distribution                                           | Column requires `hris.performance.cycle.read`; it is removed from the rendered columns and listed under the masking alert                              |
| Share a saved view                                                                                           | Sharing requires `hris.report.catalog.manage`; only **Private** visibility is offered                                                                  |
| View the Employee directory report or any report outside the six visible definitions                         | Requires `hris.employee.read`, `hris.attendance.read`, `hris.leave.read`, `hris.hiring.*` or `hris.competency.gap.read`                                |
| Download a payslip document from the payslip detail                                                          | The button requires `hris.document.read`; use the printable view instead                                                                               |
| Create, edit, delete or delete-in-use roles; create users; change status; assign or revoke roles             | `hris.identity.user.manage` and `hris.identity.role.manage` are not held; user row actions render no menu and the role table offers **View role** only |
| Impersonate a user or stop an impersonation                                                                  | `hris.identity.impersonate` and the platform/admin account types are not held                                                                          |
| Manage access scopes (`/admin/access`)                                                                       | `hris.identity.access.manage` is not held                                                                                                              |
| Read people, organization, attendance, leave, hiring or performance screens                                  | Every navigation group and page guard for those modules needs tokens not held                                                                          |
| See unmasked employee codes of other users on `/admin/users`                                                 | `maskPersonFields` masks `employeeCode` for rows other than the actor's own `STC-00009`                                                                |
| Edit or delete audit records                                                                                 | Audit is append-only; the role holds read only                                                                                                         |
| Write while impersonating in read-only mode                                                                  | Payroll and export mutations reject read-only impersonation with `FORBIDDEN_SCOPE`                                                                     |

:::

## Forbidden and out-of-scope surfaces {#finance-analyst-forbidden}

The following routes and navigation groups are outside the Finance Analyst's
scope at base version `W9.0`. Direct navigation to guarded routes redirects to
`/403`; unguarded public or marketing routes are not role surfaces.

::: table {#tbl-fin-out-of-scope caption="Forbidden and out-of-scope routes for the Finance Analyst"}

| Route or group                                                                                                                                                                                                 | Effect for `finance@example.com`                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                                                                       | Hidden from navigation; guard requires `hris.employee.read`                                                              |
| `/organization`                                                                                                                                                                                                | Hidden; guard requires `hris.org.read`                                                                                   |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`                                                                                                                         | Hidden; guard requires `hris.attendance.read`                                                                            |
| `/me/profile`, `/me/attendance`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                                                                                                  | Hidden; guards require `hris.self.read`, `hris.attendance.read` or `hris.leave.read`; `/me/payslips` redirects to `/403` |
| `/corrections/bulk`, `/corrections/[correctionId]/decision`                                                                                                                                                    | Hidden; guards require attendance correction permissions                                                                 |
| `/approvals`, `/approvals/[id]`                                                                                                                                                                                | Hidden; the approvals page redirects to `/403` because no `APPROVAL_PERMISSIONS` token is held                           |
| `/payroll/adjustments`                                                                                                                                                                                         | Hidden; guard requires `hris.payroll.adjustment.read` or `hris.payroll.adjust`                                           |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`, `/hiring/vacancies/[id]`, `/hiring/candidates/[id]`                                                     | Hidden; guards require hiring tokens                                                                                     |
| `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`, `/performance/cycles/[id]`                                               | Hidden; guards require performance, competency or career tokens                                                          |
| `/admin/access`                                                                                                                                                                                                | Hidden; guard requires `hris.identity.access.manage`                                                                     |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`, `/reports/hiring.pipeline`, `/reports/hiring.candidates`, `/reports/performance.competency_gap` | Redirect to `/403` because the report definition requires a token the role does not hold                                 |
| `/careers/*`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/two-factor`, `/confirm-password`, `/403`                                                                                     | Not part of the role workspace; authentication and public pages are covered by the shared chapters                       |

:::

## Scope, tenancy and boundaries {#finance-analyst-scope}

Permissions decide _what_ an action may do; the access scope decides _which_
records it may touch. The `COMPANY` scope resolves the actor's company list to
company `STC` in tenant `STC`, so payroll lists, payslips, reports, exports and
the audit log are filtered to that company (audit reads, export job lists and
payroll lists all clamp to the resolved company ids; reports and payslip
queries additionally require the company to be in `actor.companyIds`).

::: table {#tbl-fin-scope caption="How the COMPANY scope resolves for finance@example.com"}

| Dimension                | Resolution                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Home tenant              | `STC`                                                                                                               |
| Resolved companies       | `STC` only (`STC` company id, currency `IDR`, timezone `Asia/Jakarta`)                                              |
| Payroll periods and runs | Company `STC`; other companies in the tenant are outside scope                                                      |
| Payslips                 | Runs whose company is `STC`; other-company payslips return `FORBIDDEN_SCOPE` or `/403`                              |
| Reports                  | Six definitions visible; row queries filter to company `STC`; masking applies per column                            |
| Exports                  | Jobs requested by users in the company scope plus the actor's own jobs; only non-sensitive reports may be requested |
| Audit trail              | `/admin/audit` and the Audit events report filter audit rows to company `STC`                                       |
| Users directory          | Users in the allowed tenant whose scope matches; employee codes masked except the actor's own                       |
| Roles                    | All system roles and the tenant `LEAVE_HR_HEAD` role, read only                                                     |
| Organisation data        | Not readable; the role has no org, people, attendance or performance read tokens                                    |

:::

::: callout {type="warning" title="The role is not a payroll operator"}
`HRIS-ROLE-009` can read payroll, sign off an approved run and record its
payout, but it cannot open or close periods, create or calculate runs, verify,
approve or finalize them, or create adjustments. Plan the handoff with the
Payroll Officer (`HRIS-ROLE-004`) in
[Finance workflows](#finance-analyst-workflows).
:::

## Before you start {#finance-analyst-before-start}

1. Read [Logging in](#login) and sign in as `finance@example.com`.
2. Skim [Navigation and permission model](#navigation-and-permissions) for the
   permission and scope model.
3. Keep [Common errors](#common-errors) open while you learn the screens;
   role-specific cases are in
   [Finance Analyst troubleshooting](#finance-analyst-troubleshooting).
4. Use the shared [Glossary](#glossary) and the role glossary at
   [Finance Analyst glossary](#finance-analyst-glossary).
5. Remember the seeded baseline has no payroll periods, runs, payslips, audit
   events, notifications, exports or saved views; start from the empty-state
   guidance in [Screen reference](#finance-analyst-screens).

::: figure {#fig-fin-dashboard src="assets/screenshots/en/desktop/dashboard.webp" alt="Finance Analyst dashboard showing navigation groups Home, Work, Payroll, Reports and Administration, four stat cards with twelve users, twelve active users, zero pending approvals and twelve roles, two charts and a recent users table" caption="The Finance Analyst dashboard at the seeded baseline" width="100%"}
:::
