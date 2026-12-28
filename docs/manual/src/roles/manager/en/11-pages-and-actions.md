# Pages, navigation and actions {#manager-pages-and-actions}

This chapter is the coverage matrix for `HRIS-ROLE-007`. It was generated from `node scripts/manual/coverage.mjs --role manager` (15 granted permission tokens, 20 navigation entries counted by coverage — 16 live main-sidebar items plus 4 settings-page links —, 30 reachable pages of which 10 are direct-guard pages not linked from the sidebar, and 12 reachable token-guarded server actions) and verified against the live seeded application on 1 January 2026 (Asia/Jakarta).

## Sidebar map {#manager-sidebar-map}

The main sidebar is rendered by `src/components/app-shell/app-sidebar.tsx` using `filterNavGroups(navGroups)` from `src/config/navigation.ts`. Manager sees **seven sidebar groups and 16 items**; the Hiring and Administration groups are absent because none of their items match a granted token. The four settings links are **not** part of the main sidebar: `src/components/settings/settings-nav.tsx` renders them as `SettingsNav` inside the `/settings` layout, and the dashboard offers **Profile**, **Password** and **Security** shortcuts. `coverage.mjs` reports 20 navigation entries because it also counts `settingsNavItems`.

::: table {#tbl-manager-sidebar caption="Main sidebar groups and items visible to Manager"}

| Group       | Item           | Href                       | Permission rule                                                                                                               |
| ----------- | -------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Home        | Dashboard      | `/dashboard`               | session only                                                                                                                  |
| People      | Directory      | `/people`                  | `hris.employee.read`                                                                                                          |
| People      | Attendance     | `/attendance`              | `hris.attendance.read`                                                                                                        |
| Me          | My profile     | `/me/profile`              | `hris.self.read`                                                                                                              |
| Me          | My attendance  | `/me/attendance`           | `hris.attendance.read` OR `hris.self.read` (page guard `hris.attendance.read`)                                                |
| Me          | My leave       | `/me/leave`                | `hris.leave.read`                                                                                                             |
| Me          | My payslips    | `/me/payslips`             | `hris.self.read` AND `hris.payroll.payslip.read`                                                                              |
| Work        | Approvals      | `/approvals`               | any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` |
| Work        | Notifications  | `/notifications`           | session only                                                                                                                  |
| Payroll     | Payslips       | `/payroll/payslips`        | `hris.payroll.payslip.read`                                                                                                   |
| Performance | My performance | `/performance/my`          | `hris.performance.cycle.read`                                                                                                 |
| Performance | Team reviews   | `/performance/team`        | (`hris.performance.assessment.manager` OR `hris.performance.goal.manage`) AND `hris.performance.cycle.read`                   |
| Performance | Competency     | `/performance/competency`  | any of `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`                       |
| Performance | Development    | `/performance/development` | `hris.developmentplan.manage`                                                                                                 |
| Performance | Career         | `/performance/career`      | `hris.performance.cycle.read` OR `hris.careerpath.manage`                                                                     |
| Reports     | Reports        | `/reports`                 | `hris.report.view`                                                                                                            |

:::

The top bar also exposes the sidebar toggle, the notification bell and the language switcher. The four settings links (`/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`) are reached from the `SettingsNav` inside `/settings/*` and from the dashboard shortcuts, not from the main sidebar. The sidebar header shows the app name and the signed-in role label, and the sidebar footer holds the account menu.

## Permission matrix {#manager-permission-matrix}

`HRIS-ROLE-007` grants 15 tokens. The label column reproduces the canonical registry text from `src/lib/identity/permission-registry.ts`.

::: table {#tbl-manager-permissions caption="Granted permission tokens, registry labels and enforcement points"}

| Token                                 | Registry label                                          | Enforced on                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `hris.employee.read`                  | directory, profile, timeline reads in scope             | `/people`, `/people/[id]`, employee directory report                                                                         |
| `hris.self.read`                      | read own profile                                        | `/me/profile`, `/me/payslips`, My attendance link                                                                            |
| `hris.self.update`                    | update whitelisted self-service fields                  | `/me/profile` editable fields and `updateSelfProfileAction`                                                                  |
| `hris.timeline.read`                  | read employee timeline in scope                         | Person detail Timeline tab                                                                                                   |
| `hris.attendance.read`                | read attendance events/days/history in scope            | `/attendance`, `/attendance/days`, `/attendance/exceptions`, `/attendance/corrections`, `/me/attendance`; attendance reports |
| `hris.attendance.correction.approve`  | approve/reject attendance corrections                   | Approval detail correction decision form, `/corrections/[correctionId]/decision`, Approvals, `decideCorrectionAction`        |
| `hris.leave.read`                     | read leave requests and balances in scope               | `/me/leave`, leave balances and leave recap reports                                                                          |
| `hris.leave.approve`                  | approve/reject leave (tier steps)                       | Approval detail leave decision form, Approvals link, `decideLeaveAction`                                                     |
| `hris.performance.cycle.read`         | read cycles                                             | `/performance/my`, `/performance/team`, `/performance/career`, performance reports                                           |
| `hris.performance.goal.manage`        | set goals and weights for employees                     | Team reviews goal controls, `setGoalsAction`, `changeGoalTargetAction`                                                       |
| `hris.performance.assessment.manager` | submit manager assessments for direct reports           | Team reviews Assess and peer review controls, `submitManagerAssessmentAction`, `assignPeerReviewersAction`                   |
| `hris.competency.gap.read`            | read competency gaps                                    | `/performance/competency` Gap results tab, competency gap report, `computeGapsAction` guard (mapping manage OR gap read)     |
| `hris.developmentplan.manage`         | create and update development plans                     | `/performance/development`, plan create/update/submit/close actions                                                          |
| `hris.report.view`                    | view reports in scope                                   | `/reports`, `/reports/[key]`, `/exports` first check, saved-view actions                                                     |
| `hris.payroll.payslip.read`           | read payslips in scope (own/team/company by data scope) | `/me/payslips`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                              |

:::

Tokens the role does **not** hold are equally important: no `hris.identity.*`, `hris.audit.read`, `hris.org.read`, `hris.employee.create/update`, `hris.document.*`, `hris.onboarding.*`, `hris.attendance.site.manage`, `hris.attendance.schedule.manage`, `hris.attendance.correction.admin`, `hris.leave.request`, `hris.leave.override`, `hris.salary.view`, `hris.statutory.view`, `hris.payroll.run.*`, `hris.performance.cycle.manage`, `hris.performance.assessment.self`, `hris.performance.assessment.peer`, `hris.performance.calibrate`, `hris.competency.framework.manage`, `hris.competency.mapping.manage`, `hris.careerpath.manage`, `hris.report.export`, `hris.export`, `hris.hiring.*` or `hris.identity.impersonate`.

## Reachable pages {#manager-reachable-pages}

Coverage reports 30 reachable routes. The **Live result** column records the behaviour verified against the seeded application.

::: table {#tbl-manager-reachable-pages caption="Reachable pages for Manager with guard and live behaviour"}

| Route                                  | Group  | Guard                                     | Via         | Live result                                                                             |
| -------------------------------------- | ------ | ----------------------------------------- | ----------- | --------------------------------------------------------------------------------------- |
| `/approvals`                           | app    | —                                         | nav         | 200; empty assigned-task list                                                           |
| `/approvals/[id]`                      | app    | `hris.leave.approve` (coverage; see note) | guard       | unknown id 404; workflow visibility check; leave/correction decision form when assigned |
| `/attendance`                          | app    | `hris.attendance.read`                    | nav + guard | 200; Sites, Shifts and Schedules read-only                                              |
| `/attendance/corrections`              | app    | `hris.attendance.read`                    | guard       | 200; submission form and empty request list                                             |
| `/attendance/days`                     | app    | `hris.attendance.read`                    | guard       | 200; filters and empty day list                                                         |
| `/attendance/exceptions`               | app    | `hris.attendance.read`                    | guard       | 200; filters and empty exception list                                                   |
| `/corrections/[correctionId]/decision` | app    | `hris.attendance.correction.approve`      | guard       | unknown id 404; pending in-scope correction renders decision form                       |
| `/dashboard`                           | app    | `hris.identity.user.read`                 | nav         | 200; personal fallback because the token is not granted                                 |
| `/exports`                             | app    | `hris.report.view`                        | guard       | redirects `/403`; page also requires report.export OR audit.read                        |
| `/me/attendance`                       | app    | `hris.attendance.read`                    | nav + guard | 200; own punch, empty history, own leave quota                                          |
| `/me/leave`                            | app    | `hris.leave.read`                         | nav + guard | 200; own balances and empty requests                                                    |
| `/me/payslips`                         | app    | `hris.payroll.payslip.read`               | nav + guard | 200; empty own payslips                                                                 |
| `/me/profile`                          | app    | `hris.self.read`                          | nav + guard | 200; own summary and editable self-service fields                                       |
| `/notifications`                       | app    | —                                         | nav         | 200; empty inbox                                                                        |
| `/payroll/payslips`                    | app    | `hris.payroll.payslip.read`               | nav + guard | 200; own-scope payslips empty                                                           |
| `/payroll/payslips/[id]`               | app    | `hris.payroll.payslip.read`               | guard       | unknown id 404; non-own id 403                                                          |
| `/payslips/[id]`                       | public | `hris.payroll.payslip.read`               | guard       | unknown id 404; printable payslip for own id only                                       |
| `/people`                              | app    | `hris.employee.read`                      | nav + guard | 200; one direct report (`STC-00008`)                                                    |
| `/people/[id]`                         | app    | `hris.employee.read`                      | guard       | direct report 200; any other employee or own id 403                                     |
| `/performance/career`                  | app    | `hris.careerpath.manage`                  | nav         | 200 via `hris.performance.cycle.read`; readiness and empty paths                        |
| `/performance/competency`              | app    | `hris.competency.gap.read`                | nav + guard | 200; Gap results only                                                                   |
| `/performance/development`             | app    | `hris.developmentplan.manage`             | nav + guard | 200; empty plans and New plan dialog                                                    |
| `/performance/my`                      | app    | `hris.performance.cycle.read`             | nav + guard | 200; no published cycles                                                                |
| `/performance/team`                    | app    | `hris.performance.cycle.read`             | nav + guard | 200; no published cycles; also needs goal.manage OR assessment.manager                  |
| `/reports`                             | app    | `hris.report.view`                        | nav + guard | 200; seven report cards                                                                 |
| `/reports/[key]`                       | app    | `hris.report.view`                        | guard       | seven in-scope keys 200; other definitions 403; unknown key 404                         |
| `/settings/appearance`                 | app    | —                                         | nav         | 200; theme, language and colour-theme controls                                          |
| `/settings/password`                   | app    | —                                         | nav         | 200; password form                                                                      |
| `/settings/profile`                    | app    | —                                         | nav         | 200; account profile form                                                               |
| `/settings/security`                   | app    | —                                         | nav         | 200; two-factor authentication card                                                     |

:::

::: callout {type="note" title="How the /approvals/[id] guard is reported"}
`coverage.mjs` reports the first permission token found in a page source as its guard, which is `hris.leave.approve` for `/approvals/[id]`. The live page uses `requireActor()` plus `getWorkflowInstance` visibility (requester, task assignee or active delegate, `hris.workflow.config`, or `hris.audit.read`); `hris.leave.approve` gates only the leave decision control and `hris.attendance.correction.approve` gates the correction decision control.
:::

## Reachable pages not linked from navigation {#manager-direct-pages}

Ten coverage routes are reachable by guard or link but are not sidebar items. Nine open from in-page links; `/exports` is covered by the first guard token but is refused by the live page guard.

::: table {#tbl-manager-direct-pages caption="Coverage routes outside the sidebar and how Manager reaches them"}

| Route                                  | Reached from                                                     | Live behaviour                                            |
| -------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- |
| `/approvals/[id]`                      | Review button on `/approvals`                                    | 404 for unknown id; detail when a task is assigned        |
| `/attendance/corrections`              | Attendance administration shortcut and `/attendance/days` link   | 200; own correction form and scoped request list          |
| `/attendance/days`                     | Attendance administration shortcut                               | 200; filters and empty list                               |
| `/attendance/exceptions`               | Attendance administration shortcut and exceptions page Back link | 200; filters and empty list                               |
| `/corrections/[correctionId]/decision` | Review link in correction list when a row is pending             | 404 for unknown id; decision form for pending correction  |
| `/exports`                             | none; coverage direct guard                                      | redirects `/403`; needs report.export or audit.read       |
| `/payroll/payslips/[id]`               | View action in payslip table when rows exist                     | 404 for unknown id; own id only; non-own 403              |
| `/payslips/[id]`                       | Print action and payslip detail Printable view                   | 404 for unknown id; printable own payslip                 |
| `/people/[id]`                         | Legal name link in Employee directory                            | direct report 200; other employees 403                    |
| `/reports/[key]`                       | Open report button in Reports catalog                            | seven reports 200; other report keys 403; unknown key 404 |

:::

## Pages coverage omits {#manager-coverage-omitted-pages}

Pages the static coverage report does not list as reachable for Manager are documented textually and deliberately have **no** manifest screenshots.

::: table {#tbl-manager-coverage-omitted caption="Coverage-omitted or guard-omitted pages relevant to Manager"}

| Route                        | Live result                                      | Why it is outside the coverage list                                            |
| ---------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `/me/attendance/corrections` | 200; own correction form and own correction list | Coverage lists the page as an unguarded page, not as a reachable route         |
| `/me/leave/new`              | redirects `/403`                                 | Requires `hris.leave.request`, which Manager does not hold                     |
| `/settings`                  | redirects `/settings/profile`                    | Redirect only; coverage lists it as an unguarded page with no permission token |
| `/403`                       | 200; Access denied page                          | Public error page, not an app route in the coverage list                       |
| `/login` and auth pages      | reachable signed out; sign-in flow               | Shared authentication pages covered by [Logging in](#login)                    |

:::

## Reachable server actions {#manager-server-actions}

Coverage lists 12 server actions whose permission check matches a granted token.

::: table {#tbl-manager-actions caption="Token-guarded server actions reachable for Manager"}

| Action                          | File                                | Permission held                       | What it does                                                         |
| ------------------------------- | ----------------------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `decideLeaveAction`             | `src/lib/attendance/me-actions.ts`  | `hris.leave.approve`                  | Approve, reject or return a leave request task assigned to the actor |
| `decideCorrectionAction`        | `src/lib/attendance/me-actions.ts`  | `hris.attendance.correction.approve`  | Approve, reject or return an attendance correction task              |
| `submitManagerAssessmentAction` | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.manager` | Save draft or submit a manager assessment for a direct report        |
| `setGoalsAction`                | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        | Set goals and weights for employees in the selected cycle            |
| `changeGoalTargetAction`        | `src/lib/performance/ui-actions.ts` | `hris.performance.goal.manage`        | Change a goal target with effective date and reason                  |
| `createDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Create a draft development plan, optionally submitting immediately   |
| `updateDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Update items on a draft development plan                             |
| `submitDevelopmentPlanAction`   | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Submit a draft development plan to the approval workflow             |
| `closeDevelopmentPlanAction`    | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`         | Close an active or completed plan with an evaluation note            |
| `createSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Save private current report filters as a view                        |
| `updateSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Rename or change visibility of an owned saved view                   |
| `deleteSavedViewAction`         | `src/lib/reporting/ui-actions.ts`   | `hris.report.view`                    | Delete an owned saved view                                           |

:::

### Unguarded and page-scoped actions reachable from Manager screens {#manager-unguarded-actions}

Coverage reports 16 exported actions without a permission-client wrapper. Nine are reachable from Manager screens because the service still enforces session, ownership, scope or an in-service permission check, one (`confirmPasswordAction`) is reachable only through the shared `/confirm-password` auth route, and six are not reachable for this role. Two additional page-inline actions (`submitCorrection` and `decideCorrection`) are reachable on Manager pages but are not counted by the static analyzer.

::: table {#tbl-manager-unguarded-actions caption="Unguarded server actions and page-scoped actions reachable for Manager"}

| Action                            | Trigger screen                         | Enforced by                                                                                       | Manager result                                          |
| --------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `submitCorrection` (inline)       | `/attendance/corrections` form         | Session; own employee; 7-day window; duplicate check; workflow                                    | Submits own correction; seeded list empty               |
| `decideCorrection` (inline)       | `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`; pending task ownership; not self                            | Decision recorded for assigned in-scope correction      |
| `createCorrectionAction`          | `/me/attendance/corrections` form      | Session; own employee; window; duplicate check                                                    | Submits own correction                                  |
| `cancelLeaveAction`               | `/me/leave` cancel dialog              | Session; own request; reason required when approved                                               | Available only when an own request exists; none seeded  |
| `updateSelfProfileAction`         | `/me/profile` Save changes             | Session; `hris.self.update`; whitelist `self_service_fields`                                      | Updates phone, address, emergency contact and education |
| `updateProfileAction`             | `/settings/profile` Save profile       | Session; validates name, email, phone and job title                                               | Updates own account profile                             |
| `setLocale`                       | Appearance language select and top bar | Session; writes `locale` cookie                                                                   | Switches EN and ID                                      |
| `markNotificationReadAction`      | `/notifications` Mark read             | Session; notification ownership; unread state                                                     | Marks own unread notification read                      |
| `markAllNotificationsReadAction`  | `/notifications` Mark all read         | Session; own unread notifications                                                                 | Marks all own notifications read                        |
| `computeGapsAction`               | `/performance/competency` Compute gaps | Session; any of `hris.competency.mapping.manage`, `hris.competency.gap.read`                      | Allowed; computes gaps for selected scope               |
| `assignPeerReviewersAction`       | `/performance/team` peer assignment    | Session; any of `hris.performance.cycle.manage`, `hris.performance.assessment.manager`; 360 cycle | Conditional on a published 360 cycle; none seeded       |
| `confirmPasswordAction`           | `/confirm-password` auth page          | Session; rate limit                                                                               | Shared auth helper; not linked from Manager screens     |
| `createExportDownloadTokenAction` | `/exports` download                    | Reporting mutation + export permission in service                                                 | Not reachable; `/exports` redirects 403                 |
| Onboarding task actions (3)       | `/people/[id]?tab=onboarding`          | Onboarding permissions in service                                                                 | Not reachable; tab redirects 403                        |
| `moveApplicationStageAction`      | hiring pipeline                        | Hiring permissions in service                                                                     | Not reachable; no Hiring navigation                     |
| `endMyImpersonationAction`        | impersonation banner                   | Session; impersonation record                                                                     | Not reachable; Manager cannot impersonate               |

:::

The punches on **My attendance** are not server actions: the browser posts multipart requests to `/api/v1/attendance/check-in` and `/api/v1/attendance/check-out`, which enforce session, own employee, geofence, photo and WFH rules. Password change and two-factor enable/verify/disable call Better Auth endpoints directly from the settings forms.

## Reports accessible to Manager {#manager-reports-matrix}

Seven report definitions pass the permission check for Manager. All use `formats: CSV, HTML` in the catalog, but the Export button is disabled because the role lacks `hris.report.export`; the message is **You need permission to request exports.**

::: table {#tbl-manager-reports caption="Reports visible to Manager, filters and seeded results"}

| Report                          | Key                               | Definition permission      | Filters                                                                                                      | Seeded rows | Notes                                                                                                                                                |
| ------------------------------- | --------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Employee directory              | `employee.directory`              | `hris.employee.read`       | Search, Organization unit ID, Status, Employment type ID                                                     | 1           | Masked alert lists Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone |
| Employee headcount              | `employee.headcount`              | `hris.report.view`         | Organization unit ID, Status, Employment type ID, Date, As of date, From, To, Year, Period year              | 1           | Row: 2026-01, ENG, Engineering, ACTIVE, FULL_TIME, Headcount 1                                                                                       |
| Attendance recap                | `attendance.recap`                | `hris.attendance.read`     | Employee ID, Employee, From, To, Start date, End date, Date from, Date to, Status                            | 0           | Empty state; no attendance days seeded                                                                                                               |
| Leave balances                  | `leave.balances`                  | `hris.leave.read`          | Employee ID, Employee, Leave type ID, Type, Year, Period year                                                | 3           | Direct report `STC-00008`: Annual 12, Sick 0, Unpaid 0                                                                                               |
| Leave recap                     | `leave.recap`                     | `hris.leave.read`          | Employee ID, Employee, Leave type ID, Type, Status, From, To, Start date, End date, Date from, Date to, Year | 0           | Empty state; no leave requests seeded                                                                                                                |
| Performance rating distribution | `performance.rating_distribution` | `hris.report.view`         | Cycle ID, Cycle, Organization unit ID, Company ID                                                            | 0           | Rating column is sensitive and gated by `hris.performance.cycle.read` (held)                                                                         |
| Competency gap                  | `performance.competency_gap`      | `hris.competency.gap.read` | Cycle ID, Cycle, Organization unit ID, Employee ID, Employee, Competency ID, Status                          | 0           | Empty state; no gaps seeded                                                                                                                          |

:::

Report detail column sets follow the catalog definition. In the seeded application only `employee.directory`, `employee.headcount` and `leave.balances` return rows; the remaining four render **No rows match these filters** with **Adjust the filters or clear them to see the scoped data again.** Other report keys (`payroll.summary`, `payroll.variance`, `hiring.pipeline`, `hiring.candidates`, `identity.access_review`, `audit.events`) redirect to `/403`; an unknown key renders the 404 page.

## Coverage gaps and how to read them {#manager-coverage-gaps}

::: table {#tbl-manager-coverage-gaps caption="Coverage gaps reported for Manager and their meaning"}

| Gap category                 | Coverage output                                                                                                                                                    | Meaning for this manual                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing role codes / seed    | none                                                                                                                                                               | `HRIS-ROLE-007` exists in the registry and `manager@example.com` exists in the seed                                                                     |
| Unknown tokens / missing nav | none                                                                                                                                                               | Every navigation token, page guard token and action token exists in the registry and every visible nav item has a route                                 |
| App pages without a token    | `/approvals`, `/me/attendance/corrections`, `/notifications`, `/settings`, `/settings/appearance`, `/settings/password`, `/settings/profile`, `/settings/security` | Session-only screens; mutations re-check actor, scope and ownership. Documented in [Screen and field reference](#manager-screens)                       |
| Actions without permission   | 16 actions listed above plus two page-inline actions                                                                                                               | 9 coverage actions and 2 inline actions are reachable through Manager screens; `confirmPasswordAction` is auth-only; 6 coverage actions are unreachable |
| Reachable pages not in nav   | 10 routes listed in [Direct pages](#manager-direct-pages)                                                                                                          | Reached through in-page links, except `/exports` which redirects 403                                                                                    |

:::

## Forbidden and out-of-scope surfaces {#manager-forbidden-list}

::: table {#tbl-manager-forbidden caption="Surfaces and actions outside Manager scope"}

| Surface or action                                               | Outcome                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/organization`                                                 | Not in navigation; guard requires `hris.org.read`; direct visit redirects `/403`                 |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit` | Not in navigation; identity/audit tokens absent                                                  |
| `/hiring/*`                                                     | Not in navigation; no vacancy, pipeline, candidate, interview or offer tokens                    |
| `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`        | Not reachable; payroll period, run and adjustment tokens absent                                  |
| `/people/new`                                                   | Guard `hris.employee.create` absent; direct visit redirects `/403`                               |
| `/people/[id]?tab=documents` and `?tab=onboarding`              | Tabs render for direct report but tab URL redirects `/403` (document/onboarding read absent)     |
| `/me/leave/new`                                                 | Guard `hris.leave.request` absent; redirects `/403`                                              |
| `/performance?` cycles list and `/performance/cycles/[id]`      | Cycle management tokens absent; redirects `/403`                                                 |
| `/performance/my?tab=self` and `?tab=peers`                     | Self/peer assessment tokens absent; tab redirects `/403`                                         |
| `/performance/competency?tab=frameworks` or `?tab=mappings`     | Framework/mapping manage tokens absent; tab redirects `/403`                                     |
| `/performance/career` New career path                           | Requires `hris.careerpath.manage`; header action hidden                                          |
| `/exports` and report Export                                    | `/exports` redirects `/403`; Export disabled with permission message                             |
| `/payroll/payslips/[other-id]` and `/payslips/[other-id]`       | Direct-report payslip is `FORBIDDEN_SCOPE` because payslips allow own or company-wide scope only |
| Another employee's profile through `/people/[id]`               | `FORBIDDEN_SCOPE` redirect to `/403`                                                             |
| Another approver's workflow task or another tenant's record     | `FORBIDDEN_SCOPE` or `TENANT_SCOPE_VIOLATION` (403) on detail and decision actions               |

:::

These boundaries are enforced server-side by `requirePermission`, `assertEmployeeInScope`, `employeeScopeWhere`, workflow task ownership and payslip scope checks; hiding a link is never the only control.
