# Attendance Admin glossary {#attendance-admin-glossary}

Terms specific to the Attendance Admin role. Shared vocabulary lives in the
[shared glossary](#glossary).

::: glossary

Attendance Admin :: The attendance-operations role `HRIS-ROLE-010` documented by this manual.
Work site :: A company location (`WorkSite`) with optional geofence and a timezone that drives day boundaries.
Geofence :: A latitude/longitude/radius (metres) around a work site; a WFO punch is accepted when the distance is within radius plus GPS accuracy.
Site timezone :: The IANA zone stored on the work site (fallback: company timezone, then `Asia/Jakarta`); used for day boundaries, local dates and display.
Shift :: A working-hours definition (`startMinute`, `endMinute`, break, late tolerance) that a schedule references.
Crosses midnight :: A shift flag meaning the end time is on the next local day; early-morning punches belong to the previous work date.
Work schedule :: An effective-dated assignment of a shift and work days (ISO 1–7) to one employee; active periods may not overlap.
Work day :: An ISO weekday (1=Monday … 7=Sunday) on a schedule or on the `EMPLOYMENT.working_week` config.
Attendance event :: A `CLOCK_IN` or `CLOCK_OUT` punch with source, work mode, coordinates, geofence result and normalized status.
Work mode :: `WFO` (at office, geofence required) or `WFH` (work from home, config-gated with a monthly day quota).
Geofence result :: Stored outcome of the punch check: `INSIDE`, `OUTSIDE` or `NOT_APPLICABLE`.
Attendance day :: The computed daily row (`AttendanceDay`) derived from events, schedule/shift, approved leave, holiday and working week.
Day status :: One of `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION`, `PENDING`.
Recompute priority :: The evaluation order that decides a day status: approved leave wins first, then holiday/non-working day, then unscheduled exception, then late, absent and present outcomes.
Attendance exception :: An `OPEN`/`PENDING`/`APPROVED`/`REJECTED`/`CANCELLED` record for a missing check-in or check-out on a scheduled day.
Missing-punch job :: The daily job (`attendance.missingPunch`) that creates one-sided exceptions after shift end and notifies the employee and primary manager.
Attendance correction :: A requested fix (`MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`) for a work date with proposed time and reason.
Correction window :: `ATTENDANCE.correction_window_days` (default 7) limiting how far back a correction work date may be.
Bulk admin correction :: A batch of up to 200 correction rows applied by an admin with `correction.admin`, dry-run capable, with per-row savepoints.
Correction workflow :: The seeded `ATTENDANCE_CORRECTION` workflow with a manager step and an HRD step.
Self-approval :: A decision by the requester on their own correction; refused with `SELF_APPROVAL_FORBIDDEN`.
Field masking :: Hiding sensitive employee fields (`••••`) when the actor lacks self/HR/manager visibility or statutory/salary tokens.
Sensitive report export :: A report export that additionally requires `hris.export`; this role does not hold it.
Saved view :: A named filter combination for a report, private by default; sharing requires `hris.report.catalog.manage`.
Export job :: An asynchronous CSV/HTML export tracked on `/exports` with status and expiry.
Idempotency key :: A caller key (`Idempotency-Key` or `client_request_id`) that replays the stored response and rejects conflicting payloads.

:::
