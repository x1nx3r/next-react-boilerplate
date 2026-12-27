# Tenant capabilities and boundaries {#tenant-admin-capabilities}

This chapter documents the tenant-scoped services the Tenant Admin owns that
do not each have a dedicated screen in this build: tenancy and scope
resolution, the configuration engine, workflow definitions, hiring-portal
configuration, organization/master/document APIs, reporting and export service
behaviour, notifications and audit side effects, and the service-only tokens
on the role.

## Tenancy and scope model {#tenant-admin-tenancy}

The seed creates one group, three tenants and one company per tenant. Every
domain table carries `tenantId`; legal-entity tables also carry `companyId`. A
user belongs to one home tenant; explicit `AccessScope` rows grant additional
companies. The Tenant Admin's `TENANT` scope resolves to the home tenant's
companies (`STC`) and never crosses into `TCN` or `TCL`. `GROUP` scope is
refused because the actor does not hold a `GROUP` scope.

::: table {#tbl-ta-tenancy caption="Seeded tenancy and tenant-scoped data"}

| Level / dataset          | Seeded value                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| Group                    | `STC-GROUP` — STC Group                                                                               |
| Tenants                  | `STC`, `TCN`, `TCL`                                                                                   |
| Companies                | `STC`, `TCN`, `TCL` (one per tenant, timezone Asia/Jakarta, currency IDR)                             |
| Tenant Admin account     | `tenant.admin@example.com`, home tenant `STC`, scope `TENANT`, account type `TENANT_ADMIN`            |
| Users in tenant `STC`    | 12 demo accounts, all `ACTIVE`                                                                        |
| Roles visible            | 11 system roles (`tenantId` null) + 1 `STC` tenant role `LEAVE_HR_HEAD`                               |
| Access scopes            | 12 (one per user: 7 company, 2 tenant/auditor+tenant admin, 1 own, 1 direct reports, 1 group)         |
| Organization             | 5 units (ENG → PLATFORM/PRODUCT → PLATFORM_TEAM/PRODUCT_TEAM); 5 positions exist but are out of scope |
| Master values            | 18 across 5 populated types; `ROLE_CATEGORY` has 0                                                    |
| Employees / persons      | 12 employees (`STC-00001` … `STC-00012`), Tenant Admin linked to `STC-00002`                          |
| Configuration entries    | 105 historical rows; 35 current keys across 9 areas                                                   |
| Workflow definitions     | 15 rows (5 types × 3 tenants); `STC` returns 5                                                        |
| Employee code template   | `STC-` prefix, length 5, `NEVER` reset, next sequence 13 → `STC-00013`                                |
| Empty operational tables | 0 audit events, 0 notifications, 0 exports, 0 saved views, 0 vacancies, 0 candidates                  |

:::

::: callout {type="warning" title="Tenant boundary for every API"}
Every tenant-owned read and write is constrained to `STC`. A `tenantId` or
company outside the resolved boundary fails with `TENANT_SCOPE_VIOLATION` or
`FORBIDDEN_SCOPE`. The role cannot create, rename or delete tenants or
companies; there is no such screen or `/api/v1` route in this build.
:::

## Configuration engine {#tenant-admin-config}

`ConfigEntry` stores `tenantId`, optional `companyId`, `area`, `key`, JSON
`value`, `effectiveFrom`, `createdBy` and optional `reason`. A read returns the
latest entry with `effectiveFrom <= now`, resolving company override → tenant
entry → code default. A write inserts a new row (history is kept), audits
`CONFIG_UPDATED` and invalidates the cache. Both `GET` and `POST /api/v1/config`
require `hris.config.manage`; mutations also require an idempotency key.

```json
POST /api/v1/config
Idempotency-Key: <fresh key>
{
  "area": "PAYROLL",
  "key": "payment_enabled",
  "value": true,
  "companyId": "<optional company id>",
  "effectiveFrom": "2026-01-01T00:00:00.000Z",
  "reason": "Enable payout recording for STC"
}
```

`GET /api/v1/config` returns 35 current keys for tenant `STC`; `GET
/api/v1/config?area=…&key=…` reads one value; an unknown area returns 422
`VALIDATION_FAILED` (`area: invalid_config_area`). The seeded keys and values
are:

::: table {#tbl-ta-config-1 caption="Seeded configuration keys (1 of 2)"}

| Area           | Key                          | Seeded value                                                 |
| -------------- | ---------------------------- | ------------------------------------------------------------ |
| `ORGANIZATION` | `max_org_depth`              | `5`                                                          |
| `EMPLOYMENT`   | `contract_alert_window`      | `{ "amount": 30, "unit": "DAYS" }`                           |
| `EMPLOYMENT`   | `onboarding_gate_activation` | `false`                                                      |
| `EMPLOYMENT`   | `probation_default_days`     | `90`                                                         |
| `EMPLOYMENT`   | `self_service_fields`        | `["phone","address","emergencyContact","education","photo"]` |
| `EMPLOYMENT`   | `working_week`               | `[1,2,3,4,5]`                                                |
| `ATTENDANCE`   | `correction_window_days`     | `7`                                                          |
| `ATTENDANCE`   | `geofence_radius_m`          | `150`                                                        |
| `ATTENDANCE`   | `holidays`                   | `[]`                                                         |
| `ATTENDANCE`   | `late_tolerance_minutes`     | `0`                                                          |
| `ATTENDANCE`   | `offline_enabled`            | `false`                                                      |
| `ATTENDANCE`   | `photo_required`             | `true`                                                       |
| `ATTENDANCE`   | `wfh_enabled`                | `true`                                                       |
| `ATTENDANCE`   | `wfh_monthly_quota_days`     | `4`                                                          |
| `LEAVE`        | `allow_backdated`            | `true`                                                       |
| `LEAVE`        | `approval_tiers`             | `["MANAGER","HRD"]`                                          |
| `LEAVE`        | `carry_forward_default_pct`  | `50`                                                         |
| `LEAVE`        | `carry_forward_expiry`       | `"03-31"`                                                    |

:::

::: table {#tbl-ta-config-2 caption="Seeded configuration keys (2 of 2)"}

| Area           | Key                       | Seeded value                                                                     |
| -------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `PAYROLL`      | `bpjs_rates`              | Kesehatan 1%/4% cap 12,000,000; JHT 2%/3.7%; JP 1%/2% cap 10,000,000             |
| `PAYROLL`      | `payment_enabled`         | `false`                                                                          |
| `PAYROLL`      | `payslip_password_policy` | `"LAST4_NIK"`                                                                    |
| `PAYROLL`      | `proration_method`        | `"WORKING_DAYS"`                                                                 |
| `PAYROLL`      | `ptkp_table`              | TK/0 54,000,000 … K/3 72,000,000 (8 statuses)                                    |
| `PAYROLL`      | `tax_method`              | `"TER_MONTHLY"`                                                                  |
| `PAYROLL`      | `ter_table`               | 5 effective-rate brackets from 0% to 7%                                          |
| `HIRING`       | `default_pipeline`        | `["APPLIED","SCREENING","INTERVIEW","ASSESSMENT","USER_REVIEW","OFFER","HIRED"]` |
| `HIRING`       | `offer_expiry_days`       | `7`                                                                              |
| `HIRING`       | `sources`                 | `["CAREER_PORTAL","REFERRAL","JOB_BOARD","SOCIAL","OTHER"]`                      |
| `PERFORMANCE`  | `calibration_enabled`     | `false`                                                                          |
| `PERFORMANCE`  | `default_weights`         | `{ "kpi": 70, "competency": 30 }`                                                |
| `PERFORMANCE`  | `enable_360`              | `false`                                                                          |
| `PERFORMANCE`  | `rating_scale`            | `5`                                                                              |
| `NOTIFICATION` | `email_enabled`           | `false` (email stored `SKIPPED` when false)                                      |
| `DOCUMENTS`    | `export_retention_hours`  | `24`                                                                             |
| `DOCUMENTS`    | `max_upload_mb`           | `10`                                                                             |

:::

## Workflow definitions {#tenant-admin-workflow-config}

`WorkflowDefinition` is tenant-scoped and versioned by `type` and `version`.
`GET /api/v1/workflow-definitions` requires `hris.workflow.config` and returns
five rows for tenant `STC`. `POST /api/v1/workflow-definitions` upserts a
definition by `type` and validated `config` JSON. The seed defines five types
per tenant, all version 1 with `allowSelfApproval: false`:

::: table {#tbl-ta-wf-seeded caption="Seeded workflow definitions for tenant STC"}

| Type                    | Seeded steps                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `LEAVE_REQUEST`         | `manager` (MANAGER, 48h) → `hrd` (ROLE `HRIS-ROLE-003`, 72h, escalate after 96h)    |
| `ATTENDANCE_CORRECTION` | `manager` (MANAGER, 48h) → `hrd` (ROLE `HRIS-ROLE-003`, 72h)                        |
| `EMPLOYMENT_EVENT`      | `hrd` (ROLE `HRIS-ROLE-003`, 72h)                                                   |
| `PAYROLL_ADJUSTMENT`    | `payroll_owner` (ROLE `HRIS-ROLE-004`, 48h) → `finance` (ROLE `HRIS-ROLE-009`, 48h) |
| `DEVELOPMENT_PLAN`      | `manager` (MANAGER, 48h) → `hrd` (ROLE `HRIS-ROLE-003`, 72h)                        |

:::

Definition `config` fields: `steps` array where each step has `key`,
`mode` (`SEQUENTIAL`), `approverSource` (`MANAGER`, `ROLE` or `USER`), and
optional `roleCode`, `userId`, `slaHours`, `escalateAfterHours`, plus
`allowSelfApproval`. Invalid steps return `VALIDATION_FAILED` with the failing
path (for example `steps.0.mode`, `steps.1.roleCode`, duplicate step keys);
valid writes audit `WORKFLOW_DEFINITION_UPDATED`. `GET
/api/v1/workflows/[instanceId]` is readable by this role through
`hris.workflow.config` or `hris.audit.read` (404 for unknown ids). The role
cannot start, cancel, delegate, force-close or decide workflow tasks because
it lacks `hris.workflow.cancel`, `hris.workflow.delegate`,
`hris.workflow.force_close` and the domain approval/request tokens.

## Hiring-portal configuration {#tenant-admin-hiring-portal}

`hris.hiring.portal.manage` names career portal settings. In this build the
service surface is `GET/PATCH /api/v1/hiring/config`. `GET` requires any of
`hris.hiring.vacancy.read`, `hris.hiring.config.manage` or
`hris.hiring.portal.manage` (held). `PATCH` accepts optional `sources` and
`defaultPipeline` (requires `hris.config.manage` or
`hris.hiring.config.manage`, held) and `publicStageLabels` (requires
`hris.hiring.portal.manage` or `hris.config.manage`, held), audits
`CONFIG_UPDATED` under area `HIRING`, and invalidates the config cache.

::: table {#tbl-ta-hiring-config caption="Hiring-portal configuration defaults"}

| Field               | Seeded value                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources`           | `CAREER_PORTAL`, `REFERRAL`, `JOB_BOARD`, `SOCIAL`, `OTHER`                                                                                                               |
| `defaultPipeline`   | `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`                                                                                        |
| `publicStageLabels` | `applied: Diterima`, `screening: Sedang ditinjau`, `interview: Wawancara`, `offer: Penawaran`, `hired: Diterima kerja`, `rejected: Belum sesuai`, `withdrawn: Dibatalkan` |

:::

PATCH validation: an empty or non-array `sources` returns `VALIDATION_FAILED`
(`sources: must_not_be_empty`); a pipeline missing `APPLIED` or `HIRED`, a
duplicate stage key or an invalid structure returns `PIPELINE_CONFIG_INVALID`
(`defaultPipeline: requires_applied_and_hired`); an empty object returns
`VALIDATION_FAILED` (`input: must_change_a_field`). Mutations require a fresh
idempotency key and reject cross-origin requests.

## Organization, master and document APIs {#tenant-admin-org-apis}

::: table {#tbl-ta-org-apis caption="Organization, master and document API rules"}

| Surface                                      | Permission held                               | Behaviour                                                                                                                                    |
| -------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/organization/tree`              | `hris.org.read`                               | Returns nested units for tenant `STC`; one root `Engineering` with children                                                                  |
| `POST /api/v1/organization/units`            | `hris.org.manage`                             | Create unit (`companyId`, `type`, `code`, `name`, optional `parentId`); depth/cycle validation; audit `ORG_UNIT_CREATED`                     |
| `PATCH /api/v1/organization/units/[unitId]`  | `hris.org.manage`                             | Update or archive unit (`status: ARCHIVED`); audit `ORG_UNIT_UPDATED`                                                                        |
| `GET /api/v1/job-definitions?type=…`         | `hris.master.read`                            | List master values by type; types: `JOB_FAMILY`, `ROLE_CATEGORY`, `LEVEL`, `GRADE`, `EMPLOYMENT_TYPE`, `EMPLOYMENT_STATUS`; unknown type 422 |
| `POST /api/v1/job-definitions`               | `hris.master.manage`                          | Create master value (`type`, `code`, `name`, rank, parent, description, active)                                                              |
| `PATCH /api/v1/job-definitions/[id]`         | `hris.master.manage`                          | Update fields or archive via `action: "archive"` / `active: false`; `MASTER_IN_USE` blocks archiving a referenced value                      |
| `GET/POST /api/v1/documents`                 | `hris.document.read` / `hris.document.upload` | List documents (0 on seed) and register a document plus initial file                                                                         |
| `GET /api/v1/documents/[id]`                 | `hris.document.read`                          | Read document metadata and versions                                                                                                          |
| `POST /api/v1/documents/[id]/versions`       | `hris.document.upload`                        | Append a version; previous current version becomes `SUPERSEDED`                                                                              |
| `POST /api/v1/documents/[id]/archive`        | `hris.document.manage`                        | Archive; refuses archived already, legal hold, or in-flight references (`CONFLICT_STATE`)                                                    |
| `POST /api/v1/documents/[id]/download-token` | `hris.document.read`                          | Issue HMAC token; `/api/v1/files/[token]` downloads without session when token is valid                                                      |

:::

Uploads accept PDF, PNG, JPEG, DOCX and XLSX, require a document type code,
an `entityType` and `entityId`, and are bounded by `DOCUMENTS.max_upload_mb`
(10 MB in seed). Employee-bound documents are narrowed to employees inside
the actor's scope; non-employee entities stay tenant-bound. Mutations require
an idempotency key; entity and tenant mismatches fail closed.

## Reporting, notifications and audit side effects {#tenant-admin-reporting-side}

Reporting APIs mirror the four visible report definitions. `GET /api/v1/reports`
lists them; `GET /api/v1/reports/[key]` runs one with supported filters;
`POST /api/v1/reports/[key]/export` queues CSV/HTML and audits
`EXPORT_REQUESTED`; allowed formats are `CSV` and `HTML`
(`EXPORT_FORMAT_UNSUPPORTED` otherwise); sensitive definitions
(`performance.rating_distribution`, `audit.events`) additionally require
`hris.export`, which the role holds. Saved-view writes audit
`REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED` and `REPORT_VIEW_DELETED`.
Export jobs expire after the retention window (`DOCUMENTS.export_retention_hours`
= 24) and downloads fail with `EXPORT_EXPIRED` or `EXPORT_NOT_READY`.
Notifications: the role can list its own notification messages
(`GET /api/v1/notifications`), mark one read (`POST
/api/v1/notifications/[id]/read`) and mark all read (`POST
/api/v1/notifications/read-all`); all three are session-bound and require an
idempotency key for mutations. The role cannot edit templates or send
notifications (`hris.notification.template.manage` not held). The clean seed
has 0 notification messages and 264 seeded notification templates (66 codes × 2
channels × 2 locales); the notification page shows the empty state.
Audit: every reachable administrative write is audited. The codes you can
cause from reachable screens and APIs are:

::: table {#tbl-ta-audit-actions caption="Audit actions reachable for the Tenant Admin"}

| Area                | Audit actions                                                                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity users      | `IDENTITY_USER_CREATED`, `IDENTITY_USER_UPDATED`, `IDENTITY_USER_STATUS_CHANGED`                                                                                                   |
| Roles and access    | `IDENTITY_ROLE_ASSIGNED`, `IDENTITY_ROLE_REVOKED`, `IDENTITY_ROLE_CREATED`, `IDENTITY_ROLE_UPDATED`, `IDENTITY_ROLE_DELETED`, `IDENTITY_ACCESS_GRANTED`, `IDENTITY_ACCESS_UPDATED` |
| Organization/master | `ORG_UNIT_CREATED`, `ORG_UNIT_UPDATED`, `MASTER_VALUE_UPDATED`                                                                                                                     |
| Configuration       | `CONFIG_UPDATED` (configuration and hiring-portal settings)                                                                                                                        |
| Workflow config     | `WORKFLOW_DEFINITION_UPDATED`                                                                                                                                                      |
| Reporting/exports   | `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, `REPORT_VIEW_DELETED`, `EXPORT_REQUESTED`, `EXPORT_COMPLETED`, `EXPORT_FAILED`, `EXPORT_EXPIRED`, `EXPORT_DOWNLOADED`                |
| Self-service        | `ATTENDANCE_CORRECTION_REQUESTED` (correction submit); profile/password/2FA writes are Better Auth-managed                                                                         |

:::

## Service-only and no-UI capabilities {#tenant-admin-service-only}

Several tokens on the role are service commands or API callers even though
there is no dedicated admin screen. They are enforced by the owning module
when the command is invoked.

::: table {#tbl-ta-service-only caption="Service-only capabilities and where they surface"}

| Capability                     | Token                                    | Surface in this build                                                              |
| ------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Configuration entries          | `hris.config.manage`                     | `GET/POST /api/v1/config`; no screen                                               |
| Workflow definitions and reads | `hris.workflow.config`                   | `GET/POST /api/v1/workflow-definitions`, `GET /api/v1/workflows/[id]`              |
| Hiring-portal settings         | `hris.hiring.portal.manage`              | `GET/PATCH /api/v1/hiring/config` (`publicStageLabels`)                            |
| Documents read/upload/manage   | `hris.document.read/upload/manage`       | `/api/v1/documents/**`, `/api/v1/files/[token]`; no dedicated screen               |
| IdentityLink relink            | `hris.identity.link.manage`              | Service command; IdentityLink rows are created with users; no screen or route      |
| Report catalog management      | `hris.report.catalog.manage`             | Shared saved views and shared-view visibility on report detail                     |
| Sensitive export               | `hris.export`                            | Export dialog for sensitive report definitions                                     |
| Employee-code numbering        | `hris.numbering.configure`               | Numbering service reads the seeded template (`STC-00013` next); no screen or route |
| Organization/master APIs       | `hris.org.*`, `hris.master.*`            | UI tabs and `/api/v1/organization/**`, `/api/v1/job-definitions`                   |
| Audit read                     | `hris.audit.read`                        | `/admin/audit`, `audit.events` report, export job visibility                       |
| Report view/export             | `hris.report.view`, `hris.report.export` | `/reports`, `/reports/[key]`, `/exports`, reporting APIs                           |

:::

::: table {#tbl-ta-no-ui caption="API-only and seeded-only surfaces"}

| Surface                                 | How to change it                                            | Guard                                                  |
| --------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| Configuration entries                   | `GET/POST /api/v1/config` + `Idempotency-Key`               | `hris.config.manage`                                   |
| Workflow definitions                    | `GET/POST /api/v1/workflow-definitions`                     | `hris.workflow.config`                                 |
| Hiring-portal configuration             | `GET/PATCH /api/v1/hiring/config`                           | `hris.hiring.portal.manage` + `hris.config.manage`     |
| Organization units                      | `/organization` UI or `/api/v1/organization/units`          | `hris.org.manage`                                      |
| Master values                           | `/organization?tab=masters` UI or `/api/v1/job-definitions` | `hris.master.manage`                                   |
| Documents                               | `/api/v1/documents/**` and `/api/v1/files/[token]`          | `hris.document.read/upload/manage`                     |
| Tenants and companies                   | Seeded only; no CRUD screen or API                          | —                                                      |
| Employee code templates                 | Seeded only; numbering service reads it; no API route       | `hris.numbering.configure`                             |
| Notification templates                  | Not manageable by this role; service-owned                  | `hris.notification.template.manage` (not held)         |
| Workflow delegations/cancel/force close | Not reachable; tokens not held                              | `hris.workflow.delegate/cancel/force_close` (not held) |

:::
