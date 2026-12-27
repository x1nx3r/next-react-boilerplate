# Payroll lifecycle and services {#payroll-officer-lifecycle}

This chapter is the reference for the payroll run lifecycle, separation of
duties, period population rules, calculation inputs, payslip generation,
post-final adjustments, notifications, audit events, export jobs and API
conventions. Every rule below is enforced server-side in addition to the UI
controls described in [Screen reference](#payroll-officer-screens).

## Run state machine {#payroll-officer-state-machine}

A payroll run moves through one fixed chain. Any other transition is refused
with `CONFLICT_STATE` (`invalid_transition`) or the state-specific conflict
listed below. Each mutating step checks the expected version and bumps the
version on success.

::: table {#tbl-po-transitions caption="Payroll run transitions and guards"}

| From        | To                       | Trigger and token                                      | Preconditions and errors                                                                                                                                         | Audit event              |
| ----------- | ------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| —           | `DRAFT`                  | `createRunAction`, `hris.payroll.run.execute`          | One open run per period (`open_run_exists`); REGULAR needs CLOSED period (`period_not_closed`), SPECIAL needs reason (`required_for_special`); snapshot written  | `PAYROLL_RUN_CREATED`    |
| `DRAFT`     | `CALCULATING` → `REVIEW` | `calculateRunAction`, `hris.payroll.run.execute`       | Only DRAFT (`run_not_draft`); needs employment + effective compensation for every snapshot employee (`INPUT_DATA_MISSING`); items written with trace             | `PAYROLL_RUN_CALCULATED` |
| `REVIEW`    | `VERIFIED`               | `verifyRunAction`, `hris.payroll.run.verify`           | Only REVIEW; optional notes max 500; conflicts with approved/finance/finalized actors (`SEPARATION_OF_DUTIES_VIOLATION`)                                         | `PAYROLL_RUN_VERIFIED`   |
| `VERIFIED`  | `APPROVED`               | `approveRunAction`, `hris.payroll.run.approve`         | Only VERIFIED; creator cannot approve (`SELF_APPROVAL_FORBIDDEN`); conflicts with verifier/finance/finalized actors (`SEPARATION_OF_DUTIES_VIOLATION`)           | `PAYROLL_RUN_APPROVED`   |
| `APPROVED`  | `APPROVED`               | `financeSignOffAction`, `hris.payroll.finance.signoff` | Not held by this role; only APPROVED (`run_not_approved`); once only (`already_signed_off`); distinct actor; sets `financeSignOffAt/By`                          | `FINANCE_SIGN_OFF`       |
| `APPROVED`  | `FINALIZED`              | `finalizeRunAction`, `hris.payroll.finalize`           | Requires `financeSignOffAt` (`FINANCE_APPROVAL_REQUIRED`); distinct actor from creator/verifier/approver/finance; items to FROZEN; payslips generated and issued | `PAYROLL_RUN_FINALIZED`  |
| `FINALIZED` | `PAID`                   | `recordPayoutAction`, `hris.payroll.paid`              | Only FINALIZED (`run_not_finalized`); paid amount equals `totalNet` (`AMOUNT_MISMATCH`); attempt SUCCEEDED marks run PAID and payslips PAID                      | `PAYROLL_RUN_PAID`       |
| `FINALIZED` | `FINALIZED`              | `recordPayoutAction` with FAILED/RETURNED attempt      | Records a failed/returned PaymentAttempt without changing run status                                                                                             | `PAYROLL_PAYMENT_FAILED` |
| `PAID`      | —                        | terminal                                               | No further run transition; later corrections are adjustments                                                                                                     | —                        |

:::

::: table {#tbl-po-payout-attempts caption="Payout attempt outcomes"}

| Attempt status | Run status after  | Payslip status             | PaymentAttempt | Audit and event                                |
| -------------- | ----------------- | -------------------------- | -------------- | ---------------------------------------------- |
| `SUCCEEDED`    | `PAID`            | `PAID` with paid timestamp | `SUCCEEDED`    | `PAYROLL_RUN_PAID`; `payroll.payment.recorded` |
| `FAILED`       | stays `FINALIZED` | unchanged                  | `FAILED`       | `PAYROLL_PAYMENT_FAILED`; no outbox event      |
| `RETURNED`     | stays `FINALIZED` | unchanged                  | `RETURNED`     | `PAYROLL_PAYMENT_FAILED`; no outbox event      |

:::

## Separation of duties {#payroll-officer-sod}

The lifecycle records `createdBy`, `verifiedBy`, `approvedBy`,
`financeSignOffBy` and `finalizedBy`. The UI resolves every step from the
role's permissions, the run status and the actor identity before rendering the
button; the server repeats the same check inside the transaction.

::: table {#tbl-po-sod caption="Separation-of-duties rules per run step"}

| Action             | Conflict check (actor equals recorded)          | Requester check                         | Error code                                                   |
| ------------------ | ----------------------------------------------- | --------------------------------------- | ------------------------------------------------------------ |
| `VERIFY`           | `approvedBy`, `financeSignOffBy`, `finalizedBy` | not checked                             | `SEPARATION_OF_DUTIES_VIOLATION`                             |
| `APPROVE`          | `verifiedBy`, `financeSignOffBy`, `finalizedBy` | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |
| `FINANCE_SIGN_OFF` | `verifiedBy`, `approvedBy`, `finalizedBy`       | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |
| `FINALIZE`         | `verifiedBy`, `approvedBy`, `financeSignOffBy`  | `createdBy` → `SELF_APPROVAL_FORBIDDEN` | `SEPARATION_OF_DUTIES_VIOLATION` / `SELF_APPROVAL_FORBIDDEN` |

:::

::: callout {type="warning" title="The seeded demo has one account per role"}
A Payroll Officer who creates and calculates a run can verify it (the requester
check applies to approve, finance sign-off and finalize only) but cannot
approve or finalize it. Use a second actor with the matching token — the
Platform Admin holds every token, the Finance Analyst holds
`hris.payroll.finance.signoff` and payroll read/period tokens — to complete the
distinct steps.

:::

## Period lifecycle and population {#payroll-officer-period-lifecycle}

::: table {#tbl-po-period-lifecycle caption="Payroll period lifecycle"}

| Step         | Rule                                                                                                                                                        | State or error                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open         | `periodMonth` `YYYY-MM` unique per company; cut-off optional and inside month; timezone optional default company timezone; status OPEN                      | Duplicate or invalid window: `CONFLICT_STATE` (`period_already_exists`) or `VALIDATION_FAILED` (`must_be_inside_period`); audits `PAYROLL_PERIOD_OPENED` |
| Close        | Rejects when any run in the period is not FINALIZED/PAID; writes immutable `PopulationSnapshot` rows with `runId = null`; sets status CLOSED and `closedAt` | Active run: `CONFLICT_STATE` (`active_run_exists`); already closed: `CONFLICT_STATE` (`already_closed`); audits `PAYROLL_PERIOD_CLOSED`                  |
| Reuse in run | A CLOSED period supplies its period snapshot to new runs; an OPEN period computes a fresh population at run creation                                        | Population snapshot written per run at creation                                                                                                          |

:::

::: table {#tbl-po-eligibility caption="Population eligibility classification"}

| Eligibility | Condition against period start, period end and cut-off date                                                         | Notes                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| excluded    | Employment status `PREBOARDING` or `ARCHIVED`, start date after cut-off date, or termination before period start    | Not written to snapshot (dropped) |
| `ELIGIBLE`  | Active inside the window and neither joiner nor resigner                                                            | Normal employee                   |
| `JOINER`    | Start date after period start and on or before period end                                                           | Current-month joiner              |
| `RESIGNER`  | Termination date (explicit `endDate`, or `statusEffectiveAt` when `TERMINATED`) between period start and period end | Current-month leaver              |

:::

## Calculation inputs and seeded configuration {#payroll-officer-calculation}

Calculation is synchronous inside one transaction for populations up to 300
employees and writes one `PayrollItem` per component per employee with a trace
JSON containing inputs, formula and result. Missing employment or effective
compensation for any snapshot employee returns `INPUT_DATA_MISSING` (422) keyed
by employee id; invalid allowance payload returns `VALIDATION_FAILED`.

::: table {#tbl-po-config caption="Seeded payroll configuration read by calculation"}

| Area and key                      | Seeded value                                                                                                                                       | Used for                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `PAYROLL.proration_method`        | `WORKING_DAYS`                                                                                                                                     | Proration method; `CALENDAR_DAYS` also supported                |
| `PAYROLL.tax_method`              | `TER_MONTHLY`                                                                                                                                      | Tax method; `ANNUALIZED` also supported                         |
| `PAYROLL.ptkp_table`              | `TK/0` 54,000,000; `TK/1` 58,500,000; `TK/2` 63,000,000; `TK/3` 67,500,000; `K/0` 58,500,000; `K/1` 63,000,000; `K/2` 67,500,000; `K/3` 72,000,000 | PPh 21 PTKP lookup by marital/dependent status                  |
| `PAYROLL.ter_table`               | Brackets: 0–5,400,000 (0%); 5,400,001–5,650,000 (0.25%); 5,650,001–15,000,000 (2%); 15,000,001–50,000,000 (5%); 50,000,001+ (7%)                   | TER monthly tax brackets                                        |
| `PAYROLL.bpjs_rates`              | Kesehatan employee 1% / employer 4% cap 12,000,000; JHT employee 2% / employer 3.7%; JP employee 1% / employer 2% cap 10,000,000                   | BPJS deductions and employer cost                               |
| `PAYROLL.payslip_password_policy` | `LAST4_NIK`                                                                                                                                        | Payslip document policy metadata                                |
| `PAYROLL.payment_enabled`         | `false`                                                                                                                                            | Payment provider flag; payout recording is manual in this build |
| `PAYROLL.variance_threshold`      | not seeded; default 10% (`0.1` ratio)                                                                                                              | Variance flag threshold shown on the run detail card            |
| `ATTENDANCE.holidays`             | `[]`                                                                                                                                               | Holiday calendar for working-day proration                      |
| `EMPLOYMENT.working_week`         | default normalized working week                                                                                                                    | Working-day proration                                           |

:::

::: table {#tbl-po-components caption="Seeded salary components"}

| Code                  | Name                      | Type            | Taxable | Default amount | BPJS category / PPh 21 |
| --------------------- | ------------------------- | --------------- | ------- | -------------- | ---------------------- |
| `BASIC`               | Basic Salary              | `EARNING`       | yes     | —              | —                      |
| `ALLOWANCE_TRANSPORT` | Transport Allowance       | `EARNING`       | yes     | `500000`       | —                      |
| `DEDUCTION_PPH21`     | PPh 21                    | `DEDUCTION`     | no      | —              | `pph21Flag: true`      |
| `DEDUCTION_BPJS_KES`  | BPJS Kesehatan (Employee) | `DEDUCTION`     | no      | —              | `KESEHATAN`            |
| `DEDUCTION_BPJS_JHT`  | BPJS JHT (Employee)       | `DEDUCTION`     | no      | —              | `JHT`                  |
| `DEDUCTION_BPJS_JP`   | BPJS JP (Employee)        | `DEDUCTION`     | no      | —              | `JP`                   |
| `EMPLOYER_BPJS_KES`   | BPJS Kesehatan (Employer) | `EMPLOYER_COST` | no      | —              | `KESEHATAN`            |
| `EMPLOYER_BPJS_JHT`   | BPJS JHT (Employer)       | `EMPLOYER_COST` | no      | —              | `JHT`                  |
| `EMPLOYER_BPJS_JP`    | BPJS JP (Employer)        | `EMPLOYER_COST` | no      | —              | `JP`                   |

:::

## Payslip generation and masking {#payroll-officer-payslip-lifecycle}

At finalize, for each snapshot employee the service sums EARNING items to gross,
builds deduction rows from DEDUCTION items, computes net, allocates the next
number from the tenant sequence and stores an HTML document of type `PAYSLIP`. A
payslip starts `GENERATED`, is immediately updated to `ISSUED` with `issuedAt`,
and becomes `PAID` with `paidAt` when a SUCCEEDED payout is recorded.

::: table {#tbl-po-payslip-rules caption="Payslip fields, masking and access"}

| Aspect             | Rule                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Number format      | `PS-{periodMonth without separators}-{sequence padded to 5}`, for example `PS-202601-00001`                                                                                          |
| Statuses           | `GENERATED`, `ISSUED`, `PAID`, `FAILED`, `REVOKED` (the last two are enum values not produced by this flow)                                                                          |
| Document           | Generated HTML stored as a `PAYSLIP` Document; download API requires `hris.document.read` (not held)                                                                                 |
| Masking            | Roles without `hris.salary.view` get `gross = null`, `deductions = null`, `net = null`, mask `••••` and notice text; Payroll Officer holds `hris.salary.view`, so values are visible |
| Company scope      | `listPayslips` filters to run company ids in scope; `getPayslip` rejects other company/tenant with `FORBIDDEN_SCOPE` / `TENANT_SCOPE_VIOLATION`                                      |
| Audit              | `getPayslip` writes `PAYSLIP_ACCESSED` with `runId`, `employeeId`, `own`, `masked`                                                                                                   |
| Own personal scope | `/me/payslips` additionally needs `hris.self.read`; a personal-scope actor sees own payslip unmasked through `hasPersonalPayslipScope`                                               |

:::

## Post-final adjustments {#payroll-officer-adjustment-lifecycle}

::: table {#tbl-po-adjustment-lifecycle caption="Post-final adjustment lifecycle"}

| Stage            | Rule and effect                                                                                                                                                                                                                                                                                    | Status                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Create           | `hris.payroll.adjust`; run must be FINALIZED or PAID (`run_not_finalized`); employee must be in run snapshot (`not_in_run`); positive amount; reason required max 500; one open adjustment per run+employee (`ADJUSTMENT_ALREADY_EXISTS`); bumps run version; starts `PAYROLL_ADJUSTMENT` workflow | `PENDING_APPROVAL`         |
| Approve workflow | Seeded steps: `payroll_owner` (`HRIS-ROLE-004`, 48h SLA) then `finance` (`HRIS-ROLE-009`, 48h SLA); `allowSelfApproval: false`; UI decision for this role is limited by the Approvals boundary                                                                                                     | `APPROVED` behind workflow |
| Apply            | Completion handler bumps the run version, writes a delta payslip HTML document (`{payslipNumber}-ADJ`), adds a frozen `ADJUSTMENT_EARNING` or `ADJUSTMENT_DEDUCTION` item, leaves the original payslip unchanged, sets `appliedAt` and emits `payroll.adjustment.applied`                          | `APPLIED`                  |
| Reject / cancel  | Terminal workflow outcome sets status REJECTED and audits `ADJUSTMENT_REJECTED`, freeing the open slot                                                                                                                                                                                             | `REJECTED`                 |

:::

## Notifications and outbox events {#payroll-officer-notifications-audit}

::: table {#tbl-po-events caption="Events written by payroll workflows"}

| Event                        | Kind                | When                                                                                 | Payload or template                                                                                                                                          |
| ---------------------------- | ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `payroll.payslip_available`  | in-app notification | Finalize; sent to ACTIVE users whose email matches snapshot employee `personalEmail` | Subject **Payslip available** / **Slip gaji tersedia**; body **Your payslip for {period} is available.** / **Slip gaji Anda untuk {period} sudah tersedia.** |
| `payroll.finalized`          | outbox event        | Finalize                                                                             | `runId`, `periodId`, `periodMonth`, `companyId`, `employeeCount`, `payslipCount`                                                                             |
| `payroll.payment.recorded`   | outbox event        | SUCCEEDED payout                                                                     | `runId`, `companyId`, `paymentAttemptId`, `amount`, `paidAt`                                                                                                 |
| `payroll.adjustment.applied` | outbox event        | Adjustment workflow completion                                                       | `adjustmentId`, `runId`, `companyId`, `employeeId`, `adjustmentType`, `amount`, `status`                                                                     |

:::

::: table {#tbl-po-audit caption="Payroll and reporting audit events"}

| Audit action                           | Entity            | Trigger                                                         | Sensitive |
| -------------------------------------- | ----------------- | --------------------------------------------------------------- | --------- |
| `PAYROLL_PERIOD_OPENED`                | PayrollPeriod     | Open period                                                     | no        |
| `PAYROLL_PERIOD_CLOSED`                | PayrollPeriod     | Close period (includes population count)                        | no        |
| `PAYROLL_RUN_CREATED`                  | PayrollRun        | Create run (includes run type, reason, employee count)          | yes       |
| `PAYROLL_RUN_CALCULATED`               | PayrollRun        | Calculate run (includes employee count, item count)             | yes       |
| `PAYROLL_RUN_VERIFIED`                 | PayrollRun        | Verify run (includes notes as reason)                           | yes       |
| `PAYROLL_RUN_APPROVED`                 | PayrollRun        | Approve run                                                     | yes       |
| `FINANCE_SIGN_OFF`                     | PayrollRun        | Finance sign-off by a finance actor                             | yes       |
| `PAYROLL_RUN_FINALIZED`                | PayrollRun        | Finalize (includes payslip count and totals)                    | yes       |
| `PAYROLL_RUN_PAID`                     | PayrollRun        | SUCCEEDED payout (includes reference, amount, payslips updated) | yes       |
| `PAYROLL_PAYMENT_FAILED`               | PayrollRun        | FAILED/RETURNED payout attempt                                  | yes       |
| `PAYSLIP_ACCESSED`                     | Payslip           | Opening a payslip detail (own/masked flags)                     | yes       |
| `ADJUSTMENT_CREATED`                   | PayrollAdjustment | Create adjustment (includes workflow instance id)               | yes       |
| `ADJUSTMENT_APPLIED`                   | PayrollAdjustment | Adjustment workflow completion (includes delta document id)     | yes       |
| `ADJUSTMENT_REJECTED`                  | PayrollAdjustment | Adjustment workflow rejected/cancelled                          | yes       |
| `EXPORT_REQUESTED`                     | ReportExportJob   | Request export (redacted filter summary)                        | depends   |
| `EXPORT_COMPLETED` / `EXPORT_FAILED`   | ReportExportJob   | Worker result                                                   | depends   |
| `EXPORT_DOWNLOADED` / `EXPORT_EXPIRED` | ReportExportJob   | Download or expiry cleanup                                      | depends   |

:::

The Payroll Officer cannot open `/admin/audit` (no `hris.audit.read`), but
every event above is still recorded and readable by an Auditor or Platform
Admin.

## Export job lifecycle and download behaviour {#payroll-officer-export-lifecycle}

::: table {#tbl-po-export-lifecycle caption="Export job statuses and download rules"}

| Status shown | Stored status                         | Meaning                                   | Download behaviour                                         |
| ------------ | ------------------------------------- | ----------------------------------------- | ---------------------------------------------------------- |
| Queued       | `QUEUED`                              | Job accepted; worker has not claimed it   | **Download** disabled (`notReadyTitle`); token API refuses |
| Running      | `RUNNING`                             | Worker claimed the job                    | **Download** disabled                                      |
| Ready        | `DONE`                                | Artifact stored and retention window open | **Download** enabled; token URL valid 300 seconds          |
| Failed       | `FAILED`                              | Worker failed after its automatic retry   | Error text shown; **Download** disabled                    |
| Expired      | `EXPIRED` or past `artifactExpiresAt` | Artifact cleared or retention elapsed     | **Download** disabled; token API returns `EXPORT_EXPIRED`  |

:::

::: table {#tbl-po-export-rules caption="Export permissions and artefact rules"}

| Rule                  | Behaviour                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Request permission    | `hris.report.export` plus report view permission; sensitive report definitions also require `hris.export`                          |
| Payroll Officer scope | Export selector lists only **Employee headcount**; three other visible reports are sensitive and disabled                          |
| Formats               | `CSV` and `HTML` only (`EXPORT_FORMAT_UNSUPPORTED` otherwise)                                                                      |
| Filters               | Normalized against the report definition; unknown filters `FILTER_NOT_ALLOWED`; date range over 366 days `RANGE_TOO_LARGE`         |
| Idempotency           | Required `Idempotency-Key` or `client_request_id`; same key with different payload returns `IDEMPOTENCY_CONFLICT`                  |
| Retention             | Default 24 hours from `DOCUMENTS.export_retention_hours` config; expiry cleanup sets artifact key null and audits `EXPORT_EXPIRED` |
| Token TTL             | `EXPORT_DOWNLOAD_TOKEN_TTL_SECONDS = 300`; expired token returns `URL_EXPIRED`                                                     |
| Ownership             | Requester sees own jobs; audit readers see scoped users' jobs; requester permissions are re-checked at token and download time     |
| Audit                 | `EXPORT_REQUESTED`, `EXPORT_COMPLETED`/`EXPORT_FAILED`, `EXPORT_DOWNLOADED`, `EXPORT_EXPIRED`                                      |

:::

## Versioning, idempotency and error envelope {#payroll-officer-versioning}

::: table {#tbl-po-versioning caption="Optimistic versioning and idempotency rules"}

| Mechanism           | Behaviour                                                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run version         | Starts `0`; increments on calculate, verify, approve, finance sign-off, finalize, payout success, adjustment creation/apply; stale `expectedVersion` returns `CONFLICT_STATE` (`stale_version`)                      |
| Idempotency key     | UI generates `clientRequestId` per dialog action and sends it with the action; API requires `Idempotency-Key` header or `client_request_id` body; reused key with a different payload returns `IDEMPOTENCY_CONFLICT` |
| Concurrency locks   | Run creation takes a PostgreSQL advisory transaction lock per tenant+period; run mutations serialize in one transaction and update `where version = expectedVersion`                                                 |
| API response        | `{ data, requestId }` on success; `{ error: { code, message, requestId, fields? } }` on failure; `X-Request-Id` header on every response                                                                             |
| Validation failures | `VALIDATION_FAILED` with field-level keys (for example `periodMonth`, `cutOffDate`, `reason`, `expectedVersion`)                                                                                                     |

:::
