# Auditor role overview {#auditor-overview}

The Auditor is the read-only assurance role in STC HRIS. It reviews the
tenant's audit trail, reporting catalog, exported artifacts, identity records,
organisation structure, attendance context and payroll outcomes without gaining
permission to change business records. This manual documents everything the
seeded Auditor account can open, read, filter, export and hand off, together
with every boundary that redirects to `/403`.

::: callout {type="note" title="Seeded demo account"}
All examples in this manual use the seeded demo account
`auditor@example.com` with password `password`. Every value, name and email in
the text and figures comes from `prisma/seed.ts` and is safe to publish.
:::

## What this manual covers {#auditor-what-covers}

- The role facts for `HRIS-ROLE-011`: account type `AUDITOR`, default scope
  `TENANT` and 28 granted permission tokens.
- The complete route and action audit for the role: 41 reachable application
  screens, the reachable server actions, the self-service actions and every
  `/403` boundary.
- Field-by-field descriptions, validation rules, state handling, masking rules
  and error-code remediation for every reachable screen.
- Step-by-step workflows for the audit log, reports, saved views, exports and
  downloads, identity review, the masked employee directory, payroll and
  payslip reads, attendance context, notifications and account settings.
- Cross-module handoffs and a cannot-do list that states which role owns each
  action the Auditor cannot perform.

Shared chapters apply to every role and should be read first:
[How to use this manual](#how-to-use), [Logging in](#login),
[Navigation and permission model](#navigation-and-permissions),
[Common errors](#common-errors), [Glossary](#glossary) and
[Screenshot and annotation conventions](#screenshot-conventions).

## Role facts {#auditor-facts}

::: table {#tbl-auditor-facts caption="Auditor role facts and defaults"}

| Attribute                             | Value                                                                 |
| ------------------------------------- | --------------------------------------------------------------------- |
| Role manual                           | `auditor` (slice W9.11)                                               |
| Role code                             | `HRIS-ROLE-011`                                                       |
| Account type                          | `AUDITOR`                                                             |
| Demo account                          | `auditor@example.com`                                                 |
| Demo password                         | `password`                                                            |
| Default scope                         | `TENANT` (STC tenant; the seeded STC tenant contains the STC company) |
| Seeded employee link                  | `STC-00011` — Auditor                                                 |
| Granted permission tokens             | 28                                                                    |
| Navigation items (including settings) | 29                                                                    |
| Runtime-verified reachable app pages  | 41                                                                    |
| Base version                          | `W9.0`                                                                |

:::

The `TENANT` scope means the Auditor can read records for the STC company inside
its own tenant (STC) and never crosses into another tenant such as `TCN` or `TCL`.
It does not bypass field masking: statutory identifiers, bank details, salary
amounts and other people's personal data remain masked unless the role holds
the field permission.

## What the Auditor can do {#auditor-can}

- Open the dashboard with tenant-wide user statistics, role distribution,
  signup chart and recent users.
- Read the append-only audit log, filter it, expand event details and follow
  the audit events report for masked, exportable slices.
- Browse the report catalog and run all 13 seeded reports that the role can
  view. Save private filter combinations, apply shared views and request CSV or
  HTML exports.
- Track every export job in the tenant from the Exports job center, mint a
  short-lived download token for ready artifacts and download the generated
  file before it expires.
- Read identity accounts, the role catalog and each role's permission mapping,
  including the tenant-defined Leave HR Head role.
- Read the employee directory and masked employee profiles (profile, timeline,
  documents and onboarding tabs) inside the tenant scope.
- Read the organisation tree, positions and master data.
- Read attendance administration context (sites, shifts, schedules, computed
  days, correction requests and exceptions) and personal attendance, leave
  balances and payslips.
- Read payroll periods, runs, adjustments, monthly values and payslips with
  salary and deduction amounts masked where the role lacks `hris.salary.view`.
- Read hiring vacancies, pipeline, candidates, interviews and offers (offered
  salary masked).
- Read published performance cycles for self, competency gap results and
  career readiness data.
- Use self-service features available to every signed-in user: own
  notifications, own account profile, password, two-factor authentication,
  appearance and locale, own attendance punches and correction requests, and
  private saved report views.

## What the Auditor cannot do {#auditor-cannot}

- **No business write permissions.** The role has no create, update, delete,
  approve, finalize, pay, manage or configure token for HR, payroll, hiring,
  attendance policy, performance, identity administration or configuration.
- **No payroll operations.** It cannot open or close a period, create,
  calculate, verify, approve, finance sign off, finalize or pay a run, or
  create adjustments.
- **No identity administration.** It cannot create or edit users, assign or
  revoke roles, create tenant roles, manage access scopes or impersonate.
- **No access to `/admin/access`, `/approvals`, bulk corrections, leave request
  creation, employee creation, performance cycle administration, team reviews
  or development plans.** Each of those redirects to `/403`.
- **No statutory, bank or salary visibility.** Those columns and fields are
  omitted or replaced with the mask `••••` for the Auditor.
- **No cross-tenant access.** Records from another tenant return
  `TENANT_SCOPE_VIOLATION` or a not-found response depending on the endpoint.
- **No editing or deleting audit events.** The audit trail is append-only; the
  interface exposes read, filter, expand and export only.

## Who uses this manual {#auditor-who-uses}

Internal auditors, compliance reviewers, HR governance analysts and support
engineers who reproduce an Auditor session in the seeded demo environment.
Every section states the permission token or masking rule that explains what
the screen shows, so a reviewer can predict the result of a role or field
change without guessing.

## Reading order {#auditor-reading-order}

1. [Auditor pages, actions and permissions](#auditor-pages-actions) — complete
   route, navigation, permission and action matrix.
2. [Auditor workflows](#auditor-workflows) — task-by-task walkthroughs for the
   audit log, reports, exports and every read-only module.
3. [Auditor troubleshooting](#auditor-troubleshooting) — 403 causes, empty
   states, validation rules, error codes and FAQ.
4. [Auditor screens and fields](#auditor-screens) — field-by-field reference
   for every reachable screen and its states.
5. [Auditor glossary](#auditor-glossary) and the [shared glossary](#glossary).
