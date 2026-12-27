# Tenant Admin role overview {#tenant-admin-overview}

The **Tenant Admin** is the tenant-scoped administrator of STC HRIS. It holds
the system role `HRIS-ROLE-002` (_Tenant Admin_, description `company
configuration`) with the account type `TENANT_ADMIN` and the default `TENANT`
access scope. The role administers identity, roles, access scopes, organization
and master data, audit, reporting and exports, tenant configuration, workflow
definitions and career-portal settings for its home tenant `STC` inside the
seeded `STC Group`. This manual documents every screen, action, API family and
boundary for that role at base version `W9.0`.

## Who this role is {#tenant-admin-who}

A Tenant Admin provisions and maintains tenant-local accounts and role
assignments, grants effective-dated data scopes, maintains the organization
tree and master values, follows the append-only audit trail, runs the four
reports visible to the role and requests CSV/HTML exports. The role also owns
the tenant configuration entry point, workflow definitions and hiring-portal
settings through `/api/v1`, plus self-service security and direct self-service
attendance/correction surfaces. In the seeded demo the role has **23 permission
tokens of 100** and is scoped to one tenant (`STC`); it is **not** a platform
role, cannot cross tenants and cannot impersonate accounts.

::: table {#tbl-ta-facts caption="Tenant Admin role facts"}

| Fact                 | Value                                                     |
| -------------------- | --------------------------------------------------------- |
| Role id              | `tenant-admin` (manual slice W9.2)                        |
| Role code            | `HRIS-ROLE-002` — Tenant Admin (`company configuration`)  |
| Account type         | `TENANT_ADMIN`                                            |
| Demo account         | `tenant.admin@example.com` / password `password`          |
| Demo display name    | Tenant Admin                                              |
| Demo job title       | Tenant Administrator                                      |
| Demo home tenant     | `STC` (member of `STC Group`)                             |
| Default access scope | `TENANT` (target `Whole boundary`, company `STC`)         |
| Permission tokens    | 23 of 100 registered tokens                               |
| Linked employee      | `STC-00002` (seeded employee record for the demo account) |
| Visible roles        | 12 (11 system roles plus tenant role `LEAVE_HR_HEAD`)     |
| Base version         | `W9.0`                                                    |

:::

## Demo account and scope {#tenant-admin-demo}

Sign in with `tenant.admin@example.com` and the password `password`. On success
the app opens `/dashboard`. The account is **active** and holds one `TENANT`
access scope granted on 1 January 2024 with no end date. The account appears in
**Administration → Users** with the `HRIS-ROLE-002` badge and its own employee
code `STC-00002`; every other seeded account shows `••••` in the **Employee**
column because the Tenant Admin lacks `hris.employee.update`. In **Administration
→ Access scopes** the account shows `Tenant`, target `Whole boundary`, status
`Effective`. The linked employee record has personal email
`tenant.admin@example.com`, which makes the direct self-service attendance
pages usable for this account.

::: callout {type="note" title="Seeded demo data only"}
Every name, email, company, code and value in this manual comes from
`prisma/seed.ts`. The seed creates one group (`STC Group`), three tenants
(`STC`, `TCN`, `TCL`) with one company each, twelve demo users, eleven system
roles plus one tenant role (`LEAVE_HR_HEAD`), twelve access scopes, five
organization units, five positions, eighteen master values, twelve employee
records, 105 historical configuration rows (35 current keys across 9 areas),
fifteen workflow definitions (five per tenant), one employee-code template and
the empty audit, notification, export, saved-view, vacancy and candidate
baselines.
:::

## What the Tenant Admin can do {#tenant-admin-can}

The role combines tenant-local administration with read-only audit, reporting
and controlled self-service. The table below groups its capabilities; chapter
[Reachable pages, navigation and actions](#tenant-admin-pages) lists every
route, action, permission token and API family.

::: table {#tbl-ta-capabilities caption="Tenant Admin capability areas"}

| Area                           | What the role does                                                                                         | Main screens or surfaces                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Tenant identity administration | Create, edit, activate, suspend and revoke accounts of the `STC` tenant; assign and revoke effective roles | `/admin/users`                                                               |
| Role and permission admin      | Read all 12 visible roles; create, edit and delete tenant-local `CUSTOM_` roles                            | `/admin/roles`, `/admin/roles/[id]`                                          |
| Access scopes                  | Grant and update effective-dated `OWN` to `TENANT` scopes for tenant users                                 | `/admin/access`                                                              |
| Audit                          | Query the append-only tenant `STC` audit trail by actor, action, entity and date                           | `/admin/audit`                                                               |
| Organization and master data   | Maintain the organization tree and master values (no Positions tab)                                        | `/organization` (tree and master data tabs)                                  |
| Reporting and exports          | View four reports, save private/shared views, request CSV/HTML exports including sensitive reports         | `/reports`, `/reports/[key]`, `/exports`                                     |
| Configuration and workflows    | Read and write configuration entries and workflow definitions through `/api/v1`                            | `/api/v1/config`, `/api/v1/workflow-definitions`                             |
| Hiring portal settings         | Read and update hiring sources, default pipeline and public stage labels                                   | `/api/v1/hiring/config`                                                      |
| Organization, master and docs  | Manage organization units, master values and documents through `/api/v1`                                   | `/api/v1/organization/**`, `/api/v1/job-definitions`, `/api/v1/documents/**` |
| Self-service and security      | Update own profile, password, appearance and two-factor authentication; read own notifications             | `/settings/*`, `/notifications`                                              |
| Self-service attendance        | Check in/out and submit correction requests for the linked employee `STC-00002`                            | `/me/attendance`, `/me/attendance/corrections`                               |
| Public career portal           | View public careers pages and the public `/api/v1/public` vacancy endpoints; cannot use candidate APIs     | `/careers/[tenant]` (public), `/api/v1/public/**`                            |

:::

## What the Tenant Admin cannot do {#tenant-admin-cannot}

Permissions, scope checks and product invariants still refuse actions for this
role. The following table lists the boundaries verified in source and on the
seeded database.

::: table {#tbl-ta-cannot caption="Actions the Tenant Admin cannot perform"}

| Cannot do                                                                                           | Reason or error code                                                                                |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Edit or delete any of the 11 system roles (`HRIS-ROLE-001`…`011`)                                   | System roles are shared; UI hides Edit/Delete and the server returns `immutableRole`                |
| Delete the tenant role `LEAVE_HR_HEAD` while assigned to a user                                     | Delete button is disabled with `roles.deleteInUse`; server returns `roleInUse`                      |
| Grant own account a role or escalate a role the actor holds                                         | `SELF_ESCALATION_FORBIDDEN` (UI menu appears on the self row; the action refuses)                   |
| Change own account type, suspend or revoke own account                                              | `CANNOT_MODIFY_SELF`; status actions are hidden for self                                            |
| Edit, suspend or revoke a `PLATFORM_ADMIN` account                                                  | Server returns `errors.forbidden`; only a Platform Admin may modify that account type               |
| Assign role `HRIS-ROLE-001` (Platform / Super Admin)                                                | Server returns `errors.forbidden` for non-platform actors                                           |
| Impersonate any account                                                                             | Missing `hris.identity.impersonate`; no row action, no active-sessions card, action refuses         |
| Grant a `GROUP` access scope or a scope outside `STC`                                               | `errors.forbidden` (actor has no `GROUP` scope); `INVALID_SCOPE_COMPANY` / `INVALID_SCOPE_ORG_UNIT` |
| Open the Positions tab or call `/api/v1/positions`                                                  | Missing `hris.position.read`; `/organization?tab=positions` redirects to `/403`, API returns 403    |
| Open Approvals, People, Attendance admin, Payroll, Hiring, Performance or Me profile/leave/payslips | Missing page tokens; guards redirect to `/403` and navigation hides the items                       |
| Read employee details beyond the masked `••••` cell                                                 | Missing `hris.employee.read` / `hris.employee.update`; `/people` redirects to `/403`                |
| Manage workflow delegations, cancel or force-close instances                                        | Missing `hris.workflow.delegate`, `hris.workflow.cancel`, `hris.workflow.force_close`               |
| Manage notification templates or send notifications                                                 | Missing `hris.notification.template.manage`; `POST /api/v1/notifications` returns 403               |
| Edit configuration entries from a screen                                                            | No configuration screen exists in this build; changes use `GET/POST /api/v1/config`                 |
| Change the seeded employee-code template from a screen or API                                       | `hris.numbering.configure` is service-only; template is seeded only                                 |
| Update, archive or delete audit events                                                              | Audit table is append-only; `/admin/audit` is read-only                                             |
| Use candidate portal endpoints while signed in as a staff account                                   | `403 FORBIDDEN_SCOPE` (`Candidate portal requires a candidate account`)                             |
| Create, rename or delete tenants and companies                                                      | No tenant/company CRUD screen or API exists in this build                                           |
| View reports whose definition needs an employment token                                             | Report detail redirects to `/403`; API returns `403 FORBIDDEN_SCOPE` or `404 REPORT_NOT_FOUND`      |

:::

## Scope, tenancy and boundaries {#tenant-admin-scope}

Permissions decide _what_ an action may do; the access scope decides _which_
records it may touch. The demo account holds the `TENANT` scope in tenant
`STC`. A `TENANT` scope resolves to every company of the actor's home tenant
(`STC` has one seeded company, `STC`) and never crosses into `TCN` or `TCL`.
The `GROUP` scope is refused because the actor does not hold a `GROUP` scope.

::: table {#tbl-ta-scope caption="How the TENANT scope resolves for tenant.admin@example.com"}

| Dimension                | Resolution                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home tenant              | `STC`                                                                                                                                                     |
| Resolved companies       | `STC` (the single company of tenant `STC` in seed)                                                                                                        |
| Identity user list       | Twelve seeded users in tenant `STC` (`listIdentityUsers` capped at 100 rows)                                                                              |
| Role list                | Eleven system roles plus the `STC` tenant role `LEAVE_HR_HEAD` (12 rows)                                                                                  |
| Access scope list        | Users and scopes inside tenant `STC` (12 seeded rows, one per user)                                                                                       |
| Audit reads              | Tenant `STC` only; company filter is tenant-wide for the `TENANT` scope                                                                                   |
| Reports and exports      | Scoped to tenant `STC` and the four definitions whose permission the role holds                                                                           |
| Organization tree        | Tenant `STC`; seeded tree is in company `STC` (5 units, 2 job-family master values visible)                                                               |
| Organization/master APIs | Tenant `STC` rows only; `GROUP`/other-tenant targets are refused                                                                                          |
| Documents                | Tenant `STC` documents; employee-bound documents resolve to employees inside `STC`                                                                        |
| Dashboard counters       | The seeded dataset totals (12 users, 12 active, 0 pending, 12 roles); the query is not actor-filtered in this build, and all seeded users belong to `STC` |

:::

::: callout {type="warning" title="Tenant boundary is enforced server-side"}
Every identity, role, access-scope, organization, report, export, config,
workflow and document read is bound to the actor's tenant or resolved company
scope. A record belonging to another tenant fails closed with
`TENANT_SCOPE_VIOLATION` (or `FORBIDDEN_SCOPE` when the permission or company
is outside scope). Do not reuse a Tenant Admin session to probe `TCN` or
`TCL`; the product refuses it and records administrative identity actions in
the audit trail.
:::

## Before you start {#tenant-admin-before-start}

1. Read [Logging in](#login) and sign in as `tenant.admin@example.com` with
   password `password`.
2. Skim [Navigation and permission model](#navigation-and-permissions) for the
   permission and scope model.
3. Run `node scripts/manual/coverage.mjs --role tenant-admin` to reproduce the
   navigation, page and action matrix used in this manual.
4. Keep [Common errors](#common-errors) open while you learn the screens;
   role-specific cases are in
   [Tenant Admin troubleshooting](#tenant-admin-troubleshooting).
5. Use the shared [Glossary](#glossary) and the role glossary at
   [Tenant Admin glossary](#tenant-admin-glossary).
