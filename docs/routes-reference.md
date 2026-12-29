# Routes reference

Delivered surface on main `c009d878ab99cbcf4d38b17021ef19fcda343dc0` (W8.A merged):
**184 `route.ts` handlers** (181 under `/api/v1`, 1 internal job runner, 1
health check, 1 Better Auth catch-all) and **64 `page.tsx` pages** (52 in the
authenticated `(app)` shell, 6 auth pages, 1 landing page, 3 career portal
pages, `/403`, `/payslips/[id]`). Module details live in
`docs/hris/10`–`15` and `docs/hris/20-ui-and-navigation.md`.

## Route tree counts

| Area                                   | Handlers | Path prefix                                                                                                                                                                                                                           |
| -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth                            | 1        | `/api/auth/[...all]`                                                                                                                                                                                                                  |
| Health                                 | 1        | `/api/health`                                                                                                                                                                                                                         |
| Internal job runner                    | 1        | `/api/internal/jobs/run`                                                                                                                                                                                                              |
| Employees                              | 15       | `/api/v1/employees/*`                                                                                                                                                                                                                 |
| Organization / positions / assignments | 8        | `/api/v1/organization`, `/positions`, `/reporting-assignments`                                                                                                                                                                        |
| Attendance                             | 17       | `/api/v1/attendance/*`                                                                                                                                                                                                                |
| Leave                                  | 15       | `/api/v1/leave/*`, `/api/v1/leaves*`, `/api/v1/leave-balances`                                                                                                                                                                        |
| Payroll                                | 21       | `/api/v1/payroll/*`                                                                                                                                                                                                                   |
| Hiring                                 | 24       | `/api/v1/hiring/*`                                                                                                                                                                                                                    |
| Hiring aliases                         | 8        | `/api/v1/interviews/*`, `/api/v1/offers/*`, `/api/v1/applications/[applicationId]/convert`                                                                                                                                            |
| Performance                            | 31       | `/api/v1/performance/*`                                                                                                                                                                                                               |
| Reporting                              | 12       | `/api/v1/reports`, `/report-views`, `/exports`, `/files/[token]`                                                                                                                                                                      |
| Platform / identity / workflow         | 23       | `/api/v1/approvals` (1), `/config` (1), `/delegations` (2), `/documents` (5), `/job-definitions` (2), `/notification-templates` (1), `/notifications` (3), `/onboarding-templates` (2), `/workflow-definitions` (1), `/workflows` (5) |
| Public career portal                   | 7        | `/api/v1/public/[tenantCode]/*`                                                                                                                                                                                                       |
| **Total `/api/v1`**                    | **181**  | `src/app/api/v1`                                                                                                                                                                                                                      |

Exact counts are verified with:

```bash
find src/app -name route.ts | wc -l          # 184
find src/app/api/v1 -name route.ts | wc -l   # 181
find src/app -name page.tsx | wc -l          # 64
```

## Public pages

| Method | Path                           | Purpose                                |
| ------ | ------------------------------ | -------------------------------------- |
| GET    | `/`                            | Public landing page                    |
| GET    | `/login`                       | Sign in (no public self-registration)  |
| GET    | `/forgot-password`             | Request a reset link                   |
| GET    | `/reset-password?token=...`    | Choose a new password                  |
| GET    | `/accept-invitation?token=...` | Accept an invitation and set password  |
| GET    | `/verify-email`                | Verification result page               |
| GET    | `/two-factor`                  | TOTP or backup-code challenge          |
| GET    | `/403`                         | Forbidden page                         |
| GET    | `/careers/[tenant]`            | Public career portal job list          |
| GET    | `/careers/[tenant]/jobs/[id]`  | Public vacancy detail and apply entry  |
| GET    | `/careers/[tenant]/me/profile` | Candidate profile and own applications |

## Public API

| Method     | Path                                                      | Purpose                                            |
| ---------- | --------------------------------------------------------- | -------------------------------------------------- |
| ANY        | `/api/auth/*`                                             | Better Auth handler                                |
| GET        | `/api/health`                                             | Database health check                              |
| GET        | `/api/v1/public/[tenantCode]/vacancies`                   | Published vacancy list (unauthenticated)           |
| GET        | `/api/v1/public/[tenantCode]/vacancies/[vacancyId]`       | Published vacancy detail (unauthenticated)         |
| POST       | `/api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply` | Candidate application (candidate session)          |
| POST       | `/api/v1/public/[tenantCode]/candidate/register`          | Candidate account registration (unauthenticated)   |
| GET, PATCH | `/api/v1/public/[tenantCode]/me/profile`                  | Candidate profile read/update (candidate session)  |
| GET        | `/api/v1/public/[tenantCode]/me/applications`             | Candidate's own applications (candidate session)   |
| POST       | `/api/v1/public/[tenantCode]/offers/[offerId]/respond`    | Candidate offer accept/decline (candidate session) |
| GET        | `/api/v1/files/[token]`                                   | Signed document/export file download               |
| POST       | `/api/internal/jobs/run`                                  | Token-protected job runner                         |

