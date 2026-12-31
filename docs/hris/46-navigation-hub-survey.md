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
   performance pages. They serve different scopes and should keep distinct
   labels, but both are navigation cards rather than permanently visible
   sidebar rows.
3. Mobile already uses a small, permission-aware bottom bar plus an icon-rail
   sidebar sheet; moving module shortcuts to a hub makes desktop consistent
   with that model.
4. The boss sketch maps cleanly to a **sectioned card-grid hub page** reachable
   from a short sidebar: **Dashboard**, **Modules**, and **Approvals**.
5. Performance is currently hidden from the sidebar. The hub must honor the
   same `hidden` group flag so the temporary disable remains one switch.
6. Permissions do not need to change. Cards can reuse the existing
   `NavItem` permission checks (`permissions` + `permissionGroups`) and the
   existing `hidden` flag.

## 4. Proposed mapping

### 4.1 Sidebar (direct destinations)

| Sidebar item | Route        | Visibility                            |
| ------------ | ------------ | ------------------------------------- |
| Dashboard    | `/dashboard` | everyone                              |
| Modules      | `/modules`   | everyone                              |
| Approvals    | `/approvals` | existing `APPROVAL_PERMISSIONS` check |

Account/user menu remains Profile, Settings, Password, Security, Sign out.
Notifications stays in the top bar. Mobile bottom bar remains unchanged.

### 4.2 Hub page `/modules`

Section title: **Modules**; section subtitle explains that only workspaces
available to the signed-in role are shown. Cards are 1 column on mobile,
2 columns on tablet and 3 columns on desktop (matching the sketch). Each card
shows icon, module title and a short description; the whole card is a link.

| Section                                           | Cards (route)                                                                                                                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **My workspace**                                  | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                             |
| **People**                                        | Directory (`/people`), Organization (`/organization`)                                                                                                                                                                          |
| **Attendance & leave**                            | Attendance (`/attendance`), Leave types (`/leave/types`), Attendance settings (`/attendance/settings`)                                                                                                                         |
| **Payroll**                                       | Periods & runs (`/payroll`), Salary components (`/payroll/components`), Payroll settings (`/payroll/settings`), Compensations (`/payroll/compensations`), Adjustments (`/payroll/adjustments`), Payslips (`/payroll/payslips`) |
| **Hiring**                                        | Vacancies (`/hiring/vacancies`), Pipeline (`/hiring/pipeline`), Candidates (`/hiring/candidates`), Interviews (`/hiring/interviews`), Offers (`/hiring/offers`)                                                                |
| **Performance** _(hidden while group flag is on)_ | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`)              |
| **Reports**                                       | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                                     |
| **Administration**                                | Users (`/admin/users`), Roles (`/admin/roles`), Access scopes (`/admin/access`), Companies (`/admin/companies`), Audit log (`/admin/audit`), Workflows (`/admin/workflows`), Configuration (`/admin/configuration`)            |

Rules:

- Keep existing permissions and permission groups unchanged.
- Hide a section when no card in it is visible; keep empty state friendly.
- Reuse the existing icons, titles and nav order from `navigation.ts`; add
  concise one-line descriptions and section subtitle keys in both locales.
- `hidden: true` on a nav group hides its hub section too.
- Sidebar `Modules` link should stay active or visually identify the current
  module context; breadcrumbs remain the in-page route context.
- Do not change mobile bottom navigation, `/me` hub, post-login landing or
  existing route guards in the first implementation.

## 5. Open questions before implementation

1. Confirm final Indonesian/English labels for the hub title, section
   subtitles and short card descriptions (proposed: `Modules` / `Modul`).
2. Confirm whether **Approvals** should also appear as a hub card or stay a
   sidebar-only shortcut (proposed: sidebar only).
3. Confirm whether **My workspace** should stay first on mobile hub too
   (proposed: yes, matching the sketch's top section).
4. When Performance is re-enabled, decide whether its 6 cards should live
   under one Performance section or split into Performance / Development.
