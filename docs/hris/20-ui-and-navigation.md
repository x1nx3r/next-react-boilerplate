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

Delivered route tree: 64 `page.tsx` files — 52 behind the authenticated
`(app)` shell, 6 auth pages, 1 public landing page, 3 public career portal
pages, `/403` and the standalone printable payslip `/payslips/[id]`.

| Area             | Route(s)                                                                                                                                                         | Notes                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Public / auth    | `/`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/two-factor`, `/403`                                                                     | `/` landing; no public self-registration                       |
| Confirm password | `/confirm-password`                                                                                                                                              | session-checked in the page                                    |
| Career portal    | `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile`                                                                               | public, candidate session for apply/profile                    |
| Home             | `/dashboard`                                                                                                                                                     | admin/team or personal view by permission                      |
| Settings         | `/settings`, `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                                                             | `/settings` redirects to `/settings/profile`                   |
| Identity admin   | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit`                                                                             | HRIS identity admin screens                                    |
| People           | `/people`, `/people/new`, `/people/[id]`                                                                                                                         | directory, create, profile/timeline/documents tabs             |
| Organization     | `/organization`                                                                                                                                                  | tree/positions/masters tabs                                    |
| Self service     | `/me/profile`, `/me/attendance`, `/me/attendance/corrections`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                      | own records; permission-gated sections                         |
| Attendance admin | `/attendance`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`                                                                           | scope-aware admin views                                        |
| Corrections      | `/corrections/[correctionId]/decision`, `/corrections/bulk`                                                                                                      | decision and bulk admin correction forms                       |
| Approvals        | `/approvals`, `/approvals/[id]`                                                                                                                                  | shared approval center and workflow detail                     |
| Notifications    | `/notifications`                                                                                                                                                 | in-app notification list                                       |
| Payroll          | `/payroll`, `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]`                                        | periods/runs, review, adjustments, payslips, printable payslip |
| Hiring           | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`       | hiring screens with loading/error boundaries                   |
| Performance      | `/performance`, `/performance/cycles/[id]`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career` | HRD, self/team, competency, development, career                |
| Reporting        | `/reports`, `/reports/[key]`, `/exports`                                                                                                                         | catalog, report view/saved views, export center                |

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
- Current catalogues: 3005 leaf keys in both `src/messages/en.json` and
  `src/messages/id.json` (`npm run check:i18n` enforces parity).
- Date formatting uses the locale and the company timezone; money shows IDR
  (`Rp 8.500.000`).
