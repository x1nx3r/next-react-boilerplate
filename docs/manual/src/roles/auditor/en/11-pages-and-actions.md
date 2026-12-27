# Auditor pages, actions and permissions {#auditor-pages-actions}

This chapter is the zero-gap coverage matrix for the Auditor role. It combines
the static output of `node scripts/manual/coverage.mjs --role auditor` with a
runtime route and action audit performed while signed in as
`auditor@example.com` in the seeded demo database.

## Coverage method and results {#auditor-coverage-method}

Run the static matrix from the repository root:

```sh
node scripts/manual/coverage.mjs --role auditor
```

The static report for `auditor` returns:

- 28 granted permission tokens; role code `HRIS-ROLE-011`; demo account present
  in `prisma/seed.ts`.
- 29 reachable navigation items (25 application items plus 4 settings items).
- 41 reachable pages counted statically (29 through navigation and 12 through a
  direct guard).
- 5 reachable server actions matched by permission token; the remaining
  reachable actions are authenticated self-service actions (see
  [Reachable server actions](#auditor-action-matrix)).
- No unknown permission tokens in navigation, page guards or actions and no
  visible navigation item without a route.

The runtime audit visited every application route and query variant in a real
browser session. It confirmed **41 reachable application pages** and corrected
one static false positive:

- `/performance/team` is listed statically because the first guard token is
  `hris.performance.cycle.read`, but the page also requires
  `hris.performance.assessment.manager` or `hris.performance.goal.manage`;
  runtime redirects it to `/403`.
- `/me/attendance/corrections` is reachable but has no page-level permission
  token and is not in navigation, so the static reachable list omits it. It is
  documented below and counted in the 41 reachable pages.

::: callout {type="warning" title="Static coverage versus runtime guard"}
The coverage CLI records the first permission token in a page source. A page
that checks a second token or tab-specific permission can still redirect to
`/403`. The matrix below records the runtime result for that reason.
:::

## Navigation map {#auditor-nav-map}

The sidebar is filtered from `src/config/navigation.ts`. Group labels and item
labels are shown in English with the Indonesian UI label in parentheses; the
role manual uses the same labels as the application.

::: table {#tbl-auditor-nav-top caption="Auditor navigation items — Home through Payroll"}

| Group                | Item                              | Href                   | Permission condition                                    |
| -------------------- | --------------------------------- | ---------------------- | ------------------------------------------------------- |
| Home (Beranda)       | Dashboard (Dasbor)                | `/dashboard`           | none — always shown                                     |
| People (Orang)       | Directory (Direktori)             | `/people`              | `hris.employee.read`                                    |
| People (Orang)       | Organization (Organisasi)         | `/organization`        | `hris.org.read`                                         |
| People (Orang)       | Attendance (Kehadiran)            | `/attendance`          | `hris.attendance.read`                                  |
| Me (Saya)            | My profile (Profil saya)          | `/me/profile`          | `hris.self.read`                                        |
| Me (Saya)            | My attendance (Kehadiran saya)    | `/me/attendance`       | `hris.attendance.read` or `hris.self.read`              |
| Me (Saya)            | My leave (Cuti saya)              | `/me/leave`            | `hris.leave.read`                                       |
| Me (Saya)            | My payslips (Slip gaji saya)      | `/me/payslips`         | `hris.self.read` AND `hris.payroll.payslip.read`        |
| Work (Pekerjaan)     | Notifications (Notifikasi)        | `/notifications`       | none — always shown                                     |
| Payroll (Penggajian) | Periods & runs (Periode & proses) | `/payroll`             | `hris.payroll.period.read` or `hris.payroll.run.read`   |
| Payroll (Penggajian) | Adjustments (Penyesuaian)         | `/payroll/adjustments` | `hris.payroll.adjustment.read` or `hris.payroll.adjust` |
| Payroll (Penggajian) | Payslips (Slip gaji)              | `/payroll/payslips`    | `hris.payroll.payslip.read`                             |

:::

::: table {#tbl-auditor-nav-bottom caption="Auditor navigation items — Hiring through Settings"}

| Group                         | Item                                    | Href                                               | Permission condition                                                                                 |
| ----------------------------- | --------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Hiring (Rekrutmen)            | Vacancies (Lowongan)                    | `/hiring/vacancies`                                | `hris.hiring.vacancy.read`                                                                           |
| Hiring (Rekrutmen)            | Pipeline (Pipeline)                     | `/hiring/pipeline`                                 | `hris.hiring.vacancy.read`                                                                           |
| Hiring (Rekrutmen)            | Candidates (Kandidat)                   | `/hiring/candidates`                               | `hris.hiring.candidate.read`                                                                         |
| Hiring (Rekrutmen)            | Interviews (Wawancara)                  | `/hiring/interviews`                               | `hris.hiring.candidate.read` or `hris.hiring.application.manage`                                     |
| Hiring (Rekrutmen)            | Offers (Penawaran)                      | `/hiring/offers`                                   | `hris.hiring.offer.manage` or `hris.hiring.candidate.read`                                           |
| Performance (Kinerja)         | My performance (Kinerja saya)           | `/performance/my`                                  | `hris.performance.cycle.read`                                                                        |
| Performance (Kinerja)         | Competency (Kompetensi)                 | `/performance/competency`                          | `hris.competency.gap.read` or `hris.competency.framework.manage` or `hris.competency.mapping.manage` |
| Performance (Kinerja)         | Career (Karier)                         | `/performance/career`                              | `hris.performance.cycle.read` or `hris.careerpath.manage`                                            |
| Reports (Laporan)             | Reports (Laporan)                       | `/reports`                                         | `hris.report.view`                                                                                   |
| Reports (Laporan)             | Exports (Ekspor)                        | `/exports`                                         | `hris.report.export` or `hris.audit.read`, plus `hris.report.view` group                             |
| Administration (Administrasi) | Users (Pengguna)                        | `/admin/users`                                     | `hris.identity.user.read`                                                                            |
| Administration (Administrasi) | Roles (Peran)                           | `/admin/roles`                                     | `hris.identity.role.read`                                                                            |
| Administration (Administrasi) | Audit log (Log audit)                   | `/admin/audit`                                     | `hris.audit.read`                                                                                    |
| Settings (Pengaturan)         | Profile, Password, Appearance, Security | `/settings/{profile,password,appearance,security}` | every signed-in user                                                                                 |

:::

Hidden navigation items are filtered out because the Auditor lacks a matching
token: Approvals (`hris.leave.approve`, `hris.attendance.correction.approve`,
`hris.developmentplan.approve`, `hris.payroll.run.approve`), Cycles
(`hris.performance.cycle.manage`, `hris.performance.calibrate` combined with
cycle read), Team reviews (`hris.performance.assessment.manager` or
`hris.performance.goal.manage`), Development (`hris.developmentplan.manage`)
and Access scopes (`hris.identity.access.manage`).

## Permission tokens by module {#auditor-permission-tokens}

::: table {#tbl-auditor-tokens-core caption="Granted permission tokens — core read modules"}

| Token                           | Practical effect for the Auditor                                       |
| ------------------------------- | ---------------------------------------------------------------------- |
| `hris.identity.user.read`       | Dashboard user statistics, Users list and employee-code masking rules  |
| `hris.identity.role.read`       | Roles list and read-only role detail with permission mapping           |
| `hris.identity.permission.read` | Read the permission catalog shown on role detail                       |
| `hris.audit.read`               | Audit log screen, audit event report and all-tenant export job listing |
| `hris.report.view`              | Reports catalog, report detail pages and saved views                   |
| `hris.report.export`            | Request CSV/HTML export jobs for visible reports                       |
| `hris.export`                   | Permission for sensitive reports marked `sensitive` or `hris.export`   |
| `hris.employee.read`            | Employee directory and employee profile reads (masked)                 |
| `hris.self.read`                | Own employee summary, My profile, My attendance and My payslips        |
| `hris.org.read`                 | Organization tree tab                                                  |
| `hris.position.read`            | Organization Positions tab                                             |
| `hris.master.read`              | Organization Master data tab and employment type labels                |
| `hris.document.read`            | Employee profile Documents tab                                         |
| `hris.onboarding.read`          | Employee profile Onboarding tab                                        |
| `hris.timeline.read`            | Employee profile Timeline tab                                          |

:::

::: table {#tbl-auditor-tokens-modules caption="Granted permission tokens — operational read modules"}

| Token                            | Practical effect for the Auditor                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `hris.attendance.read`           | Attendance sites, shifts, schedules, days, corrections and exceptions (tenant scope) |
| `hris.leave.read`                | My leave balances and leave requests; leave reports                                  |
| `hris.payroll.period.read`       | Payroll periods list                                                                 |
| `hris.payroll.run.read`          | Payroll runs list, run detail, run reports                                           |
| `hris.payroll.adjustment.read`   | Payroll adjustments list                                                             |
| `hris.payroll.payslip.read`      | Payslip list, payslip detail and printable payslip                                   |
| `hris.payroll.component.read`    | Salary component reference data used by payroll views                                |
| `hris.payroll.compensation.read` | Compensation summaries within read-only payroll views                                |
| `hris.payroll.monthlyvalue.read` | Monthly value card on a payroll run detail                                           |
| `hris.hiring.vacancy.read`       | Vacancies list/detail, pipeline board and offer templates                            |
| `hris.hiring.candidate.read`     | Candidates list/detail, interviews list and offers list                              |
| `hris.performance.cycle.read`    | My performance (goals/result tabs), career readiness                                 |
| `hris.competency.gap.read`       | Competency gap tab and competency gap report                                         |

:::

## Reachable pages — dashboard, identity and reports {#auditor-reachable-core}

::: table {#tbl-pages-core caption="Reachable pages: dashboard, identity, audit and settings"}

| Route                  | Guard / condition                                                | Runtime         | Notes                                           |
| ---------------------- | ---------------------------------------------------------------- | --------------- | ----------------------------------------------- |
| `/dashboard`           | session + `hris.identity.user.read` in page                      | 200             | Stats, charts, recent users                     |
| `/admin/users`         | `hris.identity.user.read`                                        | 200             | Read-only list; employee code masked for others |
| `/admin/roles`         | `hris.identity.role.read`                                        | 200             | 12 seeded roles, View role only                 |
| `/admin/roles/[id]`    | `hris.identity.role.read`                                        | 200 / 404       | Auditor role detail; unknown id is 404          |
| `/admin/audit`         | `hris.audit.read`                                                | 200             | Read-only audit log and filters                 |
| `/reports`             | `hris.report.view`                                               | 200             | 13 report cards in 7 module groups              |
| `/reports/[key]`       | `hris.report.view` + report permission                           | 200 / 403 / 404 | 13 allowed keys; unknown key 404                |
| `/exports`             | `hris.report.view` + (`hris.report.export` or `hris.audit.read`) | 200             | Tenant export job center                        |
| `/settings`            | session                                                          | redirect        | Redirects to `/settings/profile`                |
| `/settings/profile`    | `requireSession`                                                 | 200             | Own account profile form                        |
| `/settings/password`   | `requireSession`                                                 | 200             | Own password form                               |
| `/settings/appearance` | `requireSession`                                                 | 200             | Theme, language, colour theme                   |
| `/settings/security`   | `requireSession`                                                 | 200             | Two-factor authentication                       |

:::

## Reachable pages — people, attendance and payroll {#auditor-reachable-people}

::: table {#tbl-pages-people-attendance caption="Reachable pages: people, organization and attendance"}

| Route                        | Guard / condition                                                                         | Runtime         | Notes                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------- |
| `/people`                    | `hris.employee.read`                                                                      | 200             | Masked employee directory, 12 seeded rows      |
| `/people/[id]`               | `hris.employee.read` + scope                                                              | 200 / 403 / 404 | Own record partly visible; others fully masked |
| `/organization`              | `hris.org.read`                                                                           | 200             | Tree, Positions and Master data tabs           |
| `/attendance`                | `hris.attendance.read`                                                                    | 200             | Sites, Shifts, Schedules tabs                  |
| `/attendance/days`           | `hris.attendance.read`                                                                    | 200             | Seeded empty list                              |
| `/attendance/corrections`    | `hris.attendance.read`                                                                    | 200             | Tenant correction list + own request form      |
| `/attendance/exceptions`     | `hris.attendance.read`                                                                    | 200             | Seeded empty list                              |
| `/me/attendance`             | `requireActor` only (history needs `hris.attendance.read`; quota needs `hris.leave.read`) | 200             | Own punch card, history and leave quota        |
| `/me/attendance/corrections` | session (no token)                                                                        | 200             | Own correction form and requests               |
| `/me/leave`                  | `hris.leave.read`                                                                         | 200             | Leave balances and own requests                |
| `/me/profile`                | `hris.self.read`                                                                          | 200             | Read-only own employee summary                 |

:::

::: table {#tbl-pages-payroll caption="Reachable pages: payroll and payslips"}

| Route                    | Guard / condition                                     | Runtime         | Notes                                               |
| ------------------------ | ----------------------------------------------------- | --------------- | --------------------------------------------------- |
| `/payroll`               | `hris.payroll.period.read` or `hris.payroll.run.read` | 200             | Periods and runs cards; empty in seed               |
| `/payroll/runs/[id]`     | `hris.payroll.run.read`                               | 200 / 403 / 404 | Run detail, variance, monthly value; unknown id 404 |
| `/payroll/adjustments`   | `hris.payroll.adjustment.read`                        | 200             | Adjustment history; empty in seed                   |
| `/payroll/payslips`      | `hris.payroll.payslip.read`                           | 200             | Payslips in tenant; amounts masked                  |
| `/payroll/payslips/[id]` | `hris.payroll.payslip.read` + scope                   | 200 / 403 / 404 | Detail with masked amounts and deductions           |
| `/payslips/[id]`         | `hris.payroll.payslip.read` + scope                   | 200 / 403 / 404 | Printable payslip; masked notice                    |
| `/me/payslips`           | `hris.payroll.payslip.read` AND `hris.self.read`      | 200             | Own payslip history; empty in seed                  |

:::

## Reachable pages — hiring, performance and notifications {#auditor-reachable-modules}

::: table {#tbl-pages-hiring caption="Reachable pages: hiring"}

| Route                     | Guard / condition                                                | Runtime         | Notes                                      |
| ------------------------- | ---------------------------------------------------------------- | --------------- | ------------------------------------------ |
| `/hiring/vacancies`       | `hris.hiring.vacancy.read`                                       | 200             | Filters and statuses; no create button     |
| `/hiring/vacancies/[id]`  | `hris.hiring.vacancy.read` + scope                               | 200 / 403 / 404 | Vacancy detail; empty seed has no ids      |
| `/hiring/pipeline`        | `hris.hiring.vacancy.read`                                       | 200             | Vacancy selector; empty state              |
| `/hiring/candidates`      | `hris.hiring.candidate.read`                                     | 200             | Candidate filters; empty state             |
| `/hiring/candidates/[id]` | `hris.hiring.candidate.read` + scope                             | 200 / 403 / 404 | Candidate detail and applications          |
| `/hiring/interviews`      | `hris.hiring.candidate.read` or `hris.hiring.application.manage` | 200             | Read-only list; no scheduling dialog       |
| `/hiring/offers`          | `hris.hiring.offer.manage` or `hris.hiring.candidate.read`       | 200             | Offers list and offer templates; no create |

:::

::: table {#tbl-pages-performance caption="Reachable pages: performance and notifications"}

| Route                     | Guard / condition             | Runtime | Notes                                                 |
| ------------------------- | ----------------------------- | ------- | ----------------------------------------------------- |
| `/performance/my`         | `hris.performance.cycle.read` | 200     | Default goals tab and result tab; self/peers tabs 403 |
| `/performance/competency` | `hris.competency.gap.read`    | 200     | Default gap results tab; frameworks/mappings 403      |
| `/performance/career`     | `hris.performance.cycle.read` | 200     | Employee selector and promotion readiness             |
| `/notifications`          | session (no token)            | 200     | Own notifications, mark read/all read                 |

:::

## Reachable server actions {#auditor-action-matrix}

The coverage CLI matched five permission-gated server actions. The runtime
action audit also identified authenticated self-service actions that the
Auditor can execute through reachable screens. No server action grants the
Auditor a business write permission.

::: table {#tbl-actions-permissioned caption="Reachable permission-gated server actions"}

| Action                       | File                              | Permission                | What it does for the Auditor                              |
| ---------------------------- | --------------------------------- | ------------------------- | --------------------------------------------------------- |
| `refreshIdentityUsersAction` | `src/lib/identity/actions.ts`     | `hris.identity.user.read` | Refreshes the Users list (Refresh button)                 |
| `requestExportAction`        | `src/lib/reporting/ui-actions.ts` | `hris.report.export`      | Validates report filters and queues a CSV/HTML export job |
| `createSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Saves current report filters as a private view            |
| `updateSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Renames or changes visibility of an owned view            |
| `deleteSavedViewAction`      | `src/lib/reporting/ui-actions.ts` | `hris.report.view`        | Deletes an owned saved view                               |

:::

::: table {#tbl-actions-selfservice caption="Reachable self-service and authentication actions"}

| Action                                               | File                                                          | Condition           | What it does                                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `createExportDownloadTokenAction`                    | `src/lib/reporting/ui-actions.ts`                             | session + ready job | Mints a 5-minute signed download URL for an export artifact                                                        |
| `markNotificationReadAction`                         | `src/app/(app)/notifications/actions.ts`                      | own notification    | Marks one own notification read                                                                                    |
| `markAllNotificationsReadAction`                     | `src/app/(app)/notifications/actions.ts`                      | session             | Marks all own unread notifications read                                                                            |
| `updateProfileAction`                                | `src/lib/settings/actions.ts`                                 | session             | Updates own account name, email, phone and job title                                                               |
| `confirmPasswordAction`                              | `src/lib/auth/confirm-password-actions.ts`                    | session             | Confirms password for sensitive account flows                                                                      |
| `setLocale`                                          | `src/lib/i18n/locale-actions.ts`                              | session             | Stores the `locale` cookie (`en` or `id`)                                                                          |
| `createCorrectionAction` / inline `submitCorrection` | `src/lib/attendance/me-actions.ts`, `/attendance/corrections` | own employee        | Submits an own attendance correction request (forms on `/me/attendance/corrections` and `/attendance/corrections`) |

:::

Other authenticated actions present in the codebase are not usable by the
Auditor because their domain checks reject the call: `updateSelfProfileAction`
requires `hris.self.update`; `cancelLeaveAction` requires `hris.leave.request`
even for the requester; `moveApplicationStageAction` requires
`hris.hiring.application.manage` or a hiring-manager assignment;
`completeOnboardingTaskAction`, `waiveOnboardingTaskAction` and
`generateOnboardingTasksAction` require task ownership or
`hris.onboarding.manage`; `assignPeerReviewersAction` and `computeGapsAction`
require cycle management; `endMyImpersonationAction` has no active
impersonation to end. Password change and two-factor enrollment use Better Auth
client endpoints under `/api/auth/*`.

## Forbidden routes and 403 catalogue {#auditor-forbidden-routes}

Every application page not in the reachable matrix above redirects to `/403`
or returns not-found when the record does not exist. The seeded database has no
approvals, so `/approvals/[id]` returns 404 for any random id before a record
could be authorized.

::: table {#tbl-forbidden-routes caption="Application routes that redirect to /403 for the Auditor"}

| Route                                                      | Required permission or additional condition                                                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/admin/access`                                            | `hris.identity.access.manage`                                                                                                 |
| `/approvals`                                               | any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| `/approvals/[id]`                                          | approval permission; missing record returns 404 first                                                                         |
| `/corrections/bulk`                                        | `hris.attendance.correction.admin`                                                                                            |
| `/corrections/[correctionId]/decision`                     | `hris.attendance.correction.approve`                                                                                          |
| `/me/leave/new`                                            | `hris.leave.request`                                                                                                          |
| `/people/new`                                              | `hris.employee.create`                                                                                                        |
| `/performance`                                             | `hris.performance.cycle.read` AND (`cycle.manage` or `calibrate`)                                                             |
| `/performance/cycles/[id]`                                 | cycle management or calibration                                                                                               |
| `/performance/development`                                 | `hris.developmentplan.manage`                                                                                                 |
| `/performance/team`                                        | `hris.performance.cycle.read` AND (`assessment.manager` or `goal.manage`)                                                     |
| `/performance/my?tab=self` / `?tab=peers`                  | `hris.performance.assessment.self` / `assessment.peer`                                                                        |
| `/performance/competency?tab=frameworks` / `?tab=mappings` | `competency.framework.manage` / `competency.mapping.manage`                                                                   |

:::

Out-of-scope records are treated separately from missing permissions: a record
in another tenant returns `TENANT_SCOPE_VIOLATION` (redirect `/403` on pages
with a tenant probe) or `NOT_FOUND` (404) depending on the endpoint. A
non-existent id such as `/people/does-not-exist` or `/reports/unknown.key`
results in the 404 page. A clean 403 response for API calls uses
`FORBIDDEN_SCOPE` (403) or `TENANT_SCOPE_VIOLATION` (403).

## Cannot-do list {#auditor-cannot-do}

- **Create, edit or delete employees, employment events, documents or
  onboarding tasks.** Required tokens: `hris.employee.create`,
  `hris.employee.update`, `hris.event.create`, `hris.document.upload`,
  `hris.document.manage`, `hris.onboarding.manage`, `hris.onboarding.waive`.
  Hand off to HR Admin.
- **Submit or approve leave, approve attendance corrections or decide
  approvals.** Required tokens: `hris.leave.request` (even for own requests),
  `hris.leave.approve`, `hris.attendance.correction.approve`,
  `hris.attendance.correction.admin`. Hand off to the employee's manager,
  HR Head or Attendance Admin.
- **Open, close, calculate, verify, approve, sign off, finalize or pay payroll
  runs; create adjustments.** Required tokens: `hris.payroll.period.manage`,
  `hris.payroll.run.execute`, `hris.payroll.run.verify`,
  `hris.payroll.run.approve`, `hris.payroll.finance.signoff`,
  `hris.payroll.finalize`, `hris.payroll.paid`, `hris.payroll.adjust`. Hand off
  to Payroll Officer or Finance.
- **See statutory, bank or salary values.** Required tokens:
  `hris.statutory.view`, `hris.salary.view`. Values stay masked or omitted;
  request an aggregate report or a role review instead.
- **Administer identity.** Required tokens: `hris.identity.user.manage`,
  `hris.identity.role.manage`, `hris.identity.access.manage`,
  `hris.identity.link.manage`, `hris.identity.impersonate`,
  `hris.identity.mfa.admin`. Hand off to Tenant Admin.
- **Manage hiring or performance configuration.** Required tokens:
  `hris.hiring.vacancy.edit`, `hris.hiring.application.manage`,
  `hris.hiring.offer.manage`, `hris.hiring.convert`,
  `hris.hiring.config.manage`, `hris.performance.cycle.manage`,
  `hris.performance.assessment.*`, `hris.competency.framework.manage`,
  `hris.competency.mapping.manage`, `hris.developmentplan.manage`,
  `hris.careerpath.manage`. Hand off to Recruiter, Hiring Manager, HR Admin or
  the employee's manager.
- **Change system configuration, notification templates, numbering or bulk
  import/export.** Required tokens: `hris.config.manage`,
  `hris.workflow.config`, `hris.notification.template.manage`,
  `hris.bulk.import`, `hris.bulk.export`. Hand off to Tenant Admin or HR Admin.

## API surfaces reachable by the Auditor {#auditor-api-surfaces}

The browser UI calls the same services as the versioned API. The Auditor's
session can read and use the following API families. Syntactically valid
write requests outside self-service return `FORBIDDEN_SCOPE` (403); malformed
write requests that omit the required `Idempotency-Key`/`client_request_id`
fail `VALIDATION_FAILED` (422) before the permission check runs.

::: table {#tbl-api-surfaces caption="API families the Auditor may use"}

| API family                                                                                   | Allowed for Auditor                                                                                   | Boundary                                                                   |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `/api/v1/reports`, `/api/v1/reports/[key]`, views                                            | GET report catalog, run reports, list/create/update/delete saved views                                | Report permissions and masking apply identically                           |
| `/api/v1/reports/[key]/export`                                                               | POST to queue CSV/HTML export                                                                         | Requires `hris.report.export` and `hris.export` for sensitive reports      |
| `/api/v1/exports`, `/api/v1/exports/[id]`, download-token, download, `/api/v1/files/[token]` | List tenant jobs, inspect a job, mint token, download ready artifact                                  | 5-minute token; artifact expiry returns `EXPORT_EXPIRED`                   |
| `/api/v1/notifications`, `/[id]/read`, `/read-all`                                           | Read own notifications and mark read                                                                  | Own user only                                                              |
| `/api/v1/employees`, `/[employeeId]`, timeline, documents                                    | Read within tenant scope                                                                              | Masked fields; PATCH requires `hris.employee.update` or `hris.self.update` |
| `/api/v1/organization/tree`, `/api/v1/positions`, `/api/v1/job-definitions`                  | GET reads                                                                                             | POST/PATCH require manage tokens                                           |
| `/api/v1/attendance/*`, `/api/v1/leave/*`                                                    | GET reads in tenant scope; own check-in/check-out and own correction POST                             | Decision, bulk, site/shift/schedule writes are 403                         |
| `/api/v1/payroll/*`                                                                          | GET reads for periods, runs, payslips, adjustments, variances                                         | All lifecycle writes and adjustment creation are 403                       |
| `/api/v1/hiring/*`, `/api/v1/performance/*`                                                  | GET reads for vacancies, candidates, applications, interviews, offers, cycles, gaps, career readiness | All create/update/transition/score actions are 403                         |

:::
