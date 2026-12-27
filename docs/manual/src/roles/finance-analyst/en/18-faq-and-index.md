# FAQ and index {#finance-analyst-faq-index}

## Frequently asked questions {#finance-analyst-faq}

**Why is the Export button greyed out on Payroll summary?**
Payroll summary is a sensitive report. Exporting it requires `hris.export`,
which the Finance Analyst does not hold. The button is disabled with the
reason `This sensitive report also requires the sensitive export permission.`
You can still view the report and its salary columns because you hold
`hris.salary.view`.

**Which reports can I export, and in which formats?**
Only **Employee headcount** (`employee.headcount`) and **Identity access
review** (`identity.access_review`) are non-sensitive. Request them from the
report page or from `/exports` in `CSV` or `HTML`; the dialog defaults to
`CSV`.

**Why is the `Rating` column missing from the Performance rating distribution report?**
The `Rating` column requires `hris.performance.cycle.read`. The server
`runReport` result has six columns and `maskedFields: ["rating"]` (the column is
removed from `result.columns`, so no `••••` cell exists), and the page records
it under the masking alert `Some fields are masked for your role` / `Values
your role cannot read are omitted: Rating`. With the seeded 0 rows the page
renders the empty state and the alert with no table headers; other columns in
that report remain in the server result and would render if rows existed.

**Why are employee codes hidden on `/admin/users` except for my own row?**
Field masking (`maskPersonFields`) shows `employeeCode` only to HR, the row
subject and the subject's manager. Your own row shows `STC-00009`; other rows
show `••••` with the tooltip `Hidden by field access rules.`

**Why can I not open My payslips (`/me/payslips`)?**
That page also requires `hris.self.read`, which the Finance Analyst role does
not hold, so it redirects to `/403`. Use **Payroll → Payslips**
(`/payroll/payslips`) to read company payslips, which includes your own.

**What is the difference between finance sign-off and finalize?**
Finance sign-off records the finance control on an **approved** run and sets
`financeSignOffAt`/`financeSignOffBy`. Finalize is a separate Payroll Officer
step (`hris.payroll.finalize`) that freezes items and generates payslips; it is
refused with `FINANCE_APPROVAL_REQUIRED` until sign-off exists. The Finance
Analyst cannot finalize.

**Why does finance sign-off say separation of duties blocks me?**
The sign-off actor must differ from the run's creator, verifier, approver and
finalizer. If one of those fields already holds your user ID, the control is
disabled with `You already performed another step on this run; separation of
duties blocks this action.` (or `The actor who created this run cannot approve
or finalize it.`), and the server returns `SEPARATION_OF_DUTIES_VIOLATION` or
`SELF_APPROVAL_FORBIDDEN`.

**Why can I not enter a different paid amount?**
`recordPayout` requires the paid amount to equal the run's net total. Any
difference returns `AMOUNT_MISMATCH` (`The paid amount does not match the run
net total.`). Use the exact net total shown on the run.

**What happens if the payout attempt fails or is returned?**
A `FAILED` or `RETURNED` attempt records a `PaymentAttempt` with that status
and writes `PAYROLL_PAYMENT_FAILED` audit; the run stays `FINALIZED` so a new
payout attempt can be recorded. Only `SUCCEEDED` marks the run and payslips
`PAID`.

**Can I share a saved view with other analysts?**
No. Sharing requires `hris.report.catalog.manage`; the Visibility select offers
only **Private** and the dialog explains the permission requirement.

