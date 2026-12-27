# Pages, actions and permission matrix {#hr-head-pages-and-actions}

This chapter is the completeness matrix for `hr.head@example.com` (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`, `COMPANY` scope). It was generated with `node scripts/manual/coverage.mjs --role hr-head` and then reconciled with a manual route/action audit of every `page.tsx`, `"use server"` action and API route handler. The static coverage summary is:

- Permission tokens granted: **55**
- Reachable navigation items: **24**
- Reachable pages from `coverage.mjs`: **36** app pages (24 via navigation, 12 additional direct-guard pages). The route audit adds **1** reachable app page omitted by the tool (`/me/attendance/corrections`) and **3** public career-portal page routes (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) — **40 page routes documented in this chapter** (37 app pages + 3 public career-portal routes).
- Reachable server actions: **48 of 102** by the static permission rule. The source audit adds **14** exported authenticated/scoped actions and **3** inline page server actions that the static scan does not list — **17 additional reachable actions**, **65 permission/authenticated reachable actions in total** (64 with an app/auth screen entry point plus `convertApplicationAction`, which is exposed only through the permission-checked API boundary).
- Unknown permission tokens in navigation, page guards or actions: **none**
- Missing role codes in the registry: **none**
- Demo account missing from `prisma/seed.ts`: **none**
- Navigation items without a page route: **none**

## Navigation map {#hr-head-navigation-map}

::: table {#hr-head-navigation-map-table caption="Visible navigation items, hrefs and gating permissions for HR Head"}

| Group          | Item                                                | Href                                            | Permission rule                                                                                                               | Visible |
| -------------- | --------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------- |
| Home           | Dashboard                                           | `/dashboard`                                    | none (personal fallback when `hris.identity.user.read` is absent)                                                             | Yes     |
| People         | Directory                                           | `/people`                                       | `hris.employee.read`                                                                                                          | Yes     |
| People         | Organization                                        | `/organization`                                 | `hris.org.read`                                                                                                               | Yes     |
| People         | Attendance                                          | `/attendance`                                   | `hris.attendance.read`                                                                                                        | Yes     |
| Me             | My profile                                          | `/me/profile`                                   | `hris.self.read`                                                                                                              | Yes     |
| Me             | My attendance                                       | `/me/attendance`                                | `hris.attendance.read` OR `hris.self.read`                                                                                    | Yes     |
| Me             | My leave                                            | `/me/leave`                                     | `hris.leave.read`                                                                                                             | Yes     |
| Me             | My payslips                                         | `/me/payslips`                                  | `hris.self.read` AND `hris.payroll.payslip.read`                                                                              | Yes     |
| Work           | Approvals                                           | `/approvals`                                    | any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` | Yes     |
| Work           | Notifications                                       | `/notifications`                                | none (authenticated)                                                                                                          | Yes     |
| Payroll        | Payslips                                            | `/payroll/payslips`                             | `hris.payroll.payslip.read`                                                                                                   | Yes     |
| Performance    | Cycles                                              | `/performance`                                  | (`hris.performance.cycle.manage` OR `hris.performance.calibrate`) AND `hris.performance.cycle.read`                           | Yes     |
| Performance    | My performance                                      | `/performance/my`                               | `hris.performance.cycle.read`                                                                                                 | Yes     |
| Performance    | Team reviews                                        | `/performance/team`                             | (`hris.performance.assessment.manager` OR `hris.performance.goal.manage`) AND `hris.performance.cycle.read`                   | Yes     |
| Performance    | Competency                                          | `/performance/competency`                       | any of `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`                       | Yes     |
| Performance    | Development                                         | `/performance/development`                      | `hris.developmentplan.manage`                                                                                                 | Yes     |
| Performance    | Career                                              | `/performance/career`                           | `hris.performance.cycle.read` OR `hris.careerpath.manage`                                                                     | Yes     |
| Reports        | Reports                                             | `/reports`                                      | `hris.report.view`                                                                                                            | Yes     |
| Reports        | Exports                                             | `/exports`                                      | (`hris.report.export` OR `hris.audit.read`) AND `hris.report.view`                                                            | Yes     |
| Administration | Audit log                                           | `/admin/audit`                                  | `hris.audit.read`                                                                                                             | Yes     |
| Payroll        | Periods & runs                                      | `/payroll`                                      | `hris.payroll.period.read` / `hris.payroll.run.read`                                                                          | No      |
| Payroll        | Adjustments                                         | `/payroll/adjustments`                          | `hris.payroll.adjustment.read` / `hris.payroll.adjust`                                                                        | No      |
| Hiring         | Vacancies, Pipeline, Candidates, Interviews, Offers | `/hiring/*`                                     | `hris.hiring.*` read/manage tokens                                                                                            | No      |
| Administration | Users, Roles, Access scopes                         | `/admin/users`, `/admin/roles`, `/admin/access` | `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`                                           | No      |

:::

Settings pages (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) are not in the sidebar; they are in the account menu and Settings nav.

## Permission matrix {#hr-head-permission-matrix}

The HR Head assignments (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`) grant the following 55 unique tokens. The "Where used" column names the screen, action or boundary that consumes the token. Tokens with no UI consumer are called out explicitly.

### People, self-service and organisation permissions {#hr-head-permission-matrix-people}

::: table {#hr-head-permission-matrix-people-table caption="Permitted tokens for people, self-service and organisation"}

| Token                    | Capability                                                    | Where used / boundary                                                |
| ------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| `hris.employee.read`     | Read employee directory and profile                           | `/people`, `/people/[id]`, `employee.directory` report               |
| `hris.employee.create`   | Create employee                                               | `/people/new`, `createEmployeeAction`                                |
| `hris.employee.update`   | Update employee profile                                       | `/people/[id]` Edit dialog, `updateEmployeeProfileAction`            |
| `hris.employee.purge`    | Purge employee                                                | Granted but no page or action in this build                          |
| `hris.self.read`         | Read own profile and payslips                                 | `/me/profile`, `/me/payslips`, nav rules                             |
| `hris.self.update`       | Update permitted self-service fields and own onboarding tasks | `/me/profile`, `updateSelfProfileAction`, self onboarding completion |
| `hris.timeline.read`     | Read employment timeline                                      | `/people/[id]?tab=timeline`                                          |
| `hris.org.read`          | Read organisation tree                                        | `/organization`                                                      |
| `hris.org.manage`        | Create/update/archive organisation units                      | `/organization`, `create/update/archiveOrgUnitAction`                |
| `hris.position.read`     | Read positions                                                | `/organization?tab=positions`, `/people/new`                         |
| `hris.position.manage`   | Create/update/archive positions                               | `/organization?tab=positions`, position actions                      |
| `hris.master.read`       | Read master values                                            | `/organization?tab=masters`, `/people/new`                           |
| `hris.master.manage`     | Create/update/archive master values                           | `/organization?tab=masters`, master actions                          |
| `hris.assignment.manage` | Manage reporting assignments                                  | API-only `/api/v1/reporting-assignments*`; no UI screen              |
| `hris.event.create`      | Create/cancel employment events                               | `/people/[id]?tab=timeline`, event actions                           |
| `hris.document.read`     | Read and download employee documents                          | Documents tab, payslip document download                             |
| `hris.document.upload`   | Upload employee documents                                     | Documents tab upload dialog                                          |
| `hris.document.manage`   | Manage/archive documents                                      | Granted for API/archive paths; no separate UI action                 |
| `hris.onboarding.read`   | Read onboarding checklist                                     | Onboarding tab                                                       |
| `hris.onboarding.manage` | Generate and complete onboarding tasks                        | Onboarding tab, onboarding actions                                   |
| `hris.onboarding.waive`  | Waive onboarding tasks                                        | Onboarding tab, waive action                                         |

:::

### Attendance, leave, payroll and work permissions {#hr-head-permission-matrix-attendance}

::: table {#hr-head-permission-matrix-attendance-table caption="Permitted tokens for attendance, leave, payroll and approvals"}

| Token                                | Capability                                                       | Where used / boundary                                                 |
| ------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| `hris.attendance.read`               | Read attendance days, exceptions, corrections and own attendance | `/attendance*`, `/me/attendance`, attendance reports and APIs         |
| `hris.attendance.schedule.manage`    | Manage shifts and schedules                                      | `/attendance?tab=shifts/schedules`, UI actions and APIs               |
| `hris.attendance.site.manage`        | Manage sites and geofences                                       | `/attendance`, site actions and APIs                                  |
| `hris.attendance.policy.manage`      | Attendance policy administration                                 | Granted but no page or handler in this build                          |
| `hris.attendance.correction.admin`   | Bulk corrections                                                 | `/corrections/bulk`, bulk API                                         |
| `hris.attendance.correction.approve` | Decide correction requests                                       | `/attendance/corrections`, `/corrections/[id]/decision`, approvals    |
| `hris.leave.read`                    | Read leave balances and requests                                 | `/me/leave`, leave reports and APIs                                   |
| `hris.leave.approve`                 | Approve/return/reject leave requests                             | `/approvals`, `/approvals/[id]`, `decideLeaveAction`                  |
| `hris.leave.override`                | Cancel/override leave requests with reason                       | `/me/leave` cancel button; leave APIs/workflow engine                 |
| `hris.leave.policy.manage`           | Manage leave types and policies                                  | API-only `/api/v1/leave/types*`; no UI screen                         |
| `hris.leave.balance.adjust`          | Adjust leave balances                                            | API-only `/api/v1/leave/adjustments`; no UI screen                    |
| `hris.payroll.payslip.read`          | Read payslips                                                    | `/payroll/payslips`, `/me/payslips`, detail/print pages, payslip APIs |
| `hris.salary.view`                   | View salary amounts                                              | Salary columns in payslips/reports when unmasked                      |
| `hris.statutory.view`                | View statutory fields                                            | Statutory columns in `employee.directory` report                      |
| `hris.developmentplan.approve`       | Approve development plans                                        | Approval permission set; no dedicated UI decision screen              |
| `hris.workflow.config`               | Configure workflow definitions                                   | API-only `/api/v1/workflow-definitions`; no UI screen                 |

:::

### Performance, reporting and administration permissions {#hr-head-permission-matrix-other}

::: table {#hr-head-permission-matrix-other-table caption="Permitted tokens for performance, reporting and administration"}

| Token                                 | Capability                                                              | Where used / boundary                                                          |
| ------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `hris.performance.cycle.read`         | Read cycles, reviews and results                                        | `/performance*`, `/performance/my`, `/performance/team`, `/performance/career` |
| `hris.performance.cycle.manage`       | Create, edit, publish and close cycles; aggregate reviews; assign peers | `/performance`, cycle detail, performance actions                              |
| `hris.performance.goal.manage`        | Set and change goals                                                    | `/performance/team`, `setGoalsAction`, `changeGoalTargetAction`                |
| `hris.performance.assessment.self`    | Submit self assessments                                                 | `/performance/my` Self tab, `submitSelfAssessmentAction`                       |
| `hris.performance.assessment.manager` | Submit manager assessments and compute gaps                             | `/performance/team`, gap computation                                           |
| `hris.performance.assessment.peer`    | Submit peer assessments                                                 | `/performance/my` Peer reviews tab                                             |
| `hris.performance.calibrate`          | Calibrate ratings                                                       | `/performance` detail, `calibrateReviewAction`                                 |
| `hris.competency.framework.manage`    | Manage frameworks and competencies                                      | `/performance/competency?tab=frameworks`                                       |
| `hris.competency.mapping.manage`      | Manage position competency mappings                                     | `/performance/competency?tab=mappings`                                         |
| `hris.competency.gap.read`            | Read competency gaps                                                    | `/performance/competency`, career readiness, gap report                        |
| `hris.developmentplan.manage`         | Manage development plans                                                | `/performance/development`                                                     |
| `hris.careerpath.manage`              | Manage career paths                                                     | `/performance/career`                                                          |
| `hris.talent.review`                  | Talent review data                                                      | Granted for API/data access; no dedicated UI route in this build               |
| `hris.report.view`                    | View report catalog and run reports                                     | `/reports`, `/reports/[key]`, saved views, `/exports`                          |
| `hris.report.export`                  | Request report exports                                                  | `/reports/[key]`, `/exports`, `requestExportAction`                            |
| `hris.export`                         | Sensitive export permission                                             | Enables sensitive reports in export dialog and download                        |
| `hris.audit.read`                     | Read audit log and audit report                                         | `/admin/audit`, `/exports`, `audit.events`, `identity.access_review`           |
| `hris.hiring.convert`                 | Convert a hiring application                                            | API-only conversion endpoint; hiring UI is 403                                 |
| `hris.report.catalog.manage`          | Share saved views                                                       | **Not granted** — shared-view toggle is hidden/disabled                        |

:::

::: callout {type="note" title="Role-assignment union and HR Head-specific boundaries"}
The tenant role `LEAVE_HR_HEAD` contributes only `hris.leave.approve`, which is already in `HRIS-ROLE-003`; the effective permission union is 55 tokens and matches HR Admin exactly. HR Head holds both `hris.attendance.correction.approve` and `hris.attendance.correction.admin`, so attendance correction decisions and bulk correction batches are in scope. The role does **not** hold `hris.workflow.delegate`, `hris.workflow.cancel`, `hris.workflow.force_close` or `hris.payroll.run.approve`: delegations cannot be created or ended by HR Head (only received), non-leave workflows cannot be cancelled unless HR Head is the requester, and payroll-run approvals cannot be decided. Holding `hris.leave.override` still allows cancelling leave requests/workflows with a reason.
:::
::: callout {type="note" title="Not granted but easy to confuse"}
`hris.report.catalog.manage`, `hris.payroll.*` run/period/adjustment tokens, `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.identity.*`, `hris.notification.template.manage`, `hris.bulk.export`, `hris.bulk.import`, `hris.workflow.delegate`, `hris.workflow.cancel`, `hris.workflow.force_close` and `hris.payroll.run.approve` are **not** in `HRIS-ROLE-003` or `LEAVE_HR_HEAD`. Any missing button or `/403` for those features is expected.
:::

## Reachable pages (36 from coverage.mjs) {#hr-head-reachable-pages}

::: table {#hr-head-reachable-pages-table caption="All pages reachable for HR Head and their guard/via"}

| Route                                  | Guard permission                                          | Via                             | Notes                                   |
| -------------------------------------- | --------------------------------------------------------- | ------------------------------- | --------------------------------------- |
| `/admin/audit`                         | `hris.audit.read`                                         | nav + guard                     | Read-only audit trail                   |
| `/approvals`                           | any `APPROVAL_PERMISSIONS`                                | nav                             | Leave/correction task feed              |
| `/approvals/[id]`                      | workflow access + `hris.leave.approve`                    | direct guard                    | Detail/decision when a task is assigned |
| `/attendance`                          | `hris.attendance.read`                                    | nav + guard                     | Sites/shifts/schedules tabs             |
| `/attendance/corrections`              | `hris.attendance.read`                                    | direct guard (page header link) | Inline request form + list              |
| `/attendance/days`                     | `hris.attendance.read`                                    | direct guard (page header link) | Computed days                           |
| `/attendance/exceptions`               | `hris.attendance.read`                                    | direct guard (page header link) | Missing-punch exceptions                |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`                      | direct guard (Review link)      | Decision page                           |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`                        | direct guard (Bulk link)        | Batch corrections                       |
| `/dashboard`                           | personal fallback (`hris.identity.user.read` absent)      | nav                             | Profile/role/status/security summary    |
| `/exports`                             | `hris.report.view` + export/audit                         | nav + guard                     | Export jobs and downloads               |
| `/me/attendance`                       | `hris.attendance.read`                                    | nav + guard                     | Punch card, history, leave quota        |
| `/me/leave`                            | `hris.leave.read`                                         | nav + guard                     | Balances and own requests               |
| `/me/payslips`                         | `hris.payroll.payslip.read` + `hris.self.read`            | nav + guard                     | Own payslips                            |
| `/me/profile`                          | `hris.self.read`                                          | nav + guard                     | Self-service profile                    |
| `/notifications`                       | authenticated                                             | nav                             | Notification inbox                      |
| `/organization`                        | `hris.org.read` (tabs: position/master read)              | nav + guard                     | Tree/positions/masters                  |
| `/payroll/payslips`                    | `hris.payroll.payslip.read`                               | nav + guard                     | Payslip list                            |
| `/payroll/payslips/[id]`               | `hris.payroll.payslip.read`                               | direct guard (View)             | Payslip detail                          |
| `/payslips/[id]`                       | `hris.payroll.payslip.read`                               | direct guard (Printable view)   | Standalone printable payslip            |
| `/people`                              | `hris.employee.read`                                      | nav + guard                     | Directory                               |
| `/people/[id]`                         | `hris.employee.read` (tabs: timeline/document/onboarding) | direct guard (name link)        | Profile/timeline/documents/onboarding   |
| `/people/new`                          | `hris.employee.create`                                    | direct guard (New employee)     | Create employee                         |
| `/performance`                         | `hris.performance.cycle.read` + manage/calibrate          | nav + guard                     | Cycles list                             |
| `/performance/career`                  | `hris.performance.cycle.read` / `hris.careerpath.manage`  | nav + guard                     | Career paths and readiness              |
| `/performance/competency`              | competency gap/framework/mapping                          | nav + guard                     | Gaps/frameworks/mappings tabs           |
| `/performance/cycles/[id]`             | cycle read + manage/calibrate                             | direct guard (cycle name)       | Cycle detail                            |
| `/performance/development`             | `hris.developmentplan.manage`                             | nav + guard                     | Development plans                       |
| `/performance/my`                      | `hris.performance.cycle.read`                             | nav + guard                     | Own goals/assessments/result            |
| `/performance/team`                    | cycle read + manager/goal manage                          | nav + guard                     | Team reviews                            |
| `/reports`                             | `hris.report.view`                                        | nav + guard                     | Report catalog                          |
| `/reports/[key]`                       | `hris.report.view` + report view                          | direct guard (Open report)      | Report detail                           |
| `/settings/appearance`                 | authenticated session                                     | nav (account menu)              | Theme/language/color                    |
| `/settings/password`                   | authenticated session                                     | nav (account menu)              | Password change                         |
| `/settings/profile`                    | authenticated session                                     | nav (account menu)              | Account profile                         |
| `/settings/security`                   | authenticated session                                     | nav (account menu)              | Two-factor authentication               |

:::

The **12** pages reachable by direct guard but not linked from navigation are `/approvals/[id]`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/people/[id]`, `/people/new`, `/performance/cycles/[id]` and `/reports/[key]`. Each has an in-page entry point listed in the Notes column; they are not dead routes. `/me/attendance/corrections` is a separate 13th non-navigation app page that the coverage tool omits from its 36 because it has no permission token; it is accounted for below.

### Page-total reconciliation {#hr-head-page-totals-reconciliation}

::: table {#hr-head-page-totals-table caption="Page-total reconciliation: coverage tool, audited app pages and public career routes"}

| Set                                                                          | Count  | Routes                                                                                                     |
| ---------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `coverage.mjs --role hr-head` reachable app pages                            | 36     | The table above (24 navigation + 12 direct-guard)                                                          |
| Reachable app page omitted by `coverage.mjs` (no page guard, no nav entry)   | 1      | `/me/attendance/corrections` (linked from `/me/attendance`; authenticated page without a permission token) |
| **Audited reachable app pages**                                              | **37** | 36 coverage pages + `/me/attendance/corrections`                                                           |
| Public career-portal page routes reachable outside the HRIS role permissions | 3      | `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                         |
| **Total page routes documented in this chapter**                             | **40** | 37 app pages + 3 career-portal routes (shared auth/marketing routes are listed separately)                 |

:::

::: callout {type="note" title="Screenshot manifest scope"}
`screenshots.json` includes only paths listed in `coverage.mjs --role hr-head` (the 36 reachable pages and their concrete tab/record URLs). The coverage-omitted `/me/attendance/corrections` page and the three public career-portal routes are described textually here and in [the screen reference](#hr-head-screens); they are deliberately not listed in the manifest, so the harness never captures an out-of-coverage route.
:::

### Additional reachable app page omitted by coverage.mjs (1) {#hr-head-additional-app-pages}

::: table {#hr-head-additional-app-pages-table caption="Additional reachable app page not counted in coverage.mjs's 36"}

| Route                        | Guard                            | Via                               | Notes                                                                                                                                                                                 |
| ---------------------------- | -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/me/attendance/corrections` | authenticated + employee context | direct link from `/me/attendance` | My correction request form and list; no permission token in source, so coverage.mjs leaves it out of its 36 reachable pages and reports it under app pages without a permission token |

:::

### Public career-portal routes (3) {#hr-head-public-careers-routes}

::: table {#hr-head-public-careers-routes-table caption="Public and tenant-portal routes reachable for the HR Head account"}

| Route                          | Access                                                                                              | Observed for `hr.head@example.com`                                                                 | Notes                                                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Public; tenant code resolved by `resolvePublicTenant` (`STC` is seeded)                             | HTTP 200; public vacancy list with empty-state card when no vacancy is published                   | Candidate-area button links to `/careers/[tenant]/me/profile`; standalone portal page, no app shell                              |
| `/careers/[tenant]/jobs/[id]`  | Public for a valid tenant + vacancy ID; unknown tenant/vacancy → not found (404)                    | Route exists; seeded database has no published vacancy, so there is no valid seeded job ID to open | Valid vacancy shows description, requirements, headcount/employment type plus sign-in or candidate apply flow                    |
| `/careers/[tenant]/me/profile` | Requires a session; candidates get profile/application UI, non-candidates get a candidate-only card | HTTP 200 with session; HR Head sees the _Candidate account required_ card                          | Signed-out visitors redirect to `/login?next=/careers/STC/me/profile`; candidate from another tenant sees a tenant-mismatch card |

:::

## Reachable server actions {#hr-head-reachable-actions}

### Static coverage actions (48) {#hr-head-static-actions}

::: table {#hr-head-static-actions-table caption="Server actions reachable by the coverage permission rule"}

| Action                                                                                                                    | File                                  | Permission(s) held                             |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------- |
| `decideLeaveAction`                                                                                                       | `src/lib/attendance/me-actions.ts`    | `hris.leave.approve`                           |
| `decideCorrectionAction`                                                                                                  | `src/lib/attendance/me-actions.ts`    | `hris.attendance.correction.approve`           |
| `createSiteAction`, `updateSiteAction`, `archiveSiteAction`                                                               | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.site.manage`                  |
| `createShiftAction`, `updateShiftAction`, `archiveShiftAction`                                                            | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.schedule.manage`              |
| `createScheduleAction`, `updateScheduleAction`, `archiveScheduleAction`                                                   | `src/lib/attendance/ui-actions.ts`    | `hris.attendance.schedule.manage`              |
| `convertApplicationAction`                                                                                                | `src/lib/hiring/ui-actions.ts`        | `hris.hiring.convert` (API-only UI boundary)   |
| `createEmployeeAction`, `updateEmployeeProfileAction`                                                                     | `src/lib/people/ui-actions.ts`        | `hris.employee.create`, `hris.employee.update` |
| `createOrgUnitAction`, `updateOrgUnitAction`, `archiveOrgUnitAction`                                                      | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`                              |
| `createPositionAction`, `updatePositionAction`, `archivePositionAction`                                                   | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage`                         |
| `createMasterValueAction`, `updateMasterValueAction`, `archiveMasterValueAction`                                          | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`                           |
| `createEmploymentEventAction`, `cancelEmploymentEventAction`                                                              | `src/lib/people/ui-record-actions.ts` | `hris.event.create`                            |
| `createCycleAction`, `updateCycleAction`, `publishCycleAction`, `closeCycleAction`                                        | `src/lib/performance/ui-actions.ts`   | `hris.performance.cycle.manage`                |
| `aggregateReviewAction`                                                                                                   | `src/lib/performance/ui-actions.ts`   | `hris.performance.cycle.manage`                |
| `calibrateReviewAction`                                                                                                   | `src/lib/performance/ui-actions.ts`   | `hris.performance.calibrate`                   |
| `submitSelfAssessmentAction`                                                                                              | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.self`             |
| `submitManagerAssessmentAction`                                                                                           | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.manager`          |
| `submitPeerAssessmentAction`                                                                                              | `src/lib/performance/ui-actions.ts`   | `hris.performance.assessment.peer`             |
| `setGoalsAction`, `changeGoalTargetAction`                                                                                | `src/lib/performance/ui-actions.ts`   | `hris.performance.goal.manage`                 |
| `upsertFrameworkAction`, `upsertCompetencyAction`                                                                         | `src/lib/performance/ui-actions.ts`   | `hris.competency.framework.manage`             |
| `upsertMappingAction`                                                                                                     | `src/lib/performance/ui-actions.ts`   | `hris.competency.mapping.manage`               |
| `createDevelopmentPlanAction`, `updateDevelopmentPlanAction`, `submitDevelopmentPlanAction`, `closeDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts`   | `hris.developmentplan.manage`                  |
| `upsertCareerPathAction`                                                                                                  | `src/lib/performance/ui-actions.ts`   | `hris.careerpath.manage`                       |
| `requestExportAction`                                                                                                     | `src/lib/reporting/ui-actions.ts`     | `hris.report.export`                           |
| `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`                                                 | `src/lib/reporting/ui-actions.ts`     | `hris.report.view`                             |

:::

### Additional actions confirmed by route/action audit (17 reachable) {#hr-head-audit-actions}

`coverage.mjs` reports **16** exported server actions without a static permission token. Of those 16, **14 are reachable for HR Head** (through an authenticated screen or the `/confirm-password` auth route) and **2 are not reachable in normal HR Head use** (`moveApplicationStageAction` and `endMyImpersonationAction`). The source audit also finds **3 inline `"use server"` page actions** that the static scanner does not count. Therefore the audited total is: 48 static + 14 exported + 3 inline = **65 permission/authenticated reachable actions** (64 with an app/auth screen entry point plus `convertApplicationAction` via the API boundary).

#### Reachable exported auth/scoped actions (14) {#hr-head-audit-actions-exported}

::: table {#hr-head-audit-actions-table caption="Reachable exported actions without a static permission token and their real gate"}

| Action                            | File                                       | Gate                                                                        | Screen / entry                                    |
| --------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------- |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | authenticated actor + own employee scope                                    | `/me/attendance/corrections`                      |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | authenticated actor + `hris.leave.override` or leave-request ownership      | `/me/leave` Cancel request                        |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | authenticated session + rate-limited password confirmation                  | `/confirm-password` auth route                    |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | authenticated session + cookie preference                                   | Header locale switcher and `/settings/appearance` |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | authenticated actor + `hris.self.update` and configured self-service fields | `/me/profile`                                     |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | authenticated actor + `hris.onboarding.manage` / self update rules          | Profile onboarding tab                            |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | authenticated actor + `hris.onboarding.waive`                               | Profile onboarding tab                            |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | authenticated actor + `hris.onboarding.manage`                              | Profile onboarding tab                            |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | authenticated actor + `hris.performance.cycle.manage` / manager assessment  | `/performance/team`                               |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | authenticated actor + mapping manage / manager assessment                   | `/performance/competency`                         |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | authenticated actor + export ownership/scope                                | `/exports` Download                               |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | authenticated actor + own notification ID                                   | `/notifications`                                  |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | authenticated actor + own notifications                                     | `/notifications`                                  |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | authenticated actor + own account                                           | `/settings/profile`                               |

:::

#### Reachable inline server actions (3) {#hr-head-audit-actions-inline}

::: table {#hr-head-audit-inline-actions-table caption="Inline page server actions reachable for HR Head"}

| Inline action      | File                                                         | Gate                                                                  | Screen                                 |
| ------------------ | ------------------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------- |
| `submitCorrection` | `src/app/(app)/attendance/corrections/page.tsx`              | authenticated actor + `createCorrection` service permission           | `/attendance/corrections`              |
| `submitBulk`       | `src/app/(app)/corrections/bulk/page.tsx`                    | page guard `hris.attendance.correction.admin` + `bulkAdminCorrection` | `/corrections/bulk`                    |
| `decide`           | `src/app/(app)/corrections/[correctionId]/decision/page.tsx` | page guard `hris.attendance.correction.approve` + `decideCorrection`  | `/corrections/[correctionId]/decision` |

:::

#### Actions not reachable in normal HR Head use (3) {#hr-head-audit-actions-unreachable}

::: table {#hr-head-audit-unreachable-actions-table caption="Audited actions that HR Head cannot normally execute"}

| Action                       | File                               | Reason                                                                                                                                           |
| ---------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `moveApplicationStageAction` | `src/lib/hiring/ui-actions.ts`     | Authenticated action, but `moveApplicationStage` requires `hris.hiring.application.manage` or a hiring-manager assignment; HR Head holds neither |
| `endMyImpersonationAction`   | `src/lib/identity/actions.ts`      | Only callable while an impersonation session is active; HR Head cannot start impersonation and has no such UI                                    |
| `submitLeaveAction`          | `src/lib/attendance/me-actions.ts` | `permissionActionClient("hris.leave.request")`; HR Head lacks `hris.leave.request`, so `/me/leave/new` redirects to `/403`                       |

:::

`convertApplicationAction` is one of the 48 static actions because HR Head holds `hris.hiring.convert`, but its dialog lives on the candidate detail page, which is 403 for HR Head; the conversion API endpoint `POST /api/v1/hiring/applications/[applicationId]/convert` remains permission-reachable for an integration with an application ID. No other static action lacks a screen entry.

### Coverage gaps and why they are not omissions {#hr-head-coverage-gaps}

`coverage.mjs` reports the following static gaps. Each is explained and intentionally accepted:

::: table {#hr-head-coverage-gaps-table caption="Static coverage gaps and dispositions"}

| Static gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App pages without a permission token: `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security`                                                                                                                                                                                                                                                                                                         | `/approvals` calls `hasAny(actor, APPROVAL_PERMISSIONS)` with a constant array, which the regex does not recognise; the page redirects to `/403` without an approval permission. `/me/attendance/corrections` and `/notifications` are authenticated pages scoped to the signed-in account. Settings pages are inside the authenticated `/settings` layout (and `/settings` redirects to `/settings/profile`).                                                                          |
| 16 exported server actions without a static permission check: `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`, `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`, `updateSelfProfileAction`, `completeOnboardingTaskAction`, `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`, `assignPeerReviewersAction`, `computeGapsAction`, `createExportDownloadTokenAction`, `updateProfileAction`, `markNotificationReadAction`, `markAllNotificationsReadAction` | 14 are reachable for HR Head and listed in [additional actions](#hr-head-audit-actions-exported); 2 are not (`moveApplicationStageAction`, `endMyImpersonationAction` — see [unreachable actions](#hr-head-audit-actions-unreachable)). Each is an authenticated action and delegates to a service that re-checks ownership, permission and scope close to the data. The 3 inline page actions (`submitCorrection`, `submitBulk`, `decide`) are additional and not counted by the tool. |
| Reachable pages not linked from navigation: `/approvals/[id]`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/corrections/[correctionId]/decision`, `/corrections/bulk`, `/payroll/payslips/[id]`, `/payslips/[id]`, `/people/[id]`, `/people/new`, `/performance/cycles/[id]`, `/reports/[key]`                                                                                                                                                                                     | Every direct page is reached by an in-page link or row action: approval card, attendance page header buttons, correction Review/Bulk links, payslip row/print, directory row/New employee, cycle name, report card Open report.                                                                                                                                                                                                                                                         |
| Unknown permission tokens / missing role codes / missing demo account / missing nav routes                                                                                                                                                                                                                                                                                                                                                                                                                       | None.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

:::

## Route and API audit {#hr-head-route-api-audit}

### Screens reachable by HR Head {#hr-head-route-audit-pages}

All 36 pages counted by coverage.mjs are listed in [reachable pages](#hr-head-reachable-pages); add the omitted app page `/me/attendance/corrections` and the 3 public career-portal routes (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) for **40 page routes documented**. Shared auth/public routes reachable outside the role guard (or during sign-in) are `/login`, `/forgot-password`, `/reset-password`, `/two-factor`, `/verify-email`, `/confirm-password`, `/403` and the landing marker `/`; signing in redirects `/` to `/dashboard`. The printable payslip route `/payslips/[id]` is deliberately outside the `(app)` layout so print styles work. The public career-portal UI is detailed in [public career-portal routes](#hr-head-careers-portal).

### Leave types, policies, balances and requests — API-only surfaces {#hr-head-leave-api}

HR Head holds `hris.leave.policy.manage`, `hris.leave.balance.adjust`, `hris.leave.read`, `hris.leave.approve` and `hris.leave.override`, but this build has no dedicated leave-policy UI screen. The capabilities are reachable as authenticated JSON route handlers under `/api/v1`:

::: table {#hr-head-leave-api-table caption="Leave and attendance API-only surfaces relevant to HR Head"}

| Endpoint family                                                                                                                                                                                                                                         | Methods                  | Permission / behaviour                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/leave/types`, `/api/v1/leave/types/[typeId]`                                                                                                                                                                                                   | GET, POST, PATCH, DELETE | `hris.leave.read` for list; `hris.leave.policy.manage` for create/update/delete; duplicate code returns `DUPLICATE_LEAVE_TYPE`                                                                                                                  |
| `/api/v1/leave/balances`, `/api/v1/leave-balances`                                                                                                                                                                                                      | GET                      | `hris.leave.read` with `hris.leave.balance.adjust` for adjustment capability; filters employeeId, leaveTypeId, periodYear                                                                                                                       |
| `/api/v1/leave/requests/quota`                                                                                                                                                                                                                          | GET                      | Leave quota for the actor's employee using `hris.leave.read`                                                                                                                                                                                    |
| `/api/v1/leave/adjustments`                                                                                                                                                                                                                             | GET, POST                | `hris.leave.read` for list; `hris.leave.balance.adjust` for adjustment                                                                                                                                                                          |
| `/api/v1/leave/requests`, `/api/v1/leaves`                                                                                                                                                                                                              | GET, POST                | Read/approve/override with held permissions; POST creation additionally requires `hris.leave.request` which HR Head lacks (override paths require a reason)                                                                                     |
| `/api/v1/leave/requests/[requestId]`                                                                                                                                                                                                                    | GET                      | `hris.leave.read` / approve / override scope                                                                                                                                                                                                    |
| `/api/v1/leave/requests/[requestId]/decision`                                                                                                                                                                                                           | PATCH                    | `hris.leave.approve`; action APPROVE/REJECT/RETURN, comment required for reject/return; self-approval forbidden                                                                                                                                 |
| `/api/v1/leave/requests/[requestId]/cancel`                                                                                                                                                                                                             | POST                     | `hris.leave.override` or requester; reason required for approved/completed                                                                                                                                                                      |
| `/api/v1/leave/attachments`                                                                                                                                                                                                                             | POST                     | `hris.leave.request` (not available to HR Head; document upload UI covers employee documents)                                                                                                                                                   |
| `/api/v1/attendance/geofences*`, `/api/v1/attendance/shifts*`, `/api/v1/attendance/schedules*`                                                                                                                                                          | GET/POST/PATCH/DELETE    | `hris.attendance.read` + site/schedule manage tokens; UI equivalents exist                                                                                                                                                                      |
| `/api/v1/attendance/days`, `/api/v1/attendance/exceptions`, `/api/v1/attendance/corrections*`                                                                                                                                                           | GET/POST/PATCH           | `hris.attendance.read`, correction admin/approve tokens; UI equivalents exist                                                                                                                                                                   |
| `/api/v1/attendance/check-in`, `/api/v1/attendance/check-out`                                                                                                                                                                                           | POST                     | Authenticated actor linked to an active employee (own punch, no HRIS permission token); UI `/me/attendance` punch card                                                                                                                          |
| `/api/v1/attendance/events`                                                                                                                                                                                                                             | GET, POST                | GET uses `hris.attendance.read`; POST ingestion requires `hris.attendance.event.ingest` which HR Head does not hold (403)                                                                                                                       |
| `/api/v1/attendance/events/manual`                                                                                                                                                                                                                      | POST                     | `manualEvent` uses `hris.attendance.correction.admin`; HR Head holds it                                                                                                                                                                         |
| `/api/v1/workflow-definitions`                                                                                                                                                                                                                          | GET, POST                | `hris.workflow.config` (UI absent)                                                                                                                                                                                                              |
| `/api/v1/reporting-assignments*`                                                                                                                                                                                                                        | GET/POST/PATCH           | `hris.assignment.manage` (UI absent)                                                                                                                                                                                                            |
| `/api/v1/employees`, `/api/v1/employees/[employeeId]`, `/api/v1/employees/[employeeId]/timeline`, `/api/v1/employees/[employeeId]/events`, `/api/v1/employees/[employeeId]/events/[eventId]/cancel`, `/api/v1/employees/[employeeId]/onboarding-tasks*` | GET/POST/PATCH           | `hris.employee.read` / `create` / `update` / `self.update`, `hris.timeline.read`, `hris.event.create`, `hris.onboarding.read` / `manage` / `waive`; UI equivalents exist                                                                        |
| `/api/v1/employees/[employeeId]/rehire`, `/api/v1/employees/[employeeId]/status`                                                                                                                                                                        | POST                     | `hris.employee.create` (rehire) and `hris.event.create` (employment status change); idempotency key required; no dedicated HR Head UI screen                                                                                                    |
| `/api/v1/organization/tree`                                                                                                                                                                                                                             | GET                      | Route-level `hris.org.read`; optional `rootUnitId` and `type` filters; returns scoped organisation tree; UI `/organization?tab=tree`                                                                                                            |
| `/api/v1/organization/units`, `/api/v1/organization/units/[unitId]`                                                                                                                                                                                     | POST, PATCH              | `hris.org.manage` + idempotency key; create/update units (archive via PATCH status); UI `/organization`                                                                                                                                         |
| `/api/v1/positions`, `/api/v1/positions/[positionId]`                                                                                                                                                                                                   | GET, POST, PATCH         | `hris.position.read` (GET with `companyId` / `orgUnitId` / `status` filters) and `hris.position.manage` (POST/PATCH) + idempotency key; UI `/organization?tab=positions` and `/people/new`                                                      |
| `/api/v1/job-definitions`, `/api/v1/job-definitions/[id]`                                                                                                                                                                                               | GET, POST, PATCH         | `hris.master.read` (GET with `type` / `active` filters) and `hris.master.manage` (POST upsert; PATCH update or archive via `action: "archive"` / `active: false`) + idempotency key; same master-value domain as UI `/organization?tab=masters` |
| `/api/v1/onboarding-templates`, `/api/v1/onboarding-templates/[templateId]`                                                                                                                                                                             | GET, POST, PATCH, DELETE | Service-level `hris.onboarding.read` or `hris.onboarding.manage` for GET; `hris.onboarding.manage` for upsert/PATCH and DELETE archive; drives `generateOnboardingTasksAction`; no dedicated template UI screen                                 |
| `/api/v1/employees/import*`, `/api/v1/employees/exports*`                                                                                                                                                                                               | GET/POST                 | Requires bulk import/export permissions not held by HR Head                                                                                                                                                                                     |
| `/api/v1/documents*`, `/api/v1/files/[token]`                                                                                                                                                                                                           | GET/POST                 | Document read/upload/manage permissions; UI document tab exists                                                                                                                                                                                 |
| `/api/v1/payroll/payslips*`                                                                                                                                                                                                                             | GET                      | `hris.payroll.payslip.read` (UI list/detail/print exist); other payroll APIs require tokens not held                                                                                                                                            |
| `/api/v1/reports`, `/api/v1/reports/[key]`, `/api/v1/reports/[key]/export`, `/api/v1/reports/[key]/views*`, `/api/v1/export*`, `/api/v1/report-views*`                                                                                                  | GET/POST/PATCH/DELETE    | `hris.report.view`, `hris.report.export`, `hris.export`, `hris.audit.read`; note saved-view sharing API writes require `hris.report.catalog.manage` which HR Head lacks                                                                         |
| `/api/v1/performance/*` (cycles, reviews, goals, frameworks, competencies, mappings, gaps, development plans, career paths, readiness, talent reviews)                                                                                                  | GET/POST/PATCH           | Performance/competency/development/career tokens held; UI equivalents exist; `hris.talent.review` API data accessible with token                                                                                                                |
| `/api/v1/notifications`, `/api/v1/notifications/[id]/read`, `/api/v1/notifications/read-all`                                                                                                                                                            | GET/POST                 | Authenticated own notifications; UI actions exist                                                                                                                                                                                               |
| `/api/v1/approvals`, `/api/v1/workflows*`                                                                                                                                                                                                               | GET/POST/PATCH           | Authenticated approval tasks and workflow actions; UI approvals exist for leave/correction                                                                                                                                                      |

:::

### Public career-portal APIs (public/candidate; no HRIS permission) {#hr-head-careers-api}

These route handlers sit on the public tenant portal rather than the HRIS permission matrix. The public vacancy reads power the `/careers/[tenant]` pages; candidate endpoints require a `CANDIDATE` portal session, so the `hr.head@example.com` (`HRD`) session is not a candidate session.

::: table {#hr-head-careers-api-table caption="Public and candidate career-portal API endpoints"}

| Endpoint family                                                                              | Methods        | Access / behaviour                                                                                                                       |
| -------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/public/[tenantCode]/vacancies`, `/api/v1/public/[tenantCode]/vacancies/[vacancyId]` | GET            | Public; resolves tenant code (`STC` seeded), supports `q`/`cursor`/`limit`; powers `/careers/[tenant]` and `/careers/[tenant]/jobs/[id]` |
| `/api/v1/public/[tenantCode]/candidate/register`                                             | POST           | Public candidate registration with idempotency key; returns 201                                                                          |
| `/api/v1/public/[tenantCode]/me/profile`, `/api/v1/public/[tenantCode]/me/applications`      | GET/PATCH, GET | Candidate portal session required (`requirePortalCandidateSession`); HRD session cannot use candidate profile/applications APIs          |
| `/api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply`                                    | POST           | Candidate portal session required; submits application with idempotency key                                                              |
| `/api/v1/public/[tenantCode]/offers/[offerId]/respond`                                       | POST           | Candidate portal session required; responds to an offer                                                                                  |

:::

### API families not reachable for HR Head {#hr-head-api-not-reachable}

::: table {#hr-head-api-not-reachable-table caption="API families gated by permissions HR Head does not hold"}

| Endpoint family                                                            | Required permission(s) not held                                                                       | Result for HR Head                                             |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `/api/v1/config`                                                           | `hris.config.manage`                                                                                  | `/403`                                                         |
| `/api/v1/delegations`, `/api/v1/delegations/[id]`                          | `hris.workflow.delegate` (service check)                                                              | `/403`                                                         |
| `/api/v1/notification-templates`                                           | `hris.notification.template.manage`                                                                   | `/403`                                                         |
| `/api/v1/attendance/events` (POST ingestion)                               | `hris.attendance.event.ingest`                                                                        | `/403` (GET list remains readable with `hris.attendance.read`) |
| `/api/v1/employees/import*`, `/api/v1/employees/exports*`                  | `hris.bulk.import` / `hris.bulk.export`                                                               | `/403`                                                         |
| `/api/v1/hiring/*` except `convert` and public portal APIs                 | `hris.hiring.vacancy.read` / `candidate.read` / `application.manage` / `offer.manage` / config tokens | `/403` except the conversion endpoint                          |
| `/api/v1/payroll/*` except `/api/v1/payroll/payslips*`                     | `hris.payroll.period/run/adjustment/component/compensation` tokens                                    | `/403`                                                         |
| `/api/v1/reports/[key]/views*`, `/api/v1/report-views*` writes for sharing | `hris.report.catalog.manage` (write/share paths)                                                      | Read/own views remain usable; shared-view writes fail          |

:::

### Hiring overview boundary {#hr-head-hiring-boundary}

There is no `/hiring` index page and every `/hiring/*` page is gated by hiring read/manage permissions that HR Head does not hold. The only hiring token granted is `hris.hiring.convert`. Consequently:

- `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews` and `/hiring/offers` all redirect to `/403`.
- The conversion UI (`ConvertApplicationDialog`) lives on `/hiring/candidates/[id]` and is unreachable for HR Head.
- `convertApplicationAction` and `POST /api/v1/hiring/applications/[applicationId]/convert` remain permission-valid: an integration with an application ID can call conversion with the HR Head session, subject to the convert service's scope checks. No other hiring read or lifecycle action is permitted.

### Other API-only or permission-only tokens {#hr-head-other-boundaries}

- `hris.attendance.policy.manage` has no consuming route or action in this build (registry only).
- `hris.employee.purge` has no consuming route or action in this build.
- `hris.workflow.config` is consumed only by `/api/v1/workflow-definitions` (GET/POST); no UI screen.
- `hris.assignment.manage` is consumed by `/api/v1/reporting-assignments*`; the profile Reporting lines table is read-only.
- `hris.document.manage` is available to document archive API paths; the Documents tab exposes upload/download only.
- `hris.payroll.run.approve` is not granted; the approvals page accepts the approval permission list only as navigation gating.

## Cannot-do list {#hr-head-cannot-do-list}

1. Cannot open identity users, roles or access scopes (`hris.identity.*` absent).
2. Cannot open hiring vacancies, pipeline, candidates, interviews or offers (`hris.hiring.*` read/manage absent).
3. Cannot open payroll periods, runs, run detail or post-final adjustments (`hris.payroll.period/run/adjustment` absent).
4. Cannot submit a new leave request (`hris.leave.request` absent); `/me/leave/new` redirects to `/403`.
5. Cannot configure attendance policy or purge employees through any UI (`hris.attendance.policy.manage`, `hris.employee.purge` have no consumers).
6. Cannot configure workflows or reporting assignments through UI (API only).
7. Cannot edit employment-controlled employee fields from the profile dialog; must use effective-dated timeline events.
8. Cannot cross the `COMPANY` scope or another tenant; out-of-scope records redirect to `/403` or render not found.
9. Cannot share saved report views (`hris.report.catalog.manage` absent); can create private views and view shared views.
10. Cannot approve development-plan or payroll tasks from the leave/correction approvals list; `/approvals` only renders leave and attendance-correction workflows.
11. Cannot access the tenant/platform admin routes, impersonate users or delete the account from the app; the account menu offers sign out only.
12. Cannot capture `/403` with the screenshot harness; the harness rejects redirects to `/403` by design.

Every item above is expected behaviour for `HRIS-ROLE-003` + `LEAVE_HR_HEAD`. If a user needs one of these capabilities, a different role or an explicit role expansion is required; do not work around page guards.
