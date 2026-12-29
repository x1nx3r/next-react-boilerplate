# 03 — Platform services

Shared services every module calls. Each is a `src/lib/<area>/` module with
commands, queries and tests. No module re-implements these.

## 1. Audit

- `writeAudit(tx, { ctx, action, entityType, entityId, before, after, reason,
sensitive, companyId })` appends an `AuditEvent` inside the caller's
  transaction. Sensitive fields in `before`/`after` are masked with the same
  masking helpers used by serializers.
- `AuditEvent` is append-only. The migration that creates the table also adds
  a PostgreSQL trigger that raises on `UPDATE`/`DELETE` for `audit_events`.
  There is no update/delete API.
- Actions are `SCREAMING_SNAKE_CASE` verbs, e.g. `EMPLOYEE_CREATED`,
  `EMPLOYEE_UPDATED`, `EMPLOYMENT_EVENT_CREATED`, `EMPLOYMENT_EVENT_APPLIED`,
  `ORG_UNIT_CREATED`, `ORG_UNIT_UPDATED`, `DOCUMENT_UPLOADED`,
  `DOCUMENT_ACCESSED`, `LEAVE_REQUESTED`, `LEAVE_APPROVED`, `LEAVE_CANCELLED`,
  `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CORRECTED`, `PAYROLL_RUN_CREATED`,
  `PAYROLL_RUN_VERIFIED`, `PAYROLL_RUN_APPROVED`, `FINANCE_SIGN_OFF`,
  `PAYROLL_RUN_FINALIZED`, `PAYROLL_RUN_PAID`, `PAYSLIP_ACCESSED`,
  `ROLE_ASSIGNED`, `ACCESS_REVOKED`, `IMPERSONATION_STARTED`,
  `IMPERSONATION_ENDED`, `EXPORT_REQUESTED`, `EXPORT_DOWNLOADED`,
  `PURGE_EXECUTED`, `CONFIG_UPDATED`, `WORKFLOW_TRANSITIONED`.
- Query API `hris.audit.read` with filters actor/action/entity/date and cursor
  pagination; every read is tenant-scoped. Export goes through the reporting
  export pipeline (and is itself audited).

## 2. Idempotency

- `withIdempotency(ctx, scopeKey, key, requestHash, fn)`:
  1. Inside a transaction, look up `(tenantId, scopeKey, key)`.
  2. Found with same `requestHash`: return stored `responseStatus/body`.
  3. Found with a different hash: `IDEMPOTENCY_CONFLICT` (409).
  4. Otherwise run `fn(tx)`, store the result with `expiresAt = now + 24h`.
- `scopeKey` is the command name or HTTP route (`"POST /api/v1/leaves"`).
- Mutating commands require either `Idempotency-Key` header or
  `client_request_id` in the body; a missing key is `VALIDATION_FAILED` for
  money/state-changing commands (`PAYMENT`, `LEAVE`, `ATTENDANCE`, `HIRING`,
  `PAYROLL`, `WORKFLOW`).
- Cleanup job deletes expired keys.

## 3. Outbox and domain events

`enqueueEvent(tx, { tenantId, eventType, aggregateType, aggregateId, payload,
schemaVersion = 1, correlationId })` inserts a `DomainEvent` in the caller's
transaction. After commit, the command calls `dispatchEvents()` (or the job
runner calls it on its schedule):

1. Select `PENDING` events with `availableAt <= now`, oldest first, batch 50.
2. For each event, for each registered consumer: skip if `EventDelivery`
   exists and is `DONE`; run consumer; record `DONE` or increment attempts and
   set `availableAt` with exponential backoff; mark `FAILED` after 5 attempts.
3. Mark the event `DONE` when all consumers are done.

Consumers are registered in `src/lib/platform/events/registry.ts`:
`registerConsumer(eventType, consumerName, handler)`. Handlers must be
idempotent and must not throw for business rejections.

Event catalogue (types declared in `src/lib/platform/events/catalogue.ts`):

