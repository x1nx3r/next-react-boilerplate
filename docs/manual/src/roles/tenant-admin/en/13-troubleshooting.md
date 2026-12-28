# Tenant Admin troubleshooting {#tenant-admin-troubleshooting}

This chapter collects the role-specific failures and recovery steps for the
Tenant Admin. Shared causes are in [Common errors](#common-errors); security
and session basics are in [Logging in](#login). Every code below is returned
by a page guard, server action, `/api/v1` error envelope or Better Auth flow.

## 403 and access boundaries {#tenant-admin-403}

::: table {#tbl-ta-403 caption="403 and boundary cases"}

| Symptom                                                                                                                                  | Likely cause                                                                                            | What to do                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Redirected to `/403` on `/approvals`                                                                                                     | Role lacks every `APPROVAL_PERMISSIONS` token; page redirects even though the sidebar item is hidden    | Do not use Approvals with this role; ask a Platform Admin or approver role                                                              |
| Redirected to `/403` on `/organization?tab=positions`                                                                                    | Direct URL without `hris.position.read`; the tab is hidden                                              | Use the Organization tree or Master data tab; positions are outside this role                                                           |
| Redirected to `/403` on `/reports/employee.directory`                                                                                    | Report definition needs `hris.employee.read` (not held)                                                 | Open one of the four visible reports: `employee.headcount`, `performance.rating_distribution`, `identity.access_review`, `audit.events` |
| Redirected to `/403` on `/people`, `/attendance`, `/payroll`, `/hiring/*`, `/performance/*`, `/me/profile`, `/me/leave`, `/me/payslips`  | Page guard token missing for this role                                                                  | Use the role's allowed screens; `/settings/*` covers self-service profile                                                               |
| Redirected to `/login?next=…`                                                                                                            | No session cookie, expired session or suspended account                                                 | Sign in again; a suspended account cannot create a session                                                                              |
| 403 JSON on `/api/v1/positions`, `/employees`, `/attendance`, `/payroll`, `/performance`, `/hiring/vacancies`, `/notification-templates` | Missing permission token; response code `FORBIDDEN_SCOPE` with `X-Request-Id`                           | Check the permission matrix in [Reachable pages](#tenant-admin-pages) and use only reachable API families                               |
| `errors.forbidden` when editing a Platform Admin account                                                                                 | Target `accountType = PLATFORM_ADMIN` and actor is not a Platform Admin                                 | Ask a Platform Admin to change that account                                                                                             |
| `errors.forbidden` when assigning role `HRIS-ROLE-001`                                                                                   | Only a Platform Admin may grant the platform role                                                       | Assign a tenant-appropriate role instead                                                                                                |
| `errors.forbidden` when choosing `GROUP` scope                                                                                           | Actor's scope is `TENANT`; `GROUP` scope needs a GROUP-scoped actor                                     | Use `OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY` or `TENANT`                                                                        |
| `SELF_ESCALATION_FORBIDDEN`                                                                                                              | Tried to assign a role to own account or add permissions to a role the actor holds that the actor lacks | Use the tenant admin role for admin changes; do not self-assign                                                                         |
| `immutableRole` on a role mutation                                                                                                       | Target is a system role (`HRIS-ROLE-001`…`011`)                                                         | Create a tenant role with a `CUSTOM_` code instead                                                                                      |
| `roleInUse` / disabled Delete role                                                                                                       | Role is assigned to at least one user (for example `LEAVE_HR_HEAD` has one assignment)                  | Revoke the role assignment first or leave the role in place                                                                             |
| `FORBIDDEN_SCOPE` on a public candidate endpoint                                                                                         | Signed in as the Tenant Admin (staff account) instead of a `CANDIDATE` account of the tenant            | Use the public pages for browsing; candidate actions need a candidate session                                                           |
| 307 redirect from `/careers/foo.bar`                                                                                                     | Path outside the public proxy pattern and no session cookie                                             | Use a valid tenant slug such as `STC`; format-valid unknown tenant returns 404                                                          |
| 404 page for `/admin/roles/DOES_NOT_EXIST` or `/reports/does.not.exist`                                                                  | Unknown role id or report key (report keys use dots such as `employee.headcount`)                       | Open records from their list row                                                                                                        |
| 404 JSON `NOT_FOUND` on `/api/v1/workflows/does-not-exist`                                                                               | Unknown or out-of-tenant workflow instance                                                              | Use a workflow id from your tenant; cross-tenant ids fail closed                                                                        |
| `TENANT_SCOPE_VIOLATION` on an API or action                                                                                             | Resource belongs to another tenant (`TCN`, `TCL`)                                                       | Stay within tenant `STC`; the role cannot cross tenants                                                                                 |
| Empty list instead of an error                                                                                                           | Scope filter resolved to zero rows (for example a tenant with no matching records)                      | Verify the active scope on `/admin/access`; do not expect cross-tenant data                                                             |

:::

## Empty and disabled states {#tenant-admin-empty}

::: table {#tbl-ta-empty caption="Empty states and how to recover"}

| Screen                          | Empty text                           | Why                                                                | Recovery                                                                              |
| ------------------------------- | ------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Users                           | No users match your filters.         | Filter combination returned zero rows                              | Choose **Clear** or widen Status / Account type                                       |
| Users (no rows at all)          | No users match your filters.         | No accounts in tenant scope                                        | Create the first user with **Create user**                                            |
| Roles                           | No roles yet.                        | No roles visible in tenant scope                                   | Run `make db-seed`; system roles are shared and always visible                        |
| Role detail                     | This role has no permissions.        | Tenant role has no permission rows (not possible through the form) | Edit the role and select at least one permission                                      |
| Access scopes                   | No access scopes yet.                | Scope list empty for tenant `STC`                                  | Create the first grant with **New access grant**                                      |
| Audit log                       | No audit events match these filters. | Clean seed has zero audit events; filters exclude all rows         | Clear filters; events appear after an audited action                                  |
| Organization tree               | No organization units yet            | Tree empty in the company scope                                    | Use **New unit**; seed creates ENG, PLATFORM, PRODUCT, PLATFORM_TEAM and PRODUCT_TEAM |
| Master data (Role category)     | No master values for this type       | `ROLE_CATEGORY` has zero seeded values                             | Switch **Type** to Job family, Level, Grade, Employment type or Employment status     |
| Reports catalog                 | No reports available                 | No report permission or catalog match                              | Verify `hris.report.view`; open `/reports` again                                      |
| Identity access review          | No rows match these filters          | Filters exclude all scoped rows                                    | Choose **Clear filters** or **Reset**                                                 |
| Performance rating distribution | No rows match these filters          | No performance cycles or ratings in seed                           | Remove filters; the seed has no cycles                                                |
| Audit events report             | No rows match these filters          | Clean seed has zero audit rows                                     | Clear filters after performing audited actions                                        |
| Saved views                     | No saved views yet                   | No saved filter combinations for the report                        | Choose **Save view** to create one                                                    |
| Exports                         | No export jobs yet                   | Clean seed has no export jobs                                      | Request an export from a report or **Request export**                                 |
| Notifications                   | No notifications                     | Clean seed has no in-app messages; Mark all read is disabled       | Wait for an event that uses an in-app template                                        |
| Me attendance corrections       | No correction requests yet.          | No correction requests for the linked employee                     | Submit a correction with the form                                                     |
| Me attendance (no link)         | No employee record linked            | Account not linked by email to an employee record                  | The seeded account is linked to `STC-00002`; contact HR if changed                    |
| Public careers list             | No open positions                    | Seed has no OPEN vacancies                                         | Publish a vacancy with a hiring role; the public list renders it                      |
| Candidate profile (staff)       | Candidate account required           | Signed-in account is not a `CANDIDATE`                             | Sign in with a candidate account to see candidate data                                |

:::

## Form validation messages {#tenant-admin-validation}

::: table {#tbl-ta-validation caption="Validation messages and remediation"}

| Field / context           | Key                              | Message (EN)                                                                   | Remediation                                                                        |
| ------------------------- | -------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Any required control      | `validation.required`            | This field is required.                                                        | Fill the required field                                                            |
| Email fields              | `validation.email`               | Enter a valid email address.                                                   | Use `tenant.admin@example.com` format                                              |
| Name fields               | `validation.nameLength`          | Name must be between 2 and 120 characters.                                     | Use 2–120 characters                                                               |
| Text length cap           | `validation.maxLength`           | This value is too long.                                                        | Shorten the value                                                                  |
| Tenant role code          | `validation.roleCode`            | Use a code starting with CUSTOM_ (uppercase letters, numbers and underscores). | Use `CUSTOM_` plus 2–48 uppercase letters, digits or underscores                   |
| Role permissions          | `validation.permissionsRequired` | Select at least one permission.                                                | Select at least one permission in the picker                                       |
| Account type              | `validation.invalidAccountType`  | Choose a valid account type.                                                   | Pick one of the 12 seeded account types                                            |
| Scope type                | `validation.invalidScopeType`    | Choose a valid scope type.                                                     | Pick `OWN` to `TENANT`; `GROUP` is refused server-side                             |
| Scope target              | `validation.scopeTarget`         | This scope type does not accept the selected company or organization unit.     | Department needs an org unit; tenant/group take no target; others take no org unit |
| Effective window          | `validation.effectiveWindow`     | The end date must be after the start date.                                     | Leave end blank or choose a later date                                             |
| Access status             | `validation.invalidStatus`       | Choose a valid status.                                                         | Use Active, Suspended or Revoked                                                   |
| Initial password          | `validation.passwordLength`      | Password must be between 8 and 128 characters.                                 | Use 8–128 characters or leave blank                                                |
| Settings password confirm | `validation.passwordMismatch`    | Passwords do not match.                                                        | Re-enter the confirmation                                                          |
| Profile email changed     | `errors.emailInUse`              | That email is already in use.                                                  | Choose an unused email                                                             |
| Employee link create      | `errors.EMPLOYEE_EMAIL_MISMATCH` | The email must match the selected employee's personal email.                   | Use `tenant.admin@example.com` or leave employee unlinked                          |
| Organization master rank  | `organization.field.invalidRank` | Rank must be a whole number.                                                   | Enter an integer or leave blank                                                    |
| Settings phone            | `validation.maxLength`           | This value is too long.                                                        | Phone max 40 characters                                                            |

:::

## Error codes — identity, roles and access {#tenant-admin-errors-identity}

::: table {#tbl-ta-errors-1 caption="Identity, role, access and session error codes"}

| Code                             | Message (EN)                                                         | Remediation                                                               |
| -------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `SELF_ESCALATION_FORBIDDEN`      | You cannot grant yourself roles or additional permissions.           | Do not assign roles to yourself or add permissions you lack               |
| `SEPARATION_OF_DUTIES_VIOLATION` | The same user cannot perform these separated steps.                  | Not reachable on tenant screens; separated payroll steps are out of scope |
| `CANNOT_MODIFY_SELF`             | You cannot perform this action on your own account.                  | Ask another admin for self account-type or status changes                 |
| `CANNOT_IMPERSONATE_SELF`        | You cannot impersonate your own account.                             | Impersonation is not available to this role                               |
| `IMPERSONATION_ACTIVE`           | An active impersonation session already exists for this user.        | Not reachable: `hris.identity.impersonate` is not held                    |
| `IMPERSONATION_INACTIVE_TARGET`  | Only active accounts can be impersonated.                            | Not reachable: `hris.identity.impersonate` is not held                    |
| `immutableRole`                  | The superadmin role is protected.                                    | System roles are shared and read-only; create a `CUSTOM_` tenant role     |
| `defaultRole`                    | The default user role cannot be renamed or deleted.                  | The Employee role is protected; do not target it                          |
| `roleInUse`                      | This role is assigned to users and cannot be deleted.                | Revoke assignments before deleting; Leave HR Head currently has one user  |
| `ROLE_CODE_IN_USE`               | That role code is already used in this tenant.                       | Choose a different `CUSTOM_` code within tenant `STC`                     |
| `ROLE_ALREADY_ASSIGNED`          | This role is already assigned to the user.                           | Pick a different role or company/window                                   |
| `ROLE_ALREADY_REVOKED`           | This role assignment has already been revoked.                       | Refresh the user row; open assignments only                               |
| `userNotFound` / `roleNotFound`  | User not found. / Role not found.                                    | Refresh the list; select a row inside tenant `STC`                        |
| `INVALID_COMPANY`                | Choose a valid company.                                              | Use the `STC` company offered by the form                                 |
| `INVALID_PERMISSION`             | One or more permissions are invalid.                                 | Use permission keys from the catalog picker                               |
| `INVALID_SCOPE_COMPANY`          | The selected company is not valid for this user's tenant.            | Pick a company inside the target user's tenant                            |
| `INVALID_SCOPE_ORG_UNIT`         | The selected organization unit is not valid for this user's tenant.  | Pick an org unit inside the target user's tenant and company              |
| `UNAUTHORIZED`                   | Sign in to continue.                                                 | Sign in again; the session may have expired                               |
| `SESSION_REVOKED`                | Session has been revoked.                                            | Sign in again; the account may have been suspended                        |
| `FORBIDDEN_SCOPE`                | Your role or data scope does not cover this action.                  | Check the permission matrix and the resolved `STC` boundary               |
| `TENANT_SCOPE_VIOLATION`         | This record belongs to another tenant.                               | Use a session bound to the record's tenant; stay in `STC`                 |
| `IDEMPOTENCY_CONFLICT`           | This request was retried with different data. Reload and try again.  | Use a fresh `Idempotency-Key` for the new payload                         |
| `CONFLICT_STATE`                 | This change conflicts with the current state. Refresh and try again. | Refresh the page and re-apply the action                                  |
| `VALIDATION_FAILED`              | Some fields are invalid. Check the highlighted inputs.               | Fix the field identified in the error `fields` map                        |
| `NOT_FOUND`                      | The requested record was not found.                                  | Refresh the list; open records from their list row                        |
| `RATE_LIMITED`                   | Too many requests.                                                   | Wait for the throttle window before retrying                              |

:::

## Error codes — organization and master data {#tenant-admin-errors-org}

::: table {#tbl-ta-errors-2 caption="Organization and master-data error codes"}

| Code                             | Message (EN)                                             | Remediation                                                                          |
| -------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `ORG_CYCLE_DETECTED`             | Organization hierarchy would contain a cycle.            | Choose a parent outside the unit's subtree                                           |
| `ORG_DEPTH_EXCEEDED`             | Organization hierarchy exceeds the maximum depth.        | Move the unit to a shallower parent or raise `ORGANIZATION.max_org_depth` via config |
| `ORG_UNIT_CODE_CONFLICT`         | An organization unit with this code already exists.      | Use a unique code within the company                                                 |
| `MASTER_IN_USE`                  | The master value is in use and cannot be archived.       | Clear references or deactivate instead                                               |
| `ASSIGNMENT_CONFLICT`            | A conflicting reporting assignment already exists.       | Not reachable on tenant screens; reporting assignments are out of scope              |
| `EMPLOYEE_DUPLICATE`             | An employee with this contact already exists.            | People screens are out of scope; API create returns this if duplicated               |
| `EMPLOYEE_CODE_CONFLICT`         | Could not allocate a unique employee code. Try again.    | Retry; numbering is service-only for this role                                       |
| `MANAGER_INACTIVE`               | The selected manager is not active.                      | Not reachable on tenant screens; choose an active manager elsewhere                  |
| `SELF_MANAGER_INVALID`           | An employee cannot be their own manager.                 | Not reachable on tenant screens                                                      |
| `organization.field.invalidRank` | Rank must be a whole number.                             | Enter an integer rank or leave blank                                                 |
| `VALIDATION_FAILED`              | Some fields are invalid. Check the values and try again. | Fix the field identified by the organization form                                    |
| `NOT_FOUND`                      | The record no longer exists.                             | Refresh the tree or master table                                                     |

:::

## Error codes — reporting, exports and security {#tenant-admin-errors-reporting}

::: table {#tbl-ta-errors-3 caption="Reporting, export, settings and security error codes"}

| Code                         | Message (EN)                                       | Remediation                                                        |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| `REPORT_NOT_FOUND`           | Report was not found.                              | Open reports from `/reports`; keys use dots                        |
| `FILTER_NOT_ALLOWED`         | One or more report filters are not allowed.        | Use only the filters listed for that report                        |
| `RANGE_TOO_LARGE`            | The requested date range is too large.             | Narrow the date range                                              |
| `REPORT_VIEW_CONFLICT`       | A saved view with this name already exists.        | Choose a different view name                                       |
| `EXPORT_NOT_READY`           | Export artifact is not ready.                      | Wait until status is Ready, then download                          |
| `EXPORT_EXPIRED`             | Export artifact has expired.                       | Request a new export job                                           |
| `EXPORT_FORMAT_UNSUPPORTED`  | Only CSV and HTML exports are supported.           | Choose CSV or HTML                                                 |
| `URL_EXPIRED`                | This download link has expired. Prepare a new one. | Generate a fresh download token from Exports                       |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | This document type is not allowed.                 | Pick an allowed document type                                      |
| `errors.incorrectPassword`   | Your password is incorrect.                        | Enter the current account password; use `/forgot-password` if lost |
| `errors.emailInUse`          | That email is already in use.                      | Choose an unused email in profile or user edit                     |
| `errors.invalidCode`         | That code is invalid.                              | Re-scan the QR or use a backup code; check device time             |
| `errors.twoFactorNotEnabled` | Two-factor authentication is not enabled.          | Only disable when 2FA is already enabled                           |
| `errors.smtpNotConfigured`   | Email is not configured.                           | Set SMTP transport variables; in-app notifications still work      |
| `errors.accountInactive`     | Your account is not active.                        | Ask an administrator to activate the account                       |
| `errors.tooManyRequests`     | Too many attempts. Try again later.                | Wait for the auth rate-limit window                                |

:::

## Error codes — self-service attendance and documents {#tenant-admin-errors-self}

::: table {#tbl-ta-errors-4 caption="Self-service attendance and API service error codes"}

| Code                         | Message (EN)                                                      | Remediation                                                                     |
| ---------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `CORRECTION_ALREADY_EXISTS`  | A correction already exists for this attendance record.           | Edit or cancel the existing correction request first                            |
| `CORRECTION_WINDOW_EXPIRED`  | The attendance correction window has expired.                     | Submit within `ATTENDANCE.correction_window_days` (7 days in seed)              |
| `CAMERA_PERMISSION_REQUIRED` | A camera photo is required for this attendance punch.             | Attach a photo before Check-in or Check-out                                     |
| `GEOFENCE_NOT_CONFIGURED`    | No geofence is configured for this site.                          | Use WFH if allowed or ask an attendance admin to configure the site             |
| `OUTSIDE_GEOFENCE`           | Punch location is outside the site geofence.                      | Punch inside the site radius or switch to WFH when eligible                     |
| `WFH_NOT_ELIGIBLE`           | Employee is not eligible for work from home.                      | Use WFO mode                                                                    |
| `WFH_QUOTA_EXCEEDED`         | Monthly work-from-home quota is exhausted.                        | Use WFO or wait for the next quota period                                       |
| `NO_OPEN_CHECK_IN`           | No open check-in was found.                                       | Check in before checking out                                                    |
| `VALIDATION_FAILED`          | Some fields are invalid.                                          | Check coordinates (latitude −90 to 90, longitude −180 to 180), photo and reason |
| `PRIVATE` UI errors          | Enter a valid latitude (-90 to 90) and longitude (-180 to 180).   | Client-side check before the punch request                                      |
| `PRIVATE` location error     | Could not get your location. Allow location access and try again. | Allow geolocation or type coordinates manually                                  |
| `PRIVATE` photo error        | Take or choose a photo before punching.                           | Attach a photo when attendance policy requires it                               |
| `WORKFLOW_TYPE_UNDEFINED`    | Workflow type has no active definition.                           | Publish the definition through `/api/v1/workflow-definitions` first             |
| `PIPELINE_CONFIG_INVALID`    | Vacancy pipeline or scorecard configuration is invalid.           | Provide an array of stages including `APPLIED` and `HIRED`                      |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | This document type is not allowed.                                | Use an allowed document type code                                               |
| `INVALID_CURSOR`             | The pagination cursor is invalid.                                 | The list resets to the first page; re-apply filters                             |

:::

## FAQ {#tenant-admin-faq}

- **Why can't I impersonate a user?** The role `HRIS-ROLE-002` does not
  include `hris.identity.impersonate`. There is no Impersonate row action and
  no active-sessions card; the server refuses the action. Ask a Platform Admin
  if impersonation is required.
- **Why is the Employee column masked with `••••`?** The Tenant Admin lacks
  `hris.employee.update` (and `hris.employee.read`), so employee codes are
  masked for every user except the actor's own `STC-00002` record.
- **Why does `/organization?tab=positions` redirect to `/403`?** Positions
  require `hris.position.read`, which this role does not hold. Only the
  Organization tree and Master data tabs render.
- **Why do I see only four reports?** The catalog filters report definitions
  by the actor's permissions. `employee.headcount` and
  `performance.rating_distribution` need `hris.report.view`; `identity.access_review`
  needs `hris.identity.user.read` or `hris.audit.read`; `audit.events` needs
  `hris.audit.read`. The other nine definitions need employee, attendance,
  leave, payroll, hiring or competency tokens the role lacks.
- **Why is the Rating column masked in Performance rating distribution?** The
  `rating` column requires `hris.performance.cycle.read`; the role sees the
  report definition but that column is omitted and listed in the masking alert.
- **Why can't I grant a `GROUP` access scope?** The actor's scope is `TENANT`;
  the server refuses `GROUP` for actors without a group scope. The seeded
  Platform Admin's `GROUP` scope is visible in the list but cannot be recreated
  or widened by this role.
- **Why can't I edit or delete a system role?** The eleven `HRIS-ROLE-001` …
  `HRIS-ROLE-011` roles are shared across every tenant. The UI hides edit and
  delete and the server returns `immutableRole`. Create a tenant role with a
  `CUSTOM_` code instead.
- **Why can't I delete `LEAVE_HR_HEAD`?** It is assigned to
  `hr.head@example.com`; the Delete button is disabled (`roleInUse`) until the
  assignment is revoked.
- **Why does the dashboard show 12 users when my scope is one tenant?** All
  twelve seeded demo users belong to tenant `STC`, and the dashboard query in
  this build aggregates the seeded dataset rather than filtering by actor. The
  Users page and API lists are tenant-scoped.
- **Why do I see no audit events?** The clean seed has zero audit rows.
  Perform an audited action (create a user, assign a role, grant a scope, edit
  a master value, update config) and refresh `/admin/audit`.
- **Where do I change configuration, workflow definitions or hiring portal settings?**
  Through `/api/v1/config`, `/api/v1/workflow-definitions` and
  `/api/v1/hiring/config`; there is no dedicated screen. See
  [Tenant administration APIs](#tenant-admin-api-tasks) and
  [Tenant capabilities](#tenant-admin-capabilities).
- **Why did `/approvals` redirect to `/403`?** The page requires one of the
  four approval permissions (`hris.leave.approve`,
  `hris.attendance.correction.approve`, `hris.developmentplan.approve`,
  `hris.payroll.run.approve`). The static coverage CLI flags the page as
  unguarded because the check uses a constant list, but the live page refuses
  this role.
- **Why can I open `/me/attendance` and `/me/attendance/corrections` without Me navigation?**
  Those pages do not redirect on missing self/attendance tokens; they resolve
  the linked employee `STC-00002`, show the Today punch card and correction
  form, and hide history and leave quota. They are direct session-only
  surfaces.
- **What happens when I suspend a user?** Status becomes `SUSPENDED` and all
  sessions of that user are deleted immediately; sign-in is refused until the
  account is reactivated. Revoking is a permanent status change with the same
  session deletion.
- **Why can't I see `TCN` or `TCL` data?** The Tenant Admin holds the `TENANT`
  scope for home tenant `STC` only. Cross-tenant reads require the `GROUP`
  scope, which this role does not have.
- **Why is my export not downloadable?** The job is still queued or running
  (`EXPORT_NOT_READY`) or the artifact expired (`EXPORT_EXPIRED`). Refresh
  `/exports` or request a new export.
- **Why do report column labels stay in English in the Indonesian UI?** The
  report column labels in `src/messages/id.json` are seeded in English; this
  manual quotes the actual interface text for each locale so operators can
  match the screen exactly.
