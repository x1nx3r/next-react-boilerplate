# Employee role overview {#employee-overview}

The Employee role is the self-service role in STC HRIS. You can view and
maintain your own employee profile, punch attendance, request and cancel your
own leave, read your own payslips, follow your performance and development,
and manage your own account settings. Everything you see is limited to your
own record (`OWN` access scope).

::: callout {type="note" title="Seeded demo account"}
Sign in with `employee@example.com` and the password `password`. The seeded
account is **Software Engineer**, employee code `STC-00008`, in company `STC`
(timezone `Asia/Jakarta`), reporting to `manager@example.com`.
:::

## Role facts {#employee-role-facts}

::: table {#employee-role-facts-table caption="Employee role identifiers and seeded context"}

| Item                 | Value                                                   |
| -------------------- | ------------------------------------------------------- |
| Role code            | `HRIS-ROLE-008`                                         |
| Role name            | Employee (description: self-service)                    |
| Default access scope | `OWN`                                                   |
| Demo account         | `employee@example.com` / `password`                     |
| Employee record      | `STC-00008` — Software Engineer                         |
| Company / timezone   | `STC` / `Asia/Jakarta`                                  |
| Employment           | `FULL_TIME`, status `ACTIVE`, start date 1 January 2024 |
| Primary manager      | `manager@example.com` (Engineering Manager)             |
| Base version         | `W9.0` (printed in the page header)                     |

:::

## What the Employee role can and cannot do {#employee-can-cannot}

You **can**:

- Open the personal dashboard (`/dashboard`) and see your own identity card.
- View the read-only identity and employment summary on `/me/profile` and edit
  only the fields enabled by `EMPLOYMENT.self_service_fields` (seed:
  `phone`, `address`, `emergencyContact`, `education`; `photo` is shown
  read-only). Saving writes an `EMPLOYEE_UPDATED` audit event.
- Punch **check-in** and **check-out** from `/me/attendance` with work mode
  WFO (office geofence) or WFH (monthly quota), an attendance photo (required
  by seed), device location or manual coordinates.
- Review your computed attendance history (last 30 days), your leave quota
  cards, and your own correction requests on `/me/attendance` and
  `/me/attendance/corrections`.
- Submit an attendance correction (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`)
  within the 7-day correction window and track its status.
- View your own leave balances and requests on `/me/leave`, submit a request on
  `/me/leave/new` (including an attachment for `SICK` requests longer than 2
  days), and cancel your own request.
- Read your own payslips on `/me/payslips` and `/payroll/payslips`; open the
  payslip detail and the printable view for your own payslips.
- Submit your self assessment and assigned peer reviews, and read your goals,
  competency gaps, development plans and descriptive career readiness.
- Read your own notifications, mark one or all as read, and filter unread.
- Manage your own account: profile, password, appearance (theme, language,
  colour theme) and two-factor authentication (TOTP + backup codes).
- Open the attendance administration pages in **read-only** mode
  (`/attendance`, `/attendance/days`, `/attendance/corrections`,
  `/attendance/exceptions`) because `hris.attendance.read` is granted; every
  management control is hidden and every list is limited to your `OWN` scope.

You **cannot**:

- Open the employee directory, another employee's record, organisation,
  approvals, payroll administration, hiring, reports, exports, or any
  Administration screen — those routes render **403 Access denied**.
- View another employee's attendance, leave, payslip, profile, timeline or
  documents. Direct links to another employee's record return `/403`; a
  non-existent payslip returns the 404 page.
- Manage sites, shifts, schedules, leave types, users, roles, scopes, audit
  logs, reports or exports (no manage/approve/export tokens).
- Approve or decide your own leave, attendance correction or performance
  review (`SELF_APPROVAL_FORBIDDEN`); approvals belong to your manager, HRD
  and the HR Head. You cannot cancel leave after it is rejected or cancelled.
- Upload documents to the HR document library (`hris.document.upload` is not
  granted); you can only upload a leave attachment through the leave request
  flow and an attendance photo through the punch flow.
- Download a payslip document from the detail page (`hris.document.read` is
  not granted, so the **Download document** button is hidden).
- View salary data for other employees, edit statutory/bank/HR fields on your
  profile, or view the organisation timeline/documents tabs (the `/people/[id]`
  page guard requires `hris.employee.read`).
- Manage career paths, competency frameworks/mappings, performance cycles,
  team reviews, or compute competency gaps.

## Permission matrix {#employee-permission-matrix}

The role grants **12** permission tokens. Every page guard and server action
re-checks these tokens close to the data; the sidebar uses the same tokens.

::: table {#employee-permission-table caption="Permission tokens granted to HRIS-ROLE-008 and where they apply"}

| Token                              | What it allows                                       | Screens and actions gated                                                                                                              |
| ---------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `hris.self.read`                   | Read own identity summary                            | `/me/profile`; My payslips nav                                                                                                         |
| `hris.self.update`                 | Edit allowed self-service fields                     | `updateSelfProfileAction`                                                                                                              |
| `hris.timeline.read`               | Read own employment timeline                         | Timeline query; `/people/[id]?tab=timeline` still needs `hris.employee.read` so no employee UI route                                   |
| `hris.attendance.read`             | Read own attendance and attendance admin views       | `/me/attendance`, `/me/attendance/corrections`, `/attendance`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions` |
| `hris.leave.read`                  | Read own leave balances and requests                 | `/me/leave`; leave quota section of `/me/attendance`                                                                                   |
| `hris.leave.request`               | Submit/cancel own leave, upload attachments          | `/me/leave/new`, `submitLeaveAction`, `cancelLeaveAction`, `POST /api/v1/leave/attachments`                                            |
| `hris.performance.cycle.read`      | Read published performance cycles, own goals/reviews | `/performance/my`, `/performance/career`, cycle selector                                                                               |
| `hris.performance.assessment.self` | Submit own self assessment                           | Self assessment tab and `submitSelfAssessmentAction`                                                                                   |
| `hris.performance.assessment.peer` | Submit assigned peer reviews                         | Peer reviews tab and `submitPeerAssessmentAction`                                                                                      |
| `hris.competency.gap.read`         | Read own competency gaps                             | `/performance/competency` (Gap results tab)                                                                                            |
| `hris.developmentplan.manage`      | Create and manage own development plans              | `/performance/development`, create/update/submit/close actions                                                                         |
| `hris.payroll.payslip.read`        | Read own payslips and printable view                 | `/me/payslips`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                                        |

:::

## Navigation map {#employee-nav-map}

The sidebar shows only groups where you hold at least one permission. The
Employee sidebar contains **16** items in 6 groups plus the Settings group.

::: table {#employee-nav-table caption="Sidebar navigation visible to the Employee role"}

| Group       | Item           | Href                       | Required token(s)                                        |
| ----------- | -------------- | -------------------------- | -------------------------------------------------------- |
| Home        | Dashboard      | `/dashboard`               | session only                                             |
| People      | Attendance     | `/attendance`              | `hris.attendance.read`                                   |
| Me          | My profile     | `/me/profile`              | `hris.self.read`                                         |
| Me          | My attendance  | `/me/attendance`           | `hris.attendance.read` or `hris.self.read`               |
| Me          | My leave       | `/me/leave`                | `hris.leave.read`                                        |
| Me          | My payslips    | `/me/payslips`             | `hris.self.read` **and** `hris.payroll.payslip.read`     |
| Work        | Notifications  | `/notifications`           | session only                                             |
| Payroll     | Payslips       | `/payroll/payslips`        | `hris.payroll.payslip.read`                              |
| Performance | My performance | `/performance/my`          | `hris.performance.cycle.read`                            |
| Performance | Competency     | `/performance/competency`  | `hris.competency.gap.read` (or framework/mapping manage) |
| Performance | Development    | `/performance/development` | `hris.developmentplan.manage`                            |
| Performance | Career         | `/performance/career`      | `hris.performance.cycle.read` (or careerpath manage)     |
| Settings    | Profile        | `/settings/profile`        | session only                                             |
| Settings    | Password       | `/settings/password`       | session only                                             |
| Settings    | Appearance     | `/settings/appearance`     | session only                                             |
| Settings    | Security       | `/settings/security`       | session only                                             |

:::

Pages that exist but are **not** in the sidebar are still reachable with the
right token or guard: `/me/attendance/corrections`, `/me/leave/new`,
`/payroll/payslips/[id]`, `/payslips/[id]`, `/attendance/corrections`,
`/attendance/days`, `/attendance/exceptions`, `/settings` (redirects to
`/settings/profile`) and `/403`. The full route inventory is in
[Pages, screens and actions](#employee-pages).

## Own-only scope and 403 behaviour {#employee-scope-403}

Permissions decide **what** you may do; the `OWN` access scope decides
**which records** you may touch. The scope resolves your employee record from
the signed-in user's email and restricts every list query and detail check to
that employee id.

- Every list you can reach (attendance days, corrections, exceptions, leave
  requests, payslips, performance goals/reviews/plans, career readiness,
  competency gaps, notifications) is filtered to your own employee or user
  record.
- Requesting another employee's id (for example `/people/<other-id>`,
  `/payroll/payslips/<other-id>`, `/payslips/<other-id>`) is refused with
  `FORBIDDEN_SCOPE`, which the page maps to `/403`.
- Requesting a record id that does not exist returns the 404 page on payslip
  routes and `/403` on scope-protected detail routes.
- Masked person fields (NIK, NPWP, BPJS numbers, bank name/account number/
  holder) are masked in the profile summary; the page shows the alert
  **Some fields are masked for your role**.
- If your account is not linked to an employee record, self-service pages
  show the empty state **No employee record linked** instead of an error.

## Cross-module handoffs {#employee-handoffs}

::: table {#employee-handoffs-table caption="How Employee actions hand off to other roles and modules"}

| Employee action              | Hand-off                                                    | Destination / result                                                                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Submit leave request         | Workflow `LEAVE_REQUEST` starts with manager then HRD tiers | `/approvals` tasks for `manager@example.com` and HRD; templates `leave.submitted`, `leave.approved`, `leave.rejected`; approved days are projected onto the attendance calendar as `LEAVE` |
| Cancel leave request         | Workflow instance cancelled; reservations released          | Audit `LEAVE_CANCELLED`; `APPROVED` requests require a reason; attendance projection removed                                                                                               |
| Punch check-in/out           | Attendance day recomputed from events                       | Audit `ATTENDANCE_CHECKED_IN` / `ATTENDANCE_CHECKED_OUT`; missing-punch job `attendance.correction_required` to you and your primary manager                                               |
| Submit attendance correction | Workflow `ATTENDANCE_CORRECTION`                            | Approval queue; approval creates a corrected attendance event and recomputes the day; audit `ATTENDANCE_CORRECTION_REQUESTED` / `ATTENDANCE_CORRECTED`                                     |
| Update self-service profile  | HR master data read by HR Admin, Payroll and Manager        | Audit `EMPLOYEE_UPDATED`; masked fields stay HR-owned                                                                                                                                      |
| View payslip                 | Payroll module read by Payroll Officer / Finance            | Audit `PAYSLIP_ACCESSED`; payslips are produced by finalized payroll runs                                                                                                                  |
| Submit self assessment       | Performance cycle aggregation                               | Audit `SELF_ASSESSMENT_SUBMITTED`; when self, manager and assigned peers are complete, the review auto-aggregates for HRD calibration                                                      |
| Submit development plan      | Workflow `DEVELOPMENT_PLAN`                                 | Manager approval; templates `development.plan.submitted` / `.approved` / `.closed`; audit `DEVELOPMENT_PLAN_SUBMITTED`                                                                     |
| Enable two-factor            | Better Auth account security                                | TOTP secret + 10 single-use backup codes; next sign-in challenges at `/two-factor`                                                                                                         |

:::

## Audit events and notifications {#employee-audit-overview}

::: table {#employee-audit-table caption="Audit events and notification templates you can trigger"}

| Area                 | Audit action                                         | Notification template                                        | Recipients                             |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| Punch                | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`    | —                                                            | —                                      |
| Attendance photo     | `DOCUMENT_UPLOADED`                                  | —                                                            | —                                      |
| Correction submit    | `ATTENDANCE_CORRECTION_REQUESTED`                    | — (missing-punch job sends `attendance.correction_required`) | You + primary manager on missing punch |
| Leave submit         | `LEAVE_REQUESTED`                                    | `leave.submitted`                                            | You + first-step approvers             |
| Leave decision       | `LEAVE_APPROVED`, `LEAVE_REJECTED`, `LEAVE_RETURNED` | `leave.approved`, `leave.rejected`                           | You                                    |
| Leave cancel         | `LEAVE_CANCELLED`                                    | —                                                            | —                                      |
| Self profile         | `EMPLOYEE_UPDATED`                                   | —                                                            | —                                      |
| Payslip view         | `PAYSLIP_ACCESSED`                                   | `payroll.payslip_available` (on finalize)                    | You                                    |
| Self/peer assessment | `SELF_ASSESSMENT_SUBMITTED`, `REVIEW_360_SUBMITTED`  | `performance.cycle.published` (when HRD publishes)           | You                                    |
| Development plan     | `DEVELOPMENT_PLAN_CREATED/UPDATED/SUBMITTED/CLOSED`  | `development.plan.submitted/closed/approved`                 | You + primary manager                  |

:::

## Reading guide {#employee-reading-guide}

1. [Pages, screens and actions](#employee-pages) — coverage matrix, every
   route and screen field by field, states and validation.
2. [Employee workflows](#employee-workflows) — step-by-step daily tasks
   (punch, correction, leave, payslip, profile, settings, performance).
3. [Troubleshooting and error reference](#employee-troubleshooting) — error
   codes, remediation and FAQ.
4. [Employee glossary](#employee-glossary) and the shared
   [Glossary](#glossary).
5. [Index](#employee-index) — routes, tokens, actions and error codes.

Shared chapters: [Logging in](#login),
[Navigation and permission model](#navigation-and-permissions),
[Common errors](#common-errors) and
[Screenshot and annotation conventions](#screenshot-conventions).

::: figure {#fig-employee-dashboard-en src="shot:employee/en/desktop/dashboard" alt="Employee dashboard showing the personal profile card with Software Engineer, the Employee role badge, Active status and three stat cards for role, status and security" caption="The Employee dashboard is the personal view because the role has no user-administration permission"}

:::
