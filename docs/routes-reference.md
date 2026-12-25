# Routes reference

## Public

| Method     | Path                                               | Purpose                                            |
| ---------- | -------------------------------------------------- | -------------------------------------------------- |
| GET        | `/`                                                | Public landing page                                |
| GET        | `/login`                                           | Sign in                                            |
| GET        | `/register`                                        | Self-registration                                  |
| GET        | `/forgot-password`                                 | Request a reset link                               |
| GET        | `/reset-password?token=...`                        | Choose a new password                              |
| GET        | `/verify-email`                                    | Verification result page                           |
| GET        | `/two-factor`                                      | TOTP or backup-code challenge                      |
| GET        | `/403`                                             | Forbidden page                                     |
| ANY        | `/api/auth/*`                                      | Better Auth handler                                |
| GET        | `/api/health`                                      | Database health check                              |
| GET        | `/careers/[tenant]`                                | Public career portal job list                      |
| GET        | `/careers/[tenant]/jobs/[id]`                      | Public vacancy detail and apply entry              |
| GET        | `/careers/[tenant]/me/profile`                     | Candidate profile and own applications             |
| GET        | `/api/v1/public/[tenant]/vacancies`                | Published vacancy list (unauthenticated)           |
| GET        | `/api/v1/public/[tenant]/vacancies/[id]`           | Published vacancy detail (unauthenticated)         |
| POST       | `/api/v1/public/[tenant]/vacancies/[id]/apply`     | Candidate application (candidate session)          |
| POST       | `/api/v1/public/[tenant]/candidate/register`       | Candidate account registration (unauthenticated)   |
| GET, PATCH | `/api/v1/public/[tenant]/me/profile`               | Candidate profile read/update (candidate session)  |
| GET        | `/api/v1/public/[tenant]/me/applications`          | Candidate's own applications (candidate session)   |
| POST       | `/api/v1/public/[tenant]/offers/[offerId]/respond` | Candidate offer accept/decline (candidate session) |

The proxy requires a session cookie for every other path except the documented
public portal routes listed under Proxy behavior. `/` is public and shows a
dashboard link when a valid session exists. `/confirm-password` also requires a
session, checked by the page itself.

## Authenticated

| Method | Path                         | Access          | Purpose                                                          |
| ------ | ---------------------------- | --------------- | ---------------------------------------------------------------- |
| GET    | `/dashboard`                 | any active user | Dashboard (team view with `view_admin`, personal view otherwise) |
| GET    | `/settings`                  | any active user | Redirect to `/settings/profile`                                  |
| GET    | `/settings/profile`          | any active user | Profile form and danger zone                                     |
| GET    | `/settings/password`         | any active user | Change password                                                  |
| GET    | `/settings/appearance`       | any active user | Theme and locale                                                 |
| GET    | `/settings/security`         | any active user | Enable/disable 2FA                                               |
| GET    | `/confirm-password?next=...` | any active user | Recent password confirmation                                     |

## Admin

| Method | Path                     | Access         | Purpose                             |
| ------ | ------------------------ | -------------- | ----------------------------------- |
| GET    | `/admin/users`           | `manage_users` | User list, filters, approval switch |
| GET    | `/admin/users/create`    | `manage_users` | Create user                         |
| GET    | `/admin/users/[id]/edit` | `manage_users` | Edit user                           |
| GET    | `/admin/roles`           | `manage_roles` | Role and permission management      |

## Hiring (MOD-003)

Internal hiring routes require an HRIS session with the listed permission and
reject candidate portal sessions with `FORBIDDEN_SCOPE`. Mutating routes
require `Idempotency-Key` or body `client_request_id`. Responses use
`{ data, nextCursor? }` or `{ error: { code, message, requestId, fields? } }`
with an `X-Request-Id` header.

