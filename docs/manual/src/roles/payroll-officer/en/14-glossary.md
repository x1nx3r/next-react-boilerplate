# Payroll Officer glossary {#payroll-officer-glossary}

Terms specific to the Payroll Officer role. Shared terms live in the shared
[Glossary](#glossary).

::: glossary
Payroll period :: A monthly payroll window for one company (`periodMonth` `YYYY-MM`) with a cut-off date, timezone and status `OPEN` or `CLOSED`. Closing takes the population snapshot and locks the period.
Population snapshot :: The immutable list of employees classified for a period or run with eligibility `ELIGIBLE`, `EXCLUDED`, `JOINER` or `RESIGNER`, written when a period is closed or a run is created.
Eligibility :: Classification of one employment against the period window: `ELIGIBLE`, `JOINER` (started inside the period), `RESIGNER` (terminated inside the period) or `EXCLUDED` (preboarding/archived, started after cut-off, or terminated before period start).
Payroll run :: A draft-to-paid calculation unit for one period and company, carrying a run type (`REGULAR` or `SPECIAL`), status, version, employee count and totals.
Run status :: One of `DRAFT`, `CALCULATING`, `REVIEW`, `VERIFIED`, `APPROVED`, `FINALIZED`, `PAID`; transitions follow the fixed lifecycle chain.
Regular run :: A run that requires a CLOSED period and uses the whole period population snapshot; the default run type in the Create run dialog.
Special run :: A run that requires a reason, may be created outside a closed period, and may target an employee subset through the API (`employeeIds`).
Payroll item :: One calculated component row per employee (for example `BASIC`, `ALLOWANCE_TRANSPORT`, `DEDUCTION_PPH21`, `EMPLOYER_BPJS_KES`) with amount, type, proration flag, trace JSON and status (`CALCULATED` or `FROZEN`).
Variance :: Comparison of the current run items with the previous FINALIZED run for the same company; rows carry current, previous, delta, delta percent and flagged state against the threshold (default 10%).
Monthly value :: Monthlyized compensation value per employee for the run period, with effective date, monthlyization method (`MONTHLY`, `ANNUAL_DIV_12`, `ANNUAL`), component breakdown and total.
Finance sign-off :: The separate APPROVED-state approval recorded with `hris.payroll.finance.signoff` by an actor other than the verifier, approver and finalizer; required before finalize.
Separation of duties :: The rule that verify, approve, finance sign-off and finalize on one run must be performed by distinct actors and that the run requester cannot approve or finalize (`SELF_APPROVAL_FORBIDDEN`).
Payslip :: The employee result generated at finalize with a number `PS-YYYYMM-NNNNN`, gross, deduction rows, net, status `GENERATED` then `ISSUED` (and `PAID` after payout), and a generated HTML document.
Payslip number :: Sequence allocated per tenant and period, formatted `PS-YYYYMM-00001`, `PS-YYYYMM-00002`, and so on.
Post-final adjustment :: An `EARNING` or `DEDUCTION` correction created after a run is FINALIZED or PAID; stored as `PENDING_APPROVAL`, approved through the `PAYROLL_ADJUSTMENT` workflow, then `APPLIED` or `REJECTED`.
PAYROLL_ADJUSTMENT workflow :: The seeded approval workflow for adjustments with sequential steps `payroll_owner` (`HRIS-ROLE-004`) then `finance` (`HRIS-ROLE-009`) and `allowSelfApproval: false`.
Saved view :: A named filter combination stored per report and actor; this role can create, update and delete its own private views.
Sensitive export :: A report export that requires `hris.export` in addition to `hris.report.export`; Payroll summary, Payroll variance and Performance rating distribution are sensitive.
Export job :: A queued `ReportExportJob` in status `QUEUED`, `RUNNING`, `DONE` (shown as Ready), `FAILED` or `EXPIRED` producing a CSV or HTML artifact downloadable through a 300-second signed link.
Printable payslip :: The print-friendly page `/payslips/[id]` showing company, employee, period, gross, deduction lines and net with a browser Print action.

:::
