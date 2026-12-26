# Reachable pages, navigation and actions {#platform-admin-pages}

The Platform Admin sees **34 sidebar items across 9 groups**, reaches **51 pages** listed by the coverage CLI, can invoke **86 of 102 server actions**, and also reaches the session-only page `/me/attendance/corrections` — **52 documented internal page rows** in the tables below (51 CLI + 1 session-only). `/settings` is a redirect to `/settings/profile` and is listed separately, not counted as a content page. Public career portal pages and `/api/v1/public` endpoints are not permission-gated internal screens and are documented separately in [Public career portal surfaces](#platform-admin-public-portal) and [Public career portal](#platform-admin-public-careers).

## Navigation map {#platform-admin-navigation}

The sidebar is built from `src/config/navigation.ts`. A group appears only when at least one of its items is visible, and an item appears only when its permission predicate passes. The Platform Admin holds every token, so all groups render. Settings items live in the account/settings area rather than a sidebar group.

::: table {#tbl-pa-nav-1 caption="Navigation map — Home, People, Me, Work, Payroll, Hiring"}

| Group   | Item           | Route                  | Visible when                                                                                                           |
| ------- | -------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Home    | Dashboard      | `/dashboard`           | —                                                                                                                      |
| People  | Directory      | `/people`              | `hris.employee.read`                                                                                                   |
| People  | Organization   | `/organization`        | `hris.org.read`                                                                                                        |
| People  | Attendance     | `/attendance`          | `hris.attendance.read`                                                                                                 |
| Me      | My profile     | `/me/profile`          | `hris.self.read`                                                                                                       |
| Me      | My attendance  | `/me/attendance`       | `hris.attendance.read`, `hris.self.read`                                                                               |
| Me      | My leave       | `/me/leave`            | `hris.leave.read`                                                                                                      |
| Me      | My payslips    | `/me/payslips`         | (`hris.self.read`) AND (`hris.payroll.payslip.read`)                                                                   |
| Work    | Approvals      | `/approvals`           | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Work    | Notifications  | `/notifications`       | —                                                                                                                      |
| Payroll | Periods & runs | `/payroll`             | `hris.payroll.period.read`, `hris.payroll.run.read`                                                                    |
| Payroll | Adjustments    | `/payroll/adjustments` | `hris.payroll.adjustment.read`, `hris.payroll.adjust`                                                                  |
| Payroll | Payslips       | `/payroll/payslips`    | `hris.payroll.payslip.read`                                                                                            |
| Hiring  | Vacancies      | `/hiring/vacancies`    | `hris.hiring.vacancy.read`                                                                                             |
| Hiring  | Pipeline       | `/hiring/pipeline`     | `hris.hiring.vacancy.read`                                                                                             |
| Hiring  | Candidates     | `/hiring/candidates`   | `hris.hiring.candidate.read`                                                                                           |
| Hiring  | Interviews     | `/hiring/interviews`   | `hris.hiring.candidate.read`, `hris.hiring.application.manage`                                                         |
| Hiring  | Offers         | `/hiring/offers`       | `hris.hiring.offer.manage`, `hris.hiring.candidate.read`                                                               |

:::

::: table {#tbl-pa-nav-2 caption="Navigation map — Performance, Reports, Administration, Settings"}

| Group       | Item           | Route                      | Visible when                                                                                     |
| ----------- | -------------- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| Performance | Cycles         | `/performance`             | `hris.performance.cycle.manage`, `hris.performance.calibrate`                                    |
| Performance | My performance | `/performance/my`          | `hris.performance.cycle.read`                                                                    |
| Performance | Team reviews   | `/performance/team`        | `hris.performance.assessment.manager`, `hris.performance.goal.manage`                            |
| Performance | Competency     | `/performance/competency`  | `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage` |
| Performance | Development    | `/performance/development` | `hris.developmentplan.manage`                                                                    |
| Performance | Career         | `/performance/career`      | `hris.performance.cycle.read`, `hris.careerpath.manage`                                          |
| Reports     | Reports        | `/reports`                 | `hris.report.view`                                                                               |
| Reports     | Exports        | `/exports`                 | `hris.report.export`, `hris.audit.read`                                                          |
| Settings    | Profile        | `/settings/profile`        | —                                                                                                |
| Settings    | Password       | `/settings/password`       | —                                                                                                |
| Settings    | Appearance     | `/settings/appearance`     | —                                                                                                |
| Settings    | Security       | `/settings/security`       | —                                                                                                |

:::

::: callout {type="note" title="Settings routes"}
The four settings items (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) are available to every signed-in account and have no permission token; `/settings` itself redirects to `/settings/profile`. The real guard for those writes is the live session and, for password and 2FA, Better Auth's own checks.
:::

## Permission matrix {#platform-admin-permissions}

The role holds all 100 registered permission tokens. They are grouped below by capability family; the following two tables highlight the tokens that own the platform surfaces.

::: table {#tbl-pa-perm-groups caption="Permission families held by the Platform Admin"}

| Family                  | Tokens | Representative tokens                                                                                                                                                                                                                                                                                                                                                                                               | Main surfaces                                                                                                   |
| ----------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Identity and platform   | 24     | `hris.identity.user.read/manage`, `hris.identity.role.read/manage`, `hris.identity.permission.read`, `hris.identity.link.manage`, `hris.identity.access.manage`, `hris.identity.impersonate`, `hris.identity.mfa.admin`, `hris.audit.read`, `hris.config.manage`, `hris.workflow.*` (4), `hris.document.*` (3), `hris.notification.template.manage`, `hris.numbering.configure`, `hris.export`, `hris.report.*` (3) | /admin/users, /admin/roles, /admin/access, /admin/audit, /api/v1/config, /api/v1/workflow-*, /reports, /exports |
| People and organization | 20     | `hris.employee.read/create/update/purge`, `hris.self.read/update`, `hris.timeline.read`, `hris.org.read/manage`, `hris.position.read/manage`, `hris.master.read/manage`, `hris.assignment.manage`, `hris.event.create`, `hris.bulk.import/export`, `hris.onboarding.read/manage/waive`                                                                                                                              | /people, /people/new, /people/[id], /organization, /me/profile                                                  |
| Attendance and leave    | 13     | `hris.attendance.*` (7), `hris.leave.*` (6)                                                                                                                                                                                                                                                                                                                                                                         | /attendance/** , /corrections/**, /approvals, /me/attendance, /me/leave                                         |
| Payroll                 | 20     | `hris.payroll.*` (18), `hris.salary.view`, `hris.statutory.view`                                                                                                                                                                                                                                                                                                                                                    | /payroll/** , /payslips/[id], /me/payslips                                                                      |
| Hiring                  | 9      | `hris.hiring.vacancy.read/edit`, `hris.hiring.config.manage`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.scorecard.submit`, `hris.hiring.offer.manage`, `hris.hiring.convert`, `hris.hiring.portal.manage`                                                                                                                                                                        | /hiring/**                                                                                                      |
| Performance             | 14     | `hris.performance.*` (7), `hris.competency.*` (3), `hris.developmentplan.*` (2), `hris.careerpath.manage`, `hris.talent.review`                                                                                                                                                                                                                                                                                     | /performance/**                                                                                                 |

:::

::: table {#tbl-pa-tokens-1 caption="Platform administration tokens (1 of 2)"}

| Token                           | What it gates                                                   |
| ------------------------------- | --------------------------------------------------------------- |
| `hris.identity.user.read`       | /admin/users list, refresh button, audit actor picker           |
| `hris.identity.user.manage`     | Create user, edit user, activate/suspend/revoke status actions  |
| `hris.identity.role.read`       | /admin/roles and /admin/roles/[id]                              |
| `hris.identity.role.manage`     | Create/update/delete tenant roles, assign and revoke user roles |
| `hris.identity.permission.read` | Shows the permission picker for tenant roles                    |
| `hris.identity.access.manage`   | /admin/access, create and update access scopes                  |
| `hris.identity.impersonate`     | Start and stop impersonation sessions (admin account types)     |
| `hris.identity.mfa.admin`       | Administrative MFA factor reset (service capability)            |
| `hris.identity.link.manage`     | Relink an identity provider link (service capability)           |
| `hris.audit.read`               | /admin/audit and the Exports list for audit users               |
| `hris.config.manage`            | GET/POST /api/v1/config; configuration entries                  |

:::

::: table {#tbl-pa-tokens-2 caption="Platform administration tokens (2 of 2)"}

| Token                               | What it gates                                                           |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `hris.workflow.config`              | Workflow definitions API and workflow read access                       |
| `hris.workflow.cancel`              | Cancel a workflow instance (compensating after approval)                |
| `hris.workflow.delegate`            | Create and end workflow delegations                                     |
| `hris.workflow.force_close`         | Force-close stale workflow instances                                    |
| `hris.numbering.configure`          | Employee code template configuration (service capability)               |
| `hris.report.view`                  | /reports, /reports/[key], /exports, saved views create/update/delete    |
| `hris.report.export`                | Request export jobs from a report or /exports                           |
| `hris.report.catalog.manage`        | Share a saved view with other users                                     |
| `hris.export`                       | Sensitive exports (employee directory PII columns, audit events)        |
| `hris.notification.template.manage` | Edit notification templates (service capability)                        |
| `hris.document.read/upload/manage`  | Document service reads, uploads, archive and types (service capability) |

:::

::: callout {type="warning" title="Fail-closed authorization"}
Authorization is fail-closed: an unknown token, a missing permission, an inactive session, a record in another tenant, or a company outside the resolved scope is denied. Page guards redirect to `/403`; API and server actions return a coded error (`FORBIDDEN_SCOPE`, `TENANT_SCOPE_VIOLATION`).
:::

## Reachable pages {#platform-admin-pages-table}

51 pages carry a guard token the role holds or are linked from the navigation, plus the session-only `/me/attendance/corrections` row, for **52 documented internal page rows**. The four tables split them by area: Administration and Settings (9), Home/Work/Reports (7), People/Me/Organization/Attendance (16, including `/me/attendance/corrections`), and Payroll/Hiring/Performance (20). `/settings` is a redirect row noted in the callout below and is not counted. `dynamic id` rows need a record id opened from a list; `in-page link` rows are detail or creation pages reached from a parent screen.

::: table {#tbl-pa-pages-admin caption="Administration and Settings pages"}

| Route                  | Guard permission              | Reached via  | Notes      |
| ---------------------- | ----------------------------- | ------------ | ---------- |
| `/admin/access`        | `hris.identity.access.manage` | nav          | —          |
| `/admin/audit`         | `hris.audit.read`             | nav          | —          |
| `/admin/roles/[id]`    | `hris.identity.role.read`     | in-page link | dynamic id |
| `/admin/roles`         | `hris.identity.role.read`     | nav          | —          |
| `/admin/users`         | `hris.identity.user.read`     | nav          | —          |
| `/settings/appearance` | — (session only)              | nav          | —          |
| `/settings/password`   | — (session only)              | nav          | —          |
| `/settings/profile`    | — (session only)              | nav          | —          |
| `/settings/security`   | — (session only)              | nav          | —          |

:::

::: table {#tbl-pa-pages-work caption="Home, Work, Reports and Exports pages"}

| Route             | Guard permission          | Reached via  | Notes      |
| ----------------- | ------------------------- | ------------ | ---------- |
| `/approvals/[id]` | `hris.leave.approve`      | in-page link | dynamic id |
| `/approvals`      | — (session only)          | nav          | —          |
| `/dashboard`      | `hris.identity.user.read` | nav          | —          |
| `/exports`        | `hris.report.view`        | nav          | —          |
| `/notifications`  | — (session only)          | nav          | —          |
| `/reports/[key]`  | `hris.report.view`        | in-page link | dynamic id |
| `/reports`        | `hris.report.view`        | nav          | —          |

:::

::: table {#tbl-pa-pages-people caption="People, Me, Organization and Attendance pages"}

| Route                                  | Guard permission                     | Reached via                        | Notes      |
| -------------------------------------- | ------------------------------------ | ---------------------------------- | ---------- |
| `/attendance/corrections`              | `hris.attendance.read`               | in-page link                       | —          |
| `/attendance/days`                     | `hris.attendance.read`               | in-page link                       | —          |
| `/attendance/exceptions`               | `hris.attendance.read`               | in-page link                       | —          |
| `/attendance`                          | `hris.attendance.read`               | nav                                | —          |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve` | in-page link                       | dynamic id |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`   | in-page link                       | —          |
| `/me/attendance/corrections`           | — (session only)                     | in-page link from `/me/attendance` | —          |
| `/me/attendance`                       | `hris.attendance.read`               | nav                                | —          |
| `/me/leave/new`                        | `hris.leave.request`                 | in-page link                       | —          |
| `/me/leave`                            | `hris.leave.read`                    | nav                                | —          |
| `/me/payslips`                         | `hris.payroll.payslip.read`          | nav                                | —          |
| `/me/profile`                          | `hris.self.read`                     | nav                                | —          |
| `/organization`                        | `hris.org.read`                      | nav                                | —          |
| `/people/[id]`                         | `hris.employee.read`                 | in-page link                       | dynamic id |
| `/people/new`                          | `hris.employee.create`               | in-page link                       | —          |
| `/people`                              | `hris.employee.read`                 | nav                                | —          |

:::

::: table {#tbl-pa-pages-modules caption="Payroll, Hiring and Performance pages"}

| Route                      | Guard permission                 | Reached via  | Notes      |
| -------------------------- | -------------------------------- | ------------ | ---------- |
| `/hiring/candidates/[id]`  | `hris.hiring.candidate.read`     | in-page link | dynamic id |
| `/hiring/candidates`       | `hris.hiring.candidate.read`     | nav          | —          |
| `/hiring/interviews`       | `hris.hiring.application.manage` | nav          | —          |
| `/hiring/offers`           | `hris.hiring.offer.manage`       | nav          | —          |
| `/hiring/pipeline`         | `hris.hiring.vacancy.read`       | nav          | —          |
| `/hiring/vacancies/[id]`   | `hris.hiring.vacancy.read`       | in-page link | dynamic id |
| `/hiring/vacancies`        | `hris.hiring.vacancy.read`       | nav          | —          |
| `/payroll/adjustments`     | `hris.payroll.adjustment.read`   | nav          | —          |
| `/payroll/payslips/[id]`   | `hris.payroll.payslip.read`      | in-page link | dynamic id |
| `/payroll/payslips`        | `hris.payroll.payslip.read`      | nav          | —          |
| `/payroll/runs/[id]`       | `hris.payroll.run.read`          | in-page link | dynamic id |
| `/payroll`                 | `hris.payroll.period.read`       | nav          | —          |
| `/payslips/[id]`           | `hris.payroll.payslip.read`      | in-page link | dynamic id |
| `/performance/career`      | `hris.careerpath.manage`         | nav          | —          |
| `/performance/competency`  | `hris.competency.gap.read`       | nav          | —          |
| `/performance/cycles/[id]` | `hris.performance.cycle.manage`  | in-page link | dynamic id |
| `/performance/development` | `hris.developmentplan.manage`    | nav          | —          |
| `/performance/my`          | `hris.performance.cycle.read`    | nav          | —          |
| `/performance/team`        | `hris.performance.cycle.read`    | nav          | —          |
| `/performance`             | `hris.performance.cycle.manage`  | nav          | —          |

:::

::: callout {type="note" title="Session-only routes"}
`/me/attendance/corrections` is a self-service page linked from `/me/attendance`; it has no permission token and relies on the active session and the actor's own employee link. `/settings` redirects to `/settings/profile`. The coverage CLI labels both as unreachable because it only counts navigation and first-guard tokens.
:::

## Reachable server actions {#platform-admin-actions}

86 of the 102 exported server actions match a permission token the Platform Admin holds. The tables below group them by owning module. `Permission held` lists every matched token for that action; an action may also check ownership or tenant/company scope inside its domain command.

::: table {#tbl-pa-actions-identity-1 caption="Identity, roles and access server actions (1)"}

| Action                        | File                          | Permission held               |
| ----------------------------- | ----------------------------- | ----------------------------- |
| `assignUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `createIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `createTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `deleteTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `refreshIdentityUsersAction`  | `src/lib/identity/actions.ts` | `hris.identity.user.read`     |
| `revokeUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `setIdentityUserStatusAction` | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `startImpersonationAction`    | `src/lib/identity/actions.ts` | `hris.identity.impersonate`   |
| `stopImpersonationAction`     | `src/lib/identity/actions.ts` | `hris.identity.impersonate`   |
| `updateAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `updateIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `updateTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |

:::

::: table {#tbl-pa-actions-people-1 caption="People, organization and records server actions (1)"}

| Action                        | File                                  | Permission held        |
| ----------------------------- | ------------------------------------- | ---------------------- |
| `createEmployeeAction`        | `src/lib/people/ui-actions.ts`        | `hris.employee.create` |
| `updateEmployeeProfileAction` | `src/lib/people/ui-actions.ts`        | `hris.employee.update` |
| `archiveMasterValueAction`    | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `archiveOrgUnitAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `archivePositionAction`       | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `createMasterValueAction`     | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `createOrgUnitAction`         | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `createPositionAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `updateMasterValueAction`     | `src/lib/people/ui-org-actions.ts`    | `hris.master.manage`   |
| `updateOrgUnitAction`         | `src/lib/people/ui-org-actions.ts`    | `hris.org.manage`      |
| `updatePositionAction`        | `src/lib/people/ui-org-actions.ts`    | `hris.position.manage` |
| `cancelEmploymentEventAction` | `src/lib/people/ui-record-actions.ts` | `hris.event.create`    |
| `createEmploymentEventAction` | `src/lib/people/ui-record-actions.ts` | `hris.event.create`    |

:::

::: table {#tbl-pa-actions-attendance-1 caption="Attendance and leave server actions (1)"}

| Action                   | File                               | Permission held                      |
| ------------------------ | ---------------------------------- | ------------------------------------ |
| `decideCorrectionAction` | `src/lib/attendance/me-actions.ts` | `hris.attendance.correction.approve` |
| `decideLeaveAction`      | `src/lib/attendance/me-actions.ts` | `hris.leave.approve`                 |
| `submitLeaveAction`      | `src/lib/attendance/me-actions.ts` | `hris.leave.request`                 |
| `archiveScheduleAction`  | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `archiveShiftAction`     | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `archiveSiteAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |
| `createScheduleAction`   | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `createShiftAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `createSiteAction`       | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |
| `updateScheduleAction`   | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `updateShiftAction`      | `src/lib/attendance/ui-actions.ts` | `hris.attendance.schedule.manage`    |
| `updateSiteAction`       | `src/lib/attendance/ui-actions.ts` | `hris.attendance.site.manage`        |

:::

::: table {#tbl-pa-actions-payroll-1 caption="Payroll server actions (1)"}

| Action                   | File                            | Permission held                |
| ------------------------ | ------------------------------- | ------------------------------ |
| `approveRunAction`       | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.approve`     |
| `calculateRunAction`     | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.execute`     |
| `closePeriodAction`      | `src/lib/payroll/ui-actions.ts` | `hris.payroll.period.manage`   |
| `createAdjustmentAction` | `src/lib/payroll/ui-actions.ts` | `hris.payroll.adjust`          |
| `createRunAction`        | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.execute`     |
| `finalizeRunAction`      | `src/lib/payroll/ui-actions.ts` | `hris.payroll.finalize`        |
| `financeSignOffAction`   | `src/lib/payroll/ui-actions.ts` | `hris.payroll.finance.signoff` |
| `openPeriodAction`       | `src/lib/payroll/ui-actions.ts` | `hris.payroll.period.manage`   |
| `recordPayoutAction`     | `src/lib/payroll/ui-actions.ts` | `hris.payroll.paid`            |
| `verifyRunAction`        | `src/lib/payroll/ui-actions.ts` | `hris.payroll.run.verify`      |

:::

::: table {#tbl-pa-actions-hiring-1 caption="Hiring server actions (1)"}

| Action                      | File                           | Permission held                  |
| --------------------------- | ------------------------------ | -------------------------------- |
| `archiveVacancyAction`      | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `cancelInterviewAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `closeVacancyAction`        | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `convertApplicationAction`  | `src/lib/hiring/ui-actions.ts` | `hris.hiring.convert`            |
| `createOfferAction`         | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `createOfferTemplateAction` | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `createVacancyAction`       | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `holdVacancyAction`         | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `publishVacancyAction`      | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |
| `scheduleInterviewAction`   | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `sendOfferAction`           | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `submitScorecardAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.scorecard.submit`   |
| `updateInterviewAction`     | `src/lib/hiring/ui-actions.ts` | `hris.hiring.application.manage` |
| `updateOfferTemplateAction` | `src/lib/hiring/ui-actions.ts` | `hris.hiring.offer.manage`       |
| `updateVacancyAction`       | `src/lib/hiring/ui-actions.ts` | `hris.hiring.vacancy.edit`       |

:::

::: table {#tbl-pa-actions-performance-1 caption="Performance server actions (1)"}

| Action                          | File                                | Permission held                       |
| ------------------------------- | ----------------------------------- | ------------------------------------- |
| `aggregateReviewAction`         | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `calibrateReviewAction`         | `src/lib/performance/ui-actions.ts` | `hris.performance.calibrate`          |
| `changeGoalTargetAction`        | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        |
| `closeCycleAction`              | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `closeDevelopmentPlanAction`    | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `createCycleAction`             | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `createDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `publishCycleAction`            | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `setGoalsAction`                | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        |
| `submitDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `submitManagerAssessmentAction` | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.manager` |
| `submitPeerAssessmentAction`    | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.peer`    |
| `submitSelfAssessmentAction`    | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.self`    |
| `updateCycleAction`             | `src/lib/performance/ui-actions.ts` | `hris.performance.cycle.manage`       |
| `updateDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         |
| `upsertCareerPathAction`        | `src/lib/performance/ui-actions.ts` | `hris.careerpath.manage`              |

:::

::: table {#tbl-pa-actions-performance-2 caption="Performance server actions (2)"}

| Action                   | File                                | Permission held                    |
| ------------------------ | ----------------------------------- | ---------------------------------- |
| `upsertCompetencyAction` | `src/lib/performance/ui-actions.ts` | `hris.competency.framework.manage` |
| `upsertFrameworkAction`  | `src/lib/performance/ui-actions.ts` | `hris.competency.framework.manage` |
| `upsertMappingAction`    | `src/lib/performance/ui-actions.ts` | `hris.competency.mapping.manage`   |

:::

::: table {#tbl-pa-actions-reporting-1 caption="Reporting and exports server actions (1)"}

| Action                  | File                              | Permission held      |
| ----------------------- | --------------------------------- | -------------------- |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts` | `hris.report.export` |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |

:::

## API surface {#platform-admin-api-surface}

Web UI mutations use server actions. The platform capabilities without a dedicated screen (configuration, workflow definitions and delegations) and the reporting pipeline also expose `/api/v1` routes. Mutating routes require an `Idempotency-Key` header or a `client_request_id` body field and return `{ data, requestId }` or `{ error: { code, message } }`.

::: table {#tbl-pa-api-1 caption="Configuration, workflow and delegation API routes"}

| Endpoint                                                    | Permission                          | Purpose                                                                                                          |
| ----------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GET /api/v1/config                                          | `hris.config.manage`                | List entries or read one by `area`, `key`, `companyId`                                                           |
| POST /api/v1/config                                         | `hris.config.manage`                | Insert an effective-dated config entry (`area`, `key`, `value`, optional `companyId`, `effectiveFrom`, `reason`) |
| GET /api/v1/workflow-definitions                            | `hris.workflow.config`              | List workflow definitions for the tenant                                                                         |
| POST /api/v1/workflow-definitions                           | `hris.workflow.config`              | Upsert a definition by `type` and validated `config` JSON                                                        |
| POST /api/v1/workflows                                      | workflow start gate                 | Start a workflow instance (`type`, `entityType`, `entityId`, `payload`, `companyId`)                             |
| GET /api/v1/workflows/[instanceId]                          | actor or `hris.workflow.config`     | Read one workflow instance with its tasks                                                                        |
| POST /api/v1/workflows/[instanceId]/cancel                  | `hris.workflow.cancel` or requester | Cancel the instance                                                                                              |
| POST /api/v1/workflows/[instanceId]/resubmit                | requester                           | Resubmit a returned instance                                                                                     |
| POST /api/v1/workflows/[instanceId]/tasks/[taskId]/decision | assignee or active delegate         | Approve, reject or return a task                                                                                 |
| POST /api/v1/delegations                                    | `hris.workflow.delegate`            | Create a delegation (`delegateUserId`, `startsAt`, `endsAt`, `reason`)                                           |
| DELETE /api/v1/delegations/[id]                             | `hris.workflow.delegate`            | End a delegation                                                                                                 |

:::

::: table {#tbl-pa-api-2 caption="Reporting, exports and file API routes"}

| Endpoint                                   | Permission                                                     | Purpose                                                  |
| ------------------------------------------ | -------------------------------------------------------------- | -------------------------------------------------------- |
| GET /api/v1/reports                        | `hris.report.view`                                             | Report catalog scoped to the actor                       |
| GET /api/v1/reports/[key]                  | `hris.report.view` + report permission                         | Run a report with supported filters                      |
| POST /api/v1/reports/[key]/export          | `hris.report.export` (+ `hris.export` if sensitive)            | Queue a CSV or HTML export of the report                 |
| GET/POST /api/v1/reports/[key]/views       | `hris.report.view`; sharing needs `hris.report.catalog.manage` | List or create saved views for the report                |
| PATCH/DELETE /api/v1/report-views/[viewId] | owner or `hris.report.catalog.manage`                          | Update or delete a saved view                            |
| GET /api/v1/exports                        | `hris.report.export` or `hris.audit.read`                      | List export jobs with cursor paging                      |
| POST /api/v1/exports                       | `hris.report.export`                                           | Request an export job (`reportKey`, `format`, `filters`) |
| GET /api/v1/exports/[id]                   | export owner permission                                        | Read one export job and its download state               |
| GET /api/v1/files/[token]                  | signed download token                                          | Download an export or document artifact                  |
| POST /api/internal/jobs/run                | `x-internal-job-token` header                                  | Run due background jobs (cron, not a user session)       |

:::

## Public career portal surfaces {#platform-admin-public-portal}

The public career portal is mounted outside the authenticated app shell. `proxy.ts` allows the exact public patterns without a session cookie; these surfaces are **not** part of the Platform Admin permission matrix. HRIS accounts cannot use candidate-only endpoints, and `CANDIDATE` accounts cannot call internal endpoints. Full field/state/endpoint documentation is in [Public career portal](#platform-admin-public-careers).

::: table {#tbl-pa-public-pages caption="Public career portal pages (no internal permission gate)"}

| Route                          | Session / access                                                                                         | Purpose                                                                                                                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Public; no session; valid tenant slug + active tenant required                                           | Lists OPEN published vacancies as cards with View details links; format-valid unknown/inactive tenant renders 404; malformed slug (e.g., `foo.bar`) is redirected 307 to `/login?next=…` by proxy; empty state says No open positions |
| `/careers/[tenant]/jobs/[id]`  | Public; a CANDIDATE session bound to the same tenant enables the apply form                              | Shows vacancy description and requirements; non-candidates see Sign in to apply and Candidate area; unknown or non-OPEN vacancy renders 404                                                                                           |
| `/careers/[tenant]/me/profile` | Session required (anonymous redirects to `/login?next=…`); CANDIDATE account in the same tenant required | Candidate profile summary (full name, email, phone), edit form, and My applications list; HRIS accounts see Candidate account required; other-tenant candidates see Wrong career portal                                               |

:::

::: table {#tbl-pa-public-api-1 caption="Public discovery and registration API endpoints"}

| Endpoint                                                | Session / rules                                                                                                                                                                                          | Success                                         | Errors                                                                                                                                                                     |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/public/[tenantCode]/vacancies`             | Public; rate limit 120/min per tenant+scope; query `q` (≤100), `cursor`, `limit` (default 20, max 50)                                                                                                    | `200 { data: PublicVacancyView[], nextCursor }` | `404 NOT_FOUND` (unknown/inactive tenant), `422 VALIDATION_FAILED` (`q` too_long, invalid_cursor, limit), `429 RATE_LIMITED`                                               |
| `GET /api/v1/public/[tenantCode]/vacancies/[vacancyId]` | Public; rate limit 120/min; only OPEN vacancies                                                                                                                                                          | `200 { data: PublicVacancyView }`               | format-valid unknown tenant/vacancy or not OPEN → `404 NOT_FOUND`; malformed slug → proxy 307 to `/login?next=…` (not JSON); `429 RATE_LIMITED`                            |
| `POST /api/v1/public/[tenantCode]/candidate/register`   | Public; same-origin; `Idempotency-Key` or body `client_request_id`; rate limit 30/min; body `email`, `password` (8–128), `fullName` (1–200), optional `phone`, optional `profile` JSON (≤16 KB, depth 8) | `201 { data: RegisteredCandidate }`             | `404 NOT_FOUND` tenant, `422 VALIDATION_FAILED` (invalid_email, already_registered, password too_short, profile too_large), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED` |

:::

::: table {#tbl-pa-public-api-2 caption="Public candidate and application API endpoints"}

| Endpoint                                                       | Session / rules                                                                                                                                                                     | Success                                         | Errors                                                                                                                                                                                                                 |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` | CANDIDATE session in the same tenant; same-origin; idempotency key; rate limit 30/min; optional body `source` (default `CAREER_PORTAL`), `sourceDetail`                             | `201 { data: ApplicationView }`                 | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE` (non-candidate or other tenant), `404 NOT_FOUND`, `409 VACANCY_CLOSED`, `409 DUPLICATE_APPLICATION`, `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED` |
| `GET` / `PATCH /api/v1/public/[tenantCode]/me/profile`         | CANDIDATE session in the same tenant; PATCH needs same-origin + idempotency key; body `fullName` (1–200), `phone` (≤32), `profile` JSON                                             | `200 { data: CandidateView }`                   | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND` (no candidate profile), `422 VALIDATION_FAILED`, `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`                                                             |
| `GET /api/v1/public/[tenantCode]/me/applications`              | CANDIDATE session in the same tenant; query `cursor`, `limit`; rate limit 120/min                                                                                                   | `200 { data: MyApplicationView[], nextCursor }` | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `422 VALIDATION_FAILED` (cursor/limit), `429 RATE_LIMITED`                                                                                                                  |
| `POST /api/v1/public/[tenantCode]/offers/[offerId]/respond`    | CANDIDATE session in the same tenant; same-origin; idempotency key; body provides exactly one of `response`/`decision`/`status` = `ACCEPTED` or `DECLINED`, optional `note` (≤1000) | `200 { data: OfferView }`                       | `401 UNAUTHORIZED`, `403 FORBIDDEN_SCOPE`, `404 NOT_FOUND`, `409 CONFLICT_STATE` (offer not SENT), `422 VALIDATION_FAILED` (response required / provide_one_response), `409 IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`  |

:::

::: callout {type="note" title="Public API response and security rules"}
The `proxy.ts` public patterns require the tenant segment to match `[A-Za-z0-9][A-Za-z0-9_-]{0,31}` and vacancy/offer id segments to match `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. Paths outside those patterns (for example `/careers/foo.bar` or `/api/v1/public/foo.bar/vacancies`) are not treated as public; without a session cookie they redirect **307** to `/login?next=…` (API paths included, not a `404 NOT_FOUND` JSON error). A format-valid slug pointing to an unknown/inactive tenant reaches the handler and returns `404 NOT_FOUND`/the 404 page.
All `/api/v1/public` responses carry `X-Request-Id`; errors use the envelope `{ "error": { "code", "message", "requestId", "fields"? } }`. Mutations require same-origin requests and an idempotency key (`Idempotency-Key` header or `client_request_id` body). `requirePortalCandidateSession` returns `401 UNAUTHORIZED` without a session and `403 FORBIDDEN_SCOPE` for non-candidate accounts; `assertPortalTenant` returns `403 FORBIDDEN_SCOPE` when the candidate's tenant differs from the path tenant code. Candidate accounts are rejected on internal endpoints with `FORBIDDEN_SCOPE`.
:::

## Coverage summary {#platform-admin-coverage}

The coverage CLI is a static scan of navigation, page guards and `"use server"` exports. It reports zero unknown tokens, zero missing nav routes, zero missing role codes and the demo account present in the seed. The only findings among internal app pages/actions are the intentionally unguarded pages and actions listed in the tables below; each is explained. Public career portal pages and `/api/v1/public` endpoints are not permission-token gated by design (public or candidate-session surfaces) and are documented in [Public career portal surfaces](#platform-admin-public-portal); they add no unexplained gap.

::: table {#tbl-pa-coverage-summary caption="Coverage CLI summary for platform-admin"}

| Metric                                     | Value                                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Permission tokens granted                  | 100                                                                                                  |
| Navigation items visible                   | 34 (9 groups)                                                                                        |
| Reachable pages (CLI)                      | 51                                                                                                   |
| Documented internal page rows              | 52 (51 CLI + `/me/attendance/corrections`)                                                           |
| `/settings` redirect (not a content page)  | separate (`/settings` → `/settings/profile`)                                                         |
| Internal page row split                    | 9 Admin/Settings + 7 Home/Work/Reports + 16 People/Me/Org/Attendance + 20 Payroll/Hiring/Performance |
| Public career portal pages (not gated)     | 3 (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`)               |
| Public `/api/v1/public` endpoints          | 7 (documented in `tbl-pa-public-api-1` / `tbl-pa-public-api-2`)                                      |
| Reachable server actions                   | 86 / 102                                                                                             |
| Missing role codes                         | 0                                                                                                    |
| Demo account missing from seed             | false                                                                                                |
| Nav items without a page route             | 0                                                                                                    |
| Unknown tokens (nav / page / action)       | 0 / 0 / 0                                                                                            |
| App pages without a permission token       | 8 (all session-guarded)                                                                              |
| Actions without a literal permission check | 16 (guarded in domain commands or by ownership)                                                      |
| Reachable pages not in navigation          | 17 (detail and creation pages)                                                                       |

:::

::: table {#tbl-pa-gaps-pages caption="Unguarded app pages explained"}

| Route                        | Guard and explanation                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `/approvals`                 | In navigation; lists the actor's assigned tasks. Per-type decision actions re-check approval tokens and task ownership. |
| `/me/attendance/corrections` | Self-service page linked from My attendance; own corrections only; actions resolve the actor's employee link.           |
| `/notifications`             | Session-only list of the actor's own notifications; mark-read actions check ownership.                                  |
| `/settings`                  | Redirects to /settings/profile; no content or token.                                                                    |
| `/settings/appearance`       | Self-service appearance and locale; cookie-preference write.                                                            |
| `/settings/password`         | Self-service password change guarded by the current password and Better Auth.                                           |
| `/settings/profile`          | Self-service profile form validated by Zod; actor-scoped update.                                                        |
| `/settings/security`         | Two-factor enrollment/disable through Better Auth with password confirmation.                                           |

:::

::: table {#tbl-pa-gaps-actions caption="Server actions without a literal token check"}

| Action                            | File                                       | Guard and explanation                                                            |
| --------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Self-service; the domain command resolves the actor's employee record.           |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Self-service; requester ownership is checked in the leave command.               |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Better Auth password confirmation for the signed-in actor; session-bound.        |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | The hiring domain command enforces application.manage or assigned manager scope. |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Writes only the locale cookie after validating en/id.                            |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Ends only an impersonation session whose actor is the signed-in user.            |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | Whitelisted self-service fields only; actor-scoped.                              |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Domain command enforces hris.onboarding.manage on the task's employee.           |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Domain command enforces hris.onboarding.waive and records the reason.            |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Domain command enforces hris.onboarding.manage.                                  |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Performance service enforces cycle/assessment permissions.                       |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Performance service enforces competency gap permissions.                         |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Export service checks export ownership and permission before signing a token.    |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Self-service profile update for the signed-in actor.                             |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Notification service checks the recipient is the actor.                          |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Marks only the actor's unread notifications.                                     |

:::

## Out-of-scope and 403 boundaries {#platform-admin-boundaries}

::: table {#tbl-pa-boundaries caption="Where the Platform Admin meets a boundary"}

| Situation                                                | Result                                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------- |
| No session cookie or expired session                     | Redirect to `/login?next=…` by `proxy.ts` and `requireActor`            |
| Candidate portal account calling an internal page        | `FORBIDDEN_SCOPE`; redirect to `/403`                                   |
| Missing page permission token                            | Page guard calls `redirect("/403")`                                     |
| Record in another tenant (for example a TCN audit event) | `TENANT_SCOPE_VIOLATION`; audit reads stay on home tenant STC           |
| Record in a company outside resolved scope               | `FORBIDDEN_SCOPE`; list returns only scoped rows                        |
| Unknown permission token in code or data                 | Fail-closed deny; coverage flags the token                              |
| Acting on another user's approval task                   | Task ownership error; decision refused                                  |
| Writing during read-only impersonation                   | Server rejects the mutation; impersonation is time-boxed                |
| Unknown role id or report key                            | `notFound()` renders the 404 card                                       |
| Editing a system role from the UI                        | Edit control hidden; server returns `immutableRole`                     |
| Platform Admin calling a candidate-only public endpoint  | `FORBIDDEN_SCOPE` (candidate account required); use a CANDIDATE session |
| Public career route with unknown tenant or non-OPEN job  | 404 (`NOT_FOUND`) or `notFound()` page                                  |

:::
