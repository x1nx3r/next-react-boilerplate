# Manager role overview {#manager-overview}

The **Manager** is the line-management role of STC HRIS. It holds system role `HRIS-ROLE-007` with the default `DIRECT_REPORTS` access scope, so it can inspect the employees who report to the signed-in manager through an active PRIMARY reporting assignment, approve their leave and attendance corrections, run team performance and development work, read scoped reports, and use personal self-service. The role is deliberately narrower than HR Admin: it never becomes a company-wide directory, payroll officer, recruiter, identity administrator or auditor.

## Role facts and demo account {#manager-facts}

::: table {#tbl-manager-facts caption="Manager identity, demo account and default scope"}

| Fact                      | Value                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------- |
| Role id                   | `manager` (manual slice W9.7)                                                           |
| Role code                 | `HRIS-ROLE-007` — Manager                                                               |
| Account type              | `MANAGER`                                                                               |
| Demo account              | `manager@example.com` / password `password`                                             |
| Demo display name         | Engineering Manager                                                                     |
| Home tenant and company   | tenant `STC`, company `STC` (member of group STC Group)                                 |
| Default access scope      | `DIRECT_REPORTS` — company `STC`, effective 1 January 2024, no end date                 |
| Linked employee           | `STC-00007` — Engineering Manager, Engineering, Full Time, start 1 January 2024, Active |
| Direct reports in scope   | 1 active PRIMARY report: `STC-00008` — Software Engineer (`employee@example.com`)       |
| Granted permission tokens | 15 of 100 registered tokens (see [the permission matrix](#manager-permission-matrix))   |
| Base version              | `W9.0`                                                                                  |

:::

Sign in with `manager@example.com` and the shared demo password `password`. On success the application opens `/dashboard`. The account is active and holds one effective `DIRECT_REPORTS` scope row bound to the STC company. The scope resolves the manager's employee record from the sign-in email (`users.email` matched case-insensitively to `persons.personal_email` inside the tenant), then expands to every employee with an active PRIMARY `reporting_assignment` whose manager is that employee. In the seeded baseline that list contains exactly one person: `STC-00008` Software Engineer.

::: callout {type="note" title="Seeded demo data only"}

Every name, email, code, date and value in this manual comes from `prisma/seed.ts` and the fixed seeded dev database described in `docs/manual/README.md`. The seed creates 12 demo users, 12 roles, 100 permissions, 5 organisation units, 5 positions and 36 leave-balance rows, but no attendance events, leave requests, performance cycles, payslips or approvals. Empty lists in this manual are therefore the real seeded state, not missing documentation.

:::

## What the Manager can do {#manager-can-do}

The role combines team oversight with personal self-service. The table below groups its capabilities; [Pages, navigation and actions](#manager-pages-and-actions) lists every route, token and server action.

::: table {#tbl-manager-capabilities caption="Manager capabilities by module"}

| Module      | Reachable capability                                                                                                                    | Key permissions                                                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home        | Personal dashboard fallback with profile card, role/status/security cards and settings shortcuts                                        | authenticated session (no `hris.identity.user.read`)                                                                                                            |
| People      | Direct-report directory search and detail profile; timeline tab; masked identity, contact, statutory and bank fields                    | `hris.employee.read`, `hris.timeline.read`                                                                                                                      |
| Attendance  | Work-site, shift and schedule read-only views; team attendance days and exceptions; correction request list and decisions               | `hris.attendance.read`, `hris.attendance.correction.approve`                                                                                                    |
| Me          | Own profile self-service edit; own attendance punch and history; own leave balances and requests read/cancel; own payslips              | `hris.self.read`, `hris.self.update`, `hris.attendance.read`, `hris.leave.read`, `hris.payroll.payslip.read`                                                    |
| Work        | Approvals list and detail for assigned leave and attendance correction tasks; notifications                                             | `hris.leave.approve`, `hris.attendance.correction.approve`                                                                                                      |
| Payroll     | Own payslip list, detail and printable view only; no team payroll list or salary visibility                                             | `hris.payroll.payslip.read`                                                                                                                                     |
| Performance | My performance read; team goals, manager assessments and peer-reviewer assignment; competency gaps; development plans; career readiness | `hris.performance.cycle.read`, `hris.performance.goal.manage`, `hris.performance.assessment.manager`, `hris.competency.gap.read`, `hris.developmentplan.manage` |
| Reports     | Seven catalog reports in scope; run reports, save private views, view masked rows; export remains disabled/403                          | `hris.report.view`                                                                                                                                              |
| Settings    | Own profile, password, appearance and two-factor security                                                                               | authenticated session                                                                                                                                           |

:::

## What the Manager cannot do {#manager-cannot-do}

Permissions are still enforced for every action. The following operations are refused or hidden for `HRIS-ROLE-007` even though related pages may be visible:

::: table {#tbl-manager-cannot caption="Actions and surfaces outside the Manager role"}

| Cannot do                                                                                               | Reason, screen result or error code                                                                                                                           |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| See employees outside the direct-report scope (company directory, other teams, own record in `/people`) | `DIRECT_REPORTS` scope; detail requests redirect to `/403`                                                                                                    |
| Edit an employee profile or create employees                                                            | No `hris.employee.update` or `hris.employee.create`; no edit or create button                                                                                 |
| Open employee Documents or Onboarding tabs                                                              | No `hris.document.read` or `hris.onboarding.read`; tab URL redirects to `/403`                                                                                |
| Read unmasked identity, contact, statutory or bank fields of a report                                   | Manager sees names plus administrative fields; masked alert lists hidden fields                                                                               |
| Manage work sites, shifts or schedules                                                                  | No `hris.attendance.site.manage` or `hris.attendance.schedule.manage`; read-only tables                                                                       |
| Submit an attendance correction for someone else                                                        | Correction form always targets the signed-in employee; approving an assigned direct-report correction is allowed through `hris.attendance.correction.approve` |
| Submit a leave request                                                                                  | No `hris.leave.request`; `/me/leave/new` redirects to `/403` and no Request leave link                                                                        |
| Approve their own leave, correction, assessment or development plan                                     | `SELF_APPROVAL_FORBIDDEN` (403) and workflow `allowSelfApproval: false`                                                                                       |
| Manage performance cycles, calibrate or read calibration data                                           | No `hris.performance.cycle.manage` or `hris.performance.calibrate`                                                                                            |
| Submit self or peer assessments                                                                         | No `hris.performance.assessment.self` or `hris.performance.assessment.peer`                                                                                   |
| Manage competency frameworks, mappings or career paths                                                  | No `hris.competency.framework.manage`, `hris.competency.mapping.manage` or `hris.careerpath.manage`                                                           |
| Read team or company payslips, or unmask salary                                                         | No `hris.salary.view`; payslip queries return own employee only; team payslip id is 403                                                                       |
| Open Exports or request an export                                                                       | No `hris.report.export` or `hris.audit.read`; `/exports` redirects to `/403`, Export is disabled                                                              |
| View audit, users, roles, access scopes or impersonate                                                  | No identity/audit tokens; Administration and Hiring groups are absent from the sidebar                                                                        |
| Use payroll periods, runs or adjustments                                                                | No payroll period/run/adjustment tokens; Payroll group shows Payslips only                                                                                    |
| Run sensitive reports such as payroll, hiring, identity or audit                                        | Report definitions require tokens the role does not hold; `/reports/<key>` redirects to `/403`                                                                |

:::

## Scope and self-service at a glance {#manager-scope-glance}

The `DIRECT_REPORTS` scope applies to team-facing records: the employee directory, employee detail, team attendance queries, team performance goals and reviews, competency gaps, development plans (combined with self) and scoped reports. Personal screens use the signed-in user's linked employee record instead: **My profile**, **My attendance**, **My leave** and **My payslips** always show `STC-00007` (the manager's own record). Chapter [DIRECT_REPORTS scope and masking](#manager-scope-masking) states the exact inclusion rules, masking lists and boundary cases.

::: figure {#fig-mgr-dashboard-annotated src="assets/screenshots/en/desktop/dashboard-annotated.annotated.webp" alt="Manager dashboard with the sidebar boxed as 1, the profile summary card boxed as 2, the three role, status and security cards boxed as 3 and a label naming the profile, role and security summary" caption="Manager dashboard: sidebar (1), profile card (2) and role, status and security cards (3)"}
:::

The dashboard is the personal fallback because the Manager role does not hold `hris.identity.user.read`; the role-specific figures and field lists appear in [Screen and field reference](#manager-screens).

## How to read this manual {#manager-how-to-read}

Shared chapters cover the common ground: [How to use this manual](#how-to-use), [Logging in](#login), [Navigation and permission model](#navigation-and-permissions), [Common errors](#common-errors), [Glossary](#glossary) and [Screenshot and annotation conventions](#screenshot-conventions). Role chapters cover:

- [Pages, navigation and actions](#manager-pages-and-actions) — sidebar map, permission matrix, coverage output, report access and forbidden list.
- [Workflows and daily tasks](#manager-workflows) — step-by-step tasks with notification and audit effects.
- [Troubleshooting, errors and FAQ](#manager-troubleshooting) — validation messages, error codes, empty states, 403 cases and questions.
- [Role glossary](#manager-glossary) — role-specific vocabulary.
- [Screen and field reference](#manager-screens) — field-by-field behaviour of every reachable screen and dialog.
- [DIRECT_REPORTS scope and masking](#manager-scope-masking) — scope expansion, masking groups and boundary cases.
- [Index](#manager-index) — alphabetical quick reference.
