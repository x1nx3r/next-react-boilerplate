# 12 — MOD-002 Payroll

Source requirements: FR-031..055 (pack). Module directory: `src/lib/payroll/`.
Payroll is a local calculation engine behind a provider interface
(`PayrollProvider`) so an external service can replace it later.

## 1. State machine

`PayrollPeriod`: `OPEN -> CLOSED` (close requires no active run).

`PayrollRun`: `DRAFT -> CALCULATING -> REVIEW -> VERIFIED -> APPROVED ->
FINALIZED -> PAID`. Any other transition is `CONFLICT_STATE`.

| Transition                                   | Actor / token                                            | Requirement                                                                                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| create run                                   | `hris.payroll.run.execute` (Payroll Admin)               | period CLOSED for REGULAR; `reason` required for SPECIAL; population snapshot taken                                                                                                                               |
| `DRAFT -> CALCULATING -> REVIEW` (calculate) | `hris.payroll.run.execute`                               | snapshot + compensation + attendance/leave inputs consumed; items written with trace; audit                                                                                                                       |
| `REVIEW -> VERIFIED` (verify)                | `hris.payroll.run.verify`                                | actor != approver and != finalizer                                                                                                                                                                                |
| `VERIFIED -> APPROVED` (approve)             | `hris.payroll.run.approve` (Payroll Owner)               | actor != verifier; sets `approvedAt/approvedBy`                                                                                                                                                                   |
| APPROVED + finance sign-off                  | `hris.payroll.finance.signoff` (Finance, distinct actor) | sets `financeSignOffAt/financeSignOffBy`; sign-off cannot be given by the verifier, approver, or finalizer; without it finalize is refused                                                                        |
| `APPROVED -> FINALIZED` (finalize)           | `hris.payroll.finalize` (Payroll Owner)                  | `financeSignOffAt != null` else `FINANCE_APPROVAL_REQUIRED`; run becomes immutable, payslips generated (`GENERATED`), `payroll.finalized` enqueued                                                                |
| `FINALIZED -> PAID` (record payout)          | `hris.payroll.paid` (Payroll Owner or Finance)           | `paidAmount == totalNet` (`AMOUNT_MISMATCH`), `paymentRef` required; writes `PaymentAttempt(SUCCEEDED)`; payslips -> `PAID`; `payroll.payment.recorded`; a `FAILED`/`RETURNED` attempt leaves the run `FINALIZED` |

Separation-of-duties rules (BR-038/046): verifier, approver, finance sign-off
and finalizer are distinct actors where the tokens allow overlap; a violation
returns `SEPARATION_OF_DUTIES_VIOLATION` (422) or `SELF_APPROVAL_FORBIDDEN`
(403) when the actor is also the requester.

## 2. Commands

