# 20 — UI and navigation

Product conventions come from `AGENTS.md` and `DESIGN.md`: Inter for product
screens, shadcn primitives from `src/components/ui`, Altics icons only,
semantic tokens, `FieldGroup`/`Field` forms, Sonner toasts, one `h1` per page
via `PageHeader`, responsive full-width content, i18n through next-intl with
keys in both `en.json` and `id.json`.

## 1. Application shell

- The main sidebar keeps modules as direct entries (ADR 0025): Home contains
  Dashboard (`/dashboard`), Modules contains My workspace, People, Attendance
  & leave, Payroll, Hiring, Performance, Reports and Administration as module
  links (`/modules/<slug>`), and Work contains Approvals (`/approvals`) when
  the actor has an approval permission. A module entry appears only if the
  actor can open at least one submodule. Account menu, settings, notifications
  and the mobile bottom bar keep their existing destinations.
- Each module link opens its own hub page `/modules/<slug>` with a module title,
  description and 1/2/3-column card grid of that module's submodules as
  shortcut cards (`moduleDefinitions` / `filterModules` in
  `src/config/navigation.ts`). `/modules` shows the first visible module hub. The active module stays highlighted on its submodule routes.
  Positions, Masters and Onboarding are tabs on `/organization` and
  `/people/[id]`, not separate cards or sidebar items.
- The Performance module is temporarily hidden (`PERFORMANCE_NAV_HIDDEN`);
  its sidebar entry and hub are hidden while its routes and permission guards
  remain active for direct navigation.

The table below lists the submodule registry behind the module hubs; it is not
rendered as the full sidebar.

| Group       | Items (href)                                                                                                                                                                                                        | Visibility (any listed token)                                                                                                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home        | Dashboard (`/dashboard`)                                                                                                                                                                                            | everyone                                                                                                                                                                                                                                                                                                                                                                 |
| People      | Directory (`/people`), Organization (`/organization`), Attendance (`/attendance`)                                                                                                                                   | `hris.employee.read` / `hris.org.read` / `hris.attendance.read`, `hris.attendance.schedule.manage`, `hris.attendance.site.manage`                                                                                                                                                                                                                                        |
| Me          | My profile (`/me/profile`), My attendance (`/me/attendance`), My leave (`/me/leave`), My payslips (`/me/payslips`)                                                                                                  | `hris.self.read` / `hris.attendance.read` or `hris.self.read` / `hris.leave.read` / `hris.self.read`                                                                                                                                                                                                                                                                     |
| Work        | Approvals (`/approvals`)                                                                                                                                                                                            | any `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` / everyone                                                                                                                                                                                                                                    |
| Payroll     | Periods & runs (`/payroll`), Adjustments (`/payroll/adjustments`), Payslips (`/payroll/payslips`)                                                                                                                   | `hris.payroll.period.read` or `hris.payroll.run.read` / `hris.payroll.adjustment.read` or `hris.payroll.adjust` / `hris.payroll.payslip.read`                                                                                                                                                                                                                            |
| Hiring      | Vacancies (`/hiring/vacancies`), Pipeline (`/hiring/pipeline`), Candidates (`/hiring/candidates`), Interviews (`/hiring/interviews`), Offers (`/hiring/offers`)                                                     | `hris.hiring.vacancy.read` / `hris.hiring.vacancy.read` / `hris.hiring.candidate.read` / `hris.hiring.candidate.read` or `hris.hiring.application.manage` / `hris.hiring.offer.manage` or `hris.hiring.candidate.read`                                                                                                                                                   |
| Performance | Cycles (`/performance`), My performance (`/performance/my`), Team reviews (`/performance/team`), Competency (`/performance/competency`), Development (`/performance/development`), Career (`/performance/career`)   | `hris.performance.cycle.manage` or `hris.performance.calibrate` / `hris.performance.cycle.read` / `hris.performance.assessment.manager` or `hris.performance.goal.manage` / `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage` / `hris.developmentplan.manage` / `hris.performance.cycle.read` or `hris.careerpath.manage` |
| Reports     | Reports (`/reports`), Exports (`/exports`)                                                                                                                                                                          | group: `hris.report.view`; items: `hris.report.view` / `hris.report.export`, `hris.audit.read`                                                                                                                                                                                                                                                                           |
| Admin       | Users (`/admin/users`), Roles (`/admin/roles`), Access scopes (`/admin/access`), Companies (`/admin/companies`), Audit log (`/admin/audit`), Workflows (`/admin/workflows`), Configuration (`/admin/configuration`) | group/items: `hris.identity.user.read`, `hris.identity.role.read`, `hris.identity.access.manage`, `hris.audit.read`, `hris.workflow.config`, `hris.config.manage`                                                                                                                                                                                                        |

### Mobile MVP shell