**Why is the audit log empty and where do events come from?**
The seeded baseline has zero audit events. Company-scoped events appear as
users perform actions (for example your finance sign-off, payout, payslip
detail views, and other roles' identity and payroll actions), filtered to your
company scope. Your export requests do not appear here: `EXPORT_REQUESTED` is
written with `company_id = NULL`, which the company-scoped audit queries
exclude.

**Why does `/exports` show jobs requested by other users?**
Because you hold `hris.audit.read`, the exports list expands from your own jobs
to jobs requested by users in your company scope. You can download a ready job
only if you still pass the job's permission and company-scope checks.

**What does "As of" mean on a report?**
`As of {time}` is the report's evaluation timestamp rendered in the reporting
timezone (`Asia/Jakarta` for company `STC`). In the frozen demo captures the
clock is fixed at `2026-01-01T00:00:00Z`, which displays as `Jan 1, 2026, 7:00
AM` (EN) or `1 Jan 2026, 07.00` (ID).

**Why is the dashboard showing tenant-wide numbers?**
The dashboard data query counts users and roles without a per-actor company
filter; it is a read-only overview and does not expose payroll amounts. It is
available because you hold `hris.identity.user.read`.

**Why do the tables on some report pages scroll sideways?**
Wide report definitions (for example Identity access review with 13 columns)
exceed the viewport. The table scrolls inside its bordered wrapper; the page
header actions can sit beyond the visible edge at 1440 px. Scroll horizontally
or narrow the viewport further.

**Can I change my role or permissions from here?**
No. You can edit your own profile, password, appearance and 2FA, but user,
role and access management require `hris.identity.user.manage`,
`hris.identity.role.manage` or `hris.identity.access.manage`, which the role
does not hold.

## Out-of-scope quick reference {#finance-analyst-out-of-scope}

::: table {#tbl-fin-faq-out-of-scope caption="What to do instead of forbidden actions"}

| You want to…                                     | You cannot from this role                          | Ask or use instead                               |
| ------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------ |
| Open or close a payroll period                   | No `hris.payroll.period.manage`                    | Payroll Officer (`payroll@example.com`)          |
| Create, calculate, verify or approve a run       | No payroll run execute/verify/approve tokens       | Payroll Officer                                  |
| Finalize a signed-off run                        | No `hris.payroll.finalize`                         | Payroll Officer                                  |
| Create a post-final adjustment                   | No `hris.payroll.adjust`                           | Payroll Officer (`/payroll/adjustments`)         |
| Export a sensitive report                        | No `hris.export`                                   | Platform Admin or a role holding `hris.export`   |
| Share a saved view                               | No `hris.report.catalog.manage`                    | Platform Admin                                   |
| Create, edit or delete users/roles               | No identity manage tokens                          | Tenant Admin or Platform Admin                   |
| Open attendance/leave/hiring/performance screens | Missing module read tokens                         | The corresponding role manuals                   |
| Read NIK/NPWP/BPJS/bank data                     | No `hris.statutory.view` and no Employee directory | HR Admin or Platform Admin with statutory access |

:::

## Master screen index {#finance-analyst-index}

::: table {#tbl-fin-index caption="Index of Finance Analyst screens and documentation anchors"}

| Route                                      | Screen / feature                         | Documented at                                               |
| ------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------- |
| `/dashboard`                               | Dashboard overview                       | [Screen reference](#finance-analyst-screen-dashboard)       |
| `/notifications`                           | Notifications                            | [Screen reference](#finance-analyst-screen-notifications)   |
| `/payroll`                                 | Payroll periods and runs                 | [Screen reference](#finance-analyst-screen-payroll)         |
| `/payroll/runs/[id]`                       | Payroll run detail and workflow controls | [Screen reference](#finance-analyst-screen-run-detail)      |
| `/payroll/payslips`                        | Payslips list                            | [Screen reference](#finance-analyst-screen-payslips)        |
| `/payroll/payslips/[id]`                   | Payslip detail                           | [Screen reference](#finance-analyst-screen-payslip-detail)  |
| `/payslips/[id]`                           | Printable payslip                        | [Screen reference](#finance-analyst-screen-payslip-print)   |
| `/reports`                                 | Reports catalog                          | [Screen reference](#finance-analyst-screen-reports)         |
| `/reports/employee.headcount`              | Employee headcount report                | [Report detail](#finance-analyst-screen-report-headcount)   |
| `/reports/payroll.summary`                 | Payroll summary report                   | [Report detail](#finance-analyst-screen-report-summary)     |
| `/reports/payroll.variance`                | Payroll variance report                  | [Report detail](#finance-analyst-screen-report-variance)    |
| `/reports/performance.rating_distribution` | Performance rating distribution          | [Report detail](#finance-analyst-screen-report-performance) |
| `/reports/identity.access_review`          | Identity access review report            | [Report detail](#finance-analyst-screen-report-identity)    |
| `/reports/audit.events`                    | Audit events report                      | [Report detail](#finance-analyst-screen-report-audit)       |
| `/exports`                                 | Exports tracking and download            | [Screen reference](#finance-analyst-screen-exports)         |
| `/admin/users`                             | Users directory                          | [Screen reference](#finance-analyst-screen-users)           |
| `/admin/roles`                             | Roles list                               | [Screen reference](#finance-analyst-screen-roles)           |
| `/admin/roles/[id]`                        | Role detail and permission mapping       | [Screen reference](#finance-analyst-screen-roles)           |
| `/admin/audit`                             | Audit log                                | [Screen reference](#finance-analyst-screen-audit)           |
| `/settings/profile`                        | Profile settings                         | [Screen reference](#finance-analyst-screen-profile)         |
| `/settings/password`                       | Password settings                        | [Screen reference](#finance-analyst-screen-password)        |
| `/settings/appearance`                     | Appearance settings                      | [Screen reference](#finance-analyst-screen-appearance)      |
| `/settings/security`                       | Security settings and 2FA                | [Screen reference](#finance-analyst-screen-security)        |

:::

## Permission index {#finance-analyst-permission-index}

::: table {#tbl-fin-permission-index caption="Index of permission tokens held by the Finance Analyst"}

| Token                           | Where it is used                                                         |
| ------------------------------- | ------------------------------------------------------------------------ |
| `hris.payroll.period.read`      | Payroll periods card, reports, API reads                                 |
| `hris.payroll.run.read`         | Payroll runs, run detail, variance, Payroll summary and variance reports |
| `hris.payroll.finance.signoff`  | Finance sign-off workflow action                                         |
| `hris.payroll.paid`             | Record payout workflow action                                            |
| `hris.payroll.payslip.read`     | Payslips list, detail, printable view, API reads                         |
| `hris.salary.view`              | Unmasked salary and payroll amounts across payroll and reports           |
| `hris.report.view`              | Reports catalog, report detail, saved views                              |
| `hris.report.export`            | Export requests and export downloads                                     |
| `hris.audit.read`               | Audit log, Audit events report, export job list expansion                |
| `hris.identity.user.read`       | Users directory, dashboard statistics branch, audit actor filter         |
| `hris.identity.role.read`       | Roles list, role detail, user role badges                                |
| `hris.identity.permission.read` | Permission catalog labels in role detail                                 |

:::

## Glossary index {#finance-analyst-glossary-index}

- [Finance Analyst glossary](#finance-analyst-glossary) — role-specific terms
  (approved run, finance sign-off, payout, signed download token, separation of
  duties and more).
- [Glossary](#glossary) — shared vocabulary across every role manual.
- [Common errors](#common-errors) — shared troubleshooting reference.
- [Navigation and permission model](#navigation-and-permissions) — sidebar
  groups, role catalog, scopes and 403 behaviour.
- [Logging in](#login) — demo accounts and sign-in steps.
- [How to use this manual](#how-to-use) — reading order and conventions.