| Command                                                                         | Permission                            | Notes                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `openPeriod` / `closePeriod` (`POST /api/v1/payroll/periods`, `.../{id}/close`) | `hris.payroll.period.manage`          | `periodMonth` `YYYY-MM` unique per company; close snapshots population (`PopulationSnapshot`) and locks inputs; closing with an active run -> `CONFLICT_STATE`.                                                                                                                                                                                              |
| `upsertSalaryComponent` (`POST /api/v1/payroll/salary-components`)              | `hris.payroll.component.manage`       | Unique `code` per tenant; archive only; audit.                                                                                                                                                                                                                                                                                                               |
| `upsertCompensation` (`POST /api/v1/payroll/compensations`)                     | `hris.payroll.compensation.manage`    | Unique `(employeeId, effectiveDate)` -> `COMPENSATION_EFFECTIVE_DATE_CONFLICT`; `baseSalary > 0`; history never overwritten; sync to next run.                                                                                                                                                                                                               |
| `createRun` (`POST /api/v1/payroll/runs`)                                       | `hris.payroll.run.execute`            | REGULAR needs CLOSED period; SPECIAL needs `reason` and optional `employeeIds` subset of population; one open run per period -> `CONFLICT_STATE`.                                                                                                                                                                                                            |
| `calculateRun` (`POST /api/v1/payroll/runs/{id}/calculate`)                     | `hris.payroll.run.execute`            | Runs the calculation synchronously in the command (population <= 300; document the async seam). Sets `CALCULATING` then `REVIEW`, writes `PayrollItem` rows with `trace` JSON (inputs/formula/result). Missing inputs -> 422 `INPUT_DATA_MISSING`.                                                                                                           |
| `verifyRun` (`POST .../{id}/verify`)                                            | `hris.payroll.run.verify`             | REVIEW -> VERIFIED; notes optional; audit `PAYROLL_RUN_VERIFIED`.                                                                                                                                                                                                                                                                                            |
| `approveRun` (`POST .../{id}/approve`)                                          | `hris.payroll.run.approve`            | VERIFIED -> APPROVED; audit `PAYROLL_RUN_APPROVED`.                                                                                                                                                                                                                                                                                                          |
| `financeSignOff` (`POST .../{id}/finance-sign-off`)                             | `hris.payroll.finance.signoff`        | Only in APPROVED; distinct actor; audit `FINANCE_SIGN_OFF`.                                                                                                                                                                                                                                                                                                  |
| `finalizeRun` (`POST .../{id}/finalize`)                                        | `hris.payroll.finalize`               | Requires APPROVED + `financeSignOffAt`; optimistic `expectedVersion`; items -> FROZEN; payslips generated (`GENERATED` -> `ISSUED`), `payroll.finalized`; audit `PAYROLL_RUN_FINALIZED`.                                                                                                                                                                     |
| `recordPayout` (`POST .../{id}/paid`)                                           | `hris.payroll.paid`                   | FINALIZED only; `paidAmount == totalNet`; `PaymentAttempt`; payslips -> PAID; audit `PAYROLL_RUN_PAID`.                                                                                                                                                                                                                                                      |
| `createAdjustment` (`POST .../{id}/adjustments`)                                | `hris.payroll.adjust` (Owner tier)    | Run must be FINALIZED or PAID; `amount != 0`, `reason` required; one open adjustment per run+employee (`ADJUSTMENT_ALREADY_EXISTS`); starts `PAYROLL_ADJUSTMENT` workflow (steps: `FINANCE`); optimistic `expectedVersion`; audit `ADJUSTMENT_CREATED`.                                                                                                      |
| `applyAdjustment` (workflow completion handler)                                 | system                                | On workflow approval: creates a delta adjustment payslip (`Payslip` revision or a `PayrollItem` adjustment record + delta payslip document), sets `APPLIED`, enqueues `payroll.adjustment.applied`; original final result untouched. Concurrency: run `version` bumped; a concurrent finalize/payout/adjustment loser gets `CONFLICT_STATE` (`HRIS-AC-919`). |
| `generatePayslipDocument` (on finalize)                                         | system                                | Renders an HTML payslip (company, employee, period, earnings/deductions/net) and stores it as a `Document` type `PAYSLIP`; `Payslip.documentId` set. PDF binary export is deferred (see 90-pack-deviations).                                                                                                                                                 |
| `getRunVariance` (`GET .../{id}/variance`)                                      | `hris.payroll.run.read`               | Compares current run items against the previous FINALIZED run for the same company; returns `{ employeeId, componentCode, current, previous, delta, deltaPct, flagged }`; threshold config; no previous run -> empty.                                                                                                                                        |
| `getMonthlyValue` (`GET /api/v1/payroll/monthly-value`)                         | `hris.payroll.monthlyvalue.read`      | Sum of eligible components with effective dates and monthlyization method (config), per employee/period; not hard-coded.                                                                                                                                                                                                                                     |
| `setPayrollConfig` / policy metadata                                            | `hris.config.manage` (config entries) | No separate `/api/v1/payroll/data-policy` or `/financial-controls` endpoint is delivered in v1; policy metadata is represented by seeded `PAYROLL.*` config entries and the action tokens (see `docs/hris/90-pack-deviations.md` R-20).                                                                                                                      |

## 3. Calculation engine (pure functions in `src/lib/payroll/calc/`)

All functions are pure, take plain inputs and return `{ amount, trace }`.
Money is `Decimal`.

1. **Population**: employees with an active `Employment` in the company where
   `startDate <= cutOffDate` and status not `TERMINATED` before period start.
   `eligibility` labels `JOINER` (started inside the period), `RESIGNER`
   (terminated inside the period), else `ELIGIBLE`.
2. **Compensation**: latest `Compensation` with `effectiveDate <= cutOffDate`
   (or the one effective within the period for a prorated change).
3. **Proration** (`br101`): `prorated = base * workedDays / periodWorkingDays`
   where `workedDays` = working days from max(startDate, periodStart) to
   min(endDate, periodEnd) using config working week minus holidays, minus
   unpaid leave days; method config `WORKING_DAYS` (default), `CALENDAR_DAYS`.
   Paid leave counts as worked.
4. **Gross** = sum of EARNING items: base + allowances + prorated amounts +
   bonus (from performance feed when configured).
5. **BPJS** (`br110`): `share = min(base, ceiling) * rate` for Kesehatan and
   TK (JHT, JP); employee shares are deductions, employer shares are
   `EMPLOYER_COST` items (not in net). Defaults from config
   `PAYROLL.bpjs_rates`.
6. **PPh 21** (`br109`): method from `PAYROLL.tax_method`:
   - `TER_MONTHLY` (default): `monthlyTax = gross * rate` where `rate` comes
     from the configured `ter_table` bracket for the employee's PTKP category
     (seed placeholder brackets; editable).
   - `ANNUALIZED`: `annualTaxable = gross * 12 - ptkp(status)`;
     progressive brackets 5%/15%/25%/30%/35%; `monthlyTax = annualTax / 12`.
     Round half-up to 2 decimals.