On viewports below `md`, the primary navigation is a fixed bottom bar with
four permission-aware tabs: Attendance (`/me/attendance`), Leave
(`/me/leave`), Work (`/approvals` for approvers, `/notifications` otherwise)
and Me (`/me` hub). The header keeps the sidebar menu trigger, compact page
title, notification bell and account menu; locale/theme controls move to
Settings. The sidebar remains available as a mobile sheet and defaults to a
collapsed icon rail on desktop (remembered via `sidebar_state`). Short mobile
actions (attendance punch, leave cancel, approval decision) use bottom sheets;
long forms stay on dedicated pages. See `docs/adr/0018` and `docs/mobile-mvp.md`.

## 2. Route map (app routes)

Delivered route tree: 64 `page.tsx` files — 52 behind the authenticated
`(app)` shell, 6 auth pages, 1 public landing page, 3 public career portal
pages, `/403` and the standalone printable payslip `/payslips/[id]`.

| Area             | Route(s)                                                                                                                                                         | Notes                                                                                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public / auth    | `/`, `/login`, `/forgot-password`, `/reset-password`, `/accept-invitation`, `/verify-email`, `/two-factor`, `/403`                                               | `/` landing; no public self-registration; invitation link sets password                                                                                                                                                                    |
| Confirm password | `/confirm-password`                                                                                                                                              | session-checked in the page                                                                                                                                                                                                                |
| Career portal    | `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                                                               | public, candidate session for apply/profile                                                                                                                                                                                                |
| Home             | `/dashboard`                                                                                                                                                     | admin/team or personal view by permission                                                                                                                                                                                                  |
| Settings         | `/settings`, `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                                                             | `/settings` redirects to `/settings/password`; `/settings/profile` redirects to `/me/profile`                                                                                                                                              |
| Administration   | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/companies`, `/admin/audit`, `/admin/workflows`, `/admin/configuration`             | HRIS identity, company and workflow administration screens; `/admin/companies` requires `hris.config.manage`                                                                                                                               |
| People           | `/people`, `/people/new`, `/people/[id]`                                                                                                                         | directory, create, profile/timeline/documents/onboarding/attendance calendar tabs                                                                                                                                                          |
| Organization     | `/organization`                                                                                                                                                  | tree/positions/masters tabs                                                                                                                                                                                                                |
| Self service     | `/me`, `/me/profile`, `/me/attendance`, `/me/attendance/history`, `/me/attendance/corrections`, `/me/leave`, `/me/leave/new`, `/me/payslips`                     | `/me` hub and own records; permission-gated sections                                                                                                                                                                                       |
| Attendance admin | `/attendance`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`                                                                           | scope-aware admin views; `/attendance/days` has an employee picker and links each row to the employee attendance calendar; Schedules tab is company/org-unit scoped (multi-unit) with optional employee overrides and future-dated changes |
| Corrections      | `/corrections/[correctionId]/decision`, `/corrections/bulk`                                                                                                      | decision and bulk admin correction forms                                                                                                                                                                                                   |
| Approvals        | `/approvals`, `/approvals/[id]`                                                                                                                                  | shared approval center; detail resolves user and employee labels instead of raw IDs                                                                                                                                                        |
| Notifications    | `/notifications`                                                                                                                                                 | in-app notification list                                                                                                                                                                                                                   |
| Payroll          | `/payroll`, `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                        | periods/runs, review, adjustments, payslips, printable payslip                                                                                                                                                                             |
| Hiring           | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`       | hiring screens with loading/error boundaries                                                                                                                                                                                               |
| Performance      | `/performance`, `/performance/cycles/[id]`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` | HRD, self/team, competency, development, career                                                                                                                                                                                            |
| Reporting        | `/reports`, `/reports/[key]`, `/exports`                                                                                                                         | catalog, report view/saved views, export center                                                                                                                                                                                            |

## 3. UI states

Every data screen implements: loading skeleton, empty state with helper
action, inline field validation (amber), server/network error with retry,
403 page or toast (never raw codes), masked fields (`••••` with tooltip),
success toast + revalidation, impersonation banner. Forms use
`react-hook-form` + Zod + `next-safe-action`. Error codes map to
`errors.<CODE>` message keys.

## 4. Role landing

- Login redirects to a safe `next` path or `/dashboard` for every account;
  there is no role-specific landing redirect. Sidebar groups and items are
  permission-filtered (`filterNavGroups`), and out-of-scope pages redirect to
  `/403`. The `Me` group is shown only with its own tokens.

## 5. i18n

- Default locale `id` (from `APP_LOCALE`); English catalogue maintained. All
  labels, nav, empty states, errors (`errors.CODE`) have both keys.
- Current catalogues: 3008 leaf keys in both `src/messages/en.json` and
  `src/messages/id.json` (`npm run check:i18n` enforces parity; 3,005 baseline
  keys plus 3 authorized landmark/page keys).
- Date formatting uses the locale and the company timezone; money shows IDR
  (`Rp 8.500.000`).
