# Platform capabilities and boundaries {#platform-admin-platform}

This chapter documents the platform services the Platform Admin owns that do not each have a dedicated screen in this build: tenancy, the configuration engine, workflow definitions, numbering, and the remaining service-only identity capabilities.

## Tenancy and group model {#platform-admin-tenancy}

The seed creates one group, three tenants and one company per tenant. Every domain table carries `tenantId`; legal-entity tables also carry `companyId`. A user belongs to one home tenant; explicit `AccessScope` rows grant additional companies, and `GROUP` scope may span the group's companies while still binding several reads to the home tenant.

::: table {#tbl-pa-tenancy caption="Seeded tenancy hierarchy"}

| Level            | Seeded values           | Notes                                                                       |
| ---------------- | ----------------------- | --------------------------------------------------------------------------- |
| Group            | `STC-GROUP` — STC Group | Top boundary; `GROUP` scope resolves its companies                          |
| Tenant           | `STC`, `TCN`, `TCL`     | Commercial and policy isolation boundary                                    |
| Company          | `STC`, `TCN`, `TCL`     | Legal employer; one per tenant in seed, timezone Asia/Jakarta, currency IDR |
| Platform account | `platform@example.com`  | Home tenant `STC`; scope `GROUP`; account type `PLATFORM_ADMIN`             |

:::

::: callout {type="warning" title="No tenant or company CRUD screen"}
This build has no screen or `/api/v1` route to create, rename or archive tenants and companies. They are seeded and appear in company selectors for users, access scopes and organization units. Changing them is a database/service operation outside this role manual.
:::

## Configuration engine {#platform-admin-config}

`ConfigEntry` stores `tenantId`, optional `companyId`, `area`, `key`, JSON `value`, `effectiveFrom`, `createdBy` and optional `reason`. A read returns the latest entry with `effectiveFrom <= now`, resolving company override → tenant entry → code default. A write inserts a new row (history is kept), audits `CONFIG_UPDATED` and invalidates the cache. Both `GET` and `POST /api/v1/config` require `hris.config.manage`; mutations also require an idempotency key.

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

::: table {#tbl-pa-config-1 caption="Seeded configuration keys (1 of 2)"}

| Area           | Key                          | Seeded default                                               |
| -------------- | ---------------------------- | ------------------------------------------------------------ |
| `ORGANIZATION` | `max_org_depth`              | `5`                                                          |
| `EMPLOYMENT`   | `probation_default_days`     | `90`                                                         |
| `EMPLOYMENT`   | `contract_alert_window`      | `{ "amount": 30, "unit": "DAYS" }`                           |
| `EMPLOYMENT`   | `working_week`               | `[1,2,3,4,5]`                                                |
| `EMPLOYMENT`   | `self_service_fields`        | `["phone","address","emergencyContact","education","photo"]` |
| `EMPLOYMENT`   | `onboarding_gate_activation` | `false`                                                      |
| `ATTENDANCE`   | `late_tolerance_minutes`     | `0` (per shift if set)                                       |
| `ATTENDANCE`   | `photo_required`             | `true`                                                       |
| `ATTENDANCE`   | `geofence_radius_m`          | `150`                                                        |
| `ATTENDANCE`   | `correction_window_days`     | `7`                                                          |
| `ATTENDANCE`   | `wfh_enabled`                | `true`                                                       |
| `ATTENDANCE`   | `wfh_monthly_quota_days`     | `4`                                                          |
| `ATTENDANCE`   | `holidays`                   | `[]` (`YYYY-MM-DD` per company)                              |
| `ATTENDANCE`   | `offline_enabled`            | `false`                                                      |
| `LEAVE`        | `approval_tiers`             | `["MANAGER","HRD"]`                                          |
| `LEAVE`        | `carry_forward_default_pct`  | `50`                                                         |
| `LEAVE`        | `carry_forward_expiry`       | `03-31`                                                      |
| `LEAVE`        | `allow_backdated`            | `true`                                                       |

:::

::: table {#tbl-pa-config-2 caption="Seeded configuration keys (2 of 2)"}

| Area           | Key                       | Seeded default                                                                   |
| -------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `PAYROLL`      | `proration_method`        | `WORKING_DAYS`                                                                   |
| `PAYROLL`      | `tax_method`              | `TER_MONTHLY`                                                                    |
| `PAYROLL`      | `ptkp_table`              | seeded TK/0..K/3 statuses                                                        |
| `PAYROLL`      | `ter_table`               | seeded effective-rate brackets                                                   |
| `PAYROLL`      | `bpjs_rates`              | Kesehatan 1%/4% cap 12,000,000; JHT 2%/3.7%; JP 1%/2% cap 10,000,000             |
| `PAYROLL`      | `payslip_password_policy` | `LAST4_NIK`                                                                      |
| `PAYROLL`      | `payment_enabled`         | `false` (no bank file generation in v1)                                          |
| `HIRING`       | `sources`                 | `["CAREER_PORTAL","REFERRAL","JOB_BOARD","SOCIAL","OTHER"]`                      |
| `HIRING`       | `default_pipeline`        | `["APPLIED","SCREENING","INTERVIEW","ASSESSMENT","USER_REVIEW","OFFER","HIRED"]` |
| `HIRING`       | `offer_expiry_days`       | `7`                                                                              |
| `PERFORMANCE`  | `rating_scale`            | `5`                                                                              |
| `PERFORMANCE`  | `default_weights`         | `{ "kpi": 70, "competency": 30 }`                                                |
| `PERFORMANCE`  | `calibration_enabled`     | `false`                                                                          |
| `PERFORMANCE`  | `enable_360`              | `false`                                                                          |
| `NOTIFICATION` | `email_enabled`           | `false` (email stored `SKIPPED` when false)                                      |
| `DOCUMENTS`    | `max_upload_mb`           | `10`                                                                             |
| `DOCUMENTS`    | `export_retention_hours`  | `24`                                                                             |

:::

Configuration errors: a missing `area` or `key`, an invalid area name or a missing `value` returns `VALIDATION_FAILED` with a field map; reading an unknown key returns `NOT_FOUND` (`Unknown configuration key AREA.KEY.`); a read-only impersonation session cannot write (`CONFIG_UPDATED` is the audit action on success). The API accepts an optional `companyId`; an invalid company is rejected by the scope check.

## Workflow definitions and delegations {#platform-admin-workflow-config}

`WorkflowDefinition` rows are tenant-scoped, keyed by `type` and `version`, with JSON `config` and an `active` flag. `POST /api/v1/workflow-definitions` validates the config, deactivates the previous active row for that type, inserts `version + 1` as active and audits `WORKFLOW_DEFINITION_UPDATED`. It requires `hris.workflow.config`. An active definition can also scope to one company with `config.scopeCompanyId`; a company-scoped definition wins over the generic one for that company.

```json
{
  "type": "LEAVE_REQUEST",
  "config": {
    "steps": [
      {
        "key": "manager",
        "mode": "SEQUENTIAL",
        "approverSource": "MANAGER",
        "slaHours": 48
      },
      {
        "key": "hrd",
        "mode": "SEQUENTIAL",
        "approverSource": "ROLE",
        "roleCode": "HRIS-ROLE-003",
        "slaHours": 72,
        "escalateAfterHours": 96
      }
    ],
    "allowSelfApproval": false
  }
}
```

::: table {#tbl-pa-wf-fields caption="Workflow definition configuration fields"}

| Field                                       | Allowed values                         | Meaning                                                                      |
| ------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| `steps`                                     | array of step objects                  | Ordered approval steps; an empty array cannot route                          |
| `step.key`                                  | non-empty string, unique within config | Step identifier shown in tasks and timelines                                 |
| `step.mode`                                 | `SEQUENTIAL` or `PARALLEL`             | One active task per step, or one per assignee with all approvals required    |
| `step.approverSource`                       | `MANAGER`, `ROLE` or `USER`            | Resolve the requester's primary manager, role holders, or a specific user id |
| `step.roleCode`                             | required when source is `ROLE`         | Role code whose active holders in scope can approve                          |
| `step.userId`                               | required when source is `USER`         | Specific user assigned to the step                                           |
| `step.assigneeStrategy`                     | `ANY` (default)                        | Pool strategy for role steps (only `ANY` is accepted)                        |
| `step.slaHours` / `step.escalateAfterHours` | positive number                        | Due window and escalation threshold processed by `workflow.sla`              |
| `step.escalationRoleCode`                   | optional role code                     | Role that receives escalated tasks                                           |
| `allowSelfApproval`                         | boolean, default `false`               | Whether the requester may decide their own step                              |
| `scopeCompanyId`                            | optional company id                    | Limits this definition to one company in the tenant                          |

:::

::: table {#tbl-pa-wf-states caption="Workflow instance states"}

| State     | Meaning                                                  |
| --------- | -------------------------------------------------------- |
| DRAFT     | Created but not submitted                                |
| SUBMITTED | Submitted; first step created                            |
| IN_REVIEW | Waiting on an active approval task                       |
| APPROVED  | All required approvals obtained; completion handler runs |
| COMPLETED | Completion handler finished                              |
| REJECTED  | Rejected by an approver                                  |
| RETURNED  | Returned to the requester for resubmission               |
| CANCELLED | Cancelled by the requester or an authorised admin        |

:::

::: table {#tbl-pa-wf-seeded caption="Seeded workflow definitions per tenant"}

| Type                  | Seeded steps                                               | Notes                         |
| --------------------- | ---------------------------------------------------------- | ----------------------------- |
| LEAVE_REQUEST         | `manager` (MANAGER, 48h) → `hrd` (ROLE HRIS-ROLE-003, 72h) | One active version per tenant |
| ATTENDANCE_CORRECTION | `manager` (MANAGER, 48h) → `hrd` (ROLE HRIS-ROLE-003, 72h) | One active version per tenant |
| EMPLOYMENT_EVENT      | `hrd` (ROLE HRIS-ROLE-003, 72h)                            | `allowSelfApproval: false`    |
| PAYROLL_ADJUSTMENT    | `payroll_owner` (ROLE HRIS-ROLE-004, 48h) → `finance`      | Two-step role routing         |
| DEVELOPMENT_PLAN      | `manager` (MANAGER, 48h) → `hrd` (ROLE HRIS-ROLE-003, 72h) | One active version per tenant |

:::

Delegations: `POST /api/v1/delegations` creates a delegation for a delegate and a window (`delegateUserId`, `startsAt`, `endsAt`, `reason`) with `hris.workflow.delegate`; `DELETE /api/v1/delegations/[id]` ends it. An active task may be decided by its assignee or an active delegate. Errors: `DELEGATION_CONFLICT` for overlapping windows, `WORKFLOW_TYPE_UNDEFINED` when no active definition exists for the type, `VALIDATION_FAILED` with the failing config path (`steps.0.mode`, `steps.1.roleCode`, duplicate `steps` key, and so on), `COMMENT_REQUIRED` for reject/return without a comment, and `SELF_APPROVAL_FORBIDDEN` when self-approval is disabled.

## Employee numbering {#platform-admin-numbering}

The active `EmployeeCodeTemplate` for a tenant defines `prefix`, `sequence_length`, `year_flag`, `reset_policy` (`NEVER` or `YEARLY`) and `next_sequence`. `nextEmployeeCode(tx, tenantId)` selects the oldest active template, computes a per-year counter key for `YEARLY` templates in the tenant timezone, increments a row-locked `NumberSequence` with `UPDATE … RETURNING`, and formats `prefix + zero-padded sequence + optional -year`. The seeded STC template has prefix `STC-`, length 5 and next sequence 5, producing `STC-00005` for the next employee. Codes are immutable once assigned and never reused; a collision retries once and otherwise fails `EMPLOYEE_CODE_CONFLICT`; a missing active template fails `EMPLOYEE_CODE_TEMPLATE_MISSING`. The role holds `hris.numbering.configure`, but this build exposes no configuration screen or HTTP route for templates.

::: table {#tbl-pa-numbering caption="Seeded employee code template"}

| Field               | Seeded value |
| ------------------- | ------------ |
| Tenant              | `STC`        |
| `prefix`            | `STC-`       |
| `sequence_length`   | `5`          |
| `year_flag`         | `false`      |
| `reset_policy`      | `NEVER`      |
| `next_sequence`     | `5`          |
| `active`            | `true`       |
| Next allocated code | `STC-00005`  |

:::

## Service-only identity capabilities {#platform-admin-identity-admin}

Several identity and platform tokens exist on the role for service commands and API callers even though this build has no dedicated screen for them. They are still part of the role's permission set and are enforced by the owning module when the command is invoked.

::: table {#tbl-pa-service-only caption="Service-only capabilities and where they surface"}

| Capability                               | Token                                       | Surface in this build                                       |
| ---------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| Impersonation start/stop                 | `hris.identity.impersonate`                 | Users row action and active sessions card                   |
| Administrative MFA reset                 | `hris.identity.mfa.admin`                   | Service command; no screen                                  |
| IdentityLink relink                      | `hris.identity.link.manage`                 | Service command; no screen                                  |
| Notification template edit               | `hris.notification.template.manage`         | Notification service; seeded templates; no screen           |
| Document read/upload/archive             | `hris.document.read/upload/manage`          | Document service used by people modules; no dedicated route |
| Bulk import/export                       | `hris.bulk.import/export`                   | People import/export services and jobs; no dedicated screen |
| Numbering configure                      | `hris.numbering.configure`                  | Numbering service; template seeded; no screen or route      |
| Configuration entries                    | `hris.config.manage`                        | `/api/v1/config`                                            |
| Workflow definitions                     | `hris.workflow.config`                      | `/api/v1/workflow-definitions` and workflow reads           |
| Workflow cancel / force close / delegate | `hris.workflow.cancel/force_close/delegate` | Workflow routes and service commands                        |

:::

## API-only and no-UI surfaces {#platform-admin-api-only}

The table below is the authoritative summary of what a Platform Admin can change outside the web screens. Anything not listed as a screen in [Reachable pages](#platform-admin-pages-table) is either API-only (configuration, workflow definitions, delegations) or seeded-only (tenants, companies, numbering templates).

::: table {#tbl-pa-no-ui caption="API-only and seeded-only surfaces"}

| Surface                          | How to change it                                          | Guard                               |
| -------------------------------- | --------------------------------------------------------- | ----------------------------------- |
| Configuration entries            | `GET/POST /api/v1/config` + `Idempotency-Key`             | `hris.config.manage`                |
| Workflow definitions             | `GET/POST /api/v1/workflow-definitions`                   | `hris.workflow.config`              |
| Workflow instances and decisions | `/api/v1/workflows/**` or **Approvals** screen            | task/actor gate                     |
| Delegations                      | `POST/DELETE /api/v1/delegations`                         | `hris.workflow.delegate`            |
| Tenants and companies            | Seeded only; no CRUD screen or API                        | —                                   |
| Employee code templates          | Seeded only; numbering service reads it; no API route     | `hris.numbering.configure`          |
| Notification templates           | Seeded and managed by the notification service; no screen | `hris.notification.template.manage` |

:::
