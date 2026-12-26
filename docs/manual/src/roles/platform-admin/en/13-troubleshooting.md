# Platform Admin troubleshooting {#platform-admin-troubleshooting}

This chapter collects the role-specific failures and recovery steps for the Platform Admin. Shared causes are in [Common errors](#common-errors); security and session basics are in [Logging in](#login). Every code below is returned by a page guard, server action or `/api/v1` error envelope.

## 403 and access boundaries {#platform-admin-403}

::: table {#tbl-pa-403 caption="403 and boundary cases"}

| Symptom                                 | Likely cause                                                                                                              | What to do                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Redirected to `/403` on `/admin/users`  | The live permission set lacks `hris.identity.user.read` (for example an expired role assignment)                          | Re-run `node scripts/manual/coverage.mjs --role platform-admin`; verify the role assignment's `effectiveFrom`/`effectiveTo` in Users |
| Redirected to `/login?next=…`           | No session cookie or expired session                                                                                      | Sign in again; `proxy.ts` redirects back to the requested path after login                                                           |
| 403 page after a permission change      | Role assignment changed or a tenant role was edited                                                                       | Wait for the next request; sign out and in if a cached client menu is stale                                                          |
| 403 for a candidate account             | `CANDIDATE` accounts are portal-only and cannot call internal routes                                                      | Use a staff account; candidate flows live under `/careers/[tenant]`                                                                  |
| Audit event from TCN/TCL is not visible | Audit reads are filtered to the home tenant STC                                                                           | Sign in with a tenant-scoped account in that tenant; do not attempt to change the filter scope                                       |
| `FORBIDDEN_SCOPE` on an API call        | Missing token, wrong tenant, or company outside resolved scope                                                            | Check the token in [the permission matrix](#platform-admin-permissions) and the actor's company list                                 |
| `TENANT_SCOPE_VIOLATION`                | Resource belongs to a tenant different from the actor's home tenant                                                       | Use a session in that tenant; cross-tenant reads require the owning tenant context                                                   |
| Decision refused on an approval task    | Task not assigned to you or your delegation window is inactive                                                            | Open **Approvals**; only assigned tasks show **Review**. Ask the requester's manager or assign a delegation                          |
| Write blocked during impersonation      | Read-only impersonation (`READ_ONLY`) rejects mutations                                                                   | Stop the session and start a `READ_WRITE` session with a justification if policy allows                                              |
| 404 card instead of a role or report    | Unknown `/admin/roles/[id]` id or `/reports/[key]` key (for example `employee_directory` instead of `employee.directory`) | Open records from the list; report keys use dots (`employee.directory`)                                                              |

:::

## Empty and disabled states {#platform-admin-empty}

::: table {#tbl-pa-empty caption="Empty states and how to recover"}

| Screen            | Empty text                           | Why                                                              | Recovery                                                            |
| ----------------- | ------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| Users             | No users match your filters.         | A filter combination returned zero rows; clear it                | Choose **Clear** or widen Status/Account type                       |
| Roles             | No roles yet.                        | No roles visible in tenant scope                                 | Run `make db-seed`; system roles are shared and always visible      |
| Role detail       | This role has no permissions.        | A tenant role was saved without permission rows                  | Edit the role and select at least one permission                    |
| Access scopes     | No access scopes yet.                | Scope list empty for the resolved tenant boundary                | Create the first grant with **New access grant**                    |
| Audit log         | No audit events match these filters. | Clean seed has zero audit events; or filters exclude all rows    | Clear filters; events appear after an audited action                |
| Organization tree | No organization units yet            | Tree empty in the company scope                                  | Use **New unit**; seed creates ENG/PLATFORM/PRODUCT in STC          |
| Positions         | No positions yet                     | No positions in scope                                            | Use **New position**; seed creates five STC positions               |
| Master data       | No master values for this type       | Selected type has no rows                                        | Switch **Type**; seed covers JOB_FAMILY, LEVEL, GRADE, EMPLOYMENT_* |
| Reports catalog   | No reports available                 | No report permission or catalog match                            | Verify `hris.report.view`; open `/reports` again                    |
| Report detail     | No rows match these filters          | Filters exclude all scoped rows                                  | Choose **Clear filters** or **Reset**                               |
| Saved views       | No saved views yet                   | No saved filter combinations for the report                      | Choose **Save view** to create one                                  |
| Exports           | No export jobs yet                   | Clean seed has no export jobs                                    | Request an export from a report or **Request export**               |
| Notifications     | No notifications                     | Clean seed has no in-app messages; **Mark all read** is disabled | Wait for an event that uses an in-app template                      |
| Approvals         | No approvals to review               | No pending tasks assigned to the actor                           | Tasks appear when a request routes a step to you or your delegation |

:::

## Form validation messages {#platform-admin-validation}

::: table {#tbl-pa-validation caption="Validation messages and remediation"}

| Field                  | Key                                   | Message (EN)                                                                   | Remediation                                                         |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Required field         | `validation.required`                 | This field is required.                                                        | Fill the marked input before submitting                             |
| Email format           | `validation.email`                    | Enter a valid email address.                                                   | Use a seeded pattern such as `employee@example.com`                 |
| Name length            | `validation.nameLength`               | Name must be between 2 and 120 characters.                                     | Enter 2–120 characters                                              |
| Role code              | `validation.roleCode`                 | Use a code starting with CUSTOM_ (uppercase letters, numbers and underscores). | Example: `CUSTOM_AUDITOR_VIEWER`                                    |
| Role name              | `validation.roleName`                 | Use lowercase letters, numbers and underscores only.                           | Example: `audit_viewer`                                             |
| Permissions required   | `validation.permissionsRequired`      | Select at least one permission.                                                | Tick one permission in the picker                                   |
| Scope target           | `validation.scopeTarget`              | This scope type does not accept the selected company or organization unit.     | Clear the target or choose a compatible scope type                  |
| Effective window       | `validation.effectiveWindow`          | The end date must be after the start date.                                     | Set `effectiveTo` after `effectiveFrom` or leave it blank           |
| Scope type             | `validation.invalidScopeType`         | Choose a valid scope type.                                                     | Pick one of OWN, DIRECT_REPORTS, DEPARTMENT, COMPANY, TENANT, GROUP |
| Account type           | `validation.invalidAccountType`       | Choose a valid account type.                                                   | Pick a seeded type such as `HRD` or `EMPLOYEE`                      |
| Impersonation reason   | `validation.reasonLength`             | Reason must be 5 to 500 characters.                                            | Write a specific business reason                                    |
| Impersonation duration | `validation.durationRange`            | Duration must be between 1 and 60 minutes.                                     | Use 1–60; default is 30                                             |
| Impersonation mode     | `validation.invalidImpersonationMode` | Choose a valid impersonation mode.                                             | Choose `READ_ONLY` unless write access is approved                  |
| Password length        | `validation.passwordLength`           | Password must be between 8 and 128 characters.                                 | Use 8–128 characters                                                |
| Password confirmation  | `validation.passwordMismatch`         | Passwords do not match.                                                        | Retype the same new password                                        |
| Master rank            | `organization.field.invalidRank`      | Rank must be a whole number.                                                   | Enter an integer such as 1, 2, 10                                   |
| JSON body (API)        | `validation.json`                     | Enter valid JSON.                                                              | Escape quotes and send a JSON object                                |

:::

::: table {#tbl-pa-errors-1 caption="Identity, role and access error codes"}

| Code                             | Message                                                             | Remediation                                                        |
| -------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| SELF_ESCALATION_FORBIDDEN        | You cannot grant yourself roles or additional permissions.          | Assign the role to another user or ask a peer admin                |
| SEPARATION_OF_DUTIES_VIOLATION   | The same user cannot perform these separated steps.                 | Use a different approver for the separated step                    |
| CANNOT_MODIFY_SELF               | You cannot perform this action on your own account.                 | Use another admin account for self-account changes                 |
| CANNOT_IMPERSONATE_SELF          | You cannot impersonate your own account.                            | Choose another active target                                       |
| IMPERSONATION_ACTIVE             | An active impersonation session already exists for this user.       | Stop the existing session first                                    |
| IMPERSONATION_INACTIVE_TARGET    | Only active accounts can be impersonated.                           | Activate the account or choose an active target                    |
| EMAIL_IN_USE / errors.emailInUse | That email is already in use.                                       | Search Users for the email; edit the existing account              |
| ROLE_CODE_IN_USE                 | That role code is already used in this tenant.                      | Choose another `CUSTOM_` code                                      |
| ROLE_ALREADY_ASSIGNED            | This role is already assigned to the user.                          | Revoke the existing assignment or pick another role                |
| ROLE_ALREADY_REVOKED             | This role assignment has already been revoked.                      | Refresh the user row                                               |
| INVALID_COMPANY                  | Choose a valid company.                                             | Pick a company from the user's tenant or the group scope list      |
| INVALID_PERMISSION               | One or more permissions are invalid.                                | Use keys from `PERMISSION_REGISTRY`; refresh the permission picker |
| INVALID_SCOPE_COMPANY            | The selected company is not valid for this user's tenant.           | Choose a company in the user's tenant                              |
| INVALID_SCOPE_ORG_UNIT           | The selected organization unit is not valid for this user's tenant. | Choose a unit in the user's tenant                                 |
| immutableRole                    | The superadmin role is protected.                                   | System roles cannot be edited or deleted; create a tenant role     |
| defaultRole                      | The default user role cannot be renamed or deleted.                 | Keep the Employee role unchanged                                   |
| roleInUse                        | This role is assigned to users and cannot be deleted.               | Revoke all assignments first                                       |
| lastSuperadmin                   | You cannot remove the last superadmin.                              | Assign another superadmin before removing this one                 |

:::

::: table {#tbl-pa-errors-2 caption="Organization, workflow and platform error codes"}

| Code                        | Message                                                              | Remediation                                                           |
| --------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| VALIDATION_FAILED           | Some fields are invalid. Check the highlighted inputs.               | Fix the field errors; for APIs read the `fields` map                  |
| NOT_FOUND                   | The requested record was not found.                                  | Refresh the list; open records from their list row                    |
| IDENTITY_ALREADY_REGISTERED | This identity is already registered.                                 | Search existing users before creating                                 |
| IDENTITY_AMBIGUOUS          | The candidate matches multiple or conflicting existing identities.   | Resolve duplicates in identity data first                             |
| ORG_CYCLE_DETECTED          | A unit cannot be moved under itself or one of its descendants.       | Choose a parent outside the unit's subtree                            |
| ORG_DEPTH_EXCEEDED          | Moving this unit here would exceed the maximum organization depth.   | Move it to a shallower parent or raise `max_org_depth` via config     |
| ORG_UNIT_CODE_CONFLICT      | That unit code is already used in this company.                      | Use a unique code within the company                                  |
| MASTER_IN_USE               | The master value is in use and cannot be archived.                   | Clear references or deactivate instead                                |
| EMPLOYEE_CODE_CONFLICT      | Could not allocate a unique employee code. Try again.                | Retry; check the active `EmployeeCodeTemplate`                        |
| EMPLOYMENT_INACTIVE         | Employment is not active.                                            | Open an active employment record first                                |
| WORKFLOW_TYPE_UNDEFINED     | Workflow type has no active definition.                              | Publish an active definition with `POST /api/v1/workflow-definitions` |
| COMMENT_REQUIRED            | A comment is required for this action.                               | Add a comment before rejecting or returning                           |
| SELF_APPROVAL_FORBIDDEN     | The requester cannot approve or finalize their own run.              | Have another approver decide the step                                 |
| DELEGATION_CONFLICT         | An active delegation already covers this window.                     | End the overlapping delegation or change the dates                    |
| CONFLICT_STATE              | This change conflicts with the current state. Refresh and try again. | Refresh the page and re-apply the action                              |
| IDEMPOTENCY_CONFLICT        | This request was retried with different data. Reload and try again.  | Use a fresh `Idempotency-Key` for the new payload                     |
| CONFIG_UPDATED              | Audit action written when a config entry changes.                    | Confirm the entry with `GET /api/v1/config?area=…&key=…`              |
| INVALID_CURSOR              | The pagination cursor is invalid.                                    | The audit page resets to the first page; re-apply filters             |

:::

::: table {#tbl-pa-errors-3 caption="Reporting, export, session and security error codes"}

| Code                      | Message                                             | Remediation                                                        |
| ------------------------- | --------------------------------------------------- | ------------------------------------------------------------------ |
| REPORT_NOT_FOUND          | Report was not found.                               | Open the report from `/reports`; keys use dots                     |
| FILTER_NOT_ALLOWED        | One or more report filters are not allowed.         | Use only filters listed for the report                             |
| RANGE_TOO_LARGE           | The requested date range is too large.              | Narrow the date range                                              |
| REPORT_VIEW_CONFLICT      | A saved view with this name already exists.         | Choose a different view name                                       |
| EXPORT_NOT_READY          | Export artifact is not ready.                       | Wait until the job status is Ready, then download                  |
| EXPORT_EXPIRED            | Export artifact has expired.                        | Request a new export job                                           |
| EXPORT_FORMAT_UNSUPPORTED | Only CSV and HTML exports are supported.            | Choose CSV or HTML                                                 |
| URL_EXPIRED               | This download link has expired. Prepare a new one.  | Generate a fresh download token from Exports                       |
| DOCUMENT_TYPE_NOT_ALLOWED | This document type is not allowed.                  | Pick an allowed document type                                      |
| RATE_LIMITED              | Too many requests.                                  | Wait before retrying; rate limits apply to auth and exports        |
| FORBIDDEN_SCOPE           | Your role or data scope does not cover this action. | Check the permission token and resolved company scope              |
| TENANT_SCOPE_VIOLATION    | This record belongs to another tenant.              | Use a session bound to the record's tenant                         |
| UNAUTHORIZED              | Sign in to continue.                                | Sign in again; the session may have expired                        |
| SESSION_REVOKED           | Session has been revoked.                           | Sign in again; the account may have been suspended                 |
| RATE_LIMITED (auth)       | Too many attempts. Try again later.                 | Wait for the throttle window to reset                              |
| errors.incorrectPassword  | Your password is incorrect.                         | Enter the current account password; use `/forgot-password` if lost |
| errors.invalidCode        | That code is invalid.                               | Re-scan the QR or use a backup code; check device time             |
| errors.smtpNotConfigured  | Email is not configured.                            | Set SMTP transport variables; in-app notifications still work      |

:::

## FAQ {#platform-admin-faq}

- **Why do I see no audit events?** The clean seed has zero audit rows. Perform an audited action (for example create a user) and refresh `/admin/audit`.
- **Can I edit a system role?** No. `HRIS-ROLE-001` to `HRIS-ROLE-011` are shared across tenants. Create a tenant role with a `CUSTOM_` code instead.
- **Why does the Reports catalog show 13 reports?** The catalog has 13 seeded definitions; all are visible because the role holds every report permission and the sensitive view tokens.
- **Where do I change a tenant or company?** There is no tenant/company CRUD screen in this build. Tenants and companies are seeded and referenced through company selectors.
- **Where do I change configuration or workflow definitions?** Through `/api/v1/config` and `/api/v1/workflow-definitions`; see [Platform capabilities](#platform-admin-platform).
- **Why is my export not downloadable?** The job is still queued/running (`EXPORT_NOT_READY`) or the artifact expired (`EXPORT_EXPIRED`). Refresh `/exports`.
- **Can I see data from TCN or TCL?** The `GROUP` scope resolves companies in all three tenants for identity and employee scope, but audit reads stay on the home tenant `STC`.
- **How do I stop an impersonation session?** Use the impersonation banner **End impersonation** or the active sessions card on `/admin/users`. Read-only sessions cannot write.
- **Why can't I approve my own request?** Seeded definitions set `allowSelfApproval: false`; the server returns `SELF_APPROVAL_FORBIDDEN`.
- **What happens when I suspend a user?** Status becomes `SUSPENDED` and all of that user's sessions are deleted immediately; sign-in is refused until reactivated.
