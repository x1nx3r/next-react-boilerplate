# HR Head role overview {#hr-head-overview}

The **HR Head** account in STC HRIS is a company-scoped people-operations account that combines the full **HR Admin** system role (`HRIS-ROLE-003`, seeded name `HRD / HR Admin`) with the tenant-scoped **Leave HR Head** role (`LEAVE_HR_HEAD`). The account therefore performs the complete HR Admin remit in the seeded `COMPANY` scope and is additionally addressable by the `HR_HEAD` leave-approval tier in the workflow engine. Because the primary system role is `HRIS-ROLE-003`, the application shell and dashboard role badge read **`HRD / HR Admin`** even though the signed-in user is **HR Head** (`hr.head@example.com`).

## Role facts and demo account {#hr-head-facts}

::: table {#hr-head-role-facts caption="HR Head identity, demo account and default scope"}

| Fact                      | Value                                                                      |
| ------------------------- | -------------------------------------------------------------------------- |
| System role code          | `HRIS-ROLE-003` (`HRD / HR Admin`, system role, default `COMPANY` scope)   |
| Tenant role code          | `LEAVE_HR_HEAD` (`Leave HR Head`, tenant-scoped custom role)               |
| Role assignment union     | `HRIS-ROLE-003` + `LEAVE_HR_HEAD`                                          |
| Demo account              | `hr.head@example.com`                                                      |
| Demo password             | `password`                                                                 |
| Account type              | `HRD`                                                                      |
| Default access scope      | `COMPANY`                                                                  |
| Seeded employee code      | `STC-00012`                                                                |
| Seeded job title          | `HR Head`                                                                  |
| Role badge shown in UI    | `HRD / HR Admin` (the primary system role label)                           |
| Granted permission tokens | 55 unique tokens (see [the permission matrix](#hr-head-permission-matrix)) |

:::

Sign in with `hr.head@example.com` and the shared demo password `password`. The account is linked to the seeded employee record for **HR Head** (`Employee code STC-00012`; job title `HR Head`), so self-service screens such as **My profile**, **My attendance** and **My leave** resolve a real employee. The access scope is `COMPANY`: records in the seeded STC company are visible; records from another company or tenant return `/403` or not found.

::: callout {type="note" title="Two role assignments, one effective permission set"}

`LEAVE_HR_HEAD` contains only the single permission `hris.leave.approve`. The system role `HRIS-ROLE-003` already contains `hris.leave.approve` plus 54 other tokens (55 unique tokens in total). The session resolves permissions as the union of every effective role assignment, so the HR Head's effective permission set is exactly the 55-token HR Admin set — the tenant role adds eligibility for the `LEAVE_HR_HEAD` workflow approver lookup, not an extra token.

:::

## What this manual covers {#hr-head-what-it-covers}

The manual is organised around the screens and actions reachable with `HRIS-ROLE-003` + `LEAVE_HR_HEAD` at base version `W9.0`:

- [Role overview](#hr-head-overview) — responsibilities, role-assignment union, scope and boundaries.
- [Screen and field reference](#hr-head-screens) — field-by-field behaviour of every reachable screen and dialog.
- [Pages, actions and permission matrix](#hr-head-pages-and-actions) — navigation map, coverage matrix, server actions, API-only capabilities and gaps.
- [Workflows and cross-module handoffs](#hr-head-workflows) — step-by-step daily tasks, leave approval scope, delegation, notification and audit effects.
- [Troubleshooting, validation and errors](#hr-head-troubleshooting) — error codes, remediation, empty states, 403 and FAQ.
- [Role glossary](#hr-head-glossary) and [index](#hr-head-index).

Shared chapters cover the common ground: [How to use this manual](#how-to-use), [Logging in](#login), [Navigation and permission model](#navigation-and-permissions), [Common errors](#common-errors), [Screenshot and annotation conventions](#screenshot-conventions) and the [shared glossary](#glossary).

## HR Head versus HR Admin {#hr-head-vs-hr-admin}

::: table {#hr-head-vs-hr-admin-table caption="Seeded HR Head and HR Admin accounts compared"}

| Aspect                          | HR Head (`hr.head@example.com`)                                  | HR Admin (`hrd@example.com`)           |
| ------------------------------- | ---------------------------------------------------------------- | -------------------------------------- |
| System role                     | `HRIS-ROLE-003` (`HRD / HR Admin`)                               | `HRIS-ROLE-003` (`HRD / HR Admin`)     |
| Additional tenant role          | `LEAVE_HR_HEAD` (`Leave HR Head`, tenant STC)                    | None                                   |
| Effective permission tokens     | 55 unique (`hris.leave.approve` present in both roles)           | 55 unique                              |
| UI role badge and dashboard     | `HRD / HR Admin` (primary label); user name `HR Head`            | `HRD / HR Admin`; user name `HR Admin` |
| Seeded employee / job title     | `STC-00012` / `HR Head`                                          | `STC-00003` / `HR Generalist`          |
| Reachable pages / actions       | 36 coverage pages, 48 coverage actions (same as HR Admin)        | 36 coverage pages, 48 coverage actions |
| Leave approval tiers            | Resolves `hrd` (`HRIS-ROLE-003`) and `hr_head` (`LEAVE_HR_HEAD`) | Resolves `hrd` (`HRIS-ROLE-003`)       |
| Attendance correction decisions | Allowed (`hris.attendance.correction.approve` + `.admin`)        | Allowed (same two tokens held)         |

:::

::: callout {type="warning" title="The seeded HR Head is not an approve-only account"}

The tenant role `LEAVE_HR_HEAD` is described in the registry as a leave approver role, but the seeded `hr.head@example.com` account also holds the full `HRIS-ROLE-003` system role. In the fresh seeded database the HR Head therefore **can** decide attendance corrections (`hris.attendance.correction.approve`, `/corrections/[correctionId]/decision`, approvals), create and apply bulk corrections (`hris.attendance.correction.admin`, `/corrections/bulk`), and manage people, organisation, attendance, leave policy, performance and reports exactly like HR Admin. Only a separately provisioned user whose sole role is `LEAVE_HR_HEAD` would hold `hris.leave.approve` alone (1 token) and lack attendance-correction, leave-read and other HR tokens; that is **not** the seeded HR Head demo account. See [LEAVE_HR_HEAD and leave approval scope](#hr-head-leave-scope) for how the tier is resolved.

:::

## Leave HR Head role and leave approval scope {#hr-head-leave-scope}

The leave approval chain is built from the tenant configuration `LEAVE.approval_tiers` (`src/lib/attendance/leave-request-policy.ts`). Allowed tier values are `MANAGER`, `HRD` and `HR_HEAD`; the seeded default is `["MANAGER", "HRD"]` (also seeded into the active `LEAVE_REQUEST` workflow definition as sequential `manager` and `hrd` steps with `allowSelfApproval: false`).

::: table {#hr-head-leave-tiers-table caption="Leave approval tier mapping and HR Head eligibility"}

| Config value | Step key  | Approver source                                                                                 | SLA / escalation          | HR Head eligibility                                    |
| ------------ | --------- | ----------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------ |
| `MANAGER`    | `manager` | Requester's primary reporting manager (reporting assignment, resolved to active tenant user)    | 48 h                      | Only if HR Head is the requester's primary manager     |
| `HRD`        | `hrd`     | `ROLE` → `HRIS-ROLE-003` (active tenant users with an effective assignment in instance company) | 72 h, escalate after 96 h | Yes — HR Head holds `HRIS-ROLE-003` in the STC company |
| `HR_HEAD`    | `hr_head` | `ROLE` → `LEAVE_HR_HEAD` (active tenant users with an effective tenant-role assignment)         | 72 h                      | Yes — HR Head is the seeded holder of `LEAVE_HR_HEAD`  |

:::

- Steps run sequentially in the configured order. An empty `approval_tiers` list produces zero steps and the workflow engine auto-approves immediately; an unknown tier value fails leave setup/submission with `approval_tiers_invalid`.
- Changing `LEAVE.approval_tiers` requires `hris.config.manage` (`POST /api/v1/config`, area `LEAVE`, key `approval_tiers`). HR Head does not hold `hris.config.manage`; Tenant Admin (`HRIS-ROLE-002`) or Platform Admin (`HRIS-ROLE-001`) configures it. On the next leave submission the active `LEAVE_REQUEST` definition is synchronised and audited as `WORKFLOW_DEFINITION_UPDATED` with reason `leave_approval_tiers_sync`.
- Leave requests are created by the requester (not by HR Head: `hris.leave.request` is **not** held). HR Head can read balances and requests (`hris.leave.read`), decide assigned leave tasks (`hris.leave.approve`), override/cancel with a reason (`hris.leave.override`), and manage leave types and balance adjustments through the API (`hris.leave.policy.manage`, `hris.leave.balance.adjust`).
- Approver lookup excludes the requester when `allowSelfApproval` is false; the workflow engine refuses a self-approval attempt with `SELF_APPROVAL_FORBIDDEN`. The seeded HR Head can therefore approve a colleague's leave but not their own.
- In `/approvals` and `/approvals/[id]` the current step is labelled **Manager**, **HRD** or **HR Head**; the HR Head sees leave tasks assigned to their user ID directly or through an active delegation, and correction tasks assigned the same way. The `/approvals` list only renders `LEAVE_REQUEST` and `ATTENDANCE_CORRECTION` workflow types even though the approval nav permission list also includes development-plan and payroll-run approval tokens.

## Approval delegation and coverage {#hr-head-approval-delegation}

- **Acting as delegate (allowed).** HR Head does not hold `hris.workflow.delegate`, so cannot create or end delegations (`POST/DELETE /api/v1/delegations*` returns `FORBIDDEN_SCOPE`/`/403`). Another approver that holds the delegate permission can create an active delegation to the HR Head user. While the delegation window is active (`startsAt <= now < endsAt`) and `active = true`, tasks assigned to the delegator appear in the HR Head's `/approvals` pending list, the detail page is visible through `getWorkflowInstance`, and a decision is recorded with `delegatedFromUserId` set in the approval action metadata. If more than one delegated pending task would match without a direct task assignment, leave decision fails with `CONFLICT_STATE` (`taskId: "ambiguous"`); a direct task assignment takes precedence.
- **Workflow visibility.** `getWorkflowInstance` allows the requester, any assigned task holder or active delegate, and actors holding `hris.workflow.config` or `hris.audit.read`. HR Head holds both, so an HR Head who knows a workflow instance ID can read its detail in the same tenant; the decision form still requires a pending task assigned to the HR Head (directly or by delegation) plus the matching approval token.
- **Delegation audit.** Creating and ending delegations writes `WORKFLOW_DELEGATION_CREATED` and `WORKFLOW_DELEGATION_ENDED` audit events; those calls are made by the delegator (or an actor with `hris.workflow.delegate`), not by the HR Head. `findActiveDelegation` requires exact tenant, delegator, delegate and active time window.
- **Coverage limits.** The seeded database has no workflow instances, no leave requests and no attendance corrections, so `/approvals` is empty until a requester submits a request or a manager/HRD decides one. HR Head cannot create a leave request to seed one (`hris.leave.request` absent); use a user with `hris.leave.request` (for example `employee@example.com`) or the leave API, or submit an attendance correction from `/me/attendance/corrections` or `/attendance/corrections`.

## What the HR Head can do {#hr-head-can-do}

::: table {#hr-head-capabilities caption="HR Head capabilities by module"}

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

## What the HR Head cannot do {#hr-head-cannot-do}

The following boundaries are enforced by page guards, server actions and permission checks. Each links to the relevant explanation in [pages and actions](#hr-head-pages-and-actions) and [troubleshooting](#hr-head-troubleshooting).

- **No identity administration.** The role does not hold `hris.identity.user.read`, `hris.identity.role.read` or `hris.identity.access.manage`. `/admin/users`, `/admin/roles`, `/admin/roles/[id]` and `/admin/access` redirect to `/403`. The dashboard therefore renders the personal fallback rather than user statistics, and the tenant role `LEAVE_HR_HEAD` cannot be edited from the HR Head session.
- **No hiring screens.** The role holds only `hris.hiring.convert`; it lacks `hris.hiring.vacancy.read`, `hris.hiring.candidate.read` and `hris.hiring.application.manage`. Every `/hiring/*` page redirects to `/403`. Conversion is available only through the permission-checked API endpoint `POST /api/v1/hiring/applications/[applicationId]/convert` (and the unreachable candidate-detail UI). The public tenant career portal is documented in [the route and API audit](#hr-head-route-api-audit).
- **No payroll periods, runs or adjustments.** The role can read payslips but lacks `hris.payroll.period.read`, `hris.payroll.run.read`, `hris.payroll.run.execute`, `hris.payroll.run.approve`, `hris.payroll.adjustment.read` and `hris.payroll.adjust`. `/payroll`, `/payroll/adjustments` and `/payroll/runs/[id]` redirect to `/403`, and payroll-run approvals cannot be decided from `/approvals`.
- **No self-service leave submission.** The role lacks `hris.leave.request`, so the **Request leave** button is hidden and `/me/leave/new` redirects to `/403`. Existing own requests are still listed on `/me/leave`; cancellation is available through `hris.leave.override` with a reason where required.
- **No workflow delegation or workflow cancellation token.** `hris.workflow.delegate`, `hris.workflow.cancel` and `hris.workflow.force_close` are not held. HR Head cannot create or end delegations through the API and cannot cancel or force-close non-leave workflows unless they are the requester; leave workflows can still be cancelled with `hris.leave.override` (or as requester). `hris.workflow.config` **is** held, so workflow definitions are configurable through `GET/POST /api/v1/workflow-definitions` only (no UI).
- **No attendance-policy or employee-purge screen.** `hris.attendance.policy.manage` and `hris.employee.purge` are granted in the registry but no page or server action in this build exposes them.
- **No impersonation, platform or tenant administration.** Those permissions belong to other roles; no impersonation banner or platform screens are shown to this account.
- **No 403 screenshot through the capture harness.** The harness intentionally aborts when a page redirects to `/403`; the 403 page is documented in text and the boundaries table instead.

::: callout {type="note" title="Scope is not the same as permission"}

Holding a permission token does not override the `COMPANY` access scope. A record outside the scoped company or tenant returns `/403` or `not found` even when the page guard passes. See [scope and 403](#navigation-and-permissions).

:::
