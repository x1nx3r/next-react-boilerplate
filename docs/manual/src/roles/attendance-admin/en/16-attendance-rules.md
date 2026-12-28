# Attendance rules and computation {#attendance-admin-rules}

This chapter explains the rules behind the Attendance Admin's screens: how a
site timezone sets the day boundary, how overnight shifts work, how a computed
attendance day is recalculated and which status wins, how geofence and WFH
punches are validated, how corrections move through decisions and bulk
batches, how exceptions are detected, and which workflows, notifications and
audit events follow. Every value below is read from the product sources named
in each section.

## Site timezone and day boundary {#attendance-admin-timezone}

A work site stores a required IANA timezone (validated with
`Intl.DateTimeFormat`; invalid zones fail with `VALIDATION_FAILED`
`timezone: invalid_timezone`). When a punch, recompute or day query needs the
local calendar, the resolution order is:

1. the active work site of the employee's company (first by name, then id),
2. the company timezone (`Company.timezone`),
3. `Asia/Jakarta` (`DEFAULT_ATTENDANCE_TIMEZONE`).
   The seed sets the tenant, company and site `STC HQ` to `Asia/Jakarta`.
   **Day boundary.** A date-only value (`YYYY-MM-DD`) is stored at UTC midnight in
   Prisma; instant values (punches, `detectedAt`) are formatted in the employee's
   resolved timezone. Local midnight is computed by converting the local wall
   clock of that date to UTC (`localMidnightUtc`), so the next day boundary is
   `nextLocalMidnightUtc`. For a day with no events the day closes at the shift
   end instant, or at next local midnight when no shift exists; `now` before that
   boundary gives **PENDING**, at or after it gives **ABSENT** (on a working day).
   Under the frozen clock `2026-01-01T00:00:00.000Z` the local instant is
   `2026-01-01 07:00` in `Asia/Jakarta`, which is why report detail shows
   **As of Jan 1, 2026, 7:00 AM** in EN (ID: **Per 1 Jan 2026, 07.00**) and the
   self-service Today card shows `2026-01-01 · Asia/Jakarta`.
   **Range defaults.** Attendance day, event and correction lists resolve a date
   range: the last 30 days ending today in the actor's company timezone when no
   range is given (`DEFAULT_RANGE_DAYS = 30`); a range longer than 366 days
   raises `RANGE_TOO_LARGE`, and `from > to` raises `VALIDATION_FAILED`. The
   exceptions list (`listAttendanceExceptions`, `/attendance/exceptions`,
   `GET /api/v1/attendance/exceptions`) resolves **no date range**: it filters
   by exact `workDate` when supplied, `employeeId` and `status`, returns up to
   100 rows (max 200), and has no 30-day default window and no 366-day range cap.

## Overnight shifts and work-date attribution {#attendance-admin-overnight}

A shift is defined in minutes from midnight (`startMinute`, `endMinute`
0–1439). The `crossesMidnight` flag changes both validation and attribution:

