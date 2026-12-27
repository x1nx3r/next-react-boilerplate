# Attendance Admin troubleshooting {#attendance-admin-troubleshooting}

This chapter covers the errors, empty lists, disabled controls and 403 cases
the Attendance Admin sees in day-to-day use. Generic HTTP, session and form
errors are in [Common errors](#common-errors).

## 403 and access boundaries {#attendance-admin-403}

A direct URL to a page whose guard permission the role does not hold redirects
to `/403`, which renders **Access denied** with the description **You do not
have permission to view this page.** and a **Back to dashboard** button.
The live seeded app signed in as `attendance@example.com` confirmed:

::: table {#tbl-adm-403 caption="403 and not-found cases for the Attendance Admin"}

| Screen or route                                                 | What happens                                  | Why                                                                     |
| --------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------- |
| `/approvals`                                                    | Redirects to `/403`                           | Role lacks all approval permission tokens                               |
| `/approvals/[id]` (unknown id)                                  | 404 **Page not found**                        | Route is outside the boundary and the id does not resolve               |
| `/corrections/[correctionId]/decision`                          | Redirects to `/403`                           | Needs `hris.attendance.correction.approve`                              |
| `/me/leave/new`                                                 | Redirects to `/403`                           | Needs `hris.leave.request`                                              |
| `/me/profile`, `/me/payslips`                                   | Redirects to `/403`                           | No `hris.self.read` for profile/self module; payslips need payroll read |
| `/people/new`                                                   | Redirects to `/403`                           | Needs `hris.employee.create`                                            |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit` | Redirects to `/403`                           | No identity administration or `hris.audit.read`                         |
| `/organization`                                                 | Redirects to `/403`                           | Needs `hris.org.read`                                                   |
| `/payroll`, `/payroll/adjustments`, `/payroll/payslips`         | Redirects to `/403`                           | Needs payroll read tokens                                               |
| `/hiring/vacancies` and other hiring routes                     | Redirects to `/403`                           | Needs hiring read tokens                                                |
| `/performance` and other performance routes                     | Redirects to `/403`                           | Needs performance read/manage tokens                                    |
| Unknown correction or report key                                | 404 **Page not found**                        | Record or report definition does not exist                              |
| Out-of-scope or other-tenant record                             | `FORBIDDEN_SCOPE` or `TENANT_SCOPE_VIOLATION` | Scope predicate refuses the record close to the data                    |

:::

## Empty and disabled states {#attendance-admin-empty}

The seeded baseline intentionally leaves several lists empty. The table maps
each screen to its empty message and the disabled controls you should expect.

::: table {#tbl-adm-empty-states caption="Empty and disabled states for the Attendance Admin"}

| Screen                                     | Empty state message                                                                                      | Disabled or hidden controls                                                                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/attendance` Sites                        | **No work sites yet** / **Create a site with a geofence so attendance can be captured.**                 | Empty-state **Create site** shown only with `site.manage`                                                                             |
| `/attendance` Shifts                       | **No shifts yet** / **Create a shift so schedules can reference working hours.**                         | **Create shift** shown only with `schedule.manage`                                                                                    |
| `/attendance` Schedules                    | **No schedules yet** / **Assign a shift and working days to an employee.**                               | **Create schedule** shown only with `schedule.manage`                                                                                 |
| `/attendance/days`                         | **No attendance days found.**                                                                            | No write control on this read-only list                                                                                               |
| `/attendance/corrections`                  | **No correction requests found.**                                                                        | **Actions** column hidden without `correction.approve`; **Bulk corrections** shown because `correction.admin` is held                 |
| `/attendance/exceptions`                   | **No attendance exceptions found** / **Missing punch exceptions appear here when the job detects them.** | Read-only list                                                                                                                        |
| `/corrections/bulk`                        | Not applicable (form)                                                                                    | Submit relies on server validation; dry run checkbox optional                                                                         |
| `/me/attendance`                           | History **No attendance records yet** / **Your daily attendance appears here after your first punch.**   | **Check-in** disabled while open; **Check-out** disabled until a check-in exists; **WFH** option disabled when `wfh_enabled` is false |
| `/me/leave`                                | **No leave requests yet** / **Submit a leave request to see it here.**                                   | No **Request leave** button and no cancel control (lacks `leave.request`/`leave.override`)                                            |
| `/notifications`                           | **No notifications** / **You're all caught up. New alerts will appear here.**                            | **Mark all read** disabled when unread count is 0                                                                                     |
| `/reports`                                 | **No reports available** / **Your role does not currently include any report you may view.**             | —                                                                                                                                     |
| `/reports/[key]`                           | **No rows match these filters** with **Clear filters** when filters are active                           | Export disabled on sensitive reports without `hris.export`                                                                            |
| `/reports/employee.directory`              | Has 12 rows in the seeded baseline; sensitive fields masked                                              | Export disabled with **This sensitive report also requires the sensitive export permission.**                                         |
| `/reports/performance.rating_distribution` | 0 rows; **Rating** masked                                                                                | Export disabled with the same sensitive hint                                                                                          |
| `/exports`                                 | **No export jobs yet** / **Request an export from a report or from this page.**                          | **Download** disabled unless artifact is ready; expired artifacts show **This export artifact has expired.**                          |
| `/people`                                  | **No employees found** / **Employees matching your filters will appear here.**                           | New employee button hidden; other rows masked                                                                                         |
| `/settings/security`                       | 2FA is **Disabled** in the clean seed                                                                    | **Enable 2FA** active; disable hidden until enabled                                                                                   |

:::

## Form validation messages {#attendance-admin-validation}

Client-side forms validate with Zod and translate field messages through
`translateFieldError`. The table lists the messages used by the Attendance
Admin's forms.

::: table {#tbl-adm-validation caption="Form validation messages on Attendance Admin screens"}

| Validation key                          | Message (EN)                                         | Where it appears                                  |
| --------------------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| `validation.required`                   | This field is required.                              | Required inputs across site/shift/schedule forms  |
| `validation.maxLength`                  | This value is too long.                              | Name/address/code/reason over the maximum         |
| `validation.invalid`                    | Choose a valid value.                                | Correction type enum fallback                     |
| `validation.dateRange`                  | The end date must be on or after the start date.     | Leave request form (not reachable for this role)  |
| `validation.nameLength`                 | Name must be between 2 and 120 characters.           | Profile name                                      |
| `validation.email`                      | Enter a valid email address.                         | Profile email                                     |
| `validation.passwordLength`             | Password must be between 8 and 128 characters.       | New password                                      |
| `validation.passwordMismatch`           | Passwords do not match.                              | Password confirmation                             |
| `attendance.field.invalidNumber`        | Enter a valid number.                                | Break minutes and late tolerance                  |
| `attendance.field.invalidCoordinates`   | Enter valid latitude and longitude together.         | Site latitude/longitude pair                      |
| `attendance.field.invalidRadius`        | Radius must be a positive whole number.              | Site radius                                       |
| `attendance.field.invalidTime`          | Enter a valid time (HH:MM).                          | Shift start/end time                              |
| `attendance.field.invalidTimeWindow`    | End time must be after start time.                   | Non-overnight shift ending before it starts       |
| `attendance.field.invalidCrossMidnight` | A midnight-crossing shift must end before it starts. | Overnight shift end >= start                      |
| `attendance.field.invalidDate`          | Enter a valid date.                                  | Schedule effective dates and correction work date |
| `attendance.field.effectivePeriod`      | Effective to must be on or after effective from.     | Schedule effective period                         |
| `attendance.field.workDaysRequired`     | Select at least one work day.                        | Schedule work days                                |
| `attendance.field.invalidHours`         | Enter valid hours between 0 and 24.                  | Leave hours field (not reachable for this role)   |

:::

## Error codes {#attendance-admin-error-codes}

Server errors are coded in `DomainError`/`ModuleError` and rendered through
`resolveAttendanceActionError`. The table groups every code an Attendance
Admin screen or API call can surface, with the HTTP status the domain service
raises and the localized message shown to the user.

::: table {#tbl-adm-error-codes-1 caption="Attendance error codes (1 of 2)"}

| Code                        | HTTP | Trigger                                                                                        | Message (EN)                                                        |
| --------------------------- | ---- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `VALIDATION_FAILED`         | 422  | Zod/schema failure, invalid date range, invalid geofence or shift window                       | Check the entered values and try again.                             |
| `NOT_FOUND`                 | 404  | Missing site, shift, schedule, correction or employee                                          | The record was not found.                                           |
| `UNAUTHORIZED`              | 401  | Missing session/actor identity                                                                 | Sign in to continue.                                                |
| `FORBIDDEN_SCOPE`           | 403  | Permission or scope does not cover the record, or read-only impersonation                      | Your role or scope does not cover this record.                      |
| `TENANT_SCOPE_VIOLATION`    | 403  | Company or record belongs to another tenant                                                    | The record belongs to another tenant.                               |
| `CONFLICT_STATE`            | 409  | Record state disallows the action (already decided, missing task, duplicate punch)             | The record is not in a state that allows this action.               |
| `IDEMPOTENCY_CONFLICT`      | 409  | Same idempotency key retried with a different payload                                          | This request was retried with different data. Reload and try again. |
| `SITE_IN_USE`               | 409  | Archiving or updating a site referenced by attendance events                                   | This site is in use by attendance records and cannot be archived.   |
| `SHIFT_IN_USE`              | 409  | Archiving or deactivating a shift used by an active schedule                                   | This shift is used by an active schedule and cannot be deactivated. |
| `SHIFT_CODE_CONFLICT`       | 409  | Creating/updating a shift with an existing tenant code                                         | A shift with this code already exists.                              |
| `SCHEDULE_OVERLAP`          | 409  | Active schedule period overlaps an existing period for the employee                            | This employee already has an overlapping schedule period.           |
| `CORRECTION_WINDOW_EXPIRED` | 422  | Work date older than `correction_window_days` (default 7)                                      | This date is outside the correction window.                         |
| `CORRECTION_ALREADY_EXISTS` | 409  | Pending correction exists for same employee, work date and type                                | A pending correction already exists for this date and type.         |
| `BATCH_LIMIT_EXCEEDED`      | 422  | Bulk correction batch larger than 200 rows                                                     | The batch exceeds the maximum of 200 rows.                          |
| `SELF_APPROVAL_FORBIDDEN`   | 403  | Requester tries to decide their own correction                                                 | You cannot approve your own request.                                |
| `COMMENT_REQUIRED`          | 422  | Reject/return decision without a comment                                                       | A comment is required for this decision.                            |
| `REASON_REQUIRED`           | 422  | Bulk batch without a reason                                                                    | A reason is required.                                               |
| `RANGE_TOO_LARGE`           | 422  | Attendance day/event/correction date range longer than 366 days (exceptions have no range cap) | The requested date range is too large.                              |

:::

::: table {#tbl-adm-error-codes-2 caption="Attendance error codes (2 of 2)"}

| Code                         | HTTP | Trigger                                                              | Message (EN)                                            |
| ---------------------------- | ---- | -------------------------------------------------------------------- | ------------------------------------------------------- |
| `EMPLOYMENT_INACTIVE`        | 409  | Punch or event for an employee whose status/employment is not active | The employee is not active.                             |
| `GEOFENCE_NOT_CONFIGURED`    | 422  | WFO punch when the active site has no valid latitude/longitude       | The work site has no geofence configured.               |
| `OUTSIDE_GEOFENCE`           | 422  | WFO punch farther than radius + GPS accuracy from the site           | The punch is outside the site geofence.                 |
| `WFH_NOT_ELIGIBLE`           | 422  | WFH punch when `wfh_enabled` is not true                             | Work from home is not available for this employee.      |
| `WFH_QUOTA_EXCEEDED`         | 422  | WFH days in the month already reached `wfh_monthly_quota_days`       | The monthly work-from-home quota has been used.         |
| `CAMERA_PERMISSION_REQUIRED` | 422  | Punch when `photo_required` is true and no photo is supplied         | A photo is required for this punch.                     |
| `NO_OPEN_CHECK_IN`           | 409  | Check-out without an open check-in                                   | There is no open check-in to check out from.            |
| `INSUFFICIENT_LEAVE_BALANCE` | 422  | Leave request exceeding available balance (leave forms)              | Available leave balance is insufficient.                |
| `LEAVE_OVERLAP`              | 409  | Leave request overlapping an existing request (leave forms)          | An existing leave request overlaps these dates.         |
| `OVERRIDE_FORBIDDEN`         | 403  | Leave override without permission and reason (leave forms)           | Leave override permission and a reason are required.    |
| `ATTACHMENT_REQUIRED`        | 422  | Leave request requiring an attachment without one (leave forms)      | An attachment is required for this leave request.       |
| `LEAVE_TYPE_INACTIVE`        | 422  | Leave type inactive (leave forms)                                    | The leave type is inactive.                             |
| `LEAVE_TYPE_NOT_ELIGIBLE`    | 422  | Leave type not eligible for the employment type (leave forms)        | The leave type is not eligible for the employment type. |
| `NO_WORKING_DAYS`            | 422  | Leave range containing no working days (leave forms)                 | The selected range contains no working days.            |
| `BACKDATING_NOT_ALLOWED`     | 422  | Backdated leave when disallowed (leave forms)                        | Backdated leave requests are not allowed.               |
| `DUPLICATE_LEAVE_TYPE`       | 409  | Duplicate leave type code (policy management)                        | A leave type with this code already exists.             |
| `DOCUMENT_TYPE_NOT_ALLOWED`  | 422  | Attachment document type not configured (leave forms)                | The attachment document type is not configured.         |

:::

## FAQ {#attendance-admin-faq}

**Why do I see `••••` on the employee directory and profile?** Field masking
resolves identity, contact, administrative, family/education, statutory and
bank groups to self, HR or manager visibility. This role has
`hris.employee.read` but is not HR/manager, so only your own row (`STC-00010`)
is unmasked; statutory and bank fields stay masked even for yourself because
`hris.statutory.view` is not held. Masking is a display guard, not a permission
error.
**Why is the correction Review link missing?** Reviewing corrections requires
`hris.attendance.correction.approve`. The actions column and the decision route
are both gated by that token; only `hris.attendance.correction.admin` (bulk and
admin path) is granted.
**Why can I not archive `Day Shift`, while `STC HQ` and `Night Shift` can?**
`SHIFT_IN_USE` is raised only for a shift referenced by an active schedule: in
the seeded baseline only `DAY` is referenced by the `STC-00008` schedule, so
archiving `DAY` fails while `NIGHT` archives. `SITE_IN_USE` is raised only for
a site referenced by an attendance event: the seeded baseline has no attendance
events, so `STC HQ` archives successfully until events reference it. Archive or
remove the referencing records first.
**Why does `/attendance/days` show "No attendance days found" in the seeded
baseline?** Days are computed rows; the seeded baseline contains no attendance
days and the default window is the last 30 days ending today. A punch creates
or recomputes a day, but `employee@example.com` is the only seeded schedule and
the demo account itself has no schedule: with no schedule and no events, past
working days compute **ABSENT**, non-working days **HOLIDAY**, and today before
day close **PENDING**; **EXCEPTION** appears only once usable events exist on a
day without a schedule (or a one-sided punch after day close with a schedule).
**What does "crosses midnight" change?** It attributes early-morning punches
to the previous calendar day (the shift start date) and computes the shift end
on the next local day. The end time must be before the start time.
**Where is the attendance policy configuration screen?** There is none in this
build. `hris.attendance.policy.manage` is granted, but attendance policy values
live in seeded configuration (`late_tolerance_minutes`, `photo_required`,
`geofence_radius_m`, `correction_window_days`, `wfh_enabled`,
`wfh_monthly_quota_days`, `holidays`, `offline_enabled`) and `/api/v1/config`
requires `hris.config.manage`, which this role does not hold.
**Why is Export disabled on the employee directory report?** That report is
marked sensitive and requires `hris.export` in addition to `hris.report.export`.
This role holds `hris.report.export` only, so the dialog shows the sensitive
permission hint.
**Can I see the audit log?** No. Audit reads need `hris.audit.read` and the
Administration group is hidden for this role; the actions you perform still
write audit events (`SITE_CREATED`, `SHIFT_UPDATED`, `ATTENDANCE_CORRECTION_REQUESTED`,
`ATTENDANCE_CORRECTION_BATCH`, and so on) for auditors to read.
**Why is my leave request page read-only?** The role holds `hris.leave.read`
only. `/me/leave` shows balances and your own requests; requesting leave needs
`hris.leave.request` and cancelling needs `hris.leave.request` or
`hris.leave.override`, neither of which is granted.