| Event                           | Producer         | Registered outbox consumers                    |
| ------------------------------- | ---------------- | ---------------------------------------------- |
| `employee.created`              | people           | onboarding (generate tasks)                    |
| `employment.started`            | people           | —                                              |
| `employment.assignment.changed` | people           | —                                              |
| `employment.status.changed`     | people           | —                                              |
| `employee.terminated`           | people           | —                                              |
| `contract.expiry.upcoming`      | people           | — (catalogue only in v1; no producer call/job) |
| `candidate.hired`               | hiring           | —                                              |
| `leave.approved`                | attendance/leave | —                                              |
| `leave.cancelled`               | attendance/leave | —                                              |
| `attendance.exception.approved` | attendance       | —                                              |
| `payroll.finalized`             | payroll          | —                                              |
| `payroll.adjustment.applied`    | payroll          | —                                              |
| `payroll.payment.recorded`      | payroll          | —                                              |
| `performance.cycle.published`   | performance      | —                                              |
| `competency.gap.generated`      | performance      | —                                              |
| `identity.access.changed`       | identity         | — (catalogue only in v1; no producer call)     |

`employee.created`, `employment.started`, `employment.assignment.changed`,
`employment.status.changed` and `employee.terminated` have in-process
consumers registered in `registerBuiltInConsumers()` (onboarding and identity
provisioning); other cross-module side effects run inside the owning
command/workflow completion handlers and their module query helpers.
Every payload includes `eventId`, `occurredAt`, `producer`, `tenantId`,
`entityId`, `schemaVersion`, `correlationId` and is JSON-serializable. No
secrets or unmasked PII.

## 4. Jobs

- Route handler `POST /api/internal/jobs/run` (header
  `x-internal-job-token` compared to `INTERNAL_JOB_TOKEN`; disabled when unset)
  runs all due jobs. Since W8.A it also requires `Idempotency-Key` or body
  `client_request_id`; the response is stored for 24 hours so an identical
  retry replays the stored summary without re-running jobs (changed payload ->
  `IDEMPOTENCY_CONFLICT`). Production calls it from cron with a fresh key per
  scheduled run; tests call the exported `runDueJobs(now)` function directly.
- Each job writes a `JobRun` row with counts/errors.
- Registered jobs (14, `src/lib/platform/jobs/builtins.ts`). `runDueJobs()`
  executes every registered job once per invocation; schedule the internal
  route from cron (for example every 1–5 minutes). Jobs are idempotent and
  safe to run repeatedly; each writes a `JobRun` row.

| Job                               | What it does                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `outbox.dispatch`                 | drain pending `DomainEvent`s                                                                                                           |
| `idempotency.cleanup`             | delete expired `IdempotencyKey`s                                                                                                       |
| `notification.retry`              | retry `FAILED` email messages                                                                                                          |
| `people.import`                   | execute queued `ImportJob` rows                                                                                                        |
| `export.process`                  | pick `QUEUED` `ReportExportJob`s and generate XLSX/HTML artifacts                                                                      |
| `export.expire`                   | delete expired export artifacts and mark rows                                                                                          |
| `workflow.sla`                    | mark overdue tasks, send reminders/escalations per definition                                                                          |
| `leave.accrual`                   | monthly accrual, carry-forward and expiry at period start                                                                              |
| `workflow.retryCompletions`       | retry failed workflow completion handlers                                                                                              |
| `employment.applyScheduledEvents` | apply `SCHEDULED` events whose `effectiveDate <= today`                                                                                |
| `attendance.missingPunch`         | create idempotent `AttendanceException(MISSING_IN/OUT)` for missing punches                                                            |
| `hiring.expireOffers`             | expire stale `SENT` offers                                                                                                             |
| `hiring.interviewReminders`       | enqueue due interview reminders                                                                                                        |
| `identity.syncEmploymentStatus`   | revoke linked users terminated/archived with `statusEffectiveAt <= now` and activate pending linked users whose activation gate passes |

Effective dates use the company/tenant timezone to decide "today". There are
no separate registered handlers for contract alerts, probation alerts or
attendance day recomputation in v1.

## 5. Numbering

- `nextEmployeeCode(tx, tenantId)`: reads active `EmployeeCodeTemplate`,
  formats `prefix + zero-padded sequence + optional year`, increments a
  `NumberSequence` row with `UPDATE number_sequences SET next_value = next_value + 1 WHERE tenant_id = $1 AND key = $2 RETURNING next_value`.
  The row lock makes concurrent creation safe.
