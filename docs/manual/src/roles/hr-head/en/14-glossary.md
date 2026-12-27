# HR Head role glossary {#hr-head-glossary}

Terms specific to the HR Head role and the screens it uses. Shared vocabulary lives in the [shared glossary](#glossary).

::: glossary
COMPANY scope :: The access boundary that restricts records to the signed-in user's company; records from another company or tenant return `/403` or not found.
Employee profile :: The person + employment record viewed at `/people/[id]` across Profile, Timeline, Documents and Onboarding tabs; employment-controlled fields change through effective-dated events.
Employment event :: An effective-dated change (promotion, transfer, manager change, contract change, status change, resignation and similar) recorded on the timeline and applied now, scheduled or through approval.
Onboarding activation gate :: The rule that blocks preboarding activation while required onboarding tasks are not completed or waived.
Employee document :: A versioned file (contract, decree, certificate) attached to an employee; sensitive documents carry a Sensitive badge and downloads use signed tokens.
Work site :: A company location with timezone, optional geofence (latitude, longitude, radius) used to validate attendance punches.
Shift :: A named working-time window (`HH:MM` start/end, optional midnight crossing, break and late tolerance) referenced by schedules.
Work schedule :: An employee's effective-dated assignment to a shift and working days.
Attendance day :: A computed daily attendance record with clock-in/out, worked minutes, late minutes and day status (Present, Late, Absent, Leave, Holiday, Exception, Pending).
Attendance exception :: A detected missing check-in or missing check-out that needs review.
Attendance correction :: A request to fix a missing or wrong punch; it moves through Pending, Approved/Rejected/Returned/Cancelled and may be created in bulk with `hris.attendance.correction.admin`.
Leave balance :: The per-employee, per-leave-type, per-year entitlement/used/pending/available totals shown in `/me/leave`, reports and the leave APIs.
Leave override :: The permission (`hris.leave.override`) that lets an approver cancel or override a leave request with a reason, bypassing normal requester limits.
Leave type :: A configured leave category (Annual, Sick, Unpaid in the seed) with unit, paid flag, accrual, quota, carry-forward, attachment and payroll-impact settings; managed through `/api/v1/leave/types`.
Leave balance adjustment :: A manual balance correction (`hris.leave.balance.adjust`) exposed through `/api/v1/leave/adjustments`; no UI screen in this build.
Approvals centre :: The `/approvals` work queue showing leave and attendance-correction workflow tasks assigned to the actor, with pending/completed filters and a detail/decision page.
Workflow instance :: A durable approval process with tasks, actions and status (`IN_REVIEW`, `APPROVED`, `REJECTED`, `RETURNED`, `COMPLETED`, `CANCELLED`) shown on `/approvals/[id]`.
Performance cycle :: A configured review period with company, dates, frequency, rating scale, KPI/competency weights and 360/calibration switches; moves Draft → Published → In progress → Calibration → Finalized → Closed.
Goal :: An employee objective with weight, target value, unit, measurement method and behavioural definitions, versioned on target changes.
Assessment :: A self, manager or peer review scoring goals; raw scores lock after submission.
Calibration :: The adjustment of a review's calibrated rating and notes while preserving raw scores (`hris.performance.calibrate`).
Competency framework :: A named collection of competencies with optional levels; may be cloned from the SHINE template.
Competency mapping :: The expected level and required flag linking a competency to a position; required to compute gaps.
Competency gap :: The difference between expected and current competency levels; incomplete data is flagged instead of inventing a gap.
Development plan :: An employee growth plan made of action items with target dates, success measures and optional competencies; Draft → Submitted (workflow) → Active → Completed/Closed.
Career path :: A configured set of next roles and readiness criteria from a position or job family; descriptive only.
Promotion readiness :: A descriptive (never automatic) view of an employee's performance rating, tenure, open development plans and competency gaps against a career path.
Payslip :: A generated pay statement with gross, deductions, net, status and optional document; read-only for HR Head.
Saved view :: A named, private or shared combination of report filters stored per user and report.
Export job :: An asynchronous CSV or HTML extract requested from a report or `/exports`; queued, running, ready, failed or expired; downloads use expiring signed URLs.
Masked field :: A field hidden for the actor's role/scope and rendered as `••••` with a masked-fields notice.
Audit event :: An append-only immutable record of sensitive activity viewed in `/admin/audit` or the `audit.events` report.
API-only capability :: A permission-backed operation with no screen in this build (leave types, balance adjustments, workflow definitions, reporting assignments, hiring conversion), reachable through `/api/v1`.
HR Head (HRD) :: The company-scoped people-operations account documented here; it combines the `HRIS-ROLE-003` HR Admin system role with the tenant role `LEAVE_HR_HEAD` (55 unique permission tokens) and uses seeded demo account `hr.head@example.com`.
LEAVE_HR_HEAD :: Tenant-scoped custom role (`Leave HR Head`) containing only `hris.leave.approve`; held by `hr.head@example.com` alongside `HRIS-ROLE-003` and resolved as the `HR_HEAD` leave approval tier.
HR_HEAD tier :: Optional third leave approval step built from `LEAVE.approval_tiers = [..., "HR_HEAD"]`; its role lookup resolves active holders of `LEAVE_HR_HEAD`. Default seeded tiers are `MANAGER` and `HRD`.
Approve-only LEAVE_HR_HEAD actor :: A hypothetical user assigned only `LEAVE_HR_HEAD` (1 permission token, `hris.leave.approve`); unlike the seeded HR Head it cannot read leave/attendance, decide attendance corrections or use HR Admin screens.
Approval delegation :: A time-windowed assignment of an approver's tasks to another active tenant user (`workflow_delegations`); the delegate sees the delegator's pending tasks and decisions record `delegatedFromUserId`. HR Head can receive delegations but cannot create or end them (`hris.workflow.delegate` absent).
Attendance correction decision :: Approve/reject/return of a pending attendance correction via `/corrections/[correctionId]/decision` (`hris.attendance.correction.approve`); the seeded HR Head holds this token and `.admin`.
