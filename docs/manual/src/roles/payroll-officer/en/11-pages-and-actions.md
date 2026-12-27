# Reachable pages, navigation and actions {#payroll-officer-pages}

The Payroll Officer sees **8 sidebar items across 4 groups** plus **4 account
settings items** (12 navigation items in the coverage report), reaches **17
pages** listed by the coverage CLI, can invoke **13 of 102 server actions**, and
inherits **6 session-only auth actions** for notifications and self-service.
Twelve pages are link targets in navigation and five are detail routes reached
from a list or report card. One CLI-reachable page, `/me/payslips`, is listed
because its first guard token (`hris.payroll.payslip.read`) is held, but the
live page also checks `hris.self.read`, which is not held, so it redirects to
`/403`.

## Navigation map {#payroll-officer-navigation}

The sidebar is built from `src/config/navigation.ts`. A group appears only
when at least one of its items is visible and an item appears only when its
permission predicate passes. The Payroll Officer sees four groups and the four
settings links in the account menu.

::: table {#tbl-po-nav caption="Navigation map for the Payroll Officer"}

| Group    | Item           | Route                  | Visible when                                                                                                           | For this role                                         |
| -------- | -------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Home     | Dashboard      | `/dashboard`           | —                                                                                                                      | visible                                               |
| Work     | Approvals      | `/approvals`           | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | visible via `hris.payroll.run.approve`                |
| Work     | Notifications  | `/notifications`       | —                                                                                                                      | visible                                               |
| Payroll  | Periods & runs | `/payroll`             | `hris.payroll.period.read`, `hris.payroll.run.read`                                                                    | visible                                               |
| Payroll  | Adjustments    | `/payroll/adjustments` | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                  | visible                                               |
| Payroll  | Payslips       | `/payroll/payslips`    | `hris.payroll.payslip.read`                                                                                            | visible                                               |
| Reports  | Reports        | `/reports`             | `hris.report.view`                                                                                                     | visible                                               |
| Reports  | Exports        | `/exports`             | (`hris.report.export`, `hris.audit.read`) AND `hris.report.view`                                                       | visible via `hris.report.export` + `hris.report.view` |
| Settings | Profile        | `/settings/profile`    | —                                                                                                                      | visible in account menu                               |
| Settings | Password       | `/settings/password`   | —                                                                                                                      | visible in account menu                               |
| Settings | Appearance     | `/settings/appearance` | —                                                                                                                      | visible in account menu                               |
| Settings | Security       | `/settings/security`   | —                                                                                                                      | visible in account menu                               |

:::

Hidden navigation groups and their required tokens:

::: table {#tbl-po-nav-hidden caption="Navigation groups hidden for the Payroll Officer"}

| Group          | Items                                                                 | Required tokens (any)                                                                                                                                                                                                                                                                                                          | Why hidden                   |
| -------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| People         | Directory, Organization, Attendance                                   | `hris.employee.read`, `hris.org.read`, `hris.attendance.read`                                                                                                                                                                                                                                                                  | none held                    |
| Me             | My profile, My attendance, My leave, My payslips                      | `hris.self.read`, `hris.attendance.read`, `hris.leave.read`; My payslips needs `hris.self.read` AND `hris.payroll.payslip.read`                                                                                                                                                                                                | none of the read tokens held |
| Hiring         | Vacancies, Pipeline, Candidates, Interviews, Offers                   | `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.offer.manage`                                                                                                                                                                                                         | none held                    |
| Performance    | Cycles, My performance, Team reviews, Competency, Development, Career | `hris.performance.cycle.read`, `hris.performance.cycle.manage`, `hris.performance.calibrate`, `hris.performance.assessment.manager`, `hris.performance.goal.manage`, `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`, `hris.developmentplan.manage`, `hris.careerpath.manage` | none held                    |
| Administration | Users, Roles, Access scopes, Audit log                                | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`, `hris.audit.read`                                                                                                                                                                                                                         | none held                    |

:::

::: callout {type="note" title="Sidebar and account menu"}
The eight sidebar links render inside the four visible groups; the four
settings links render in the account menu at the bottom of the sidebar and in
the `/settings/*` side navigation. Coverage counts settings links as navigation
items, which is why the report shows 12 items across 4 named groups plus
settings.

:::

## Permission matrix {#payroll-officer-permissions}

The role holds **21 of the 100 registered permission tokens**. They cover the
complete payroll lifecycle, compensation and component service access, payroll
and salary reads, statutory unmasking, report viewing and report export. The
tables below list every held token with its registry label and the places it
gates.

::: table {#tbl-po-perms-1 caption="Payroll Officer permission tokens (1 of 2)"}

| Token                              | Registry label                      | What it gates for this role                                                                               |
| ---------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `hris.payroll.period.read`         | read payroll periods                | `/payroll` period table, Periods & runs nav item, period API reads                                        |
| `hris.payroll.period.manage`       | open/close payroll periods          | Open period and Close period dialogs, `openPeriodAction`, `closePeriodAction`, close API                  |
| `hris.payroll.component.read`      | read salary components              | `GET /api/v1/payroll/salary-components` and detail (no dedicated screen)                                  |
| `hris.payroll.component.manage`    | manage salary components            | `POST` and `PATCH /api/v1/payroll/salary-components` (no dedicated screen)                                |
| `hris.payroll.compensation.read`   | read compensation records           | `GET /api/v1/payroll/compensations` and detail (no dedicated screen)                                      |
| `hris.payroll.compensation.manage` | manage effective-dated compensation | `POST /api/v1/payroll/compensations` (no dedicated screen)                                                |
| `hris.payroll.run.read`            | read runs, items, variance          | `/payroll` runs table, `/payroll/runs/[id]`, Payroll summary and variance reports, runs API               |
| `hris.payroll.run.execute`         | create run, calculate               | Create run dialog and `createRunAction`, Calculate control and `calculateRunAction`, create/calculate API |
| `hris.payroll.run.verify`          | verify run                          | Verify dialog and `verifyRunAction`, verify API                                                           |
| `hris.payroll.run.approve`         | approve run (Payroll Owner tier)    | Approve confirmation and `approveRunAction`, approve API, Approvals nav visibility                        |
| `hris.payroll.finalize`            | finalize run (Owner tier)           | Finalize confirmation and `finalizeRunAction`, finalize API                                               |
| `hris.payroll.paid`                | record payout                       | Record payout dialog and `recordPayoutAction`, paid API                                                   |

:::

::: table {#tbl-po-perms-2 caption="Payroll Officer permission tokens (2 of 2)"}

| Token                             | Registry label                                          | What it gates for this role                                                                             |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `hris.payroll.adjust`             | create post-final adjustments                           | Create adjustment dialog and `createAdjustmentAction`, Adjustments nav, adjustment API write            |
| `hris.payroll.adjustment.read`    | read adjustments                                        | `/payroll/adjustments` table, run detail Adjustments card, adjustment API read                          |
| `hris.payroll.payslip.read`       | read payslips in scope (own/team/company by data scope) | `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`, Payslips nav, payslip API              |
| `hris.payroll.monthlyvalue.read`  | read monthly value / total reward                       | Monthly value card on `/payroll/runs/[id]`, monthly-value API                                           |
| `hris.payroll.integration.manage` | payroll integration status and retry                    | Service capability only; no screen or route calls it in this build                                      |
| `hris.salary.view`                | unmask salary fields                                    | Keeps gross, net, deductions, item amounts, variance and monthly values unmasked                        |
| `hris.statutory.view`             | unmask NIK/NPWP/BPJS/bank fields                        | Would unmask statutory columns in `employee.directory`, which this role cannot open                     |
| `hris.report.view`                | view reports in scope                                   | `/reports`, `/reports/[key]`, `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction` |
| `hris.report.export`              | request report exports                                  | `requestExportAction`, Exports nav item, export download token for own jobs                             |

:::

::: callout {type="tip" title="Salary amounts are unmasked for this role"}
Because the role holds `hris.salary.view`, payroll gross/net/deduction values
and the salary columns of the Payroll summary and Payroll variance reports are
rendered in company currency (`IDR`) instead of the mask `••••`. The Payroll
summary and variance Export buttons are still disabled because export also
requires `hris.export`, which this role lacks.

:::

Important tokens the role does **not** hold, and what that blocks:

::: table {#tbl-po-perms-missing caption="Related tokens not held and their effect"}

| Missing token                                                                    | Effect for the Payroll Officer                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `hris.payroll.finance.signoff`                                                   | Finance sign-off step hidden; `financeSignOffAction` and finance-sign-off API return forbidden          |
| `hris.export`                                                                    | Every sensitive report export disabled (`requiresSensitivePermission`); only Employee headcount exports |
| `hris.document.read`                                                             | Generated payslip document download hidden; use the printable payslip page                              |
| `hris.self.read`                                                                 | Me group hidden; `/me/payslips` redirects to `/403`                                                     |
| `hris.report.catalog.manage`                                                     | Saved view visibility offers only **Private**; sharing note shown                                       |
| `hris.leave.approve`                                                             | Cannot decide leave approvals; `/approvals/[id]` coverage guard unreachable                             |
| `hris.attendance.correction.approve`                                             | Cannot decide attendance correction approvals                                                           |
| `hris.audit.read`                                                                | No Audit log screen, no audit-wide export list view                                                     |
| `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.leave.read` | People, Organization, Attendance, Me attendance/leave screens closed                                    |
| `hris.identity.user.read`                                                        | Dashboard shows the personal profile view instead of the admin dashboard                                |
| `hris.config.manage`, `hris.workflow.config`                                     | No configuration or workflow definition administration                                                  |
| `hris.report.view` is held, but definition permissions differ                    | Only 4 of 13 report definitions are visible                                                             |

:::

## Reachable pages {#payroll-officer-pages-table}

Seventeen pages are listed by the coverage CLI for this role: 12 navigation
targets and 5 direct detail routes. The live checks add two nuances:
`/me/payslips` redirects to `/403` because it also needs `hris.self.read`, and
`/settings` redirects to `/settings/profile` (not counted as a content page).

::: table {#tbl-po-pages-nav caption="Navigation page targets"}

| Route                  | Guard permission                                                    | Reached via | Live result for payroll@example.com                                    |
| ---------------------- | ------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------- |
| `/approvals`           | session + any approval permission (`hris.payroll.run.approve` held) | nav         | 200; empty because only leave/correction tasks are listed              |
| `/dashboard`           | personal fallback                                                   | nav         | 200; personal profile view because `hris.identity.user.read` is absent |
| `/exports`             | `hris.report.view`                                                  | nav         | 200; Request export enabled for Employee headcount only                |
| `/notifications`       | session only                                                        | nav         | 200; empty state on the clean seed                                     |
| `/payroll`             | `hris.payroll.period.read`                                          | nav         | 200; empty periods and runs on the clean seed                          |
| `/payroll/adjustments` | `hris.payroll.adjustment.read`                                      | nav         | 200; empty history; Create adjustment disabled (no finalized runs)     |
| `/payroll/payslips`    | `hris.payroll.payslip.read`                                         | nav         | 200; empty payslip list on the clean seed                              |
| `/reports`             | `hris.report.view`                                                  | nav         | 200; lists 4 scoped report cards in 3 module groups                    |
| `/settings/appearance` | session only                                                        | nav         | 200; theme, language and colour-theme pickers                          |
| `/settings/password`   | session only                                                        | nav         | 200; password change form                                              |
| `/settings/profile`    | session only                                                        | nav         | 200; own profile form                                                  |
| `/settings/security`   | session only                                                        | nav         | 200; two-factor authentication card (Disabled on clean seed)           |

:::

::: table {#tbl-po-pages-direct caption="Direct and detail pages"}

| Route                    | Guard permission                                      | Reached via            | Live result for payroll@example.com                                          |
| ------------------------ | ----------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| `/me/payslips`           | `hris.payroll.payslip.read` (+ live `hris.self.read`) | direct                 | **redirects to `/403`**; nav item hidden because `hris.self.read` is missing |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read`                           | View on payslips list  | dynamic id; 404 for unknown id, `/403` for out-of-scope company              |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                               | View run on runs table | dynamic id; 404 for unknown id, `/403` for out-of-scope company              |
| `/payslips/[id]`         | `hris.payroll.payslip.read`                           | Print on payslips list | dynamic id; printable view with Print button                                 |
| `/reports/[key]`         | `hris.report.view` + definition permission            | Open report card       | only the 4 visible report keys resolve; other keys redirect `/403` or 404    |

:::

::: callout {type="note" title="Redirects and detail routes"}

- `/settings` redirects to `/settings/profile`.
- `/reports/[key]` renders the 404 card for an unknown key and redirects to
  `/403` when the report definition permission is missing.
- `/payroll/payslips/[id]`, `/payslips/[id]` and `/payroll/runs/[id]` render
  404 for unknown or malformed ids and redirect to `/403` for records outside
  company `STC` or tenant `STC`.
- `/approvals/[id]` is not in the reachable set: the coverage guard is
  `hris.leave.approve`, and the detail page only opens for the requester, an
  assigned approver/delegator, or an audit/workflow-config reader; the decision
  controls require `hris.leave.approve` or `hris.attendance.correction.approve`.

:::

## Report catalog access {#payroll-officer-report-access}

The catalog lists only definitions whose permission the role holds. Four of the
13 seeded reports are visible; the other nine are hidden and their URLs redirect
to `/403`.

::: table {#tbl-po-reports-visible caption="Visible report definitions"}

| Report key                        | Title (EN / ID)                                             | Definition permission   | Filters | Columns | Export state for this role                               |
| --------------------------------- | ----------------------------------------------------------- | ----------------------- | ------- | ------- | -------------------------------------------------------- |
| `employee.headcount`              | Employee headcount / Jumlah karyawan                        | `hris.report.view`      | 9       | 8       | enabled (non-sensitive; CSV or HTML)                     |
| `payroll.summary`                 | Payroll summary / Ringkasan gaji                            | `hris.payroll.run.read` | 7       | 12      | disabled: requires `hris.export`                         |
| `payroll.variance`                | Payroll variance / Varians gaji                             | `hris.payroll.run.read` | 3       | 9       | disabled: requires `hris.export`                         |
| `performance.rating_distribution` | Performance rating distribution / Distribusi rating kinerja | `hris.report.view`      | 4       | 7       | disabled: requires `hris.export`; `rating` column masked |

:::

::: table {#tbl-po-reports-hidden caption="Report definitions hidden for this role"}

| Report key                   | Required permission          | Reason not visible          |
| ---------------------------- | ---------------------------- | --------------------------- |
| `employee.directory`         | `hris.employee.read`         | no employee directory token |
| `attendance.recap`           | `hris.attendance.read`       | no attendance read token    |
| `leave.balances`             | `hris.leave.read`            | no leave read token         |
| `leave.recap`                | `hris.leave.read`            | no leave read token         |
| `hiring.pipeline`            | `hris.hiring.vacancy.read`   | no hiring token             |
| `hiring.candidates`          | `hris.hiring.candidate.read` | no hiring token             |
| `performance.competency_gap` | `hris.competency.gap.read`   | no competency token         |
| `identity.access_review`     | `hris.identity.user.read`    | no identity token           |
| `audit.events`               | `hris.audit.read`            | no audit token              |

:::

## Reachable server actions {#payroll-officer-actions}

Thirteen of the 102 exported server actions match a permission token the
Payroll Officer holds. Each re-checks the same token close to the data, applies
company scope, validates the payload, uses an idempotency key and writes audit
events.

::: table {#tbl-po-actions caption="Reachable server actions and their tokens"}

| Action                   | File                              | Permission held              | UI trigger and effect                                                                                                            |
| ------------------------ | --------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `openPeriodAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.period.manage` | Open period dialog; creates an OPEN monthly period; audits `PAYROLL_PERIOD_OPENED`                                               |
| `closePeriodAction`      | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.period.manage` | Close period confirmation; snapshots population and locks the period; audits `PAYROLL_PERIOD_CLOSED`                             |
| `createRunAction`        | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.execute`   | Create run dialog; creates a DRAFT run with population snapshot; audits `PAYROLL_RUN_CREATED`                                    |
| `calculateRunAction`     | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.execute`   | Calculate confirmation; moves DRAFT through CALCULATING to REVIEW with items; audits `PAYROLL_RUN_CALCULATED`                    |
| `verifyRunAction`        | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.verify`    | Verify dialog with Notes; REVIEW to VERIFIED; audits `PAYROLL_RUN_VERIFIED`                                                      |
| `approveRunAction`       | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.run.approve`   | Approve confirmation; VERIFIED to APPROVED with separation-of-duties checks; audits `PAYROLL_RUN_APPROVED`                       |
| `finalizeRunAction`      | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.finalize`      | Finalize confirmation; APPROVED to FINALIZED after finance sign-off; freezes items, generates payslips, notifies, audits         |
| `recordPayoutAction`     | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.paid`          | Record payout dialog; FINALIZED to PAID on SUCCEEDED attempt; payslips to PAID; audits `PAYROLL_RUN_PAID`                        |
| `createAdjustmentAction` | `src/lib/payroll/ui-actions.ts`   | `hris.payroll.adjust`        | Create adjustment dialog; stores PENDING_APPROVAL adjustment and starts PAYROLL_ADJUSTMENT workflow; audits `ADJUSTMENT_CREATED` |
| `requestExportAction`    | `src/lib/reporting/ui-actions.ts` | `hris.report.export`         | Export dialog; queues a ReportExportJob for Employee headcount; audits `EXPORT_REQUESTED`                                        |
| `createSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Save view dialog; creates a PRIVATE saved view (sharing disabled); audits saved-view creation                                    |
| `updateSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Edit saved view dialog; renames own view; ownership checked                                                                      |
| `deleteSavedViewAction`  | `src/lib/reporting/ui-actions.ts` | `hris.report.view`           | Delete saved view confirmation; deletes own view                                                                                 |

:::

Actions that are reachable only through session-bound or domain-checked entry
points (the coverage CLI lists all 16 as "without a literal permission token"):

::: table {#tbl-po-actions-session caption="Server actions without a literal token check"}

| Action                            | File                                       | Guard and explanation                                                      | Usable by this role   |
| --------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------- | --------------------- |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Better Auth password confirmation for the signed-in actor; session-bound   | auth gate only        |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Writes only the `locale` cookie after validating `en`/`id`                 | yes (language switch) |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Export service checks job ownership, export permission and readiness       | yes (ready own job)   |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Self-service profile update for the signed-in actor                        | yes                   |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Notification service checks the recipient is the actor                     | yes                   |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Marks only the actor's unread notifications                                | yes                   |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Self-service attendance correction; no attendance page/token for this role | no                    |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Self-service leave cancel; no leave token                                  | no                    |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | Hiring domain command checks hiring tokens                                 | no                    |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Ends only an impersonation session owned by the signed-in actor            | no                    |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | Self-service people profile; no `hris.self.update`                         | no                    |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Onboarding domain command checks `hris.onboarding.manage`                  | no                    |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Onboarding domain command checks `hris.onboarding.waive`                   | no                    |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Onboarding domain command checks `hris.onboarding.manage`                  | no                    |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Performance service checks cycle/assessment permissions                    | no                    |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Performance service checks competency gap permissions                      | no                    |

:::

## API surface {#payroll-officer-api}

Web mutations use server actions. The same payroll, reporting and export
commands are also exposed under `/api/v1`; every mutating request must besame-origin and carry an `Idempotency-Key` header or `client_request_id` body
field. Responses carry `X-Request-Id` and errors use
`{ "error": { "code", "message", "requestId", "fields"? } }`.

::: table {#tbl-po-api-payroll caption="Payroll API endpoints and permissions"}

| Endpoint                                          | Method     | Permission                                                           | Notes                                                                    |
| ------------------------------------------------- | ---------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `/api/v1/payroll/periods`                         | GET, POST  | `hris.payroll.period.read`, `hris.payroll.period.manage`             | List periods or open a period (`periodMonth` YYYY-MM unique per company) |
| `/api/v1/payroll/periods/[periodId]`              | GET        | `hris.payroll.period.read`                                           | Period detail with population count                                      |
| `/api/v1/payroll/periods/[periodId]/close`        | POST       | `hris.payroll.period.manage`                                         | Snapshot population; rejects active runs                                 |
| `/api/v1/payroll/runs`                            | GET, POST  | `hris.payroll.run.read`, `hris.payroll.run.execute`                  | List runs or create DRAFT run                                            |
| `/api/v1/payroll/runs/[runId]`                    | GET        | `hris.payroll.run.read`                                              | Run detail with snapshots and items                                      |
| `/api/v1/payroll/runs/[runId]/calculate`          | POST       | `hris.payroll.run.execute`                                           | DRAFT to REVIEW; 422 `INPUT_DATA_MISSING`                                |
| `/api/v1/payroll/runs/[runId]/verify`             | POST       | `hris.payroll.run.verify`                                            | REVIEW to VERIFIED; notes optional                                       |
| `/api/v1/payroll/runs/[runId]/approve`            | POST       | `hris.payroll.run.approve`                                           | VERIFIED to APPROVED; separation-of-duties checks                        |
| `/api/v1/payroll/runs/[runId]/finance-sign-off`   | POST       | `hris.payroll.finance.signoff`                                       | **not held** — 403 for this role                                         |
| `/api/v1/payroll/runs/[runId]/finalize`           | POST       | `hris.payroll.finalize`                                              | Requires finance sign-off; generates payslips                            |
| `/api/v1/payroll/runs/[runId]/paid`               | POST       | `hris.payroll.paid`                                                  | Payout; amount must equal `totalNet`                                     |
| `/api/v1/payroll/runs/[runId]/variance`           | GET        | `hris.payroll.run.read`                                              | Variance against previous finalized run                                  |
| `/api/v1/payroll/runs/[runId]/adjustments`        | GET, POST  | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                | List or create post-final adjustment                                     |
| `/api/v1/payroll/adjustments`                     | GET        | `hris.payroll.adjustment.read`                                       | Adjustment list with scope filters                                       |
| `/api/v1/payroll/salary-components`               | GET, POST  | `hris.payroll.component.read`, `hris.payroll.component.manage`       | Component list and create/upsert                                         |
| `/api/v1/payroll/salary-components/[componentId]` | GET, PATCH | `hris.payroll.component.read`, `hris.payroll.component.manage`       | Component detail and update (archive only)                               |
| `/api/v1/payroll/compensations`                   | GET, POST  | `hris.payroll.compensation.read`, `hris.payroll.compensation.manage` | Compensation list and create                                             |
| `/api/v1/payroll/compensations/[employeeId]`      | GET        | `hris.payroll.compensation.read`                                     | Compensation history for one employee                                    |
| `/api/v1/payroll/monthly-value`                   | GET        | `hris.payroll.monthlyvalue.read`                                     | Monthlyized compensation value per employee                              |
| `/api/v1/payroll/payslips`                        | GET        | `hris.payroll.payslip.read`                                          | Company-scoped payslip list; amounts unmasked                            |
| `/api/v1/payroll/payslips/[payslipId]`            | GET        | `hris.payroll.payslip.read`                                          | Payslip detail; audits `PAYSLIP_ACCESSED`                                |

:::

::: table {#tbl-po-api-reporting caption="Reporting, export and document API endpoints"}

| Endpoint                                | Method        | Permission / rule                                                                           | Notes                                                            |
| --------------------------------------- | ------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `/api/v1/reports`                       | GET           | `hris.report.view`                                                                          | Lists only the 4 scoped report definitions                       |
| `/api/v1/reports/[key]`                 | GET           | `hris.report.view` + definition permission                                                  | 403 `FORBIDDEN_SCOPE` for hidden reports; 404 `REPORT_NOT_FOUND` |
| `/api/v1/reports/[key]/export`          | POST          | `hris.report.export` + view + `hris.export` when sensitive                                  | Only Employee headcount succeeds for this role                   |
| `/api/v1/reports/[key]/views`           | GET, POST     | `hris.report.view`; sharing needs `hris.report.catalog.manage`                              | Private views; ownership checks                                  |
| `/api/v1/reports/[key]/views/[viewId]`  | PATCH, DELETE | `hris.report.view` + owner                                                                  | Update or delete own saved view                                  |
| `/api/v1/exports`                       | GET, POST     | GET needs `hris.report.export` or `hris.audit.read`; POST needs export + report permissions | Job list scoped to requester; request queues job                 |
| `/api/v1/exports/[id]`                  | GET           | Requester or audit reader with permission                                                   | Job summary; `EXPORT_EXPIRED` / not-ready errors                 |
| `/api/v1/exports/[id]/download-token`   | POST          | Requester with current permissions; artifact DONE and not expired                           | Returns signed `/api/v1/files/{token}` valid 300 seconds         |
| `/api/v1/exports/[id]/download`         | GET           | Signed token or authorized download                                                         | Streams CSV/HTML artifact; audits `EXPORT_DOWNLOADED`            |
| `/api/v1/documents/[id]/download-token` | POST          | `hris.document.read`                                                                        | **not held** — 403 for this role                                 |

:::

## Coverage summary and gaps {#payroll-officer-coverage}

The coverage CLI reports zero unknown tokens, zero missing nav routes, zero
missing role codes and the demo account present in the seed. The only findings
are the pages the CLI reports without a literal guard token (including `/approvals`, which uses `hasAny(APPROVAL_PERMISSIONS)`) and the domain-checked actions below;
each is explained and none is an unexplained gap for this role.

::: table {#tbl-po-coverage-summary caption="Coverage CLI summary for payroll-officer"}

| Metric                                       | Value                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Permission tokens granted                    | 21 of 100                                                                                              |
| Navigation groups / items                    | 4 groups / 12 items (8 sidebar + 4 settings)                                                           |
| Reachable pages (CLI)                        | 17 (12 navigation targets + 5 direct routes)                                                           |
| Live reachable pages                         | 16; `/me/payslips` redirects to `/403` without `hris.self.read`                                        |
| `/settings` redirect (separate, not counted) | `/settings` to `/settings/profile`                                                                     |
| Reachable server actions                     | 13 of 102                                                                                              |
| Session-only/domain-checked actions usable   | 5 (`setLocale`, `updateProfileAction`, notification mark read/all, export download token)              |
| Missing role codes                           | 0                                                                                                      |
| Demo account missing from seed               | false                                                                                                  |
| Nav items without a page route               | 0                                                                                                      |
| Unknown tokens (nav / page / action)         | 0 / 0 / 0                                                                                              |
| App pages without a permission token         | 8 (coverage reports no literal guard token; explained in `tbl-po-gaps-pages`)                          |
| Actions without a literal token check        | 16 (domain-command or ownership checked)                                                               |
| Reachable pages not in navigation            | 5 (`/me/payslips`, `/payroll/payslips/[id]`, `/payroll/runs/[id]`, `/payslips/[id]`, `/reports/[key]`) |

:::

::: table {#tbl-po-gaps-pages caption="Unguarded app pages explained"}

| Route                        | Guard and explanation                                                                                                                                                                                                                           | Relevance for this role                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `/approvals`                 | In navigation; page redirects `/403` unless the actor holds one of `APPROVAL_PERMISSIONS` (`hasAny`), which coverage does not detect as a literal token. Lists the actor's assigned leave/correction tasks; per-type decisions re-check tokens. | opens via `hris.payroll.run.approve`; empty list for this role |
| `/me/attendance/corrections` | Self-service page linked from My attendance; own corrections only; no permission token.                                                                                                                                                         | not linked; Me group hidden                                    |
| `/notifications`             | Session-only list of the actor's own notifications; mark-read actions check ownership.                                                                                                                                                          | reachable                                                      |
| `/settings`                  | Redirects to `/settings/profile`; no content or token.                                                                                                                                                                                          | reachable redirect                                             |
| `/settings/appearance`       | Self-service appearance and locale; cookie-preference write.                                                                                                                                                                                    | reachable                                                      |
| `/settings/password`         | Self-service password change guarded by the current password and Better Auth.                                                                                                                                                                   | reachable                                                      |
| `/settings/profile`          | Self-service profile form validated by Zod; actor-scoped update.                                                                                                                                                                                | reachable                                                      |
| `/settings/security`         | Two-factor enrollment/disable through Better Auth with password confirmation.                                                                                                                                                                   | reachable                                                      |

:::

## Out-of-scope and 403 boundaries {#payroll-officer-boundaries}

::: table {#tbl-po-boundaries caption="Where the Payroll Officer meets a boundary"}

| Situation                                     | Result                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| No session cookie or expired session          | Redirect to `/login?next=…` by `proxy.ts` and `requireActor`              |
| Missing page permission token                 | Page guard calls `redirect("/403")`                                       |
| `/me/payslips` without `hris.self.read`       | Redirect to `/403`                                                        |
| Record in another tenant (`TCN`, `TCL`)       | `TENANT_SCOPE_VIOLATION`; page redirects `/403`                           |
| Record in another company inside the tenant   | `FORBIDDEN_SCOPE`; list returns only company `STC` rows                   |
| Hidden report key                             | `redirect("/403")`; unknown key renders 404 (`NOT_FOUND`)                 |
| Sensitive report export without `hris.export` | Disabled button; API returns permission error                             |
| Finance sign-off attempted by this role       | Step hidden; API returns permission error                                 |
| Self-approval or conflicting lifecycle step   | `SELF_APPROVAL_FORBIDDEN` (403) or `SEPARATION_OF_DUTIES_VIOLATION` (422) |
| Finalize before finance sign-off              | `FINANCE_APPROVAL_REQUIRED` (422)                                         |
| Stale run version from another request        | `CONFLICT_STATE` (`stale_version`); refresh and retry                     |
| Read-only impersonation write                 | `FORBIDDEN_SCOPE`; action blocked server-side                             |
| Unknown payslip, run, adjustment or report id | 404 card or `NOT_FOUND`                                                   |

:::
