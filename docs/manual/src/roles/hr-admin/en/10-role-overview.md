# HR Admin role overview {#hr-admin-overview}

The **HR Admin** (also labelled **HRD / HR Admin**) is the company-level people-operations role in STC HRIS. An HR Admin maintains the employee record from hire to exit, keeps organisation and master data accurate, administers attendance and leave, runs performance and development cycles, reads payslips and reports, and reviews the approvals assigned to them. The role is deliberately broad inside one company but does not cross into tenant administration, platform administration or hiring ownership.

## Role facts and demo account {#hr-admin-facts}

::: table {#hr-admin-role-facts caption="HR Admin identity, demo account and default scope"}

| Fact                      | Value                                                         |
| ------------------------- | ------------------------------------------------------------- |
| Role code                 | `HRIS-ROLE-003`                                               |
| Seeded role name          | `HRD / HR Admin`                                              |
| Demo account              | `hrd@example.com`                                             |
| Demo password             | `password`                                                    |
| Account type              | `HRD`                                                         |
| Default access scope      | `COMPANY`                                                     |
| Seeded employee code      | `STC-00003`                                                   |
| Seeded job title          | `HR Generalist`                                               |
| Granted permission tokens | 55 (see [the permission matrix](#hr-admin-permission-matrix)) |

:::

Sign in with `hrd@example.com` and the shared demo password `password`. The account is linked to a seeded employee record (`Employee code STC-00003`), so self-service screens such as **My profile**, **My attendance** and **My leave** show real seeded data. The access scope is `COMPANY`: records in the seeded STC company are visible, records outside the company or tenant are rejected with `/403` or `not found`.

## What this manual covers {#hr-admin-what-it-covers}

The manual is organised around the screens and actions reachable with `HRIS-ROLE-003` at base version `W9.0`:

- [Role overview](#hr-admin-overview) — responsibilities, scope and boundaries.
- [Screen and field reference](#hr-admin-screens) — field-by-field behaviour of every reachable screen and dialog.
- [Pages, actions and permission matrix](#hr-admin-pages-and-actions) — navigation map, coverage matrix, server actions, API-only capabilities and gaps.
- [Workflows and cross-module handoffs](#hr-admin-workflows) — step-by-step daily tasks, notification and audit effects.
- [Troubleshooting, validation and errors](#hr-admin-troubleshooting) — error codes, remediation, empty states, 403 and FAQ.
- [Role glossary](#hr-admin-glossary) and [index](#hr-admin-index).
- [Public career-portal routes](#hr-admin-careers-portal) — `/careers/[tenant]` pages reachable without `HRIS-ROLE-003` permissions (public list and candidate-only profile area).

Shared chapters cover the common ground: [How to use this manual](#how-to-use), [Logging in](#login), [Navigation and permission model](#navigation-and-permissions), [Common errors](#common-errors), [Screenshot and annotation conventions](#screenshot-conventions) and the [shared glossary](#glossary).

## What the HR Admin can do {#hr-admin-can-do}

::: table {#hr-admin-capabilities caption="HR Admin capabilities by module"}

| Module         | Reachable capability                                                                                                    | Key permissions                                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home           | Personal dashboard fallback with profile, role, status and security summary                                             | authenticated user                                                                                                                                                 |
| People         | Directory search, employee profile, edit, timeline events, documents and onboarding                                     | `hris.employee.read`, `hris.employee.create`, `hris.employee.update`, `hris.timeline.read`, `hris.document.*`, `hris.onboarding.*`, `hris.event.create`            |
| Organisation   | Organisation tree, positions and master data with create/edit/archive                                                   | `hris.org.*`, `hris.position.*`, `hris.master.*`, `hris.assignment.manage`                                                                                         |
| Attendance     | Sites, shifts, schedules, computed days, exceptions, corrections, bulk corrections and decisions                        | `hris.attendance.read`, `hris.attendance.site.manage`, `hris.attendance.schedule.manage`, `hris.attendance.correction.admin`, `hris.attendance.correction.approve` |
| Leave          | Read balances and requests; approve, return, reject, override and cancel; policy and balance administration through API | `hris.leave.read`, `hris.leave.approve`, `hris.leave.override`, `hris.leave.policy.manage`, `hris.leave.balance.adjust`                                            |
| Me             | My profile self-service edits; own attendance punch, history, correction requests and leave view/cancel; own payslips   | `hris.self.read`, `hris.self.update`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                                                       |
| Work           | Approvals centre for leave and attendance tasks; notifications                                                          | `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`                                                                         |
| Payroll        | Payslip list, detail and printable view only                                                                            | `hris.payroll.payslip.read`, `hris.salary.view`, `hris.statutory.view`                                                                                             |
| Performance    | Cycles, goals, assessments, calibration, competency frameworks/mappings/gaps, development plans and career paths        | `hris.performance.*`, `hris.competency.*`, `hris.developmentplan.*`, `hris.careerpath.manage`, `hris.talent.review`                                                |
| Reports        | Report catalog, report runs, saved views, exports and export downloads                                                  | `hris.report.view`, `hris.report.export`, `hris.export`, `hris.audit.read`                                                                                         |
| Administration | Read-only audit log                                                                                                     | `hris.audit.read`                                                                                                                                                  |
| Settings       | Own profile, password, appearance and two-factor security                                                               | authenticated user                                                                                                                                                 |

:::

## What the HR Admin cannot do {#hr-admin-cannot-do}

The following boundaries are enforced by page guards and server actions. Each links to the relevant explanation in [pages and actions](#hr-admin-pages-and-actions) and [troubleshooting](#hr-admin-troubleshooting).

- **No identity administration.** The role does not hold `hris.identity.user.read`, `hris.identity.role.read` or `hris.identity.access.manage`. `/admin/users`, `/admin/roles`, `/admin/roles/[id]` and `/admin/access` redirect to `/403`. The dashboard therefore renders the personal fallback rather than the user statistics dashboard.
- **No hiring screens.** The role holds only `hris.hiring.convert`; it lacks `hris.hiring.vacancy.read`, `hris.hiring.candidate.read` and `hris.hiring.application.manage`. Every `/hiring/*` page redirects to `/403`. Conversion is available only through the API endpoint `POST /api/v1/hiring/applications/[applicationId]/convert` (and the unreachable candidate-detail UI). The public tenant career portal (`/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`) is reachable outside the HRIS role permissions and is documented in [public career-portal routes](#hr-admin-careers-portal).
- **No payroll periods, runs or adjustments.** The role can read payslips but lacks `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.run.execute`, `hris.payroll.adjustment.read` and `hris.payroll.adjust`. `/payroll`, `/payroll/adjustments` and `/payroll/runs/[id]` redirect to `/403`.
- **No self-service leave submission.** The role lacks `hris.leave.request`, so the **Request leave** button is hidden and `/me/leave/new` redirects to `/403`. Existing own requests are still listed on `/me/leave`; cancellation is available through `hris.leave.override` with a reason where required.
- **No attendance-policy or employee-purge screen.** `hris.attendance.policy.manage` and `hris.employee.purge` are granted in the registry but no page or server action in this build exposes them.
- **No workflow configuration UI.** `hris.workflow.config` exists but no UI route is mapped; workflow definitions are only reachable through the API.
- **No impersonation, platform or tenant administration.** Those permissions belong to other roles; no impersonation banner or platform screens are shown to this account.
- **No 403 screenshot through the capture harness.** The harness intentionally aborts when a page redirects to `/403`; the 403 page is documented in text and the boundaries table instead.

::: callout {type="note" title="Scope is not the same as permission"}
Holding a permission token does not override the `COMPANY` access scope. A record outside the scoped company or tenant returns `/403` or `not found` even when the page guard passes. See [scope and 403](#navigation-and-permissions).
:::
