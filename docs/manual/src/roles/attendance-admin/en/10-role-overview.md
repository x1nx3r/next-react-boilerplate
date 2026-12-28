# Attendance Admin role overview {#attendance-admin-overview}

The **Attendance Admin** is the attendance-operations role of STC HRIS. It
holds the system role `HRIS-ROLE-010` (_Attendance Admin_) with a default
`COMPANY` access scope, so it administers work sites, geofences, shifts,
employee schedules, computed attendance days, exceptions and correction
requests for the seeded company `STC`. This manual documents every screen,
action and boundary for that role at base version `W9.0`.

## Who this role is {#attendance-admin-who}

The Attendance Admin keeps the attendance foundation accurate: which work
sites exist and where their geofences are, which working-hour shifts exist,
which shift and working days each employee follows, and whether computed
attendance days and missing-punch exceptions are correct. The role also
submits correction requests and runs admin corrections in bulk, while it is
**not** the approver of corrections and **not** the leave approver. In the
seeded demo the role has **10 permission tokens** (from the 100 registered
tokens) and read access to the employee directory, leave balances/requests and
reports.

::: table {#tbl-attendance-admin-facts caption="Attendance Admin role facts"}

| Fact                 | Value                                               |
| -------------------- | --------------------------------------------------- |
| Role id              | `attendance-admin` (manual slice W9.10)             |
| Role code            | `HRIS-ROLE-010` — Attendance Admin                  |
| Account type         | `ATTENDANCE_ADMIN`                                  |
| Demo account         | `attendance@example.com` / password `password`      |
| Demo display name    | Attendance Admin                                    |
| Linked employee      | `STC-00010` (Attendance Administrator, Engineering) |
| Demo home tenant     | `STC` (company `STC`, timezone `Asia/Jakarta`)      |
| Default access scope | `COMPANY`                                           |
| Permission tokens    | 10 of 100 registered tokens                         |
| Base version         | `W9.0`                                              |

:::

## Demo account and scope {#attendance-admin-demo}

Sign in with `attendance@example.com` and the password `password`. On success
the app opens `/dashboard`. The account is **active**, holds the
`HRIS-ROLE-010` role and the `COMPANY` scope granted on 1 January 2024 with no
end date. The seeded employee record is `STC-00010` in company `STC`, linked
to the person `Attendance Admin`. Because the account is linked to an employee
record, the self-service screens (`/me/attendance`, `/me/leave`) resolve the
actor's own attendance context, leave balances and punch state.

::: callout {type="note" title="Seeded demo data only"}

Every name, email, company, code, site, shift, schedule and report value in
this manual comes from `prisma/seed.ts` and the live seeded app. The seed
creates one group (`STC Group`), three tenants (`STC`, `TCN`, `TCL`), one
company per tenant, twelve demo users with linked employee records, the work
site `STC HQ` (frozen clock seed: `Karawang`, `Asia/Jakarta`, geofence radius
150 m), the shifts `DAY` and `NIGHT`, one work schedule for `STC-00008`
(`employee@example.com`) covering Monday–Friday with `DAY`, three leave types
and their 2026 balances, and one `ATTENDANCE_CORRECTION` workflow definition.

:::

## What the Attendance Admin can do {#attendance-admin-can}

The role combines attendance configuration with attendance review and
correction administration. The table below groups its capabilities; chapter
[Reachable pages, navigation and actions](#attendance-admin-pages) lists every
route, action and permission token.

::: table {#tbl-attendance-admin-capabilities caption="Attendance Admin capability areas"}

| Area                      | What the role does                                                                                             | Main screens or surfaces                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Work sites and geofences  | Create, edit and archive work sites, set the site timezone and optional geofence (latitude, longitude, radius) | `/attendance` (Sites tab)                                      |
| Shifts                    | Create, edit and archive working-hour shifts, including overnight shifts, breaks and late tolerance            | `/attendance?tab=shifts`                                       |
| Employee schedules        | Assign a shift, effective period and working days to an employee; archive schedules                            | `/attendance?tab=schedules`                                    |
| Attendance days           | Read and filter computed daily attendance (status, clock-in/out, worked and late minutes)                      | `/attendance/days`                                             |
| Attendance exceptions     | Read and filter missing check-in/check-out exceptions across the company scope                                 | `/attendance/exceptions`                                       |
| Correction requests       | Submit correction requests for self or (with `correction.admin`) for employees; list and track them            | `/attendance/corrections`, `/me/attendance/corrections`        |
| Bulk admin corrections    | Apply or dry-run up to 200 admin correction rows in one batch with per-row savepoints                          | `/corrections/bulk`                                            |
| Event ingestion           | Ingest device/agent clock events through the attendance API (service capability, no screen)                    | `/api/v1/attendance/events`                                    |
| Employee directory (read) | Browse the directory in company scope and open employee records with field masking                             | `/people`, `/people/[id]`                                      |
| Leave (read)              | Read own leave balances and requests; view leave balances and leave recap reports                              | `/me/leave`, `/reports/leave.balances`, `/reports/leave.recap` |
| Reporting                 | Run the six reports allowed by held tokens, save private/shared views, request CSV/HTML exports                | `/reports`, `/reports/[key]`, `/exports`                       |
| Self-service and security | Check in/out, view own attendance history, update profile, password, appearance and 2FA                        | `/me/attendance`, `/settings/*`                                |
| Notifications             | Read the notification list and mark notifications read                                                         | `/notifications`                                               |

:::

## What the Attendance Admin cannot do {#attendance-admin-cannot}

Permissions still enforce invariants for this role. The following actions are
refused or hidden even for `HRIS-ROLE-010`:

::: table {#tbl-attendance-admin-cannot caption="Actions the Attendance Admin cannot perform"}

| Cannot do                                                                          | Reason or error code                                                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Approve, reject or return attendance corrections                                   | Lacks `hris.attendance.correction.approve`; `/corrections/[correctionId]/decision` redirects to `/403`                                       |
| Approve or reject leave requests                                                   | Lacks `hris.leave.approve`; `/approvals` redirects to `/403`                                                                                 |
| Submit a leave request or cancel a leave request                                   | Lacks `hris.leave.request` and `hris.leave.override`; `/me/leave/new` redirects to `/403` and the request/cancel buttons are hidden          |
| Update attendance policy configuration (late threshold, WFH, photo, offline)       | Holds `hris.attendance.policy.manage` but no screen or guarded API exists for it in this build; the config API requires `hris.config.manage` |
| Change seeded configuration values                                                 | `/api/v1/config` requires `hris.config.manage`, which this role does not hold                                                                |
| Create, edit or import employees                                                   | Lacks `hris.employee.create`, `hris.employee.update`; `/people/new` redirects to `/403`                                                      |
| View employee timeline, documents or onboarding tabs                               | Lacks `hris.timeline.read`, `hris.document.read`, `hris.onboarding.read`; tabs show **Not available**                                        |
| Read statutory, bank or salary fields on employee records                          | Lacks `hris.statutory.view` and `hris.salary.view`; values are masked `••••`                                                                 |
| View another employee's unmasked profile fields                                    | Field masking resolves only self/HR/manager visibility; non-self records show `••••`                                                         |
| Export sensitive reports (`employee.directory`, `performance.rating_distribution`) | Lacks `hris.export`; export remains disabled with the sensitive-permission hint                                                              |
| Read the audit log, admin users, roles, access scopes or organization screens      | Lacks `hris.audit.read`, `hris.identity.*`, `hris.org.read`; direct URLs redirect to `/403`                                                  |
| Read or adjust payroll, hiring or performance run screens                          | Lacks the matching module read tokens; direct URLs redirect to `/403`                                                                        |
| Delete or hard-remove sites, shifts or schedules                                   | Only archive (deactivate) is offered; archiving a site in use returns `SITE_IN_USE`, a shift in use returns `SHIFT_IN_USE`                   |
| Mark an archived site/shift/schedule active again in one step                      | Archived rows keep the edit dialog but the archive button disappears; reactivation is an explicit edit (`active` field)                      |

:::

## Scope, tenancy and boundaries {#attendance-admin-scope}

Permissions decide _what_ an action may do; the access scope decides _which_
records it may touch. The `COMPANY` scope resolves the actor's company list to
the seeded company `STC`. Attendance lists additionally apply the employee
scope predicate, so only employees inside the resolved company boundary are
listed, and selecting an out-of-scope employee is refused close to the data.

::: table {#tbl-attendance-admin-scope caption="How the COMPANY scope resolves for attendance@example.com"}

| Dimension                              | Resolution                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| Home tenant                            | `STC`                                                                          |
| Resolved companies                     | `STC` only (company timezone `Asia/Jakarta`)                                   |
| Attendance sites/shifts                | Sites and shifts of company `STC` plus tenant-wide (`companyId = null`) shifts |
| Schedules                              | Schedules of employees inside the resolved company scope                       |
| Attendance days/exceptions/corrections | Records of employees inside the resolved company scope                         |
| Employee directory                     | Employees in `STC`; other employees appear masked row by row                   |
| Own attendance context                 | Employee `STC-00010`; site timezone resolved from active site `STC HQ`         |
| Leave data                             | Own leave balances/requests; leave reports scoped to resolved companies        |
| Reports and exports                    | Only the six report definitions whose permission token this role holds         |
| Audit and identity admin               | Not reachable (`/admin/*` redirects to `/403`)                                 |

:::

::: callout {type="warning" title="Corrections you submit are not corrections you approve"}

`createCorrection` accepts a self request or, when `hris.attendance.correction.admin`
is held, a request for another accessible employee. Approving any correction
requires `hris.attendance.correction.approve`, which this role does not hold;
the decision route redirects to `/403`. Bulk admin corrections are the
separate admin path that applies immediately in `PENDING` + `decidedBy`
form via `hris.attendance.correction.admin`.

:::

## Before you start {#attendance-admin-before-start}

1. Read [Logging in](#login) and sign in as `attendance@example.com`.
2. Skim [Navigation and permission model](#navigation-and-permissions) for the
   permission and scope model.
3. Keep [Common errors](#common-errors) open while you learn the screens;
   role-specific cases are in
   [Attendance Admin troubleshooting](#attendance-admin-troubleshooting).
4. Read [Attendance rules and computation](#attendance-admin-rules) before
   changing sites, shifts or schedules, because timezone, overnight shifts and
   recomputation priority directly change computed attendance days.
5. Use the shared [Glossary](#glossary) and the role glossary at
   [Attendance Admin glossary](#attendance-admin-glossary).