- A unique index on `(tenantId, employeeCode)` is the last line of defence; a
  collision returns `EMPLOYEE_CODE_CONFLICT` and retries once.
- Codes are immutable once assigned and never reused.

Company records themselves are managed at `/admin/companies` (permission
`hris.config.manage`). Platform and Tenant Admin can create companies (code,
name, IANA timezone, 3-letter currency), edit name/timezone/currency (code is
immutable), and archive or reactivate them. Archiving sets
`Company.status = INACTIVE` and is blocked when it would leave the tenant with
no active company. Changes write `COMPANY_CREATED`, `COMPANY_UPDATED`,
`COMPANY_ARCHIVED` or `COMPANY_ACTIVATED` audit events.

## 6. Configuration engine

- `ConfigEntry(tenantId, companyId?, area, key, value Json, effectiveFrom,
createdBy, reason?)`. `getConfig(tenantId, companyId, area, key)` returns the
  latest row with `effectiveFrom <= now`, falling back from company to tenant
  to the code default. `setConfig` inserts a new row (history kept), writes
  audit `CONFIG_UPDATED` and invalidates the cache.
- `GET/POST /api/v1/config` remains the API surface. `/admin/configuration`
  provides UI forms for ORGANIZATION, EMPLOYMENT, PERFORMANCE, DOCUMENTS and
  NOTIFICATION keys; payroll, attendance and leave policy keys have dedicated
  screens.
- Known keys (seed defaults shown):

| Area         | Key                          | Default                                                                          |
| ------------ | ---------------------------- | -------------------------------------------------------------------------------- |
| ORGANIZATION | `max_org_depth`              | 5                                                                                |
| EMPLOYMENT   | `probation_default_days`     | 90                                                                               |
| EMPLOYMENT   | `contract_alert_window`      | `{ "amount": 30, "unit": "DAYS" }`                                               |
| EMPLOYMENT   | `working_week`               | `[1,2,3,4,5]`                                                                    |
| EMPLOYMENT   | `self_service_fields`        | `["phone","address","emergencyContact","education","photo"]`                     |
| ATTENDANCE   | `late_tolerance_minutes`     | 0 (per shift if set)                                                             |
| ATTENDANCE   | `photo_required`             | true                                                                             |
| ATTENDANCE   | `geofence_radius_m`          | 150                                                                              |
| ATTENDANCE   | `correction_window_days`     | 7                                                                                |
| ATTENDANCE   | `wfh_enabled`                | true                                                                             |
| ATTENDANCE   | `wfh_quota_period`           | `MONTHLY` (or `WEEKLY`); resets each period with no carry-forward                |
| ATTENDANCE   | `wfh_monthly_quota_days`     | 4                                                                                |
| ATTENDANCE   | `wfh_weekly_quota_days`      | 1                                                                                |
| ATTENDANCE   | `holidays`                   | `[]` (list of `YYYY-MM-DD` per company)                                          |
| ATTENDANCE   | `offline_enabled`            | false                                                                            |
| LEAVE        | `approval_tiers`             | `["MANAGER","HRD"]`                                                              |
| LEAVE        | `carry_forward_default_pct`  | 50                                                                               |
| LEAVE        | `carry_forward_expiry`       | `03-31`                                                                          |
| LEAVE        | `allow_backdated`            | true                                                                             |
| EMPLOYMENT   | `onboarding_gate_activation` | false                                                                            |
| EMPLOYMENT   | `allowed_email_domains`      | `[]` (unrestricted when empty; otherwise allowed email domains for activation)   |
| PAYROLL      | `proration_method`           | `WORKING_DAYS`                                                                   |
| PAYROLL      | `tax_method`                 | `TER_MONTHLY`                                                                    |
| PAYROLL      | `ptkp_table`                 | seeded PTKP statuses TK/0..K/3                                                   |
| PAYROLL      | `ter_table`                  | seeded effective-rate brackets (placeholder values, editable)                    |
| PAYROLL      | `bpjs_rates`                 | Kesehatan 1%/4% cap 12,000,000; JHT 2%/3.7%; JP 1%/2% cap 10,000,000             |
| PAYROLL      | `payslip_password_policy`    | `LAST4_NIK`                                                                      |
| PAYROLL      | `payment_enabled`            | false (no bank file generation in v1)                                            |
| PAYROLL      | `monthlyization_method`      | `MONTHLY` (`ANNUAL_DIV_12` and `ANNUAL` also supported)                          |
| PAYROLL      | `variance_threshold`         | `0.1` ratio (10% variance flag threshold)                                        |
| HIRING       | `sources`                    | `["CAREER_PORTAL","REFERRAL","JOB_BOARD","SOCIAL","OTHER"]`                      |
| HIRING       | `default_pipeline`           | `["APPLIED","SCREENING","INTERVIEW","ASSESSMENT","USER_REVIEW","OFFER","HIRED"]` |
| HIRING       | `offer_expiry_days`          | 7                                                                                |
| PERFORMANCE  | `rating_scale`               | 5                                                                                |
| PERFORMANCE  | `default_weights`            | `{ "kpi": 70, "competency": 30 }`                                                |
| PERFORMANCE  | `calibration_enabled`        | false                                                                            |
| PERFORMANCE  | `enable_360`                 | false                                                                            |
| NOTIFICATION | `email_enabled`              | false (when false, email messages are stored `SKIPPED`/not sent)                 |
| DOCUMENTS    | `max_upload_mb`              | 10                                                                               |
| DOCUMENTS    | `export_retention_hours`     | 24                                                                               |