7. **Net** (`br108`) = gross - sum(DEDUCTION items: PPh 21, BPJS employee,
   other deductions, unpaid leave deduction).
8. **Variance**: per employee+component delta vs previous FINALIZED run.
9. **Adjustments**: delta = adjustment amount applied to next payslip
   revision; totals on the run are not rewritten (the run stays immutable).
10. **Rounding/money**: `Decimal` only; helper `money.divideHalfUp`.

## 4. Data boundary and masking

| Data              | Employee               | Manager  | HRD                                                    | Payroll | Finance                 | Auditor                                  |
| ----------------- | ---------------------- | -------- | ------------------------------------------------------ | ------- | ----------------------- | ---------------------------------------- |
| Own payslip       | yes                    | own only | configurable (`PAYROLL.payslip_password_policy`/scope) | all     | configurable            | no                                       |
| Individual salary | own only (own payslip) | no       | with `hris.salary.view`                                | yes     | with `hris.salary.view` | no                                       |
| Team salary       | no                     | no       | with `hris.salary.view`                                | yes     | yes                     | no (`payslip.read` read-only if granted) |
| Payroll summary   | no                     | no       | yes                                                    | yes     | yes                     | read-only                                |
| Employer cost     | no                     | no       | yes                                                    | yes     | yes                     | read-only                                |

An "own payslip" read by a manager is allowed (managers are employees too);
manager access to another employee's payslip or salary returns
`FORBIDDEN_SCOPE`.

## 5. Screens

- `/payroll`: periods and runs list; open/close period dialog; create run.
- `/payroll/runs/[id]`: review table per employee, variance flags, verify,
  approve, finance sign-off, finalize, payout controls (visible per token).
- `/payroll/components`: salary component configuration list, status filter,
  create/edit dialog, archive and restore actions (`hris.payroll.component.read`
  / `.manage`).
- `/payroll/settings`: typed PAYROLL configuration for calculation methods,
  BPJS rates, PTKP table, TER brackets, variance threshold, monthlyization,
  payslip password policy and payment flag; tenant default and company override
  with effective date and reason (`hris.config.manage`).
- `/payroll/compensations`: effective-dated base salary and allowance history
  with append-only creation and salary masking (`hris.payroll.compensation.read`
  / `.manage`).
- `/payroll/adjustments`: list + create (post-final).
- `/payroll/payslips` and `/payslips/[id]`: own payslips (employee), scope
  list (HR/Payroll), printable HTML view, download via signed token.

## 6. Acceptance checks

1. Full happy path: close period -> create run -> calculate -> verify ->
   approve -> finance sign-off -> finalize -> payslips ISSUED -> paid.
   `payroll.finalized` is in the outbox after finalize; payslips exist for
   every employee in the snapshot.
2. Finalize without finance sign-off -> `FINANCE_APPROVAL_REQUIRED`; the same
   actor attempting verify and approve -> `SEPARATION_OF_DUTIES_VIOLATION`;
   finance sign-off by the approver -> `SEPARATION_OF_DUTIES_VIOLATION`.
3. `calculate` on a DRAFT run produces REVIEW status and items whose trace
   explains amounts; re-calculating a non-DRAFT run -> `CONFLICT_STATE`.
4. Unit tests cover proration (joiner/resigner mid-period), PPh 21 TER and
   annualized methods, BPJS caps, net pay, half-up rounding.
5. Payment amount mismatch -> `AMOUNT_MISMATCH`; a failed `PaymentAttempt`
   leaves the run FINALIZED.
6. Adjustment after FINALIZED: workflow approval creates a delta payslip and
   keeps the original; concurrent adjustment/finalize attempts yield one
   winner and `CONFLICT_STATE` for the loser (`AC-919`).
7. Masking: employee A cannot read employee B's payslip (403); manager reads
   own payslip but not a team member's salary; finance/payroll see all in
   scope; cross-tenant -> `TENANT_SCOPE_VIOLATION`.
8. History: run items are FROZEN after finalize and cannot be edited; all
   financial actions produce append-only audit events.

## Payroll integration status & retry

- `GET /api/v1/payroll/integration` (permission `hris.payroll.integration.manage`)
  reports the active provider (`LOCAL`), `PAYROLL.payment_enabled`, payment-attempt
  counts and recent failures inside the caller's company-wide scope.
- `POST /api/v1/payroll/integration/retry` (same permission, `Idempotency-Key`)
  requeues a `FAILED`/`RETURNED` `PaymentAttempt` to `PENDING` with a sensitive
  `PAYROLL_INTEGRATION_RETRY` audit row; recording payout remains
  `POST /api/v1/payroll/runs/{runId}/paid`.
