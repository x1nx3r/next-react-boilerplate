# Tenant Admin glossary {#tenant-admin-glossary}

Terms specific to the Tenant Admin role. Shared vocabulary lives in the
[shared glossary](#glossary).

::: glossary
Tenant Admin :: The tenant-scoped administrator role `HRIS-ROLE-002` documented by this manual.
Tenant :: A commercial and policy isolation boundary (`STC`, `TCN`, `TCL`); this role is bound to `STC`.
TENANT scope :: The access scope that resolves to every company of the actor's home tenant and never crosses into another tenant.
Home tenant :: The tenant a user belongs to (`STC` for `tenant.admin@example.com`).
STC Group :: The top boundary above tenants (`STC-GROUP`), holding `STC`, `TCN` and `TCL` in the seed.
Company :: The legal employer inside a tenant; the seed has one company per tenant (`STC` for this role).
Account type :: The account classification (`TENANT_ADMIN` for this role); it does not by itself grant permissions.
System role :: A shared role with `tenantId` null (`HRIS-ROLE-001` … `HRIS-ROLE-011`); read-only in the UI.
Tenant role :: A role owned by one tenant, either the seeded `LEAVE_HR_HEAD` or a user-created `CUSTOM_` role.
CUSTOM_ role :: A tenant-local role whose code starts with `CUSTOM_` followed by 2–48 uppercase letters, digits or underscores.
LEAVE_HR_HEAD :: The seeded `STC` tenant role granting `hris.leave.approve`; currently assigned to `hr.head@example.com`.
Effective-dated assignment :: A role assignment or access scope with `effectiveFrom` and optional `effectiveTo`; only the active window grants access.
Access scope :: A row granting a user a data boundary (`OWN`, `DIRECT_REPORTS`, `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`). This role can grant all but `GROUP`.
Permission token :: A `hris.<module>.<action>` string checked by page guards, server actions and API handlers.
Field masking :: Server-side omission of fields the actor cannot view; the Users table shows `••••` for other employees' codes.
Employee link :: The matching of a user email to an employee personal email; `tenant.admin@example.com` links to `STC-00002`.
Impersonation :: A time-boxed admin session acting as another user. The role documents the boundary but does not hold `hris.identity.impersonate`.
Identity user administration :: Listing, creating, editing, activating, suspending and revoking tenant accounts through `/admin/users`.
IdentityLink :: The provider link row (`PASSWORD`) created with each account; relinking is a service-only capability guarded by `hris.identity.link.manage`.
Audit event :: An immutable, append-only record of a sensitive action with before/after snapshots, request id and IP; reads are tenant `STC` only.
Configuration entry :: An effective-dated `ConfigEntry` (`area`, `key`, `value`) with optional company override and reason; 35 current keys across 9 areas in seed.
Config area :: A module namespace of a configuration key (`ORGANIZATION`, `EMPLOYMENT`, `ATTENDANCE`, `LEAVE`, `PAYROLL`, `HIRING`, `PERFORMANCE`, `NOTIFICATION`, `DOCUMENTS`).
Workflow definition :: A versioned, tenant-scoped definition (`type`, `version`, `config`, `active`); five types are seeded per tenant.
Workflow definition config :: JSON containing `steps` (`key`, `mode`, `approverSource`, optional `roleCode`, `slaHours`, `escalateAfterHours`) and `allowSelfApproval`.
Workflow instance :: One workflow run for a domain entity; readable by `hris.workflow.config` or `hris.audit.read` but not decided, cancelled or delegated by this role.
Hiring-portal settings :: Tenant configuration for job sources, default pipeline and public stage labels, read and written through `/api/v1/hiring/config`.
Public stage label :: Candidate-facing label for an application stage (`applied`, `screening`, `interview`, `offer`, `hired`, `rejected`, `withdrawn`), seeded in Indonesian.
Document :: A tenant-scoped stored file with metadata, types and versions; managed through `/api/v1/documents` with `hris.document.*` tokens.
Document version :: One uploaded file revision; adding a version supersedes the prior current version; archive honours legal hold.
Report catalog :: The list of report definitions filtered by the actor's permissions; four of 13 definitions are visible to this role.
Report definition :: A report key, title, owner module, permission, filters, columns and formats; `employee.headcount`, `performance.rating_distribution`, `identity.access_review` and `audit.events` are visible.
Saved view :: A named filter combination for one report; private by default, shared requires `hris.report.catalog.manage`.
Shared view :: A saved view visible to other users in the tenant; applying it evaluates the viewer's own scope.
Export job :: An asynchronous `ReportExportJob` that produces CSV or HTML and expires.
Download token :: An HMAC-signed, time-limited token used by `/api/v1/files/[token]`; export downloads accept it without a session.
Sensitive export :: An export that also requires `hris.export`; the role holds the token and can export its sensitive reports.
Sensitive report :: A report definition marked `sensitive` (for example `audit.events` and `performance.rating_distribution`), requiring `hris.export` to export.
Numbering template :: The active `EmployeeCodeTemplate`; seeded prefix `STC-`, length 5, reset `NEVER`, next sequence 13 (`STC-00013`). Service-only for this role.
Self-service surface :: A session-only page reachable without an administrative token; includes `/settings/*`, `/notifications`, `/me/attendance` and `/me/attendance/corrections`.
Punch card :: The Today card on `/me/attendance` that records CLOCK_IN/CLOCK_OUT with work mode, photo and optional coordinates.
Attendance correction :: A request to fix a missing or incorrect punch (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) routed through the correction workflow.
Category filter :: The master-data **Type** filter; `ROLE_CATEGORY` has no seeded values and demonstrates the empty state.
Candidate portal :: The public career surface under `/careers/[tenant]` and `/api/v1/public/[tenantCode]`; staff accounts are refused on candidate-only endpoints.
Public vacancy view :: The candidate-facing vacancy fields (`vacancyId`, `title`, `description`, `requirements`, `headcount`, `companyName`, `positionTitle`, `orgUnitName`, `employmentTypeName`, `publishedAt`).
Idempotency key :: A caller-supplied key (`Idempotency-Key` header or `client_request_id` body) that replays stored responses and rejects conflicting payloads.
:::