| Method | Path                                                | Permission                                                                             |
| ------ | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/api/v1/hiring/vacancies`                          | `hris.hiring.vacancy.read`                                                             |
| POST   | `/api/v1/hiring/vacancies`                          | `hris.hiring.vacancy.edit`                                                             |
| GET    | `/api/v1/hiring/vacancies/[vacancyId]`              | `hris.hiring.vacancy.read`                                                             |
| PATCH  | `/api/v1/hiring/vacancies/[vacancyId]`              | `hris.hiring.vacancy.edit`                                                             |
| POST   | `/api/v1/hiring/vacancies/[vacancyId]/publish`      | `hris.hiring.vacancy.edit`                                                             |
| POST   | `/api/v1/hiring/vacancies/[vacancyId]/hold`         | `hris.hiring.vacancy.edit`                                                             |
| POST   | `/api/v1/hiring/vacancies/[vacancyId]/close`        | `hris.hiring.vacancy.edit`                                                             |
| POST   | `/api/v1/hiring/vacancies/[vacancyId]/archive`      | `hris.hiring.vacancy.edit`                                                             |
| GET    | `/api/v1/hiring/vacancies/[vacancyId]/pipeline`     | `hris.hiring.vacancy.read`                                                             |
| GET    | `/api/v1/hiring/config`                             | `hris.hiring.vacancy.read`, `hris.hiring.config.manage` or `hris.hiring.portal.manage` |
| PATCH  | `/api/v1/hiring/config`                             | `hris.hiring.config.manage` / `hris.hiring.portal.manage` (or `hris.config.manage`)    |
| GET    | `/api/v1/hiring/candidates`                         | `hris.hiring.candidate.read`                                                           |
| GET    | `/api/v1/hiring/candidates/[candidateId]`           | `hris.hiring.candidate.read`                                                           |
| GET    | `/api/v1/hiring/applications`                       | `hris.hiring.candidate.read`                                                           |
| GET    | `/api/v1/hiring/applications/[applicationId]`       | `hris.hiring.candidate.read`                                                           |
| POST   | `/api/v1/hiring/applications/[applicationId]/stage` | `hris.hiring.application.manage` or assigned hiring manager                            |

## Server actions

Actions are not public routes; Next.js exposes them through the page that
imports them.

| Action                          | Permission                | Purpose                                            |
| ------------------------------- | ------------------------- | -------------------------------------------------- |
| `createUserAction`              | `manage_users`            | Create a user and credential account               |
| `updateUserAction`              | `manage_users`            | Update profile, role, status and optional password |
| `deleteUserAction`              | `manage_users`            | Delete a user                                      |
| `verifyUserAction`              | `manage_users`            | Move a pending user to active                      |
| `setRegistrationApprovalAction` | `manage_users`            | Toggle the approval gate                           |
| `createRoleAction`              | `manage_roles`            | Create a role                                      |
| `updateRoleAction`              | `manage_roles`            | Update a role and its permissions                  |
| `deleteRoleAction`              | `manage_roles`            | Delete an unused custom role                       |
| `updateProfileAction`           | session                   | Update the current user's profile                  |
| `deleteAccountAction`           | session + recent password | Delete the current account                         |
| `setLocale`                     | none                      | Set the locale cookie                              |
| `confirmPasswordAction`         | session                   | Verify the password and set the 15-minute cookie   |

## Proxy behavior

`src/proxy.ts`:

- redirects guests to `/login?next=<path>` for protected paths,
- lets public auth pages and `/403` through,
- exempts the token-protected internal job runner `/api/internal/jobs/run`
  (the route handler enforces `x-internal-job-token` and its
  `Idempotency-Key`/`client_request_id` contract itself),
- exempts exactly the documented public portal pages and API routes listed
  under Public: `/careers/[tenant]`, `/careers/[tenant]/jobs/[id]`,
  `/careers/[tenant]/me/profile`, `/api/v1/public/[tenant]/vacancies`,
  `/api/v1/public/[tenant]/vacancies/[id]`,
  `/api/v1/public/[tenant]/vacancies/[id]/apply`,
  `/api/v1/public/[tenant]/candidate/register`,
  `/api/v1/public/[tenant]/me/profile`,
  `/api/v1/public/[tenant]/me/applications` and
  `/api/v1/public/[tenant]/offers/[offerId]/respond`; every other subpath
  still redirects,
- never validates the session against the database,
- skips `/api/auth`, `/api/health`, Next.js assets and static files.