Mutating `/api/v1` routes require an `Idempotency-Key` header or body
`client_request_id` (missing -> `422 VALIDATION_FAILED`); identical retries
replay the stored response and changed payloads return
`IDEMPOTENCY_CONFLICT` (409). Candidate portal sessions hold no HRIS
permissions and cannot call internal `/api/v1` endpoints (`FORBIDDEN_SCOPE`).
Internal hiring routes require an HRIS session and the listed
`hris.hiring.*` token; see
`docs/hris/13-module-hiring.md` for the canonical `/api/v1/hiring/*` routes
and alias compatibility routes (`/api/v1/interviews/*`, `/api/v1/offers/*`,
`/api/v1/applications/[applicationId]/convert`).

## Authenticated pages

| Area             | Route(s)                                                                                                                                                                                        | Access / purpose                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Dashboard        | `/dashboard`                                                                                                                                                                                    | any active session; admin/team or personal view                                                                   |
| Settings         | `/settings`, `/settings/profile`, `/settings/password`, `/settings/appearance`, `/settings/security`                                                                                            | any active session; `/settings` redirects to `/settings/password`; `/settings/profile` redirects to `/me/profile` |
| Confirm password | `/confirm-password?next=...`                                                                                                                                                                    | any active session; recent password confirmation                                                                  |
| Administration   | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/companies`, `/admin/audit`, `/admin/workflows`, `/admin/configuration`                                            | `hris.identity.*`, `hris.audit.read`, `hris.workflow.config`, `hris.config.manage`                                |
| People           | `/people`, `/people/new`, `/people/[id]`                                                                                                                                                        | `hris.employee.*`, `hris.self.*`, tabs for timeline/documents/onboarding                                          |
| Organization     | `/organization`                                                                                                                                                                                 | `hris.org.read` / manage tokens                                                                                   |
| Self service     | `/me`, `/me/profile`, `/me/attendance`, `/me/attendance/history`, `/me/attendance/corrections`, `/me/leave`, `/me/leave/new`, `/me/payslips`                                                    | `/me` hub and own records; permission-gated sections                                                              |
| Attendance admin | `/attendance`, `/attendance/corrections`, `/attendance/days`, `/attendance/exceptions`, `/attendance/settings`                                                                                  | attendance admin tokens/scopes                                                                                    |
| Leave admin      | `/leave/types`                                                                                                                                                                                  | `hris.leave.read` / `hris.leave.policy.manage`                                                                    |
| Corrections      | `/corrections/[correctionId]/decision`, `/corrections/bulk`                                                                                                                                     | approver / admin correction tokens                                                                                |
| Approvals        | `/approvals`, `/approvals/[id]`                                                                                                                                                                 | `hris.*.approve` approval queue                                                                                   |
| Notifications    | `/notifications`                                                                                                                                                                                | own notifications                                                                                                 |
| Payroll          | `/payroll`, `/payroll/components`, `/payroll/settings`, `/payroll/compensations`, `/payroll/runs/[id]`, `/payroll/adjustments`, `/payroll/payslips`, `/payroll/payslips/[id]`, `/payslips/[id]` | payroll/config tokens and scopes; printable payslip                                                               |
| Hiring           | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers`                                      | `hris.hiring.*`                                                                                                   |
| Performance      | `/performance`, `/performance/cycles/[id]`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`                                | performance/competency tokens                                                                                     |
| Reporting        | `/reports`, `/reports/[key]`, `/exports`                                                                                                                                                        | `hris.report.view` / `hris.report.export`                                                                         |

Every authenticated page is a Server Component guarded by `requireActor()` /
permission checks that redirect out-of-scope actors to `/403`; mutations go
through Server Actions in `src/lib/<domain>/ui-actions.ts` (and
`me-actions.ts`, `identity/actions.ts`, `settings/actions.ts`) or the
`/api/v1` routes.

## Proxy behavior

`src/proxy.ts` is an optimistic redirect layer only:

- redirects guests to `/login?next=<path>` for protected paths,
- lets public auth pages and `/403` through,
- exempts the exact token-protected internal job runner
  `/api/internal/jobs/run` (the handler enforces `x-internal-job-token` plus
  `Idempotency-Key`/`client_request_id`),
- exempts exactly the public career portal pages and public portal API routes
  listed above, plus `/api/v1/files/[token]` (the route verifies the HMAC
  signature, expiry, tenant and permissions itself),
- never validates the session against the database,
- skips `/api/auth`, `/api/health`, Next.js assets and static files.

Every page, action and route handler re-checks the session and permission
close to the data.
