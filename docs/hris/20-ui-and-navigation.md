# 20 — UI and navigation

Product conventions come from `AGENTS.md` and `DESIGN.md`: Inter for product
screens, shadcn primitives from `src/components/ui`, Altics icons only,
semantic tokens, `FieldGroup`/`Field` forms, Sonner toasts, one `h1` per page
via `PageHeader`, responsive full-width content, i18n through next-intl with
keys in both `en.json` and `id.json`.

## 1. Application shell

- Top-level groups in the sidebar; an item is shown only when the user holds
  the permission listed in `src/config/navigation.ts`.

| Group       | Items                                                                                    | Visibility                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Home        | Dashboard                                                                                | everyone                                                                                                    |
| People      | Directory, Organization, Positions, Masters, Onboarding                                  | `hris.employee.read` / `hris.org.read` / `hris.position.read` / `hris.master.read` / `hris.onboarding.read` |
| Me          | My profile, My attendance, My leave, My payslips, My performance                         | everyone (self tokens)                                                                                      |
| Work        | Approvals, Notifications                                                                 | any `*.approve` token / everyone                                                                            |
| Payroll     | Periods & runs, Adjustments, Payslips, Reports                                           | payroll tokens                                                                                              |
| Hiring      | Vacancies, Pipeline, Candidates, Interviews, Offers                                      | `hris.hiring.*`                                                                                             |
| Performance | Cycles, My performance, Team reviews, Competency, Development, Career                    | performance tokens                                                                                          |
| Reports     | Reports, Exports                                                                         | `hris.report.view`                                                                                          |
| Admin       | Users, Roles, Access scopes, Audit log, Workflows, Configuration, Notification templates | identity/admin tokens                                                                                       |

- Header: breadcrumbs, notification bell (unread count, dropdown, mark read),
  locale switcher, theme picker, user menu (settings, sign out).
- Impersonation banner: persistent yellow bar under the header showing actor
  and target, with an "End impersonation" button; rendered whenever the session
  is impersonated.
- Root `/` stays the public landing page (`docs/adr/0010`). Authenticated users
  are redirected to `/dashboard` from the sidebar logo link.

## 2. Route map (app routes)

| Pack screen                     | Route                                                           | Notes                                               |
| ------------------------------- | --------------------------------------------------------------- | --------------------------------------------------- |
| SCR-001 SSO Login               | `/login`                                                        | Better Auth; Google button shown when configured    |
| SCR-002 Account activation      | `/login?error=…` messages; admin `/admin/users`                 | Activation is automatic by gate                     |
| SCR-003 Employee directory      | `/people`                                                       | search, filters, mask                               |
| SCR-004 Employee detail         | `/people/[id]`                                                  | profile tab, edit inline                            |
| SCR-005 Timeline                | `/people/[id]` tab `?tab=timeline`                              | effective-dated list                                |
| SCR-006 Documents               | `/people/[id]` tab `?tab=documents`                             | upload, download token                              |
| SCR-007 Create/Edit employee    | `/people/new`, edit in detail                                   | two-step form                                       |
| SCR-008 Employment event        | dialog on `/people/[id]`                                        | promotion/transfer/manager/contract/status          |
| SCR-009 Org tree                | `/organization`                                                 | tree view                                           |
| SCR-010 Positions               | `/organization?tab=positions`                                   | occupancy count                                     |
| SCR-011 Masters                 | `/organization?tab=masters`                                     | job family, level, grade, employment type/status    |
| SCR-012 Mobile home             | `/me`                                                           | today status, quick check-in, leave summary, alerts |
| SCR-013 Check-in/out            | `/me/attendance`                                                | camera + geolocation capture, mobile-first          |
| SCR-014 Attendance history      | `/me/attendance` and `/attendance`                              | scope-aware                                         |
| SCR-015 Correction form         | `/me/attendance/corrections`                                    |                                                     |
| SCR-016 Leave quota & history   | `/me/leave`                                                     | quota cards + requests                              |
| SCR-017 Leave request form      | `/me/leave/new`                                                 | quota impact preview                                |
| SCR-018 Approval center         | `/approvals`                                                    | tasks list with actions                             |
| SCR-019 Workflow status         | `/approvals/[id]`                                               | history timeline                                    |
| SCR-020 Payroll periods & runs  | `/payroll`                                                      | periods + runs                                      |
| SCR-021 Payroll review          | `/payroll/runs/[id]`                                            | steps and controls                                  |
| SCR-022 Adjustment form         | `/payroll/adjustments`                                          |                                                     |
| SCR-023 Payslips                | `/payroll/payslips`, `/me/payslips`                             | own list for employees                              |
| SCR-024 Career portal           | `/careers/[tenant]`                                             | public, no app shell                                |
| SCR-025 Candidate application   | `/careers/[tenant]/jobs/[id]`                                   | candidate session                                   |
| SCR-026 Candidate profile       | `/careers/[tenant]/me/profile`                                  |                                                     |
| SCR-027 Pipeline board          | `/hiring/pipeline`                                              |                                                     |
| SCR-028 Interview & scorecard   | `/hiring/interviews`                                            |                                                     |
| SCR-029 Offer preview/send      | `/hiring/offers`                                                |                                                     |
| SCR-030 Performance cycles      | `/performance`                                                  | HRD                                                 |
| SCR-031 Goal/assessment form    | `/performance/my`, `/performance/team`                          |                                                     |
| SCR-032 360 review input        | `/performance/my?tab=peers`                                     |                                                     |
| SCR-033 Competency gap & plan   | `/performance/competency`, `/performance/development`           |                                                     |
| SCR-034 Career path             | `/performance/career`                                           |                                                     |
| SCR-035 Reports dashboard       | `/reports`, `/reports/[key]`                                    |                                                     |
| SCR-036 Export job center       | `/exports`                                                      |                                                     |
| SCR-037 Identity administration | `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit` |                                                     |
| SCR-038 Onboarding checklist    | `/people/[id]?tab=onboarding`                                   |                                                     |
| SCR-039 Self-service profile    | `/me/profile`                                                   | whitelisted fields                                  |
| — Notification center           | `/notifications`                                                | in-app list                                         |
| — Settings                      | `/settings/*`                                                   | profile, password, appearance, security (existing)  |
| — Workflow & config admin       | `/admin/workflows`, `/admin/config`, `/admin/notifications`     |                                                     |

## 3. UI states

Every data screen implements: loading skeleton, empty state with helper
action, inline field validation (amber), server/network error with retry,
403 page or toast (never raw codes), masked fields (`••••` with tooltip),
success toast + revalidation, impersonation banner. Forms use
`react-hook-form` + Zod + `next-safe-action`. Error codes map to
`errors.<CODE>` message keys.

## 4. Role landing

- After login: `PLATFORM_ADMIN`, `TENANT_ADMIN`, `HRD`, `AUDITOR` -> `/dashboard`;
  `PAYROLL`/`FINANCE` -> `/payroll`; `RECRUITER`/`HIRING_MANAGER` -> `/hiring/pipeline`;
  `ATTENDANCE_ADMIN` -> `/attendance`; `MANAGER` -> `/approvals`;
  `EMPLOYEE` -> `/me`.

## 5. i18n

- Default locale `id` (from `APP_LOCALE`); English catalogue maintained. All
  labels, nav, empty states, errors (`errors.CODE`) have both keys.
- Date formatting uses the locale and the company timezone; money shows IDR
  (`Rp 8.500.000`).
