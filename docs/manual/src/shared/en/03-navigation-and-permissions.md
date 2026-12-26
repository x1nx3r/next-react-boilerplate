# Navigation and permission model {#navigation-and-permissions}

## Sidebar groups {#sidebar-groups}

The sidebar is built from `src/config/navigation.ts`. A group appears only
when the signed-in user holds at least one permission for one of its items.
Empty groups are hidden so the sidebar never shows dead links.

::: table {#sidebar-groups-table caption="Sidebar groups and their contents"}

| Group          | What it holds                                                         |
| -------------- | --------------------------------------------------------------------- |
| Home           | Dashboard                                                             |
| People         | Directory, Organization, Attendance                                   |
| Me             | My profile, My attendance, My leave, My payslips                      |
| Work           | Approvals, Notifications                                              |
| Payroll        | Periods & runs, Adjustments, Payslips                                 |
| Hiring         | Vacancies, Pipeline, Candidates, Interviews, Offers                   |
| Performance    | Cycles, My performance, Team reviews, Competency, Development, Career |
| Reports        | Reports, Exports                                                      |
| Administration | Users, Roles, Access scopes, Audit log                                |

:::

## Role model {#role-model}

A user has one primary system role, selected from the registry in
`src/lib/identity/permission-registry.ts`. A role is a named bundle of
permission tokens. The tenant-scoped **Leave HR Head** role adds leave approval
on top of HR Admin for the HR Head demo account.

## Permission tokens {#permission-tokens}

Permissions follow the pattern `hris.<module>.<action>`, for example
`hris.employee.read`, `hris.payroll.run.approve` or `hris.hiring.vacancy.edit`.
Every token in the navigation config and in a page guard must exist in the
permission registry; the coverage report flags any token that does not.

A page shows its content only when the guard succeeds. When the guard fails
the app redirects to `/403`. Server actions re-check the same permission close
to the data, so hiding a button is never the only protection.

## Scope and 403 {#scope-and-403}

Permissions decide _what_ an action may do; the access scope decides _which
records_ it may touch. Scopes are `OWN`, `DIRECT_REPORTS`, `DEPARTMENT`,
`COMPANY`, `TENANT`, `ASSIGNED` and `GROUP`. A role can hold a permission and
still see an empty list because its scope does not cover the record.

## Role catalog {#role-catalog}

::: table {#role-catalog-table caption="System roles, default scopes and demo accounts"}

| Role manual      | Role codes                        | Default scope  | Demo account                 |
| ---------------- | --------------------------------- | -------------- | ---------------------------- |
| Platform Admin   | `HRIS-ROLE-001`                   | GROUP          | `platform@example.com`       |
| Tenant Admin     | `HRIS-ROLE-002`                   | TENANT         | `tenant.admin@example.com`   |
| HR Admin         | `HRIS-ROLE-003`                   | COMPANY        | `hrd@example.com`            |
| Payroll Officer  | `HRIS-ROLE-004`                   | COMPANY        | `payroll@example.com`        |
| Recruiter        | `HRIS-ROLE-005`                   | COMPANY        | `recruiter@example.com`      |
| Hiring Manager   | `HRIS-ROLE-006`                   | ASSIGNED       | `hiring.manager@example.com` |
| Manager          | `HRIS-ROLE-007`                   | DIRECT_REPORTS | `manager@example.com`        |
| Employee         | `HRIS-ROLE-008`                   | OWN            | `employee@example.com`       |
| Finance Analyst  | `HRIS-ROLE-009`                   | COMPANY        | `finance@example.com`        |
| Attendance Admin | `HRIS-ROLE-010`                   | COMPANY        | `attendance@example.com`     |
| Auditor          | `HRIS-ROLE-011`                   | TENANT         | `auditor@example.com`        |
| HR Head          | `HRIS-ROLE-003` + `LEAVE_HR_HEAD` | COMPANY        | `hr.head@example.com`        |

:::
Each role manual lists the pages and actions reachable with its role codes.
Role authors generate that list with the coverage CLI described in
`docs/manual/README.md`.
