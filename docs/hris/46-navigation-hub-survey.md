# 46 — Navigation Hub Survey

- Date: 2026-12-31
- Code checked: `main` at `225b810`
- Input: boss sketch for a narrow left sidebar plus a right-hand page with a
  section title, section subtitles and 3-column card grids for navigation
  shortcuts.
- Related ADR: [ADR 0024](../adr/0024-navigation-hub-and-card-grid.md)

## 1. Current navigation inventory

Source of truth: `src/config/navigation.ts`. Sidebar items are permission
filtered with `filterSidebarNavGroups`. `performance` currently has
`hidden: true` and is not shown in the sidebar while its routes and guards stay
active.

| Sidebar group | Items and routes                                                                                                                                                                                                                       | Primary permission gates                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Home          | Dashboard (`/dashboard`)                                                                                                                                                                                                               | everyone                                                                                                                        |
| Me            | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                                     | `hris.self.read`, `hris.attendance.read` or `hris.self.read`, `hris.leave.read`, `hris.self.read` + `hris.payroll.payslip.read` |
| People        | Directory (`/people`), Organization (`/organization`), Attendance (`/attendance`), Leave types (`/leave/types`), Attendance settings (`/attendance/settings`)                                                                          | `hris.employee.read`, `hris.org.read`, `hris.attendance.read`, `hris.leave.policy.manage`, config/attendance/leave policy       |
| Work          | Approvals (`/approvals`)                                                                                                                                                                                                               | any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve`   |
| Payroll       | Periods & runs (`/payroll`), Salary components (`/payroll/components`), Payroll settings (`/payroll/settings`), Compensations (`/payroll/compensations`), Adjustments (`/payroll/adjustments`), Payslips (`/payroll/payslips`)         | payroll period/run/component/compensation/adjustment/payslip tokens, `hris.config.manage`                                       |
| Hiring        | Vacancies (`/hiring/vacancies`), Pipeline (`/hiring/pipeline`), Candidates (`/hiring/candidates`), Interviews (`/hiring/interviews`), Offers (`/hiring/offers`)                                                                        | `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.application.manage`, `hris.hiring.offer.manage`          |
| Performance   | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`) — **hidden for now** | performance/competency/development/career tokens                                                                                |
| Reports       | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                                             | `hris.report.view`, `hris.report.export` or `hris.audit.read` + report view                                                     |
| Admin         | Users (`/admin/users`), Roles (`/admin/roles`), Access scopes (`/admin/access`), Companies (`/admin/companies`), Audit log (`/admin/audit`), Workflows (`/admin/workflows`), Configuration (`/admin/configuration`)                    | identity/config/workflow/audit tokens                                                                                           |

Outside the sidebar today:

- Notifications (`/notifications`) lives in the top bar bell.
- Profile, password, appearance and security live in the user menu and
  `/settings/*`.
- `/me` is the mobile "Me" hub.
- Mobile bottom navigation (ADR 0018 / 0023) has Attendance, Leave, Work
  (Approvals or Notifications) and Me. The mobile sidebar is the same sidebar
  configuration rendered in a sheet.
- Post-login landing: `/dashboard` on desktop; `/me/attendance` on mobile or
  installed PWA (ADR 0023).

## 2. Current sidebar size by seeded role

Counts below exclude the temporarily hidden Performance group. The number in
parentheses is the number of visible items; the group list shows how many items
each role sees.

| Role                   | Groups | Visible sidebar items |
| ---------------------- | ------ | --------------------- |
| Platform / Super Admin | 8      | 31                    |
| Tenant Admin           | 5      | 13                    |
| HRD / HR Admin         | 7      | 16                    |
| Payroll                | 4      | 9                     |
| Recruiter              | 3      | 7                     |
| Hiring Manager         | 3      | 7                     |
| Manager                | 6      | 10                    |
| Employee               | 4      | 7                     |
| Finance                | 3      | 8                     |
| Attendance Admin       | 4      | 8                     |
| Auditor                | 7      | 23                    |

If Performance is re-enabled, Platform Admin adds 6 items, HRD adds 6, Manager
adds 5, Employee adds 4 and Auditor adds 3.

## 3. Survey findings

