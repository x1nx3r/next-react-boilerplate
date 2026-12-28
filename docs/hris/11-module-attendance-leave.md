# 11 — MOD-005 Attendance & leave

Source requirements: FR-101..125 (pack). Module directory:
`src/lib/attendance/`. Endpoints live under `/api/v1/attendance/*`,
`/api/v1/leave/*`, `/api/v1/leaves*` and `/api/v1/leave-balances`.

## 1. Time and day model

- Day boundary and shift times use the **site timezone** (site of the
  employee's schedule/site assignment), falling back to the company timezone.
  Payroll and reporting cutoffs use the company/legal-entity timezone.
- A shift may cross midnight (`crossesMidnight`, e.g. 20:00–05:00). All punch
  events are stored UTC; the day they belong to is the shift's start calendar
  date in the site timezone.
- `AttendanceDay(employeeId, workDate)` is derived and recomputed on every
  relevant change (punch, correction approval, leave approval/cancel, holiday
  config change). Recompute priority: `LEAVE > HOLIDAY > EXCEPTION > LATE >
ABSENT > PRESENT` (see section 4).

## 2. Commands

### Attendance

| Command                                                                                                                         | Permission                                                                             | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkIn` / `checkOut` (`POST /api/v1/attendance/check-in`, `/check-out`)                                                       | authenticated employee, own record (`hris.attendance.read` not required for own punch) | Requires active employment and a schedule covering today (else `EXCEPTION` day). `Idempotency-Key` required. `workMode` WFO/WFH. WFO: site geofence must exist (`GEOFENCE_NOT_CONFIGURED`) and punch must be within `radiusM + accuracyM` (`OUTSIDE_GEOFENCE` 422 with distance); saves lat/lng/accuracy. WFH: requires `ATTENDANCE.wfh_enabled`, eligibility and remaining monthly quota (`WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`); no geofence check; decrements quota once per day. `photo_required` config -> multipart photo required (`CAMERA_PERMISSION_REQUIRED` if missing) stored as a Document (`ATTENDANCE_PHOTO`). Creates `AttendanceEvent` (source MOBILE, normalized VALID), audits `ATTENDANCE_CHECKED_IN/OUTED`, recomputes the day. Check-out without an open check-in and when the shift requires one -> `NO_OPEN_CHECK_IN` (409). |
| `ingestEvents` (`POST /api/v1/attendance/events`)                                                                               | `hris.attendance.event.ingest` (service account)                                       | Batch of device/import events; per-item `event_id` idempotency; unknown device -> `DEVICE_NOT_REGISTERED` (403) at item level (`quarantined`); invalid rows quarantined, valid rows processed; response `{ accepted, rejected, quarantined[] }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `recomputeAttendanceDay`                                                                                                        | system (service helper)                                                                | Recomputes from events + schedule + shift + approved leave + holidays + corrections.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `createCorrection` (`POST /api/v1/attendance/corrections`)                                                                      | authenticated employee (own)                                                           | Within `correction_window_days` (`CORRECTION_WINDOW_EXPIRED`); one `PENDING` correction per `(employeeId, workDate, correctionType)` (`CORRECTION_ALREADY_EXISTS`); creates `AttendanceCorrection(PENDING)` and starts a `ATTENDANCE_CORRECTION` workflow; audit `ATTENDANCE_CORRECTION_REQUESTED`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `decideCorrection` (`POST /api/v1/attendance/corrections/{id}/decision`)                                                        | `hris.attendance.correction.approve` (workflow task assignee)                          | `APPROVE`/`REJECT`/`RETURN`; reject/return need a comment (`COMMENT_REQUIRED`); self-approval -> `SELF_APPROVAL_FORBIDDEN`. On `APPROVE`, completion handler creates a **new** `AttendanceEvent` (`sourceType ADMIN`, `correctsEventId` = original event or null, `occurredAt = proposedTime`), marks correction `APPROVED`, recomputes the day, emits `attendance.exception.approved`. Original events never change.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `adminCorrection` (`POST /api/v1/attendance/corrections/bulk`)                                                                  | `hris.attendance.correction.admin`                                                     | Batch rows with `reason` required; `dryRun` returns validation only; per-row result `{ employeeId, workDate, status, errorCode? }`; one row failing does not roll back others; `batchId` groups rows; batch size <= 200 (`BATCH_LIMIT_EXCEEDED`); audit per row + batch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `manualEvent`                                                                                                                   | `hris.attendance.correction.admin`                                                     | Admin manual punch for a date (creates ADMIN event; same path as correction approval).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `createShift` / `updateShift` / `createSchedule` / `updateSchedule` (`POST /api/v1/attendance/shifts`, `/attendance/schedules`) | `hris.attendance.schedule.manage`                                                      | Shift: `SHIFT_IN_USE` when deactivating a shift used by an active schedule; schedule: overlapping effective period for the employee -> `SCHEDULE_OVERLAP`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `createSite` / `updateSite` (`POST /api/v1/attendance/geofences`)                                                               | `hris.attendance.site.manage`                                                          | Valid coordinates, radius > 0; used site delete -> `SITE_IN_USE` (soft-archive only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `acknowledgeContractAlert`                                                                                                      | `hris.employee.update`                                                                 | stops contract alert notifications for the employment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### Leave

| Command                                              | Permission                                                          | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `upsertLeaveType` (`POST /api/v1/leave/types`)       | `hris.leave.policy.manage`                                          | Unique code per tenant (`DUPLICATE_LEAVE_TYPE`); new version rows via `ConfigEntry(LEAVE, ...)` if changing existing policy retroactively; audit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `adjustLeaveBalance`                                 | `hris.leave.balance.adjust`                                         | Manual delta with reason (required, `REASON_REQUIRED`); writes ledger row `ADJUST`; audit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `submitLeave` (`POST /api/v1/leaves`)                | `hris.leave.request` (own) or `hris.leave.override` (HRD on behalf) | Validations: leave type active and eligible for employment type; `daysRequested` computed from working days (Mon–Fri from config working week minus company holidays; half-day = 0.5, optional per type unit DAY/HOUR); balance `available >= days` else `INSUFFICIENT_LEAVE_BALANCE` (422); no overlap with any PENDING/APPROVED leave of the same employee for overlapping dates -> `LEAVE_OVERLAP` (409) hard-fail; HRD override needs `hris.leave.override` + `overrideReason` else `OVERRIDE_FORBIDDEN`; attachment required by leave type -> `ATTACHMENT_REQUIRED`; backdating allowed per `LEAVE.allow_backdated`; year-crossing requests split into per-year day calculation but stay one request. Creates `LeaveRequest(SUBMITTED)`, increments `LeaveBalance.pending`, starts workflow `LEAVE_REQUEST` with steps from `LEAVE.approval_tiers` (`MANAGER`, `HRD`, `HR_HEAD`; default `["MANAGER","HRD"]`), audit `LEAVE_REQUESTED`. |
| `decideLeave` (`PATCH /api/v1/leaves/{id}/decision`) | via workflow task (`hris.leave.approve`)                            | Each step is a separate workflow task with a distinct actor; self-approval forbidden; reject/return requires comment. Final approval triggers `applyLeaveApproval` in one transaction: `pending -= days`, `used += days`, ledger USE, `AttendanceDay` projection `LEAVE` for the dates, audit `LEAVE_APPROVED`, enqueue `leave.approved`, complete workflow.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `cancelLeave` (`POST /api/v1/leaves/{id}/cancel`)    | requester own (`hris.leave.request`) or HRD (`hris.leave.override`) | Pre-approval: `CANCELLED`, release pending. Post-approval: compensating — `used -= days` (restore), ledger `RELEASE` with reason, reverse of `AttendanceDay` projection, enqueue `leave.cancelled`, audit `LEAVE_CANCELLED`; approval history kept; already cancelled/rejected -> idempotent; reason required for post-approval (`REASON_REQUIRED`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `getLeaveBalances` (`GET /api/v1/leave-balances`)    | `hris.leave.read`                                                   | Own or scope. Returns `leaveType, entitlement, accrued, used, pending, carriedForward, expiring, available, asOf`. Available is computed server-side and never returned as 0 when the engine is unavailable (503).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `listLeaveRequests` (`GET /api/v1/leaves`)           | `hris.leave.read`                                                   | Own/team/company scope, filters status/date/type.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## 3. Leave balance rules

- `available = opening + granted + carriedForward - used - pending - expired`.
- Seeds: `ANNUAL` 12 days/year, monthly accrual (1 day on the 1st of each
  month), carry-forward up to 50% of unused days expiring 31 March next year;
  `SICK` no quota cap (balance not enforced) and attachment required for
  requests longer than 2 days; `UNPAID` payroll-impact true.
- `leave.accrual` job: on the 1st of each month grant the monthly accrual and
  write a `GRANT` ledger row; at period start (1 Jan) compute carry-forward
  (cap % of previous remaining) and expiry (31 Mar job expires unused
  carry-forward, ledger `EXPIRE`).
- All balance mutations run in a transaction with `version` optimistic lock
  (`CONFLICT_STATE` on stale write).

## 4. Attendance day computation

Inputs: normalized events of the day, schedule/shift, approved leave,
holidays, corrections. Algorithm:

1. If an approved leave covers the date -> `dayStatus = LEAVE` (still record
   flights if any).
2. Else if date is a configured holiday or non-working day and no event ->
   `HOLIDAY`.
3. Else if events exist: `clockInAt` = earliest CLOCK_IN, `clockOutAt` =
   latest CLOCK_OUT; compute `workedMinutes = max(0, out - in - breakMinutes)`;
   `lateMinutes = max(0, clockIn - (shiftStart + lateToleranceMinutes))` with
   shift start moved to the day after when the shift crosses midnight and the
   punch is after midnight. If `lateMinutes > 0` -> `LATE`, else `PRESENT`.
   Missing one side -> `EXCEPTION` and an `AttendanceException` is created by
   the missing-punch job.
4. Else if no events at all and the day is a working day -> `ABSENT` once the
   day is closed; while the day is still in progress -> `PENDING`.
5. `workMode` and `geofenceResult` come from the deciding events.

Mobile check-in/check-out is rejected with `NON_WORKING_DAY` when the
attributed work date is an approved leave day, a configured holiday, or a
non-working weekday (schedule work days or `EMPLOYMENT.working_week`).

Overtime is not computed (`BR-070`); the columns exist only as `0`.

## 5. Missing punch job

Runs after the shift end for every employee with a schedule: if exactly one of
CLOCK_IN/CLOCK_OUT exists for the day, create an idempotent
`AttendanceException(type MISSING_IN or MISSING_OUT, status OPEN)` and notify
the employee and PRIMARY manager (`attendance.correction_required`). An open
exception moves to `PENDING` when a correction is submitted, and to
`APPROVED`/`REJECTED` with the correction decision.

## 6. Screens

- `/me/attendance` mobile-first: today card, check-in/out buttons (camera and
  geolocation capture), history list, correction request form, leave quota
  summary. On non-working days the today card is replaced by a non-working
  state on mobile and desktop, naming the reason: public holiday, weekly day
  off, or approved leave (with leave type).
- `/attendance` (manager/HR/attendance admin): day list, filters, exceptions,
  bulk correction, sites, shifts, schedules tabs.
- `/me/leave`, `/me/leave/new` — own requests, quota, request form (with
  `/api/v1/leave/attachments` upload) and cancel; `/me/attendance/corrections`
  for own correction requests.
- `/attendance`, `/attendance/corrections`, `/attendance/days`,
  `/attendance/exceptions`, `/corrections/bulk`,
  `/corrections/[correctionId]/decision` — admin/correction screens;
  `/approvals` shared center handles manager/HRD tasks.
- `/attendance/settings`: attendance and leave policy settings with tenant and
  company scope, typed holiday/device/tier editors, effective date and reason.
- `/leave/types`: leave type catalog with create/edit dialogs and archive/restore
  actions; employee profile includes a leave balance adjustment dialog for
  `hris.leave.balance.adjust`.

## 7. Acceptance checks

1. WFO check-in inside geofence -> event + day PRESENT; outside -> 422 with
   distance and no event; site without geofence -> `GEOFENCE_NOT_CONFIGURED`.
2. WFH check-in on an eligible employee with quota decrements quota once;
   repeating the same idempotency key does not decrement twice; exhausted
   quota -> `WFH_QUOTA_EXCEEDED`.
3. Late check-in computes `lateMinutes` against shift start + tolerance;
   overnight shift attributes the punch to the shift's start date.
4. Missing check-out after shift end -> `AttendanceException(MISSING_OUT)` +
   notification; submitting a correction moves exception to PENDING.
5. Approving a correction creates a new ADMIN event linked with
   `correctsEventId`, recomputes the day, and leaves the original event row
   unchanged; rejecting requires a comment.
6. Leave submit overlapping an existing PENDING/APPROVED request -> 409
   `LEAVE_OVERLAP`; HRD with `hris.leave.override` and reason can submit.
7. Leave approval runs the configured tiers in order; the same actor cannot
   approve two tiers of the same request; self-approval -> `SELF_APPROVAL_FORBIDDEN`.
8. Final leave approval updates balance (`pending -> used`), marks the days
   LEAVE, enqueues `leave.approved`, and audit is written in the transaction.
9. Cancel after approval restores the balance and reverses day status;
   approval history stays visible.
10. Cross-employee access (another employee's corrections or leaves) is
    denied by scope; cross-tenant returns `TENANT_SCOPE_VIOLATION`.
11. Attendance history respects masking and range limits (`RANGE_TOO_LARGE`).
