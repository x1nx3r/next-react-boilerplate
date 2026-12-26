# Platform Admin glossary {#platform-admin-glossary}

Terms specific to the Platform Admin role. Shared vocabulary lives in the
[shared glossary](#glossary).

::: glossary
Platform Admin :: The platform-owner role `HRIS-ROLE-001` documented by this manual.
Platform / Super Admin :: The seeded system role name for `HRIS-ROLE-001`.
Home tenant :: The tenant a user belongs to (`STC` for `platform@example.com`). Several reads, including audit, stay bound to it.
Group :: The top boundary above tenants (`STC Group`), holding three tenants in the seed.
Tenant :: A commercial and policy isolation boundary (`STC`, `TCN`, `TCL`).
Company :: The legal employer inside a tenant; the seed has one company per tenant.
Account type :: The account classification (`PLATFORM_ADMIN`, `TENANT_ADMIN`, `HRD`, ...). Impersonation requires an admin account type.
System role :: A shared role with `tenantId` null (`HRIS-ROLE-001` to `HRIS-ROLE-011`); read-only in the UI.
Tenant role :: A role owned by one tenant, either the seeded `LEAVE_HR_HEAD` or a user-created `CUSTOM_` role.
Effective-dated assignment :: A role assignment or access scope with `effectiveFrom` and optional `effectiveTo`; only the active window grants access.
Access scope :: A row granting a user a data boundary (`OWN` to `GROUP`). Multiple effective scopes combine.
Impersonation :: A time-boxed, reasoned session where the actor acts as a target account (read-only by default, maximum 60 minutes).
Read-only impersonation :: Impersonation mode that rejects every write on the server.
Audit event :: An immutable, append-only record of a sensitive action with before/after snapshots, request id and IP.
Configuration entry :: An effective-dated `ConfigEntry` (`area`, `key`, `value`) with optional company override and reason.
Config area :: The module namespace of a configuration key (for example `ATTENDANCE` or `PAYROLL`).
Workflow definition :: A versioned, tenant-scoped definition (`type`, `version`, `config`, `active`) for a workflow type.
Workflow step :: One approval step in a definition (`key`, `mode`, `approverSource`, `roleCode`/`userId`, SLA and escalation fields).
Approver source :: How a step resolves assignees: `MANAGER`, `ROLE` or `USER`.
Workflow delegation :: A time-windowed handoff of approval tasks from one actor to a delegate; overlapping windows are refused.
Numbering template :: The active `EmployeeCodeTemplate` that formats the next employee code (`prefix`, `sequence_length`, `year_flag`, `reset_policy`).
Employee code :: An immutable code allocated by the numbering service; collisions retry once before `EMPLOYEE_CODE_CONFLICT`.
Report catalog :: The list of report definitions filtered by the actor's permissions and scope.
Saved view :: A named filter combination for one report; private by default, shared needs `hris.report.catalog.manage`.
Export job :: An asynchronous `ReportExportJob` that produces a CSV or HTML artifact and expires.
Download token :: An HMAC-signed, time-limited token used by `/api/v1/files/[token]` to download an artifact.
Sensitive export :: An export that additionally requires `hris.export` because it contains PII or audit data.
Masked field :: A field omitted or masked because the actor lacks the salary, statutory or employee-update permission.
Two-factor authentication (TOTP) :: Time-based one-time code enrollment through Better Auth on **Settings → Security**.
Backup code :: A single-use recovery code shown once when two-factor authentication is enabled.
Confirmation password :: The current account password asked again before sensitive changes (2FA, account deletion).
Idempotency key :: A caller-supplied key (`Idempotency-Key` or `client_request_id`) that replays stored responses and rejects conflicting payloads.
:::
