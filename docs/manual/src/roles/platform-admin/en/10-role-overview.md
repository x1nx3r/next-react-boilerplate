# Platform Admin role overview {#platform-admin-overview}

The **Platform Admin** is the platform-owner and support role of STC HRIS. It
holds the system role `HRIS-ROLE-001` (_Platform / Super Admin_) with a
default `GROUP` access scope, so it can administer identity, roles, access,
configuration, workflows, audit and reporting across the seeded STC Group.
This manual documents every screen, action and boundary for that role at base
version `W9.0`.

## Who this role is {#platform-admin-who}

A Platform Admin provisions and maintains the accounts, role assignments and
data scopes that every other role uses. The role is also the escalation point
for configuration, workflow definitions, numbering, audit investigations and
export jobs. In the seeded demo the role has **100 permission tokens** and is
the only role that can impersonate accounts and read or write every module.

::: table {#tbl-platform-admin-facts caption="Platform Admin role facts"}

| Fact                 | Value                                        |
| -------------------- | -------------------------------------------- |
| Role id              | `platform-admin` (manual slice W9.1)         |
| Role code            | `HRIS-ROLE-001` — Platform / Super Admin     |
| Account type         | `PLATFORM_ADMIN`                             |
| Demo account         | `platform@example.com` / password `password` |
| Demo display name    | Platform Admin                               |
| Demo home tenant     | `STC` (member of `STC Group`)                |
| Default access scope | `GROUP`                                      |
| Permission tokens    | 100 of 100 registered tokens                 |
| Linked employee      | `STC-00001` (seeded employee record)         |
| Base version         | `W9.0`                                       |

:::

## Demo account and scope {#platform-admin-demo}

Sign in with `platform@example.com` and the password `password`. On success the
app opens `/dashboard`. The account is **active** and holds the `GROUP` scope
granted on 1 January 2024 with no end date. The same account appears in
**Administration → Users** with the `HRIS-ROLE-001` badge and in
**Administration → Access scopes** with the `Group` scope and the target
`Whole boundary`.

::: callout {type="note" title="Seeded demo data only"}
Every name, email, company, code and value in this manual comes from
`prisma/seed.ts`. The seed creates one group (`STC Group`), three tenants
(`STC`, `TCN`, `TCL`), one company per tenant, twelve demo users, five
organization units, five positions, eighteen master values and the demo
records used in the screenshots.
:::

## What the Platform Admin can do {#platform-admin-can}

The role combines platform administration with full operational access. The
table below groups its capabilities; chapter
[Reachable pages, navigation and actions](#platform-admin-pages) lists every
route, action and permission token.

::: table {#tbl-platform-admin-capabilities caption="Platform Admin capability areas"}

| Area                               | What the role does                                                                        | Main screens or surfaces                         |
| ---------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Identity administration            | Create, edit, activate, suspend and revoke user accounts; link employees                  | `/admin/users`, `/admin/access`                  |
| Role and permission administration | Read all system and tenant roles; create and edit tenant roles with `CUSTOM_` codes       | `/admin/roles`, `/admin/roles/[id]`              |
| Access scopes                      | Grant and update effective-dated `OWN` to `GROUP` scopes per user                         | `/admin/access`                                  |
| Impersonation                      | Start a time-boxed, reasoned session (read-only by default) and stop it                   | `/admin/users` row actions                       |
| Audit                              | Query the append-only audit trail by actor, action, entity and date                       | `/admin/audit`                                   |
| Organization and master data       | Maintain the org tree, positions and master values                                        | `/organization` (three tabs)                     |
| Configuration and workflows        | Read and update configuration entries; create/update workflow definitions and delegations | `/api/v1/config`, `/api/v1/workflow-definitions` |
| Numbering                          | Owns employee-code template configuration (`hris.numbering.configure`)                    | employee numbering service                       |
| Reporting and exports              | View the report catalog, run reports, save shared views, request CSV/HTML exports         | `/reports`, `/reports/[key]`, `/exports`         |
| Self-service and security          | Update own profile, password, appearance and two-factor authentication                    | `/settings/*`                                    |
| Operations                         | Full access to People, Attendance, Payroll, Hiring and Performance screens                | module routes                                    |

:::

## What the Platform Admin cannot do {#platform-admin-cannot}

Permissions still enforce invariants for this role. The following actions are
refused by the product even for `HRIS-ROLE-001`:

::: table {#tbl-platform-admin-cannot caption="Actions the Platform Admin cannot perform"}

| Cannot do                                                 | Reason or error code                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Edit or delete the eleven canonical system roles          | System roles are shared; `immutableRole` and the detail screen hides edit |
| Rename or delete the default Employee role                | `defaultRole`                                                             |
| Delete a role that is assigned to users                   | `roleInUse`                                                               |
| Change own roles or permissions                           | `SELF_ESCALATION_FORBIDDEN`                                               |
| Modify or delete own account from admin screens           | `CANNOT_MODIFY_SELF`                                                      |
| Impersonate own account                                   | `CANNOT_IMPERSONATE_SELF`                                                 |
| Impersonate a non-active account                          | `IMPERSONATION_INACTIVE_TARGET`                                           |
| Start a second impersonation for the same target          | `IMPERSONATION_ACTIVE`                                                    |
| Write records during read-only impersonation              | Read-only impersonation is blocked server-side                            |
| Update or delete audit events                             | Audit table is append-only; reads are `/admin/audit` only                 |
| Approve a workflow task that is not assigned to the actor | Task ownership check on decide                                            |
| Self-approve when the definition forbids it               | `SELF_APPROVAL_FORBIDDEN`                                                 |
| Create tenants or companies from a screen                 | No tenant/company CRUD screen exists in this build                        |
| Edit configuration or workflow definitions from a screen  | API-only surfaces in this build                                           |
| Export a sensitive report without `hris.export`           | `requiresSensitivePermission` (this role holds the token)                 |

:::

## Scope, tenancy and boundaries {#platform-admin-scope}

Permissions decide _what_ an action may do; the access scope decides _which_
records it may touch. The `GROUP` scope resolves the actor's company list to
every company in the actor's group. The platform account's home tenant remains
`STC`, which matters for modules that are bound to the home tenant.

::: table {#tbl-platform-admin-scope caption="How the GROUP scope resolves for platform@example.com"}

| Dimension                | Resolution                                                    |
| ------------------------ | ------------------------------------------------------------- |
| Home tenant              | `STC`                                                         |
| Resolved companies       | `STC`, `TCN`, `TCL` (one company per tenant in seed)          |
| Employee directory scope | Companies resolved by the `GROUP` scope, across the group     |
| Identity user list       | Home tenant plus every tenant owning a resolved group company |
| Access scope list        | Users and scopes inside the resolved tenant boundary          |
| Audit reads              | Home tenant (`STC`) only; audit queries are tenant-bound      |
| Reports and exports      | Scoped to the resolved companies and the report's permission  |
| Organization tree        | Companies of the actor; the seeded tree is in company `STC`   |

:::

::: callout {type="warning" title="Cross-tenant reads are audited"}
A group-scoped role may read identity records in other tenants of the same
group. Every such administrative read or write is recorded in the audit trail
with the actor, entity, request id and IP address. Do not use the role to
browse tenants without a business reason.
:::

## Before you start {#platform-admin-before-start}

1. Read [Logging in](#login) and sign in as `platform@example.com`.
2. Skim [Navigation and permission model](#navigation-and-permissions) for the
   permission and scope model.
3. Keep [Common errors](#common-errors) open while you learn the screens;
   role-specific cases are in
   [Platform Admin troubleshooting](#platform-admin-troubleshooting).
4. Use the shared [Glossary](#glossary) and the role glossary at
   [Platform Admin glossary](#platform-admin-glossary).