- Workflow definitions are stored in `WorkflowDefinition`, not `ConfigEntry`.
  Actors holding `hris.workflow.config` manage them at `/admin/workflows`
  (or through `GET/POST /api/v1/workflow-definitions`). A config with
  `steps: []` applies new requests without an approval workflow; saving a
  definition creates a new active version and leaves existing pending tasks
  unchanged.

ATTENDANCE policy keys may alternatively be written/read by actors holding
`hris.attendance.policy.manage` (Attendance Admin), and LEAVE policy keys by
actors holding `hris.leave.policy.manage` (HRD / HR Admin); all other areas
still require `hris.config.manage`.

## 7. Workflow engine

States: `DRAFT -> SUBMITTED -> IN_REVIEW -> APPROVED -> COMPLETED` with
`REJECTED`, `RETURNED` (back to requester for resubmit), and `CANCELLED`
branches. Every transition writes an `ApprovalAction` (append-only).

`WorkflowDefinition(type, version, config)` config shape:

```json
{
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
```

- `approverSource`: `MANAGER` (PRIMARY reporting assignment at submit time),
  `ROLE` (users with an active role and scope in the company; first assignee
  or pool, decided by config `assigneeStrategy`: `ANY` default), `USER`.
- `mode`: `SEQUENTIAL` (one active task per step) or `PARALLEL` (task per
  assignee; all must approve; any reject rejects).
- `startWorkflow(ctx, { type, entityType, entityId, payload, companyId })`
  creates instance SUBMITTED, creates first step task(s), returns instance.
- `act(ctx, taskId, action, comment?)`: validates task ownership
  (assignee or active delegate), no self-approval unless allowed, scope, and
  transitions; on final approval sets instance APPROVED and invokes the
  registered completion handler for the type (synchronously in the same
  transaction where possible; failure leaves the instance APPROVED and marks
  the handler failed for retry).
- Completion handlers: `LEAVE_REQUEST` -> attendance leave approval side
  effects; `ATTENDANCE_CORRECTION` -> create correction event + recompute day;
  `EMPLOYMENT_EVENT` -> apply EmploymentEvent; `PAYROLL_ADJUSTMENT` -> approve
  adjustment; `DEVELOPMENT_PLAN` -> activate plan.
- `RETURN` sets instance RETURNED and closes tasks; `resubmit` reopens the
  same instance with iteration history. `CANCEL` by requester closes tasks and
  emits cancellation; cancel-after-approved is only a compensating action
  (`hris.workflow.cancel`, reason, audit).
- Delegation: standing `WorkflowDelegation` (delegator, delegate, window,
  reason). Active delegations make the delegate eligible to act on the
  delegator's tasks; the action records `delegatedFromUserId`.