1. The sidebar is doing two jobs at once: direct access to frequent tasks and a
   directory of every module. Platform Admin sees 31 links across 8 groups;
   Auditor sees 23; HRD sees 16.
2. Repeated/competing entry points exist: `My payslips` (`/me/payslips`) and
   `Payslips` (`/payroll/payslips`), and `My performance` versus module-level
   performance pages. They serve different scopes and keep distinct labels.
3. Mobile already uses a small, permission-aware bottom bar plus an icon-rail
   sidebar sheet; desktop follows the same model.
4. The corrected target is **modules in the sidebar, submodules as cards on
   each module hub page**. The boss sketch maps to a sidebar module entry that
   opens a sectioned card grid of that module's submodules.
5. Performance is currently hidden from the sidebar. The module registry uses
   one `PERFORMANCE_NAV_HIDDEN` flag for both the sidebar entry and its hub.
6. Permissions do not change. Hub cards reuse existing `NavItem` permission
   checks (`permissions` + `permissionGroups`); empty modules are hidden.

## 4. Final mapping

### 4.1 Sidebar

| Group   | Sidebar entries                                                                                                                                                                                                                                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home    | Dashboard (`/dashboard`)                                                                                                                                                                                                                                                                                                    |
| Modules | My workspace (`/modules/my-workspace`), People (`/modules/people`), Attendance & leave (`/modules/attendance-leave`), Payroll (`/modules/payroll`), Hiring (`/modules/hiring`), Performance (`/modules/performance`, hidden while the flag is on), Reports (`/modules/reports`), Administration (`/modules/administration`) |
| Work    | Approvals (`/approvals`) when the actor has an approval permission                                                                                                                                                                                                                                                          |

A module entry appears only if the actor can open at least one of its
submodules. Account menu, settings, notifications and the mobile bottom bar
remain unchanged. On a submodule route, its parent module is highlighted in the
sidebar (`activeModuleHubHref`).

### 4.2 Module hub pages `/modules/<slug>`

Each module page has its module title and description (section title/subtitle)
and renders its submodules as a 1/2/3-column responsive card grid. `/modules`
shows the first visible module hub (or an empty state if none).

| Module (slug)                               | Submodule cards                                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **My workspace** (`my-workspace`)           | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                             |
| **People** (`people`)                       | Directory (`/people`), Organization (`/organization`)                                                                                                                                                                          |
| **Attendance & leave** (`attendance-leave`) | Attendance (`/attendance`), Leave types (`/leave/types`), Attendance settings (`/attendance/settings`)                                                                                                                         |
| **Payroll** (`payroll`)                     | Periods & runs (`/payroll`), Salary components (`/payroll/components`), Payroll settings (`/payroll/settings`), Compensations (`/payroll/compensations`), Adjustments (`/payroll/adjustments`), Payslips (`/payroll/payslips`) |
| **Hiring** (`hiring`)                       | Vacancies (`/hiring/vacancies`), Pipeline (`/hiring/pipeline`), Candidates (`/hiring/candidates`), Interviews (`/hiring/interviews`), Offers (`/hiring/offers`)                                                                |
| **Performance** (`performance`, hidden)     | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`)              |
| **Reports** (`reports`)                     | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                                     |
| **Administration** (`administration`)       | Users (`/admin/users`), Roles (`/admin/roles`), Access scopes (`/admin/access`), Companies (`/admin/companies`), Audit log (`/admin/audit`), Workflows (`/admin/workflows`), Configuration (`/admin/configuration`)            |

## 5. Implementation notes

- `moduleDefinitions` and `filterModules` are the source for module sidebar
  entries and hub pages; `navGroups` remains the submodule route registry for
  breadcrumbs and compatibility.
- `filterSidebarNavGroups` returns Home (Dashboard), visible module entries
  with active-item counts, and Work (Approvals when permitted).
- Clicking a module opens `/modules/<slug>` with submodule cards built from
  `ModuleCard`; clicking a card opens the existing route unchanged.
- Existing permissions, route guards, mobile bottom navigation, `/me` hub,
  post-login landing and notifications placement remain unchanged.
- Both-locale copy covers module descriptions, section subtitles and card
  descriptions; the UI-hardening ledger is updated.
