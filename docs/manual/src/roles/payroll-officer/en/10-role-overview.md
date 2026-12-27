# Payroll Officer role overview {#payroll-officer-overview}

The **Payroll Officer** is the company payroll operator of STC HRIS. It holds
the system role `HRIS-ROLE-004` (_Payroll_) with a default `COMPANY` access
scope, so it can open and close payroll periods, create and run payroll, verify
and approve runs, finalize and record payouts inside its company, generate and
read payslips, create post-final adjustments, run scoped reports and request
the one non-sensitive export available to it. This manual documents every
screen, action, permission token and boundary for that role at base version
`W9.0`.

## Who this role is {#payroll-officer-who}

The Payroll Officer prepares the monthly payroll for company `STC`: open a
monthly period, close it to snapshot the eligible population, create a run,
calculate and review the result, verify it, approve it, wait for the separate
finance sign-off, finalize it to generate payslips, and record the payout.
After finalization the role can submit post-final adjustments and read the
resulting payslips, reports and exports. In the seeded demo the role holds
**21 permission tokens of the 100 registered tokens** and is bound to one
company (`STC`) inside tenant `STC`.

::: table {#tbl-po-facts caption="Payroll Officer role facts"}

| Fact              | Value                                                   |
| ----------------- | ------------------------------------------------------- |
| Role id           | `payroll-officer` (manual slice W9.4)                   |
| Role code         | `HRIS-ROLE-004` — Payroll                               |
| Account type      | `PAYROLL`                                               |
| Demo account      | `payroll@example.com` / password `password`             |
| Demo display name | Payroll Officer                                         |
| Demo job title    | Payroll Specialist                                      |
| Linked employee   | `STC-00004` (seeded employee record)                    |
| Home tenant       | `STC`                                                   |
| Company scope     | `STC` (`COMPANY`, effective 1 January 2024, open ended) |
| Permission tokens | 21 of 100 registered tokens                             |
| Base version      | `W9.0`                                                  |

:::

## Demo account and scope {#payroll-officer-demo}

Sign in with `payroll@example.com` and the password `password`. On success the
app opens `/dashboard`. The account is **active** and holds the `COMPANY`
access scope granted on 1 January 2024 with no end date. The same account
appears as `STC-00004 — Payroll Officer` in payroll employee labels and owns
the seeded compensation record of `7,500,000` IDR base salary plus a
`transport: 500000` allowance in company `STC` (currency `IDR`, timezone
`Asia/Jakarta`).

::: callout {type="note" title="Seeded demo data only"}
Every name, email, company, code and value in this manual comes from
`prisma/seed.ts`. The seed creates one group (`STC Group`), three tenants
(`STC`, `TCN`, `TCL`), one company per tenant, twelve demo users, twelve
employees `STC-00001` to `STC-00012`, five organization units, five positions,
salary components (`BASIC`, `ALLOWANCE_TRANSPORT`, `DEDUCTION_PPH21`,
`DEDUCTION_BPJS_KES`, `DEDUCTION_BPJS_JHT`, `DEDUCTION_BPJS_JP`,
`EMPLOYER_BPJS_KES`, `EMPLOYER_BPJS_JHT`, `EMPLOYER_BPJS_JP`), seeded payroll
configuration and **no payroll periods, runs, payslips, adjustments, exports or
notifications**. Screens that depend on those records therefore open in their
empty state until you create records in the demo environment.

:::

## What this manual covers {#payroll-officer-what-it-covers}

- The seeded account, `HRIS-ROLE-004`, `COMPANY` scope and every reachable route.
- The 21 permission tokens held, the 13 reachable server actions and the
  session-only self-service actions.
- Navigation, permission matrix, field-by-field screens and their states.
- The payroll run lifecycle from period open to payout and post-final adjustment.
- Payslip list, detail, printable view and masking rules.
- Report catalog, saved views, the allowed export and the export/download rules.
- Notifications, approvals boundary, self-service settings, FAQ, glossary and
  index.
  Read [Logging in](#login), [Navigation and permission model](#navigation-and-permissions),
  [Common errors](#common-errors) and the shared [Glossary](#glossary) alongside
  the role chapters.

## What the Payroll Officer can do {#payroll-officer-can}

The role combines company payroll operations with scoped reporting. Every
capability below is gated by a permission token the role holds; chapter
[Reachable pages, navigation and actions](#payroll-officer-pages) lists every
route, action and token.

::: table {#tbl-po-capabilities caption="Payroll Officer capability areas"}

| Area                      | What the role does                                                                                        | Main screens or actions                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Payroll periods           | Open a monthly period per company; close it to snapshot the eligible population and lock the period       | `/payroll`, `openPeriodAction`, `closePeriodAction`                                     |
| Payroll runs              | Create regular or special draft runs, calculate them into review, read items, variance and monthly value  | `/payroll`, `/payroll/runs/[id]`, `createRunAction`, `calculateRunAction`               |
| Review and approval       | Verify a review run, approve a verified run, finalize an approved run after finance sign-off              | `/payroll/runs/[id]`, `verifyRunAction`, `approveRunAction`, `finalizeRunAction`        |
| Payout                    | Record the bank payment reference and paid amount for a finalized run                                     | `/payroll/runs/[id]`, `recordPayoutAction`                                              |
| Payslips                  | List company payslips, open detail, open the printable view; amounts are not masked for this role         | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                         |
| Post-final adjustments    | Submit an earning or deduction adjustment for a finalized or paid run and track its workflow status       | `/payroll/adjustments`, `createAdjustmentAction`                                        |
| Reports and saved views   | Read four scoped reports, filter them, save private views, update and delete own views                    | `/reports`, `/reports/[key]`, `/reports/[key]` row actions                              |
| Exports                   | Request and download the non-sensitive Employee headcount export (CSV or HTML)                            | `/exports`, `requestExportAction`, export download action                               |
| Notifications             | Read own in-app notifications, mark one or all read                                                       | `/notifications`                                                                        |
| Approvals boundary        | The Approvals screen opens because of `hris.payroll.run.approve`, but lists only leave/correction tasks   | `/approvals`                                                                            |
| Self-service and security | Update own profile, password, appearance/language/theme and two-factor authentication                     | `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security` |
| Payroll API access        | Read and write periods, runs, adjustments, payslips, components, compensations, monthly value and reports | `/api/v1/payroll/*`, `/api/v1/reports/*`, `/api/v1/exports/*`                           |

:::

## What the Payroll Officer cannot do {#payroll-officer-cannot}

Permissions, company scope and separation of duties still enforce invariants
for this role. The following actions are refused or hidden for
`HRIS-ROLE-004`:

::: table {#tbl-po-cannot caption="Actions the Payroll Officer cannot perform"}

| Cannot do                                                                                                                     | Reason, guard or error code                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Record finance sign-off                                                                                                       | Token `hris.payroll.finance.signoff` is not held; `financeSignOffAction` is absent                                                               |
| Finalize a run before finance sign-off                                                                                        | Step hidden until `financeSignOffAt` is set; server returns `FINANCE_APPROVAL_REQUIRED`                                                          |
| Approve or finalize a run the same account created                                                                            | `SELF_APPROVAL_FORBIDDEN` (403); UI disables the step with its reason                                                                            |
| Perform two conflicting lifecycle steps on one run                                                                            | `SEPARATION_OF_DUTIES_VIOLATION` (422); UI disables the step with a reason                                                                       |
| Open `/me/payslips`                                                                                                           | Page also requires `hris.self.read`, which is not held, so it redirects to `/403`                                                                |
| See the **Me**, **People**, **Hiring**, **Performance** or **Administration** sidebar groups                                  | The role lacks every read/manage token those groups require                                                                                      |
| Open `/people`, `/organization`, `/attendance`, `/me/*`, `/admin/*`                                                           | Missing `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.self.read`, `hris.leave.read`, `hris.audit.read` or identity tokens |
| Decide leave or attendance approvals, or open `/approvals/[id]`                                                               | Missing `hris.leave.approve` and `hris.attendance.correction.approve`                                                                            |
| Export a sensitive report (Payroll summary, Payroll variance, Performance rating distribution, or any other sensitive report) | Requires `hris.export`; the Export button is disabled with `requiresSensitivePermission`                                                         |
| Share a saved view                                                                                                            | Sharing requires `hris.report.catalog.manage`; only **Private** visibility is offered                                                            |
| Download the generated payslip document                                                                                       | Download button requires `hris.document.read`; use the printable view instead                                                                    |
| Open the report catalog reports outside its four visible reports                                                              | Each definition requires another permission such as `hris.employee.read` or `hris.audit.read`                                                    |
| Manage users, roles, access scopes, audit, org, master data, configuration or workflows                                       | Identity, config and workflow tokens are not held                                                                                                |
| Edit salary components or compensations from a screen                                                                         | No dedicated screen exists; the held tokens gate `/api/v1/payroll/*` commands only                                                               |
| Read statutory unmasked columns in a report                                                                                   | The only report exposing NIK/NPWP/BPJS/bank fields (`employee.directory`) is not viewable                                                        |
| Write while impersonating in read-only mode                                                                                   | `assertPayrollWritable` rejects the mutation with `FORBIDDEN_SCOPE`                                                                              |

:::

## Scope, tenancy and boundaries {#payroll-officer-scope}

Permissions decide _what_ an action may do; the access scope decides _which_
records it may touch. The `COMPANY` scope resolves the actor's company list to
company `STC` in tenant `STC`, so every payroll list, label lookup, report and
export is filtered to that company.

::: table {#tbl-po-scope caption="How the COMPANY scope resolves for payroll@example.com"}

| Dimension                | Resolution                                                                   |
| ------------------------ | ---------------------------------------------------------------------------- |
| Home tenant              | `STC`                                                                        |
| Resolved companies       | `STC` only (`STC` company id, currency `IDR`, timezone `Asia/Jakarta`)       |
| Payroll periods and runs | Company `STC`; other companies in the tenant are outside scope               |
| Payslips and adjustments | Runs whose company is `STC`; other-company payslips return `FORBIDDEN_SCOPE` |
| Employee labels          | Employees in tenant `STC` referenced by scoped records                       |
| Reports                  | Only four definitions visible; rows scoped to company `STC`                  |
| Exports                  | Export jobs requested by the actor; only Employee headcount may be requested |
| Audit trail              | No `/admin/audit` screen; the role cannot read audit events                  |

:::

::: callout {type="warning" title="The role is not a finance approver"}
`HRIS-ROLE-004` can create, calculate, verify, approve and finalize payroll
runs, but it cannot record the separate finance sign-off and cannot finalize
until a finance actor (for example the seeded Finance Analyst
`finance@example.com` or Platform Admin) signs the approved run off. Plan the
handoff in [Daily workflows](#payroll-officer-workflows).

:::

## Before you start {#payroll-officer-before-start}

1. Read [Logging in](#login) and sign in as `payroll@example.com`.
2. Skim [Navigation and permission model](#navigation-and-permissions) for the
   permission and scope model.
3. Keep [Common errors](#common-errors) open while you learn the screens;
   role-specific cases are in
   [Payroll Officer troubleshooting](#payroll-officer-troubleshooting).
4. Use the shared [Glossary](#glossary) and the role glossary at
   [Payroll Officer glossary](#payroll-officer-glossary).
5. Remember the seeded baseline has no periods, runs, payslips, adjustments,
   exports or notifications; start from the empty-state guidance in
   [Screen reference](#payroll-officer-screens).