- SLA: `dueAt = createdAt + slaHours` (business time not modelled in v1, plain
  hours). Reminder at 50% (in-app/email). Escalation after
  `escalateAfterHours`: notify role admins and re-assign to the first active
  user of `escalationRoleCode` if configured.
- Force-close (`hris.workflow.force_close`, `POST /api/v1/workflows/:instanceId/force-close`): Platform/Tenant Admin only and scoped to the instance tenant/company, reason required, only for non-terminal instances stale beyond 30 days; cancels pending tasks, sets `CANCELLED`, records `FORCE_CLOSE` action with previous status/forced/stale metadata, writes `WORKFLOW_FORCE_CLOSED` audit (sensitive, includes stale age) and runs the same terminal outcome sync handlers as cancel.
- Supplier helper `approveSelfIfRequired` is forbidden: no auto-approve except
  when definition has zero steps (apply immediately).

## 8. Documents

- `Document` is the registry entry (owned by an employee or another entity via
  `entityType`/`entityId`, typed by `DocumentType`). `DocumentVersion` holds
  immutable file metadata and `storageKey`; a new upload supersedes the old
  current version (`SUPERSEDED`) without deleting it.
- Storage adapter in `src/lib/documents/storage.ts`:
  `put(stream, key)`, `get(key)`, `delete(key)`.
  Default local adapter writes under `process.env.UPLOAD_DIR ?? "./var/uploads"`
  (git-ignored). S3 can implement the same interface later.
- Download flow: `POST /api/v1/documents/:id/download-token` (authorized with
  `hris.document.read` + scope) requires `Idempotency-Key` or body
  `client_request_id` (missing -> `422 VALIDATION_FAILED`) and returns
  `{ data: { url, expiresAt } }` where the URL is `/api/v1/files/<hmac-token>`
  valid for 5 minutes. The file route verifies the token, re-checks tenant and
  audit-logs access for sensitive types.
- `DocumentType` seeds: `CONTRACT`, `SK`, `ID_CARD`, `NPWP`, `BPJS`, `CV`,
  `CERTIFICATE`, `ATTENDANCE_PHOTO`, `PROFILE_PHOTO`, `PAYSLIP`, `OFFER_LETTER`, `OTHER`.
- Upload limits: `DOCUMENTS.max_upload_mb` (seeded 10 MB) enforced on the
  decoded file bytes; MIME allowlist (pdf, png, jpeg, docx, xlsx); checksum
  sha256 stored per version. Next 16's proxy default body cap is 10 MB
  including multipart overhead, so `next.config.ts` sets
  `experimental.proxyClientMaxBodySize: "11mb"` (the W2.6 exception; see
  `docs/adr/0016-upload-body-cap-and-tooling-config-freeze.md`). The leave
  attachment route pre-checks `content-length` against `10 MB + 64 KB` and
  returns `VALIDATION_FAILED` with `fields.file = "file_too_large"`.
- Retention/legal hold fields exist (`retentionDays`, `legalHold`); purge
  anonymizes registry metadata and marks versions disposed only when retention
  allows.

## 9. Notifications

- `NotificationTemplate(code, channel, locale, subject?, body, mandatory)` per
  tenant (seeded defaults in `en` and `id`). `code` is the trigger, e.g.
  `leave.submitted`, `leave.approved`, `leave.rejected`,
  `attendance.correction_required`, `contract.expiry.upcoming`,
  `payroll.payslip_available`, `workflow.sla_breach`, `interview.scheduled`,
  `offer.sent`, `onboarding.task_assigned`.
- `NotificationMessage` is the per-recipient delivery record: channel `IN_APP`
  or `EMAIL` in v1; status `QUEUED -> SENT -> READ` or `FAILED`; template
  variables stored in `payload`.
- `notify(ctx, { tenantId, recipients, templateCode, variables, mandatory })`
  renders the template in the recipient's locale, inserts in-app message, and
  queues email through nodemailer when `NOTIFICATION.email_enabled` is true.
  Notification failures never roll back the caller's transaction.
- In-app UI: header bell with unread count, list, mark read; all users see
  their own only. The list shows only `IN_APP` messages in `SENT` or `READ`
  state, so email/skipped/failed delivery records never appear in the inbox.
