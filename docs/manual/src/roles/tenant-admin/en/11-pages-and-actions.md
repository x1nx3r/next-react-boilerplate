# Reachable pages, navigation and actions {#tenant-admin-pages}

The Tenant Admin sees **13 navigation items** — **9 sidebar items in 5 groups**
plus **4 settings links** in the account/settings area — reaches **15 pages**
listed by the coverage CLI, can invoke **21 of 102 server actions**, and also
reaches the session-only self-service pages `/me/attendance` and
`/me/attendance/corrections`. `/settings` redirects to `/settings/profile` and
is not counted as a content page. `/approvals` is listed as unguarded by the
static CLI but redirects to `/403` live because the page calls
`hasAny(actor, APPROVAL_PERMISSIONS)` with a constant. Public career portal
pages and `/api/v1/public` endpoints are documented separately in
[Public career portal](#tenant-admin-public-careers).

## Navigation map {#tenant-admin-navigation}

The sidebar is built from `src/config/navigation.ts`. A group appears only
when at least one of its items is visible, and an item appears only when its
permission predicate passes. The Tenant Admin holds `hris.org.read`,
`hris.report.view`, `hris.report.export`, `hris.audit.read` and the identity
tokens, so five groups render: Home, People, Work, Reports and Administration.
Settings links live in the account/settings navigation rather than a sidebar
group.

::: table {#tbl-ta-nav-main caption="Navigation map — Home, People, Work and Reports"}

| Group   | Item          | Route            | Visible when                                                                                                                                   |
| ------- | ------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Home    | Dashboard     | `/dashboard`     | —                                                                                                                                              |
| People  | Organization  | `/organization`  | `hris.org.read`                                                                                                                                |
| Work    | Notifications | `/notifications` | —                                                                                                                                              |
| Work    | Approvals     | `/approvals`     | Hidden: requires one of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Reports | Reports       | `/reports`       | `hris.report.view`                                                                                                                             |
| Reports | Exports       | `/exports`       | `hris.report.export`, `hris.audit.read` (disjunctive; both held)                                                                               |

:::

::: table {#tbl-ta-nav-admin caption="Navigation map — Administration and Settings"}

| Group          | Item          | Route                  | Visible when                  |
| -------------- | ------------- | ---------------------- | ----------------------------- |
| Administration | Users         | `/admin/users`         | `hris.identity.user.read`     |
| Administration | Roles         | `/admin/roles`         | `hris.identity.role.read`     |
| Administration | Access scopes | `/admin/access`        | `hris.identity.access.manage` |
| Administration | Audit log     | `/admin/audit`         | `hris.audit.read`             |
| Settings       | Profile       | `/settings/profile`    | — (session)                   |
| Settings       | Password      | `/settings/password`   | — (session)                   |
| Settings       | Appearance    | `/settings/appearance` | — (session)                   |
| Settings       | Security      | `/settings/security`   | — (session)                   |

:::

::: callout {type="note" title="What is hidden from the sidebar"}
The `Me`, `Payroll`, `Hiring` and `Performance` groups disappear because no
item in them passes the actor's permissions. Inside `People` only Organization
matches; Directory needs `hris.employee.read` and Attendance needs
`hris.attendance.read`. Inside `Work` only Notifications matches because
Approvals needs one of the four approval tokens. The settings links and the
top-bar notification bell remain available. The account menu shows the name
**Tenant Admin**, the role label **Tenant Admin** and the four settings links.
:::

## Permission matrix {#tenant-admin-permissions}

The permission registry holds 100 canonical tokens (`src/lib/identity/permission-registry.ts`).
`HRIS-ROLE-002` grants **23 of 100**; the remaining **77** are not granted and
fail closed (`FORBIDDEN_SCOPE` in `requirePermission`, hidden UI or redirected
page). The tables below list every granted token with its module, action and
registry label. Tokens that look administrative but are deliberately **not**
held include `hris.identity.impersonate`, `hris.identity.mfa.admin`,
`hris.workflow.cancel`, `hris.workflow.delegate`, `hris.workflow.force_close`,
`hris.notification.template.manage`, `hris.employee.*`, `hris.position.*` and
every payroll, attendance, leave, hiring-operational and performance token.

::: table {#tbl-ta-perm-held-1 caption="Permission tokens held by the Tenant Admin (1 of 2)"}

| Token                           | Module   | Action          | Registry label                                               |
| ------------------------------- | -------- | --------------- | ------------------------------------------------------------ |
| `hris.identity.user.read`       | identity | user.read       | list/read user accounts in scope                             |
| `hris.identity.user.manage`     | identity | user.manage     | provision, update status/account type/email of user accounts |
| `hris.identity.role.read`       | identity | role.read       | list roles and permission mappings                           |
| `hris.identity.role.manage`     | identity | role.manage     | create/update roles and assign roles to users                |
| `hris.identity.permission.read` | identity | permission.read | read the permission catalog                                  |
| `hris.identity.link.manage`     | identity | link.manage     | relink IdentityLink                                          |
| `hris.identity.access.manage`   | identity | access.manage   | grant/revoke effective-dated access scope                    |
| `hris.audit.read`               | audit    | read            | query/export audit events                                    |
| `hris.config.manage`            | config   | manage          | edit configuration entries (all areas except workflow)       |
| `hris.workflow.config`          | workflow | config          | create/update workflow definitions and routing               |
| `hris.document.read`            | document | read            | list/read documents in scope                                 |
| `hris.document.upload`          | document | upload          | register/upload document versions                            |

:::

::: table {#tbl-ta-perm-held-2 caption="Permission tokens held by the Tenant Admin (2 of 2)"}

| Token                        | Module    | Action         | Registry label                                                        |
| ---------------------------- | --------- | -------------- | --------------------------------------------------------------------- |
| `hris.document.manage`       | document  | manage         | archive documents, manage versions and document types                 |
| `hris.report.view`           | report    | view           | view reports in scope                                                 |
| `hris.report.export`         | report    | export         | request report exports                                                |
| `hris.report.catalog.manage` | report    | catalog.manage | manage report catalog entries and shared views                        |
| `hris.export`                | platform  | export         | sensitive bulk export (employee/candidate/audit data)                 |
| `hris.org.read`              | org       | read           | read organization tree                                                |
| `hris.org.manage`            | org       | manage         | create/update/archive organization units                              |
| `hris.master.read`           | master    | read           | read master values (job family, level, grade, employment type/status) |
| `hris.master.manage`         | master    | manage         | manage master values                                                  |
| `hris.numbering.configure`   | numbering | configure      | edit employee code templates                                          |
| `hris.hiring.portal.manage`  | hiring    | portal.manage  | career portal settings                                                |

:::

::: table {#tbl-ta-perm-not-held-1 caption="Permission tokens not held by the Tenant Admin (1 of 3)"}

| Token                               | Module       | Registry label                                                                                 |
| ----------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| `hris.identity.impersonate`         | identity     | start/stop impersonation (Platform/Tenant Admin only)                                          |
| `hris.identity.mfa.admin`           | identity     | reset MFA factors for a user                                                                   |
| `hris.workflow.cancel`              | workflow     | cancel workflow instances; cancel-after-approved is compensating                               |
| `hris.workflow.delegate`            | workflow     | create workflow delegations                                                                    |
| `hris.workflow.force_close`         | workflow     | force-close stale workflow instances (Platform/Tenant Admin)                                   |
| `hris.notification.template.manage` | notification | edit notification templates                                                                    |
| `hris.employee.read`                | employee     | directory, profile, timeline reads in scope                                                    |
| `hris.employee.create`              | employee     | create employee/person/employment; rehire                                                      |
| `hris.employee.update`              | employee     | update HR-owned profile and employment fields                                                  |
| `hris.employee.purge`               | employee     | controlled anonymization/purge (HRD only)                                                      |
| `hris.self.read`                    | self         | read own profile                                                                               |
| `hris.self.update`                  | self         | update whitelisted self-service fields                                                         |
| `hris.timeline.read`                | timeline     | read employee timeline in scope                                                                |
| `hris.position.read`                | position     | read positions                                                                                 |
| `hris.position.manage`              | position     | create/update/archive positions                                                                |
| `hris.assignment.manage`            | assignment   | manage ReportingAssignment (manager changes)                                                   |
| `hris.event.create`                 | event        | create employment events (promotion, transfer, status change, contract change, company change) |
| `hris.bulk.import`                  | bulk         | bulk import jobs                                                                               |
| `hris.bulk.export`                  | bulk         | bulk employee export jobs                                                                      |
| `hris.onboarding.read`              | onboarding   | read onboarding checklists                                                                     |
| `hris.onboarding.manage`            | onboarding   | generate and complete onboarding tasks                                                         |
| `hris.onboarding.waive`             | onboarding   | waive required onboarding tasks                                                                |
| `hris.attendance.read`              | attendance   | read attendance events/days/history in scope                                                   |
| `hris.attendance.schedule.manage`   | attendance   | shifts and employee schedules                                                                  |
| `hris.attendance.site.manage`       | attendance   | sites and geofences                                                                            |
| `hris.attendance.policy.manage`     | attendance   | attendance policy config (late threshold, WFH, photo, offline)                                 |

:::

::: table {#tbl-ta-perm-not-held-2 caption="Permission tokens not held by the Tenant Admin (2 of 3)"}

| Token                                | Module     | Registry label                                          |
| ------------------------------------ | ---------- | ------------------------------------------------------- |
| `hris.attendance.correction.approve` | attendance | approve/reject attendance corrections                   |
| `hris.attendance.correction.admin`   | attendance | admin/bulk corrections                                  |
| `hris.attendance.event.ingest`       | attendance | device/agent event ingestion (service accounts)         |
| `hris.leave.read`                    | leave      | read leave requests and balances in scope               |
| `hris.leave.request`                 | leave      | submit/cancel own leave requests                        |
| `hris.leave.approve`                 | leave      | approve/reject leave (tier steps)                       |
| `hris.leave.override`                | leave      | HRD override of overlap/cancel on behalf                |
| `hris.leave.policy.manage`           | leave      | leave types and policy                                  |
| `hris.leave.balance.adjust`          | leave      | manual leave balance adjustments                        |
| `hris.payroll.period.read`           | payroll    | read payroll periods                                    |
| `hris.payroll.period.manage`         | payroll    | open/close payroll periods                              |
| `hris.payroll.component.read`        | payroll    | read salary components                                  |
| `hris.payroll.component.manage`      | payroll    | manage salary components                                |
| `hris.payroll.compensation.read`     | payroll    | read compensation records                               |
| `hris.payroll.compensation.manage`   | payroll    | manage effective-dated compensation                     |
| `hris.payroll.run.read`              | payroll    | read runs, items, variance                              |
| `hris.payroll.run.execute`           | payroll    | create run, calculate                                   |
| `hris.payroll.run.verify`            | payroll    | verify run                                              |
| `hris.payroll.run.approve`           | payroll    | approve run (Payroll Owner tier)                        |
| `hris.payroll.finance.signoff`       | payroll    | Finance sign-off on APPROVED step                       |
| `hris.payroll.finalize`              | payroll    | finalize run (Owner tier)                               |
| `hris.payroll.paid`                  | payroll    | record payout                                           |
| `hris.payroll.adjust`                | payroll    | create post-final adjustments                           |
| `hris.payroll.adjustment.read`       | payroll    | read adjustments                                        |
| `hris.payroll.payslip.read`          | payroll    | read payslips in scope (own/team/company by data scope) |
| `hris.payroll.monthlyvalue.read`     | payroll    | read monthly value / total reward                       |

:::

::: table {#tbl-ta-perm-not-held-3 caption="Permission tokens not held by the Tenant Admin (3 of 3)"}

| Token                                 | Module          | Registry label                                 |
| ------------------------------------- | --------------- | ---------------------------------------------- |
| `hris.payroll.integration.manage`     | payroll         | payroll integration status and retry           |
| `hris.salary.view`                    | salary          | unmask salary fields                           |
| `hris.statutory.view`                 | statutory       | unmask NIK/NPWP/BPJS/bank fields               |
| `hris.hiring.vacancy.read`            | hiring          | read vacancies and pipeline                    |
| `hris.hiring.vacancy.edit`            | hiring          | create/update/publish/close vacancies          |
| `hris.hiring.config.manage`           | hiring          | pipeline config, scorecard config, source list |
| `hris.hiring.candidate.read`          | hiring          | read candidates and applications               |
| `hris.hiring.application.manage`      | hiring          | move application stages, schedule interviews   |
| `hris.hiring.scorecard.submit`        | hiring          | submit interview scorecards                    |
| `hris.hiring.offer.manage`            | hiring          | create, preview and send offers                |
| `hris.hiring.convert`                 | hiring          | candidate-to-employee conversion               |
| `hris.performance.cycle.read`         | performance     | read cycles                                    |
| `hris.performance.cycle.manage`       | performance     | configure, publish and close cycles            |
| `hris.performance.goal.manage`        | performance     | set goals and weights for employees            |
| `hris.performance.assessment.self`    | performance     | submit own self assessment                     |
| `hris.performance.assessment.manager` | performance     | submit manager assessments for direct reports  |
| `hris.performance.assessment.peer`    | performance     | submit 360 peer assessments                    |
| `hris.performance.calibrate`          | performance     | apply calibration results                      |
| `hris.competency.framework.manage`    | competency      | competency frameworks and levels               |
| `hris.competency.mapping.manage`      | competency      | position competency mapping                    |
| `hris.competency.gap.read`            | competency      | read competency gaps                           |
| `hris.developmentplan.manage`         | developmentplan | create and update development plans            |
| `hris.developmentplan.approve`        | developmentplan | approve development plans                      |
| `hris.careerpath.manage`              | careerpath      | career paths and readiness criteria            |
| `hris.talent.review`                  | talent          | talent review sessions (extra, deferred UI)    |

:::

::: callout {type="warning" title="Account type is not a permission"}
The demo account has `accountType = TENANT_ADMIN`, but every capability is
still gated by the permission set resolved from `HRIS-ROLE-002`. For example,
the account is an admin account type yet holds no `hris.identity.impersonate`
token, so the Impersonate action and the active-sessions card are absent and
the server refuses the action. Conversely, a `PLATFORM_ADMIN` target account
cannot be edited, suspended or revoked by this actor even though the Tenant
Admin holds `hris.identity.user.manage`.
:::

## Reachable pages {#tenant-admin-pages-table}

The coverage CLI reports **15 reachable pages**: five Administration pages,
the dashboard, Organization, two report pages, Exports, Notifications and four
settings pages. Two of them are reached by direct guard rather than a sidebar
link (`/admin/roles/[id]` and `/reports/[key]`). Guard permissions are re-checked
on every request close to the data; the table lists the first page token and
any additional gate.

::: table {#tbl-ta-pages-cli caption="Reachable pages reported by coverage.mjs"}

| Route                  | Guard permission / effective gate                                | Via          | Notes                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin/access`        | `hris.identity.access.manage`                                    | nav + guard  | 12 scopes; New access grant; Edit per row                                                                                                      |
| `/admin/audit`         | `hris.audit.read`                                                | nav + guard  | Read-only; 12 actor options; empty on clean seed                                                                                               |
| `/admin/roles`         | `hris.identity.role.read`                                        | nav + guard  | Create role requires `hris.identity.role.manage` + `hris.identity.permission.read`                                                             |
| `/admin/roles/[id]`    | `hris.identity.role.read`                                        | guard (link) | System roles read-only; `LEAVE_HR_HEAD` editable and deletable while unused                                                                    |
| `/admin/users`         | `hris.identity.user.read`                                        | nav + guard  | Filters, Create user, Refresh, row menu; no Impersonate; own employee code visible                                                             |
| `/dashboard`           | `hris.identity.user.read`                                        | nav + guard  | Admin dashboard cards 12 / 12 / 0 / 12; 5 recent users; charts                                                                                 |
| `/exports`             | `hris.report.view` + (`hris.report.export` OR `hris.audit.read`) | nav + guard  | Request export enabled; 4 exportable reports; empty job table on clean seed                                                                    |
| `/notifications`       | Active session only                                              | nav          | All / Unread only; Mark all read disabled at zero unread                                                                                       |
| `/organization`        | `hris.org.read`; masters tab also `hris.master.read`             | nav + guard  | Tree tab needs `hris.org.manage` for writes; positions tab is not listed and returns 403                                                       |
| `/reports`             | `hris.report.view`                                               | nav + guard  | Four sections: People, Performance, Identity, Audit (4 visible definitions)                                                                    |
| `/reports/[key]`       | `hris.report.view` + definition permission                       | guard (link) | Visible keys: `employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events`; others redirect `/403` or 404 |
| `/settings/appearance` | Active session only                                              | nav          | Theme, language and 38 color themes; cookie-backed                                                                                             |
| `/settings/password`   | Active session only                                              | nav          | Current, new and confirm password                                                                                                              |
| `/settings/profile`    | Active session only                                              | nav          | Name, email, phone, job title                                                                                                                  |
| `/settings/security`   | Active session only                                              | nav          | Two-factor authentication status and enrollment/disable dialogs                                                                                |

:::

Live browser checks with the seeded account confirm two additional internal
pages are reachable **by direct URL** even though the coverage CLI does not
list them as reachable: `/me/attendance` and `/me/attendance/corrections`.
`/me/attendance` has no permission redirect; it resolves the linked employee
`STC-00002` and renders the **Today** punch card while hiding attendance
history (needs `hris.attendance.read`) and leave quota (needs `hris.leave.read`).
`/me/attendance/corrections` has no permission gate; it renders the **Request a
correction** form and **My correction requests** list for the linked employee.
Both pages are linked from the **Correction requests** button only when
`hris.leave.read` is held, so for this role they are direct-URL surfaces.

::: table {#tbl-ta-pages-direct caption="Direct, session-only, redirect and public pages"}

| Route                                                                           | Access / gate                                               | What the Tenant Admin sees                                                                                                     |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `/me/attendance`                                                                | Session; no redirect; own employee `STC-00002`              | Today card (Not punched), WFO/WFH mode, photo, optional latitude/longitude, Check-in / Check-out; no history or quota sections |
| `/me/attendance/corrections`                                                    | Session; no redirect; own employee `STC-00002`              | Request a correction form and My correction requests table                                                                     |
| `/settings`                                                                     | Session; redirects to `/settings/profile`                   | Profile settings with settings navigation                                                                                      |
| `/403`                                                                          | Public route in `proxy.ts`                                  | 403, Access denied, You do not have permission to view this page, Back to dashboard                                            |
| Unknown route / unknown role id / report key                                    | Not found                                                   | 404 page with Back to home                                                                                                     |
| `/careers/[tenant]`                                                             | Public; no session needed                                   | Open positions list; empty state on seeded DB                                                                                  |
| `/careers/[tenant]/jobs/[id]`                                                   | Public; candidate session of same tenant enables apply form | Job description and apply card; unknown or non-OPEN vacancy renders 404                                                        |
| `/careers/[tenant]/me/profile`                                                  | Session; only CANDIDATE of that tenant sees profile         | Signed-in Tenant Admin sees **Candidate account required**; anonymous redirects to `/login?next=…`                             |
| `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/two-factor` | Public auth routes                                          | Shared authentication screens from [Logging in](#login)                                                                        |

:::

::: table {#tbl-ta-pages-forbidden caption="Routes that redirect to /403 or fail for the Tenant Admin"}

| Route group                                                                                                                                                      | Missing gate / behaviour                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `/approvals`, `/approvals/[id]`                                                                                                                                  | Any `APPROVAL_PERMISSIONS` (`hris.leave.approve` etc.); page redirects `/403` live                           |
| `/organization?tab=positions`                                                                                                                                    | `hris.position.read`; tab is hidden and direct URL redirects `/403`                                          |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.*`, `/reports/payroll.*`, `/reports/hiring.*`, `/reports/performance.competency_gap` | Definition permission not held (for example `hris.employee.read`, `hris.payroll.run.read`); redirects `/403` |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                         | `hris.employee.read` / `hris.employee.create`; redirects `/403`                                              |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`, `/corrections/**`                                                        | Attendance tokens; redirects `/403`                                                                          |
| `/me/profile`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                                                                      | `hris.self.read` / `hris.leave.read` / `hris.leave.request` / payslip + self tokens; redirects `/403`        |
| `/payroll`, `/payroll/adjustments`, `/payroll/payslips`, `/payslips/[id]`                                                                                        | Payroll tokens; redirects `/403`                                                                             |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`                                                            | Hiring tokens; redirects `/403`                                                                              |
| `/performance`, `/performance/cycles/[id]`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` | Performance and competency tokens; redirects `/403`                                                          |

:::

## Reachable server actions {#tenant-admin-actions}

The coverage CLI matches **21 of 102** exported server actions to a permission
token the Tenant Admin holds. They are grouped below by owning module. A
matched action may still enforce tenant ownership, self-escalation or scope
rules inside the domain command.

::: table {#tbl-ta-actions-identity caption="Identity, role and access server actions"}

| Action                        | File                          | Permission held               |
| ----------------------------- | ----------------------------- | ----------------------------- |
| `refreshIdentityUsersAction`  | `src/lib/identity/actions.ts` | `hris.identity.user.read`     |
| `createIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `updateIdentityUserAction`    | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `setIdentityUserStatusAction` | `src/lib/identity/actions.ts` | `hris.identity.user.manage`   |
| `assignUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `revokeUserRoleAction`        | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `updateTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `deleteTenantRoleAction`      | `src/lib/identity/actions.ts` | `hris.identity.role.manage`   |
| `createAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |
| `updateAccessScopeAction`     | `src/lib/identity/actions.ts` | `hris.identity.access.manage` |

:::

::: table {#tbl-ta-actions-org caption="Organization and master-data server actions"}

| Action                     | File                               | Permission held      |
| -------------------------- | ---------------------------------- | -------------------- |
| `createOrgUnitAction`      | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `updateOrgUnitAction`      | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `archiveOrgUnitAction`     | `src/lib/people/ui-org-actions.ts` | `hris.org.manage`    |
| `createMasterValueAction`  | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |
| `updateMasterValueAction`  | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |
| `archiveMasterValueAction` | `src/lib/people/ui-org-actions.ts` | `hris.master.manage` |

:::

::: table {#tbl-ta-actions-reporting caption="Reporting and saved-view server actions"}

| Action                  | File                              | Permission held      |
| ----------------------- | --------------------------------- | -------------------- |
| `requestExportAction`   | `src/lib/reporting/ui-actions.ts` | `hris.report.export` |
| `createSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `updateSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |
| `deleteSavedViewAction` | `src/lib/reporting/ui-actions.ts` | `hris.report.view`   |

:::

::: table {#tbl-ta-actions-session caption="Session-only actions reachable from Tenant Admin screens"}

| Action                            | File                                       | Reached from and guard                                                      |
| --------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | `/settings/profile`; actor-scoped profile update                            |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Password confirmation used by sensitive Better Auth flows                   |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | `/notifications`; notification service checks recipient is the actor        |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | `/notifications`; marks only the actor's unread notifications               |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | `/me/attendance/corrections`; domain command resolves actor's employee      |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | `/exports`; export service verifies ownership and permission before signing |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Top-bar language switcher; writes only the `locale` cookie after validation |

:::

Impersonation actions (`startImpersonationAction`, `stopImpersonationAction`,
`endMyImpersonationAction`) are not reachable through the UI for this role
because `hris.identity.impersonate` is not granted. Position actions
(`createPositionAction`, `updatePositionAction`, `archivePositionAction`,
`createJobDefinitionAction`) require `hris.position.manage` and are not
reachable. All other actions belong to out-of-scope modules.

## API surface {#tenant-admin-api-surface}

Web UI mutations use server actions. Tenant-scoped services without a screen
(configuration, workflow definitions, hiring-portal configuration,
organization units, master values, documents) and the reporting pipeline also
expose `/api/v1` routes. Requests use the session cookie, permission checks
and tenant/company scope. Mutating routes require an `Idempotency-Key` header
or `client_request_id` body field, reject cross-origin requests with
`403 FORBIDDEN_SCOPE`, and return `{ data, nextCursor? }` or
`{ error: { code, message, requestId, fields? } }` with an `X-Request-Id`
header. The tables list the API families verified live for this role.

::: table {#tbl-ta-api-admin caption="Reachable tenant administration APIs"}

| Endpoint family                              | Permission held                                    | Verified behaviour                                                                                                    |
| -------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/config`                         | `hris.config.manage`                               | 200; 35 current keys across 9 areas for tenant `STC`; filters `area`, `key`, `companyId`, `limit`, `cursor`           |
| `GET /api/v1/config?area=…&key=…`            | `hris.config.manage`                               | 200 `{ area, key, companyId, value }`; unknown area returns 422 `VALIDATION_FAILED`                                   |
| `POST /api/v1/config`                        | `hris.config.manage`                               | Insert effective-dated entry; audits `CONFIG_UPDATED`; idempotency key required                                       |
| `GET /api/v1/workflow-definitions`           | `hris.workflow.config`                             | 200; five active definitions for `STC` (one per type)                                                                 |
| `POST /api/v1/workflow-definitions`          | `hris.workflow.config`                             | Upsert definition by `type` and validated `config` JSON; audits `WORKFLOW_DEFINITION_UPDATED`                         |
| `GET /api/v1/workflows/[instanceId]`         | `hris.workflow.config` or `hris.audit.read`        | 404 for an unknown id; visible instances return tasks and actions                                                     |
| `GET /api/v1/hiring/config`                  | `hris.hiring.portal.manage`                        | 200 `{ sources, defaultPipeline, publicStageLabels }`                                                                 |
| `PATCH /api/v1/hiring/config`                | `hris.config.manage` + `hris.hiring.portal.manage` | Updates sources, pipeline or public stage labels; audits `CONFIG_UPDATED`                                             |
| `GET /api/v1/organization/tree`              | `hris.org.read`                                    | 200; one root (`Engineering`) with nested units for `STC`                                                             |
| `POST /api/v1/organization/units`            | `hris.org.manage`                                  | Create unit; same validation as the dialog; idempotency key required                                                  |
| `PATCH /api/v1/organization/units/[unitId]`  | `hris.org.manage`                                  | Update or archive unit                                                                                                |
| `GET /api/v1/job-definitions?type=…`         | `hris.master.read`                                 | 200 master values; 2 `JOB_FAMILY`, 4 `GRADE`, 4 `LEVEL`, 2 `EMPLOYMENT_TYPE`, 6 `EMPLOYMENT_STATUS`; unknown type 422 |
| `POST /api/v1/job-definitions`               | `hris.master.manage`                               | Create master value                                                                                                   |
| `PATCH /api/v1/job-definitions/[id]`         | `hris.master.manage`                               | Update or archive (`action: "archive"` or `active: false`) master value                                               |
| `GET/POST /api/v1/documents`                 | `hris.document.read` / `hris.document.upload`      | List (0 on seed) and upload document metadata plus file                                                               |
| `GET /api/v1/documents/[id]`                 | `hris.document.read`                               | Read one document and versions                                                                                        |
| `POST /api/v1/documents/[id]/versions`       | `hris.document.upload`                             | Add a new file version                                                                                                |
| `POST /api/v1/documents/[id]/archive`        | `hris.document.manage`                             | Archive a document (legal hold and current-version checks)                                                            |
| `POST /api/v1/documents/[id]/download-token` | `hris.document.read`                               | Issue HMAC download token used by `/api/v1/files/[token]`                                                             |

:::

::: table {#tbl-ta-api-reporting caption="Reachable reporting, export and session APIs"}

| Endpoint family                              | Permission held / gate                                        | Verified behaviour                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/reports`                        | `hris.report.view`                                            | 200; exactly 4 definitions for this role                                                                |
| `GET /api/v1/reports/[key]`                  | `hris.report.view` + definition permission                    | 200 for 4 keys; 403 `FORBIDDEN_SCOPE` for `employee.directory`; 404 `REPORT_NOT_FOUND` for unknown keys |
| `POST /api/v1/reports/[key]/export`          | `hris.report.export` (+ `hris.export` if sensitive)           | Queue CSV/HTML export; `performance.rating_distribution` and `audit.events` are sensitive and allowed   |
| `GET/POST /api/v1/reports/[key]/views`       | `hris.report.view`; SHARED needs `hris.report.catalog.manage` | List/create saved views                                                                                 |
| `GET /api/v1/report-views`                   | `hris.report.view`                                            | 200 list (empty on seed); ownership and shared visibility rules                                         |
| `PATCH/DELETE /api/v1/report-views/[viewId]` | owner or `hris.report.catalog.manage`                         | Update or delete a saved view                                                                           |
| `GET /api/v1/exports`                        | `hris.report.export` or `hris.audit.read`                     | 200 empty page (`{ data: [], nextCursor: null }` on seed)                                               |
| `POST /api/v1/exports`                       | `hris.report.export`                                          | Request export job (`reportKey`, `format`, `filters`)                                                   |
| `GET /api/v1/exports/[id]`                   | Requester or `hris.audit.read`                                | Read job state; tenant check `TENANT_SCOPE_VIOLATION`                                                   |
| `GET /api/v1/exports/[id]/download`          | Requester or `hris.audit.read`                                | Download ready artifact or token; `EXPORT_EXPIRED` / `EXPORT_NOT_READY`                                 |
| `POST /api/v1/exports/[id]/download-token`   | Export permission                                             | Issue signed download token                                                                             |
| `GET /api/v1/files/[token]`                  | Signed token (public proxy pattern)                           | Download export/document; invalid token 401 `UNAUTHORIZED`                                              |
| `GET /api/v1/notifications`                  | Session; own recipient                                        | 200 own notifications (empty on seed)                                                                   |
| `POST /api/v1/notifications/[id]/read`       | Session; own recipient + idempotency                          | Mark one notification read                                                                              |
| `POST /api/v1/notifications/read-all`        | Session; own recipient + idempotency                          | Mark all own unread notifications read                                                                  |
| `GET /api/v1/approvals`                      | Session; own assigned tasks                                   | 200 `{ data: [], nextCursor: null }` for this role; invalid status 422                                  |
| `GET /api/health`                            | Public                                                        | 200 `{ "status": "ok" }`                                                                                |

:::

::: table {#tbl-ta-api-forbidden caption="API families refused for the Tenant Admin"}

| Endpoint family                                                                                                                     | Verified response                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /api/v1/positions`, `GET/POST/PATCH /api/v1/positions/**`                                                                      | 403 `FORBIDDEN_SCOPE` (`Missing permission: hris.position.read`)                           |
| `GET/POST/PATCH /api/v1/employees/**`, `/api/v1/reporting-assignments`, `/api/v1/employees/import`, `/api/v1/employees/exports`     | 403 `FORBIDDEN_SCOPE` (`hris.employee.read` or bulk/assignment token)                      |
| `GET/POST /api/v1/attendance/**`, `/api/v1/leave/**`                                                                                | 403 `FORBIDDEN_SCOPE` (attendance or leave tokens)                                         |
| `GET/POST /api/v1/payroll/**`                                                                                                       | 403 `FORBIDDEN_SCOPE` (payroll tokens)                                                     |
| `GET/POST /api/v1/performance/**`, `/api/v1/talent/**`                                                                              | 403 `FORBIDDEN_SCOPE` (performance tokens)                                                 |
| `GET/POST /api/v1/hiring/vacancies/**`, `/candidates/**`, `/applications/**`, `/interviews/**`, `/offers/**`, `/offer-templates/**` | 403 `FORBIDDEN_SCOPE` (hiring operational tokens)                                          |
| `GET/POST /api/v1/notification-templates`, `POST /api/v1/notifications`                                                             | 403 `FORBIDDEN_SCOPE` (`hris.notification.template.manage`)                                |
| `GET/POST /api/v1/onboarding-templates/**`, `/api/v1/employees/[id]/onboarding-tasks/**`                                            | 403 `FORBIDDEN_SCOPE` (onboarding tokens)                                                  |
| `POST/DELETE /api/v1/delegations/**`                                                                                                | 403 `FORBIDDEN_SCOPE` (`hris.workflow.delegate`)                                           |
| `POST /api/v1/workflows/[instanceId]/cancel`, `/tasks/[taskId]/decision`                                                            | Not reachable: no leave/attendance override, approval or workflow.cancel token             |
| `POST /api/v1/workflows`                                                                                                            | Starts a domain workflow; the workflow types require request tokens the role does not hold |

:::

## Public career portal surfaces {#tenant-admin-public-portal}

The public career portal is mounted outside the authenticated app shell.
`proxy.ts` allows the exact public patterns without a session cookie; these
surfaces are **not** part of the Tenant Admin permission matrix. The Tenant
Admin session can view the public careers list (`/careers/STC`) and is refused
on candidate-only endpoints with `403 FORBIDDEN_SCOPE`. The role's
`hris.hiring.portal.manage` token controls public stage labels through
`PATCH /api/v1/hiring/config`. Full field/state/endpoint documentation is in
[Public career portal](#tenant-admin-public-careers).

::: table {#tbl-ta-public-pages caption="Public career portal pages (no internal permission gate)"}

| Route                          | Session / access                                                                   | Purpose                                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/careers/[tenant]`            | Public; no session; valid active tenant slug required                              | Lists OPEN vacancies; seeded `STC` shows **No open positions**; unknown tenant 404; malformed slug 307 to `/login?next=…` |
| `/careers/[tenant]/jobs/[id]`  | Public; CANDIDATE of the same tenant enables the apply form                        | Job description, requirements, company/openings/employment type, apply card; non-OPEN/unknown 404                         |
| `/careers/[tenant]/me/profile` | Session; only CANDIDATE of that tenant sees the profile; anonymous redirects login | Signed-in Tenant Admin sees **Candidate account required** — this area is only for candidate accounts                     |

:::

## Coverage summary {#tenant-admin-coverage}

The CLI is a static scan of navigation, page guards and `"use server"`
exports. It reports zero unknown tokens, zero missing nav routes, zero missing
role codes and the demo account present in seed. Findings on internal pages
and actions are explained in the tables below; `/approvals` is a live 403 and
`/me/attendance` / `/me/attendance/corrections` are direct session-only pages.
Public career pages and `/api/v1/public` endpoints are not permission-token
gated by design.

::: table {#tbl-ta-coverage-summary caption="Coverage CLI summary for tenant-admin"}

| Metric                                     | Value                                                                                                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission tokens granted                  | 23 of 100                                                                                                                                                                                    |
| Navigation items visible                   | 13 (9 sidebar items in 5 groups + 4 settings links)                                                                                                                                          |
| Reachable pages (CLI)                      | 15                                                                                                                                                                                           |
| Direct session-only pages reachable live   | 2 (`/me/attendance`, `/me/attendance/corrections`)                                                                                                                                           |
| `/settings` redirect                       | separate (`/settings` → `/settings/profile`)                                                                                                                                                 |
| Public career portal pages (not gated)     | 3 (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`)                                                                                                       |
| Public `/api/v1/public` endpoints          | 7 documented in [Public career portal](#tenant-admin-public-careers)                                                                                                                         |
| Reachable server actions                   | 21 / 102                                                                                                                                                                                     |
| Session-only actions on reachable screens  | 7 (`updateProfileAction`, `confirmPasswordAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `createCorrectionAction`, `createExportDownloadTokenAction`, `setLocale`) |
| Visible report definitions                 | 4 of 13 (`employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events`)                                                                                  |
| Visible roles                              | 12 (11 system + `LEAVE_HR_HEAD`)                                                                                                                                                             |
| Visible tenant users                       | 12                                                                                                                                                                                           |
| Missing role codes                         | 0                                                                                                                                                                                            |
| Demo account missing from seed             | false                                                                                                                                                                                        |
| Nav items without a page route             | 0                                                                                                                                                                                            |
| Unknown tokens (nav / page / action)       | 0 / 0 / 0                                                                                                                                                                                    |
| App pages without a permission token       | 8 (listed below)                                                                                                                                                                             |
| Actions without a literal permission check | 16 (listed below)                                                                                                                                                                            |
| Reachable pages not in navigation          | 2 (`/admin/roles/[id]`, `/reports/[key]`)                                                                                                                                                    |

:::

::: table {#tbl-ta-gaps-pages caption="Unguarded app pages explained"}

| Route                        | Guard and Tenant Admin result                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/approvals`                 | Page calls `hasAny(actor, APPROVAL_PERMISSIONS)` with a constant, so the CLI does not see a literal token; live redirects to `/403` for this role |
| `/me/attendance/corrections` | Session-only self-service page; linked employee `STC-00002`; create correction action resolves the actor's employee                               |
| `/notifications`             | Session-only list of the actor's own notifications; mark-read actions check recipient ownership                                                   |
| `/settings`                  | Redirects to `/settings/profile`; no content or token                                                                                             |
| `/settings/appearance`       | Self-service appearance and locale; cookie-preference write                                                                                       |
| `/settings/password`         | Self-service password change guarded by current password and Better Auth                                                                          |
| `/settings/profile`          | Self-service profile form validated by Zod; actor-scoped update                                                                                   |
| `/settings/security`         | Two-factor enrollment/disable through Better Auth with password confirmation                                                                      |

:::

::: callout {type="note" title="Session-only page not listed as unguarded"}
`/me/attendance` contains `can(actor, "hris.attendance.read")` for the history
section, so the CLI classifies it as guarded with that token. Live verification
shows the page does not redirect when the token is missing: it renders the
Today punch card and hides history and leave quota. Treat `/me/attendance` as
a direct self-service surface of this role.
:::

::: table {#tbl-ta-gaps-actions caption="Server actions without a literal token check"}

| Action                            | File                                       | Guard and Tenant Admin reachability                                       |
| --------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| `createCorrectionAction`          | `src/lib/attendance/me-actions.ts`         | Reachable from `/me/attendance/corrections`; resolves actor's employee    |
| `cancelLeaveAction`               | `src/lib/attendance/me-actions.ts`         | Leave screen is `/403`; domain checks requester ownership                 |
| `confirmPasswordAction`           | `src/lib/auth/confirm-password-actions.ts` | Session-bound password confirmation for sensitive settings flows          |
| `moveApplicationStageAction`      | `src/lib/hiring/ui-actions.ts`             | Hiring domain enforces `hris.hiring.application.manage` or assigned scope |
| `setLocale`                       | `src/lib/i18n/locale-actions.ts`           | Reachable language switcher; validates `en`/`id` and writes cookie        |
| `endMyImpersonationAction`        | `src/lib/identity/actions.ts`              | Not used: no impersonation token, so no session can be started            |
| `updateSelfProfileAction`         | `src/lib/people/ui-actions.ts`             | `/me/profile` redirects `/403`; whitelisted self fields only              |
| `completeOnboardingTaskAction`    | `src/lib/people/ui-record-actions.ts`      | Out-of-scope screen; domain enforces `hris.onboarding.manage`             |
| `waiveOnboardingTaskAction`       | `src/lib/people/ui-record-actions.ts`      | Out-of-scope screen; domain enforces `hris.onboarding.waive`              |
| `generateOnboardingTasksAction`   | `src/lib/people/ui-record-actions.ts`      | Out-of-scope screen; domain enforces `hris.onboarding.manage`             |
| `assignPeerReviewersAction`       | `src/lib/performance/ui-actions.ts`        | Out-of-scope screen; performance service enforces cycle/assessment tokens |
| `computeGapsAction`               | `src/lib/performance/ui-actions.ts`        | Out-of-scope screen; competency service enforces gap permissions          |
| `createExportDownloadTokenAction` | `src/lib/reporting/ui-actions.ts`          | Reachable from `/exports`; export service checks ownership and permission |
| `updateProfileAction`             | `src/lib/settings/actions.ts`              | Reachable from `/settings/profile`; actor-scoped profile update           |
| `markNotificationReadAction`      | `src/app/(app)/notifications/actions.ts`   | Reachable from `/notifications`; recipient ownership checked              |
| `markAllNotificationsReadAction`  | `src/app/(app)/notifications/actions.ts`   | Reachable from `/notifications`; marks only actor's notifications         |

:::

## Out-of-scope and 403 boundaries {#tenant-admin-boundaries}

::: table {#tbl-ta-boundaries caption="Where the Tenant Admin meets a boundary"}

| Situation                                                 | Result                                                                             |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| No session cookie or expired session                      | Redirect to `/login?next=…` by `proxy.ts` and `requireActor`                       |
| Missing page permission token                             | Page guard calls `redirect("/403")`                                                |
| Direct `/approvals` or `/organization?tab=positions`      | Redirect to `/403` (missing approval / position token)                             |
| Record in another tenant (for example `TCN` or `TCL`)     | `TENANT_SCOPE_VIOLATION` or fail-closed empty list                                 |
| Record in a company outside resolved scope                | `FORBIDDEN_SCOPE`; list returns only scoped rows                                   |
| Granting `GROUP` scope from the access dialog             | `errors.forbidden` (actor has no `GROUP` scope)                                    |
| Editing a system role                                     | Edit/Delete controls hidden; server returns `immutableRole`                        |
| Deleting `LEAVE_HR_HEAD` while assigned to a user         | Delete button disabled (`deleteInUse`); server returns `roleInUse`                 |
| Assigning a role to own account                           | `SELF_ESCALATION_FORBIDDEN`                                                        |
| Editing, suspending or revoking a `PLATFORM_ADMIN` target | `errors.forbidden` (action is refused server-side)                                 |
| Assigning role `HRIS-ROLE-001`                            | `errors.forbidden`                                                                 |
| Candidate portal account calling an internal page         | `FORBIDDEN_SCOPE` (`Candidate accounts cannot access internal endpoints`)          |
| Tenant Admin session calling a candidate-only endpoint    | `403 FORBIDDEN_SCOPE` (`Candidate portal requires a candidate account`)            |
| Tenant Admin session calling a public read endpoint       | `200` (for example `GET /api/v1/public/STC/vacancies` returns the empty OPEN list) |
| Unknown role id or report key                             | `notFound()` renders the 404 page                                                  |
| Public career route with unknown tenant or non-OPEN job   | 404 (`NOT_FOUND`) or `notFound()` page                                             |
| Malformed public slug such as `/careers/foo.bar`          | Proxy redirects **307** to `/login?next=…` when no session cookie                  |
| Unknown configuration area or master type                 | 422 `VALIDATION_FAILED` (field identifies the invalid parameter)                   |
| Missing permission on an API route                        | JSON `403` with `FORBIDDEN_SCOPE` and `X-Request-Id`                               |

:::