::: table {#tbl-adm-overnight caption="Shift window and overnight rules"}

| Rule              | Behavior                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Normal shift      | `endMinute` must be greater than `startMinute`; otherwise `VALIDATION_FAILED endMinute: must_be_after_start`                             |
| Overnight shift   | `crossesMidnight` requires `endMinute < startMinute`; otherwise `VALIDATION_FAILED crossesMidnight: must_end_before_start`               |
| Shift end instant | Overnight: end minute on the next local day; normal: end minute on the same local day                                                    |
| Punch attribution | For an overnight shift, a punch whose local minute-of-day is `<= endMinute` belongs to the previous calendar date (the shift start date) |
| Late calculation  | `lateMinutes = max(0, floor((clockIn - (shiftStart + lateTolerance)) / 60000))`, using the work date and site timezone                   |
| Worked minutes    | `max(0, floor((clockOut - clockIn) / 60000) - breakMinutes)`; overtime is always 0 (BR-070)                                              |

:::

The seeded `NIGHT` shift is 20:00 → 05:00 with `crossesMidnight = true` and a
60-minute break. Early-morning punches at or before 05:00 local attach to the
previous work date; the break is subtracted from worked minutes, and the
`lateToleranceMinutes` value on the shift (not the global config) is used by
the computation.

## Day recomputation and status priority {#attendance-admin-recompute}

`AttendanceDay` rows are derived, never edited directly. `recomputeAttendanceDay`
is called after a punch, manual event, event ingestion, correction application
and missing-punch exception creation. It serializes per employee/work date with
a Postgres advisory lock (`pg_advisory_xact_lock`), loads the covering schedule
and shift for the work date, the usable events, the holiday list
(`ATTENDANCE.holidays`), the working week (`EMPLOYMENT.working_week`, default
1–5) and any approved leave covering the date, then writes the computed row with
an incremented `version`.
Only events with an empty `normalizedStatus` or one of `VALID`/`EXCEPTION` are
usable. Clock-in is the earliest usable `CLOCK_IN`; clock-out is the latest
usable `CLOCK_OUT`. Work mode and geofence result come from the deciding event
(first `CLOCK_IN`, else first `CLOCK_OUT`).
**Priority order** (the first matching branch wins):

::: table {#tbl-adm-recompute caption="Day recomputation priority and status outcomes"}

| Priority | Condition                                                                                              | Resulting status                           |
| -------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| 1        | An approved leave request covers the work date (`startDate <= date <= endDate`, status `APPROVED`)     | `LEAVE`                                    |
| 2        | No usable events and (date in `ATTENDANCE.holidays` or not in the schedule's work days / working week) | `HOLIDAY`                                  |
| 3        | No usable events on a working day, before day close                                                    | `PENDING`                                  |
| 4        | No usable events on a working day, at/after day close                                                  | `ABSENT`                                   |
| 5        | Usable events exist but the employee has no schedule (`hasSchedule = false`)                           | `EXCEPTION`                                |
| 6        | Schedule exists, only one side punched, before day close (late computed from the punched clock-in)     | `LATE` if late minutes > 0, else `PRESENT` |
| 7        | Schedule exists, only one side punched, at/after day close                                             | `EXCEPTION`                                |
| 8        | Schedule exists, both clock-in and clock-out exist                                                     | `LATE` if late minutes > 0, else `PRESENT` |

:::

Worked minutes are computed whenever both timestamps exist, even on `LEAVE`
or `EXCEPTION`. `weekend`/non-working days are `HOLIDAY` only when there are no
usable events; a punch on a non-working day still yields a computed status.

## Geofence, WFH and punch validation {#attendance-admin-punch}

Mobile punches come from the self-service punch card (`/me/attendance`) and the
check-in/check-out API. Before writing an event the service validates identity,
employment status, work mode, geofence/WFH rules, duplicate protection and the
photo requirement.

::: table {#tbl-adm-punch caption="Punch validation rules"}

| Step                     | Rule                                                                                                                                                                 | Failure code                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Active employment        | Employee status and employment status must be in `ACTIVE`, `PROBATION`, `NOTICE_PERIOD`                                                                              | `EMPLOYMENT_INACTIVE` (409)                              |
| Work mode                | `WFO` or `WFH` only                                                                                                                                                  | `VALIDATION_FAILED`                                      |
| WFO geofence configured  | Active site must have finite latitude and longitude; missing coordinates without geofence is refused                                                                 | `GEOFENCE_NOT_CONFIGURED` (422)                          |
| WFO coordinates required | Latitude and longitude must be supplied                                                                                                                              | `VALIDATION_FAILED`                                      |
| Geofence distance        | Haversine distance (Earth radius 6,371,000 m) must be `<= radiusM + accuracyM`                                                                                       | `OUTSIDE_GEOFENCE` (422) with `distanceM` and `allowedM` |
| WFH enabled              | `ATTENDANCE.wfh_enabled` must be `true`                                                                                                                              | `WFH_NOT_ELIGIBLE` (422)                                 |
| WFH monthly quota        | Distinct WFH work dates in the month must be `< wfh_monthly_quota_days` (default 4); quota `0` disables the cap check                                                | `WFH_QUOTA_EXCEEDED` (422)                               |
| Check-out ordering       | Check-out requires the latest usable event to be a `CLOCK_IN`                                                                                                        | `NO_OPEN_CHECK_IN` (409)                                 |
| Duplicate punch          | Same employee, type and `occurredAt` with source `MOBILE`; same idempotency key returns the existing event, a different key returns a conflict                       | `CONFLICT_STATE` (409)                                   |
| Photo requirement        | When `ATTENDANCE.photo_required` is true, a JPEG/PNG photo is required (max `DOCUMENTS.max_upload_mb`, default 10 MB) and stored as document type `ATTENDANCE_PHOTO` | `CAMERA_PERMISSION_REQUIRED` (422)                       |
| Geofence result recorded | WFO accepted → `INSIDE` with `siteId`; WFH → `NOT_APPLICABLE` with no site                                                                                           | —                                                        |

:::

**Offline.** `ATTENDANCE.offline_enabled` is `false` in the seed; punches are
captured online and the punch card does not offer an offline queue. The API
accepts `capturedOffline` as a stored flag but there is no offline sync screen
in this build.
**Seed values.** `late_tolerance_minutes = 0`, `photo_required = true`,
`geofence_radius_m = 150`, `correction_window_days = 7`, `wfh_enabled = true`,
`wfh_monthly_quota_days = 4`, `holidays = []`, `offline_enabled = false`.
The site `STC HQ` uses radius 150 m at `-6.3047, 107.3`.

## Corrections lifecycle and decisions {#attendance-admin-correction-rules}

A correction is requested with a work date, correction type (`MISSING_IN`,
`MISSING_OUT`, `WRONG_TIME`), proposed time, reason (1–2000 chars) and optional
`correctsEventId` / `attachmentDocumentId`. `createCorrection`:

1. Resolves the employee: own employee when `employeeId` is absent; otherwise
   requires `hris.attendance.correction.admin`, tenant equality and employee
   scope access.
2. Takes an advisory lock for `employeeId:workDate:correctionType`.
3. Rejects future dates (`VALIDATION_FAILED workDate: must_not_be_in_future`),
   dates older than `correction_window_days` (`CORRECTION_WINDOW_EXPIRED`) and
   duplicate pending corrections for the same employee/date/type
   (`CORRECTION_ALREADY_EXISTS`).
4. Links an existing `OPEN`/`PENDING` exception of the matching type (moves
   `OPEN` → `PENDING`) for `MISSING_IN`/`MISSING_OUT`; `WRONG_TIME` does not link
   an exception.
5. Creates the `PENDING` correction, starts the `ATTENDANCE_CORRECTION`
   workflow and writes audit `ATTENDANCE_CORRECTION_REQUESTED`.
   **Decisions.** `decideCorrection` requires `hris.attendance.correction.approve`.
   It rejects a non-pending correction or missing workflow/task with
   `CONFLICT_STATE`, refuses self-approval (`SELF_APPROVAL_FORBIDDEN`), resolves
   the actor's task or an active delegation, and calls the workflow engine with
   `APPROVE`/`REJECT`/`RETURN`. Reject and return need a comment
   (`COMMENT_REQUIRED`). On approval the workflow sync applies the correction:
   the derived event type is created (`CLOCK_IN` for `MISSING_IN`, `CLOCK_OUT` for
   `MISSING_OUT`, or replacing the original event for `WRONG_TIME`), the day is
   recomputed and audit `ATTENDANCE_CORRECTED` is written.
   **Boundary for this role.** The Attendance Admin holds
   `hris.attendance.correction.admin`, not `correction.approve`, so it can request
   corrections (for self and, via the admin path, for accessible employees) and
   read the queue, but cannot open a decision screen or approve.

## Bulk admin corrections {#attendance-admin-bulk-rules}

`bulkAdminCorrection` requires `hris.attendance.correction.admin`, a non-empty
batch reason (`REASON_REQUIRED`), an array of rows (max 200,
`BATCH_LIMIT_EXCEEDED`) and `dryRun` optional.

::: table {#tbl-adm-bulk-rules caption="Bulk correction row contract and outcomes"}

| Element            | Rule                                                                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Row fields         | `employeeId` (required), `workDate` (`YYYY-MM-DD`), `correctionType` (`MISSING_IN`/`MISSING_OUT`/`WRONG_TIME`), `proposedTime` (ISO datetime), optional `reason` (falls back to batch reason), optional `correctsEventId` |
| Validation         | Same employee access, tenant and `correctsEventId` ownership checks as single correction                                                                                                                                  |
| Dry run            | Validates every row; returns `{ applied, failed, dryRun: true, results }` with status `VALID` or `INVALID` + error code; no writes and no batch id                                                                        |
| Apply              | Each row runs inside `SAVEPOINT attendance_bulk_[n]`; failure rolls back only that row                                                                                                                                    |
| Created correction | `status: PENDING`, `requestedBy` = actor, `decidedBy` = actor, `decidedAt = now`, `batchId`; applied via `applyApprovedCorrection` which creates the event/link and recomputes the day                                    |
| Result             | `{ batchId, dryRun: false, applied, failed, results }` with per-row status `APPLIED` or `FAILED` and error code                                                                                                           |
| Audit              | One `ATTENDANCE_CORRECTION_BATCH` event per real batch (`entityType: AttendanceCorrectionBatch`, batch id as entity, total/applied/failed/reason); no batch event for a dry run                                           |

:::

## Exceptions and the missing-punch job {#attendance-admin-exception-rules}

The daily `attendance.missingPunch` job (`runAttendanceMissingPunchJob`) scans
active schedules in active tenants and, for each scheduled work day whose shift
end instant is at or before `now`:

- skips the day when there are no usable events on both sides or when both a
  check-in and check-out exist;
- creates one `OPEN` exception of type `MISSING_OUT` when only a check-in
  exists, or `MISSING_IN` when only a check-out exists, deduplicating by
  employee/work date/type;
- recomputes the day, writes audit `ATTENDANCE_EXCEPTION_CREATED` with a system
  actor (`userId: system`, request id `attendance.missingPunch`), and notifies
  the employee and the primary manager using template
  `attendance.correction_required` with `work_date`, `employee_name` and
  `exception_type`.
  Exception statuses on screen are `OPEN`, `PENDING`, `APPROVED`, `REJECTED`,
  `CANCELLED`; linking a correction moves `OPEN` to `PENDING`. The Attendance
  Admin can filter exceptions by employee, work date and status and can request a
  matching correction, but cannot approve the exception.

## Workflows, notifications and audit {#attendance-admin-audit-notifications}

::: table {#tbl-adm-workflow-audit caption="Workflows, notifications and audit events around attendance"}

| Area                    | Detail                                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correction workflow     | Seeded `ATTENDANCE_CORRECTION` definition: step `manager` (approver source `MANAGER`, SLA 48 h) then step `hrd` (approver source `ROLE` `HRIS-ROLE-003`, SLA 72 h), `allowSelfApproval: false` |
| Task assignment         | The workflow engine assigns tasks from the definition; a decision may be delegated through an active `WorkflowDelegation`                                                                      |
| Missing-punch template  | `attendance.correction_required` (IN_APP/EMAIL, EN/ID): subject **Attendance correction required**, body **Please correct attendance for** the `work_date` variable                            |
| Leave templates         | `leave.submitted`, `leave.approved`, `leave.rejected` exist for leave flows (not driven by this role)                                                                                          |
| On-screen notifications | `/notifications` lists in-app notifications for the signed-in user; the seeded account has none                                                                                                |
| Audit — site            | `SITE_CREATED`, `SITE_UPDATED`, `SITE_ARCHIVED` (entity `WorkSite`, before/after snapshots)                                                                                                    |
| Audit — shift           | `SHIFT_CREATED`, `SHIFT_UPDATED`, `SHIFT_ARCHIVED` (entity `Shift`)                                                                                                                            |
| Audit — schedule        | `SCHEDULE_CREATED`, `SCHEDULE_UPDATED`, `SCHEDULE_ARCHIVED` (entity `WorkSchedule`)                                                                                                            |
| Audit — correction      | `ATTENDANCE_CORRECTION_REQUESTED`, `ATTENDANCE_CORRECTION_BATCH`, `ATTENDANCE_CORRECTED`, `ATTENDANCE_CORRECTION_RESUBMITTED`                                                                  |
| Audit — event           | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`, `ATTENDANCE_EVENTS_INGESTED`, `DOCUMENT_UPLOADED` (attendance photo)                                                                        |
| Audit — exception       | `ATTENDANCE_EXCEPTION_CREATED` (system actor)                                                                                                                                                  |

:::

The Attendance Admin cannot read the audit log (`hris.audit.read` is not held),
but every action above still writes an immutable audit event with actor,
tenant, company, entity, request id and before/after snapshots for auditors
and platform administrators.

## Policy configuration token boundary {#attendance-admin-policy}

The role holds `hris.attendance.policy.manage`, whose registry label is
"attendance policy config (late threshold, WFH, photo, offline)". No screen in
this build calls that token, and the only configuration API
(`PATCH /api/v1/config`) requires `hris.config.manage`, which the Attendance
Admin does not hold. The values listed under
[Geofence, WFH and punch validation](#attendance-admin-punch) are seeded
defaults; changing them requires a platform/tenant administrator. This manual
documents the boundary instead of inventing a policy screen.
