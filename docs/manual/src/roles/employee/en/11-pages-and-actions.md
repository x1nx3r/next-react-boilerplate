# Pages, screens and actions {#employee-pages}

This chapter lists every page and server action the Employee role can reach,
then documents each screen field by field. The inventory comes from
`node scripts/manual/coverage.mjs --role employee` supplemented by a runtime
route audit against the seeded demo account.

## Coverage summary {#employee-coverage-summary}

The static coverage report for `HRIS-ROLE-008` reports:

::: table {#employee-coverage-counts caption="Coverage summary reported by the coverage CLI"}

| Measure                                              | Value                               |
| ---------------------------------------------------- | ----------------------------------- |
| Permission tokens granted                            | 12                                  |
| Reachable navigation items                           | 16                                  |
| Reachable pages                                      | 23 (7 via direct guard, not in nav) |
| Reachable server actions (static token match)        | 7 of 102                            |
| Unknown tokens in navigation / page guards / actions | none                                |
| Missing role codes / demo account in seed            | none                                |
| Nav items without a page route                       | none                                |

:::

The CLI's **gaps** section is static-analysis noise for this slice:

- _App pages without a permission token_: `/approvals`,
  `/me/attendance/corrections`, `/notifications`, `/settings`,
  `/settings/appearance`, `/settings/password`, `/settings/profile`,
  `/settings/security`. These pages rely on `requireActor()` / session plus
  own-scope queries; `/approvals` redirects to `/403` because the page requires
  an approval token. Only `/notifications`, `/settings/**` and
  `/me/attendance/corrections` are reachable for Employee.
- _Server actions without a permission check_: the 16 actions listed are
  `createCorrectionAction`, `cancelLeaveAction`, `confirmPasswordAction`,
  `moveApplicationStageAction`, `setLocale`, `endMyImpersonationAction`,
  `updateSelfProfileAction`, `completeOnboardingTaskAction`,
  `waiveOnboardingTaskAction`, `generateOnboardingTasksAction`,
  `assignPeerReviewersAction`, `computeGapsAction`,
  `createExportDownloadTokenAction`, `updateProfileAction`,
  `markNotificationReadAction`, `markAllNotificationsReadAction`. The actions
  the Employee can actually invoke are listed under
  [Runtime-reachable actions](#employee-runtime-actions): the own-account
  actions (`createCorrectionAction`, `cancelLeaveAction`,
  `updateSelfProfileAction`, `updateProfileAction`,
  `markNotificationReadAction`, `markAllNotificationsReadAction`) and the
  session actions (`setLocale`, `confirmPasswordAction`). The other eight need
  permissions or context the Employee does not have —
  `moveApplicationStageAction` (hiring application manage),
  `endMyImpersonationAction` (only during an active impersonation),
  `complete/waive/generateOnboardingTasksAction` (HR onboarding routes),
  `assignPeerReviewersAction` / `computeGapsAction` (cycle/manager/competency
  manage), `createExportDownloadTokenAction` (report export) — and no Employee
  screen exposes them.
- _Reachable pages not linked from navigation_: `/attendance/corrections`,
  `/attendance/days`, `/attendance/exceptions`, `/me/leave/new`,
  `/payroll/payslips/[id]`, `/payslips/[id]`, `/performance/team`. The
  attendance pages are linked from the `/attendance` header buttons;
  `/me/attendance/corrections` is linked from `/me/attendance`;
  `/me/leave/new` is linked from `/me/leave`; `/performance/team` redirects to
  `/403` at runtime for Employee (see below).

::: callout {type="note" title="Static vs runtime reachability"}
`coverage.mjs` takes the first permission token in a page file as the guard.
`/performance` and `/performance/team` therefore appear reachable statically
because they mention `hris.performance.cycle.read`, but their guards also
require `hris.performance.cycle.manage`/`calibrate` or
`hris.performance.assessment.manager`/`goal.manage`. A runtime audit with
`employee@example.com` confirms both render **403 Access denied**.
:::

## Reachable pages {#employee-pages-table}

::: table {#employee-pages-inventory caption="Every route reachable by the Employee role (runtime verified)"}

| Route                        | Guard / gate                                                                               | Access                 | Screen                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ---------------------- | ---------------------------------------- |
| `/dashboard`                 | session                                                                                    | nav                    | Personal dashboard fallback view         |
| `/me/profile`                | `hris.self.read` (+`hris.self.update` to edit)                                             | nav                    | Own identity summary + self-service form |
| `/me/attendance`             | session + own context; history needs `hris.attendance.read`, quota needs `hris.leave.read` | nav                    | Punch card, history, quota               |
| `/me/attendance/corrections` | session + own context (no permission token in page)                                        | link                   | Correction form + own correction list    |
| `/me/leave`                  | `hris.leave.read` (`hris.leave.request` for actions)                                       | nav                    | Leave balances + own requests            |
| `/me/leave/new`              | `hris.leave.request`                                                                       | link                   | Leave request form                       |
| `/me/payslips`               | `hris.payroll.payslip.read` **and** `hris.self.read`                                       | nav                    | Own payslips table                       |
| `/payroll/payslips`          | `hris.payroll.payslip.read`                                                                | nav                    | Payslips table scoped to own             |
| `/payroll/payslips/[id]`     | `hris.payroll.payslip.read` + own scope                                                    | link from table        | Payslip detail                           |
| `/payslips/[id]`             | `hris.payroll.payslip.read` + own scope                                                    | link from table/detail | Printable payslip                        |
| `/notifications`             | session (own user only)                                                                    | nav + bell             | Notification list                        |
| `/performance/my`            | `hris.performance.cycle.read`                                                              | nav                    | Goals, self assessment, peers, result    |
| `/performance/competency`    | `hris.competency.gap.read`                                                                 | nav                    | Gap results tab                          |
| `/performance/development`   | `hris.developmentplan.manage`                                                              | nav                    | Own development plans                    |
| `/performance/career`        | `hris.performance.cycle.read`                                                              | nav                    | Descriptive promotion readiness          |
| `/settings`                  | session                                                                                    | —                      | Redirects to `/settings/profile`         |
| `/settings/profile`          | session                                                                                    | nav                    | Account profile form                     |
| `/settings/password`         | session                                                                                    | nav                    | Change password                          |
| `/settings/appearance`       | session                                                                                    | nav                    | Theme, language, colour theme            |
| `/settings/security`         | session                                                                                    | nav                    | Two-factor authentication                |
| `/attendance`                | `hris.attendance.read`                                                                     | nav                    | Read-only sites/shifts/schedules         |
| `/attendance/days`           | `hris.attendance.read`                                                                     | link                   | Read-only attendance days                |
| `/attendance/corrections`    | `hris.attendance.read`                                                                     | link                   | Correction form + scoped list            |
| `/attendance/exceptions`     | `hris.attendance.read`                                                                     | link                   | Read-only exceptions                     |
| `/403`                       | none                                                                                       | redirect target        | Access denied page                       |

:::

Public and auth routes accessible to an unauthenticated or authenticated
browser are shared across roles: `/login`, `/forgot-password`,
`/reset-password`, `/verify-email`, `/two-factor` (challenge when 2FA is
enabled) and `/confirm-password` (recent-password confirmation). See
[Logging in](#login).

## Reachable actions {#employee-actions-table}

### Static token-matched server actions {#employee-static-actions}

::: table {#employee-static-actions-table caption="Server actions reported by the coverage CLI for Employee"}

| Action                        | File                                | Permission held                    | Triggered from              |
| ----------------------------- | ----------------------------------- | ---------------------------------- | --------------------------- |
| `submitLeaveAction`           | `src/lib/attendance/me-actions.ts`  | `hris.leave.request`               | `/me/leave/new` form        |
| `submitSelfAssessmentAction`  | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.self` | Self assessment dialog      |
| `submitPeerAssessmentAction`  | `src/lib/performance/ui-actions.ts` | `hris.performance.assessment.peer` | Peer review dialog          |
| `createDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Development plan dialog     |
| `updateDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Edit draft plan             |
| `submitDevelopmentPlanAction` | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Submit draft plan           |
| `closeDevelopmentPlanAction`  | `src/lib/performance/ui-actions.ts` | `hris.developmentplan.manage`      | Close active/completed plan |

:::

### Runtime-reachable own-scope actions and endpoints {#employee-runtime-actions}

Some actions intentionally have no permission token in the action wrapper
because they resolve the actor's own record and enforce `OWN` scope inside the
domain function (`authActionClient`). They are reachable for Employee:

::: table {#employee-own-actions-table caption="Own-scope actions and API endpoints callable by Employee"}

| Action / endpoint                         | File                                            | Scope / permission enforcement                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createCorrectionAction`                  | `src/lib/attendance/me-actions.ts`              | Signed-in actor; starts `ATTENDANCE_CORRECTION` workflow for own employee                                                                                                     |
| `cancelLeaveAction`                       | `src/lib/attendance/me-actions.ts`              | Own requester + `hris.leave.request`; `REASON_REQUIRED` when approved                                                                                                         |
| `updateSelfProfileAction`                 | `src/lib/people/ui-actions.ts`                  | `hris.self.update`; whitelist `EMPLOYMENT.self_service_fields`; `FIELD_RESTRICTED` otherwise                                                                                  |
| `updateProfileAction`                     | `src/lib/settings/actions.ts`                   | Signed-in account only (`authActionClient`); updates own User name/email/phone/jobTitle; `errors.emailInUse`; email change resets verification and sends a verification email |
| `markNotificationReadAction`              | `src/app/(app)/notifications/actions.ts`        | Own notification row only (`NOT_FOUND` otherwise)                                                                                                                             |
| `markAllNotificationsReadAction`          | `src/app/(app)/notifications/actions.ts`        | Own `SENT` notifications only                                                                                                                                                 |
| `setLocale`                               | `src/lib/i18n/locale-actions.ts`                | Any session; sets `locale` cookie                                                                                                                                             |
| `confirmPasswordAction`                   | `src/lib/auth/confirm-password-actions.ts`      | Any session; recent-password confirmation                                                                                                                                     |
| `POST /api/v1/attendance/check-in`        | `src/app/api/v1/attendance/check-in/route.ts`   | Own employee, `Idempotency-Key`, active employment, geofence/WFH/photo rules                                                                                                  |
| `POST /api/v1/attendance/check-out`       | `src/app/api/v1/attendance/check-out/route.ts`  | Same as check-in plus open check-in requirement                                                                                                                               |
| `POST /api/v1/leave/attachments`          | `src/app/api/v1/leave/attachments/route.ts`     | `hris.leave.request`; max 10 MB; allowed MIME types                                                                                                                           |
| `submitCorrection` (inline server action) | `src/app/(app)/attendance/corrections/page.tsx` | Signed-in actor; own employee through `createCorrection`                                                                                                                      |

:::

## Dashboard {#employee-screen-dashboard}

The Dashboard page checks `hris.identity.user.read`. Employee does not hold
that token, so the page renders the **personal fallback view** instead of the
user-statistics dashboard.

::: table {#employee-dashboard-fields caption="Dashboard personal view fields"}

| Region          | Content                                                                        | Notes                                             |
| --------------- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| Header          | **Dashboard** / "A quick view of your team and access." + **Profile** button   | Button links to `/settings/profile`               |
| Profile card    | Initials avatar, name, email, role badge (`Employee`), status badge (`Active`) | Seeded: Software Engineer, `employee@example.com` |
| Profile details | Job title (`Software Engineer`), phone (`—` when empty)                        | From user record                                  |
| Stat cards      | Role, Status, Security (`Disabled` until 2FA enabled)                          | Security reflects `twoFactorEnabled`              |
| Quick links     | **Profile**, **Password**, **Security**                                        | Link to settings pages                            |

:::

States: no empty state. The view never exposes user counts or other employees.
See [Logging in](#login) for sign-in and [the dashboard figure](#fig-employee-dashboard-en).

::: figure {#fig-employee-dashboard-mobile src="assets/en/mobile/dashboard.webp" alt="Mobile Employee dashboard with the personal profile card, role and status badges and stacked stat cards" caption="The same personal dashboard on the 390x844 mobile viewport"}

:::

## My profile {#employee-screen-profile}

`/me/profile` requires `hris.self.read`. The read-only summary is loaded from
your own employee record; the editable form appears only when
`hris.self.update` is held.

::: table {#employee-profile-summary-fields caption="My profile — read-only identity and employment summary"}

| Field             | Seeded value                      | Source                      |
| ----------------- | --------------------------------- | --------------------------- |
| Legal name        | Software Engineer                 | `Person.legalName`          |
| Employee code     | `STC-00008`                       | `Employee.employeeCode`     |
| Status            | Active                            | `Employee.status`           |
| Organization unit | Engineering                       | `Employment.orgUnit`        |
| Position          | Software Engineer                 | `Employment.position`       |
| Employment type   | Full Time                         | `Employment.employmentType` |
| Gender            | —                                 | `Person.gender`             |
| Start date        | 1 January 2024 (locale formatted) | `Employment.startDate`      |
| End date          | —                                 | `Employment.endDate`        |

:::

### Masked fields {#employee-profile-masked}

The page shows an alert **Some fields are masked for your role: …** listing
the masked fields: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan
number, Bank name, Bank account number, Bank account holder. Masked fields
render as `••••` placeholders and are not editable.

### Editable self-service fields {#employee-profile-editable}

The editable fields come from `EMPLOYMENT.self_service_fields`. The seed value
is `["phone", "address", "emergencyContact", "education", "photo"]`.
`SELF_PROFILE_SUPPORTED_FIELDS` renders only the fields present in the config;
`personalEmail`, `preferredName` and `maritalStatus` are hidden under the
seeded configuration.

::: table {#employee-profile-edit-fields caption="Self-service editable fields and validation"}

| Field group       | Inputs                                                               | Validation / behaviour                                   |
| ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Photo             | Read-only input showing **Photo available** / **Photo missing**      | Hint: "Photos are managed by HR and are read-only here." |
| Phone             | `phone` (tel)                                                        | Optional text, max 40; stored null when empty            |
| Address           | `addressLine`, `addressCity`, `addressProvince`, `addressPostalCode` | Optional text; max 200/120/120/20                        |
| Emergency contact | `emergencyName`, `emergencyPhone`                                    | Optional text; max 160/40                                |
| Education         | `educationSchool`, `educationLevel`, `educationYear`                 | Optional text; max 200/120/20                            |
| Save              | **Save changes** button (spinner while saving)                       | Toast "Profile updated."; form-level alert on failure    |

:::

States and errors: **No editable fields** alert when the config whitelist
yields no editable inputs; **You can view your profile, but your role does not
allow self-service edits** when `hris.self.update` is absent; **No employee
record linked** when the account has no employee record; restricted fields
return `FIELD_RESTRICTED`; validation failures show translated field errors.
Saving writes an `EMPLOYEE_UPDATED` audit diff.

::: figure {#fig-employee-profile-desktop src="assets/en/desktop/me-profile.webp" alt="My profile page showing the masked-fields alert, the read-only identity and employment summary and the editable details card with phone, address, emergency contact and education fields" caption="My profile combines a read-only HR summary with the whitelisted self-service form"}

:::

## My attendance {#employee-screen-attendance}

`/me/attendance` is the self-service punch screen. The page resolves your own
employee context (company/site timezone, today's date) and renders the punch
card, attendance history (when `hris.attendance.read`) and leave quota cards
(when `hris.leave.read`).

### Punch card fields {#employee-punch-fields}

::: table {#employee-punch-fields-table caption="Punch card fields and rules on /me/attendance"}

| Field / region       | Control                                                | Behaviour                                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today header         | Text + status badge                                    | `YYYY-MM-DD · Asia/Jakarta`; badge `Not punched`, `Pending` (events exist, day not computed) or a computed day status (`Present`, `Late`, `Absent`, `Leave`, `Holiday`, `Exception`, `Pending`) |
| Summary strip        | Check-in, Check-out, Worked, Late                      | Times formatted in the site/company timezone; minutes shown as `{count} min`                                                                                                                    |
| Work mode            | Select: **At office (WFO)** / **Work from home (WFH)** | WFH option disabled when `ATTENDANCE.wfh_enabled` is false (seed `true`)                                                                                                                        |
| Attendance photo     | File input (`image/jpeg,image/png`, `capture="user"`)  | Shown when `ATTENDANCE.photo_required` is true (seed `true`); required before punching; hint "A photo is required for this punch."                                                              |
| Latitude / Longitude | Text inputs (`inputMode=decimal`), WFO only            | Optional manual override; blank uses the browser's geolocation. Client validates latitude -90..90 and longitude -180..180 (`coordinatesError`)                                                  |
| Check-in button      | Primary button                                         | Disabled while pending or when an open check-in exists; calls `POST /api/v1/attendance/check-in`                                                                                                |
| Check-out button     | Outline button                                         | Disabled while pending or without an open check-in; calls `POST /api/v1/attendance/check-out`                                                                                                   |
| Shortcut buttons     | **Correction requests**, **My leave**                  | Link to `/me/attendance/corrections` and `/me/leave`                                                                                                                                            |
| Attendance history   | List of last 30 computed days                          | Each row: work date, day status badge, check-in, check-out, worked minutes; empty state "No attendance records yet"                                                                             |
| Leave quota          | Cards per leave balance                                | Leave type name, period year, Available/Entitlement/Used/Pending; empty state "No leave balances available."                                                                                    |

:::

### Punch rules {#employee-punch-rules}

- **Timezone**: resolved as site timezone → company timezone → tenant default
  → `Asia/Jakarta`. Punches are attributed to the work date in that timezone;
  an overnight shift (`crossesMidnight`) attributes early-morning punches to
  the previous work date when the local minute is at or before the shift end.
  The card shows `today` and the resolved timezone next to the Today title.
- **WFO geofence**: the site must have latitude and longitude (seed `STC HQ`,
  `-6.3047, 107.3`, radius `150 m`). Allowed distance is `radiusM + accuracyM`
  (device accuracy widens the radius). Missing geofence → `GEOFENCE_NOT_CONFIGURED`;
  outside radius → `OUTSIDE_GEOFENCE`.
- **WFH quota**: `ATTENDANCE.wfh_enabled` must be `true`; monthly distinct WFH
  days are counted from valid WFH events in the same work-date month, excluding
  the current work date. Quota is `ATTENDANCE.wfh_monthly_quota_days` (seed 4).
  Exceeding → `WFH_QUOTA_EXCEEDED`; disabled → `WFH_NOT_ELIGIBLE`. WFH stores
  `geofenceResult = NOT_APPLICABLE` and no site id.
- **Photo**: required when `photo_required` is true. MIME must be `image/jpeg`
  or `image/png`, non-empty and ≤ `DOCUMENTS.max_upload_mb` (seed 10 MB);
  stored as a Document typed `ATTENDANCE_PHOTO`. Missing photo →
  `CAMERA_PERMISSION_REQUIRED`; wrong type/too large → `VALIDATION_FAILED`.
- **Check-out**: requires the latest event of the work date to be a check-in;
  otherwise `NO_OPEN_CHECK_IN`. Duplicate same-type punch at the same instant
  returns `CONFLICT_STATE` unless the same `Idempotency-Key` replays the stored
  result. Inactive employment returns `EMPLOYMENT_INACTIVE`.
- **Idempotency**: the button generates a `client_request_id` and sends it as
  the `Idempotency-Key` header; retries with the same key replay the response,
  a changed payload returns `IDEMPOTENCY_CONFLICT`.

::: callout {type="warning" title="Location and camera permissions"}
The browser must allow camera capture for the photo input and geolocation
unless you enter coordinates manually. If geolocation is blocked, enter both
latitude and longitude; entering only one or an out-of-range value shows
**Enter a valid latitude (-90 to 90) and longitude (-180 to 180).**
:::

### Attendance states {#employee-attendance-states}

::: table {#employee-attendance-state-table caption="Visible states on the attendance screen"}

| State            | Where                | Appearance                                                              |
| ---------------- | -------------------- | ----------------------------------------------------------------------- |
| Not punched      | Today badge          | Outline badge, no day row or events                                     |
| Pending          | Today badge          | Events exist but the day has not been computed                          |
| Computed day     | Today badge, history | `PRESENT`, `LATE`, `ABSENT`, `LEAVE`, `HOLIDAY`, `EXCEPTION`, `PENDING` |
| Open check-in    | Buttons              | Check-in disabled, check-out enabled                                    |
| No open check-in | Buttons              | Check-in enabled, check-out disabled                                    |
| Submitting       | Buttons              | Spinner and "Checking in…" / "Checking out…"                            |
| Success          | Toast                | "Checked in." / "Checked out."; card refreshes                          |
| Error            | Form alert           | Translated message from the error code table                            |
| No employee      | Whole page           | "No employee record linked" empty state                                 |

:::

::: figure {#fig-employee-attendance-desktop src="assets/en/desktop/me-attendance.webp" alt="My attendance page with the Today punch card showing work mode, attendance photo, latitude and longitude fields, check-in and check-out buttons, empty attendance history and three leave quota cards" caption="The desktop punch card, history and leave quota on /me/attendance"}

:::

::: figure {#fig-employee-attendance-mobile src="assets/en/mobile/me-attendance.webp" alt="Mobile My attendance screen with the Today card stacked for thumb use, photo and work mode fields and check-in and check-out buttons full width" caption="Mobile-first attendance capture: the punch card stacks controls full width at 390x844"}

:::

## Attendance corrections {#employee-screen-attendance-corrections}

`/me/attendance/corrections` is linked from the punch card and the quota
section. The page has no permission token in its source; it requires a session
and resolves your own employee context before rendering the form and your own
correction list (last 50).

::: table {#employee-correction-form-fields caption="Attendance correction form fields"}

| Field               | Control                | Rules                                                                                                                                                                |
| ------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Work date           | Date input             | Required `YYYY-MM-DD`; must not be in the future (`VALIDATION_FAILED`); must be within `ATTENDANCE.correction_window_days` (seed 7) else `CORRECTION_WINDOW_EXPIRED` |
| Correction type     | Select                 | `MISSING_IN` (Missing check-in), `MISSING_OUT` (Missing check-out), `WRONG_TIME` (Wrong time)                                                                        |
| Proposed punch time | `datetime-local` input | Required; sent as ISO instant                                                                                                                                        |
| Reason              | Textarea               | Required, max 2000 characters                                                                                                                                        |
| Submit              | **Submit correction**  | Spinner while pending; success toast "Correction request submitted."                                                                                                 |

:::

List columns: Work date, Type, Status (`PENDING`, `APPROVED`, `REJECTED`,
`RETURNED`, `CANCELLED`), Reason (truncated). Empty state: "No correction
requests yet." Duplicate pending correction for the same date and type returns
`CORRECTION_ALREADY_EXISTS`. Linking an open missing-punch exception moves it
to `PENDING`. Submitting starts the `ATTENDANCE_CORRECTION` workflow and writes
`ATTENDANCE_CORRECTION_REQUESTED`.

The legacy `/attendance/corrections` page (reachable from Attendance) exposes
the same fields as a plain form posting to the inline `submitCorrection`
action; it redirects back with `?submitted=1` or `?error=<CODE>` and lists
corrections in scope (own only). See
[the legacy correction screen](#employee-screen-attendance-admin).

::: figure {#fig-employee-corrections-mobile src="assets/en/mobile/me-attendance-corrections.webp" alt="Mobile Attendance corrections page showing the correction request form with work date, correction type, proposed punch time and reason fields and the empty correction history below" caption="Attendance corrections is usable on mobile for on-the-go missing punch reports"}

:::

## My leave {#employee-screen-leave}

`/me/leave` requires `hris.leave.read`. It shows leave balances, your own leave
requests (last 50) and the **Request leave** action when `hris.leave.request`
is held.

### Leave balance cards {#employee-leave-balances}

Each card shows the leave type name, `Period {year}`, **Available**
(prominent), **Entitlement**, **Used**, **Pending**, and conditionally
**Carried forward** and **Expiring** when greater than zero. Seeded balances
for 2026: Annual Leave 12 available / 12 entitlement; Sick Leave 0; Unpaid
Leave 0.

### Leave request list {#employee-leave-requests}

Each row shows leave type, status badge (`DRAFT`, `SUBMITTED`, `IN_REVIEW`,
`APPROVED`, `REJECTED`, `RETURNED`, `COMPLETED`, `CANCELLED`), date range
`start → end · N day(s)`, and the reason. A **Cancel request** button appears
when you hold `hris.leave.request` (or `hris.leave.override`) and the status
is not `CANCELLED` or `REJECTED`.

The cancel dialog contains: title **Cancel this leave request?**, description
that the request will be cancelled and reserved balance released, a **Reason**
textarea (required when the request is `APPROVED` or `COMPLETED`, optional
otherwise), buttons **Keep request** and **Cancel leave**. Validation:
empty reason on an approved request shows **A reason is required to cancel an
approved leave request.** Success toast: "Leave request cancelled."

States: empty balances (**No leave balances available.**), empty requests
(**No leave requests yet** with helper "Submit a leave request to see it
here." and a **Request leave** button), no employee record (empty state), and
per-action error alerts.

::: figure {#fig-employee-leave-desktop src="assets/en/desktop/me-leave.webp" alt="My leave page showing three leave balance cards for Annual Leave, Sick Leave and Unpaid Leave and the empty leave requests state with a Request leave button" caption="My leave lists balances and own requests with cancel actions when eligible"}

:::

## Request leave {#employee-screen-leave-new}

`/me/leave/new` requires `hris.leave.request`. The form previews the quota
impact before submission.

::: table {#employee-leave-form-fields caption="Leave request form fields and rules"}

| Field        | Control                                   | Rules                                                                                                                                                                                                            |
| ------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leave type   | Select                                    | Active leave types visible to the employee: Annual Leave (`ANNUAL`), Sick Leave (`SICK`), Unpaid Leave (`UNPAID`). Inactive type → `LEAVE_TYPE_INACTIVE`; ineligible employment type → `LEAVE_TYPE_NOT_ELIGIBLE` |
| Start date   | Date                                      | Required; `YYYY-MM-DD`; must be on or before end date (`dateRange`)                                                                                                                                              |
| End date     | Date                                      | Required; range must be ≤ 366 calendar days; backdating allowed when `LEAVE.allow_backdated` is not false (seed `true`)                                                                                          |
| Half day     | Checkbox (DAY unit only)                  | Only valid on a single working day (`halfDay` = 0.5 day)                                                                                                                                                         |
| Hours        | Number input (HOUR unit only)             | 0–24 in 0.25 steps; HOUR leave is single-day and days = hours / 8; no HOUR type is seeded                                                                                                                        |
| Reason       | Textarea                                  | Required, max 1000 characters                                                                                                                                                                                    |
| Attachment   | File input                                | Accepts `.pdf`, PNG, JPEG, `.docx`, `.xlsx`, `.txt`; optional unless required by the leave type/day count                                                                                                        |
| Quota impact | Preview panel                             | Shows estimated days, available-after, insufficient warning, or "No balance record for this leave type."                                                                                                         |
| Submit       | **Submit request** / **Back to my leave** | Spinner while submitting or uploading; toast "Leave request submitted." then redirects to `/me/leave`                                                                                                            |

:::

### Leave calculation and attachment rules {#employee-leave-rules}

- Working days are counted over `EMPLOYMENT.working_week` (seed `[1,2,3,4,5]`,
  Monday–Friday) excluding `ATTENDANCE.holidays` (seed `[]`). A range with no
  working days fails with `NO_WORKING_DAYS`.
- Balance is enforced only for leave types with an annual quota (`ANNUAL`,
  quota 12). `SICK` and `UNPAID` have `annualQuota = null`, so balance is not
  enforced; their cards show 0 entitlement.
- **SICK attachment rule**: `SICK.expiryPolicy.attachmentRequiredOverDays = 2`
  overrides `requiresAttachment`; an attachment is required when the computed
  days exceed 2. The hint changes to **This request requires an attachment for
  the selected dates.** Missing attachment on submit returns
  `ATTACHMENT_REQUIRED`.
- Attachment upload runs first via `POST /api/v1/leave/attachments` with an
  `Idempotency-Key`; allowed MIME types are PDF, PNG, JPEG, plain text, DOCX and
  XLSX; file must be non-empty and at most `DOCUMENTS.max_upload_mb` (10 MB,
  seed). Upload errors: `VALIDATION_FAILED` (file required/too large/type),
  `DOCUMENT_TYPE_NOT_ALLOWED` if the `OTHER` document type is missing.
- Overlap check rejects dates overlapping an existing request in
  `SUBMITTED`, `IN_REVIEW`, `RETURNED`, `APPROVED` or `COMPLETED` with
  `LEAVE_OVERLAP`.
- Submission reserves the balance, writes audit `LEAVE_REQUESTED`, starts the
  `LEAVE_REQUEST` workflow (seed tiers: `MANAGER` then `HRD`) and notifies you
  and the first-step approvers with template `leave.submitted`.
- Preview messages: **Estimated days: {days}**, **Available after request:
  {available}**, **Requested days exceed available balance ({available}).**,
  **Select a valid date range to preview the quota impact.**, **No balance
  record for this leave type.**

States: no active leave types → **No leave types available**; no employee →
**No employee record linked**; all validation errors appear under their field
and server errors in the form alert via
`attendance.errors.<CODE>`.

::: figure {#fig-employee-leave-new-desktop src="assets/en/desktop/me-leave-new.webp" alt="Request leave form with leave type selector showing Annual Leave, Sick Leave and Unpaid Leave, start and end date inputs, half day checkbox, reason textarea, attachment upload and quota impact preview" caption="The leave request form previews the quota impact and warns when an attachment is required"}

:::

## My payslips and payslip list {#employee-screen-payslips}

`/me/payslips` requires both `hris.payroll.payslip.read` and `hris.self.read`;
`/payroll/payslips` requires `hris.payroll.payslip.read`. Both call
`listPayslips`, which restricts the own scope to your employee id. `/me/payslips`
hides the Company column.

::: table {#employee-payslips-columns caption="Payslips table columns"}

| Column      | Content                                                           |
| ----------- | ----------------------------------------------------------------- |
| Payslip     | `payslipNumber` or `—`                                            |
| Employee    | `employeeCode — legal name`                                       |
| Period      | Period month formatted for the locale                             |
| Company     | Shown on `/payroll/payslips` only                                 |
| Status      | Badge (`GENERATED`, `ISSUED`, `PAID`, `FAILED`, `REVOKED`)        |
| Gross / Net | Money formatted in company currency; `••••` if masked             |
| Actions     | **View** → `/payroll/payslips/[id]`; **Print** → `/payslips/[id]` |

:::

Amounts are **unmasked for your own payslips** because `OWN` scope counts as
personal payslip scope (`hasPersonalPayslipScope`), even though the role does
not hold `hris.salary.view`. A **Payslip amounts are masked for your role**
notice appears only when some rows are masked. Empty state: **No payslips
yet** with helper "Your payslips will appear here after payroll is finalized."
No payslips are seeded, so the employee demo account sees the empty state
until a payroll run is finalized.

::: figure {#fig-employee-payslips-desktop src="assets/en/desktop/me-payslips.webp" alt="My payslips page showing the title, description and empty state stating that payslips will appear after payroll is finalized" caption="My payslips is empty in the seeded demo until a payroll run is finalized"}

:::

## Payslip detail and printable view {#employee-screen-payslip-detail}

`/payroll/payslips/[id]` requires `hris.payroll.payslip.read` and passes the
own-scope check in `getPayslip`. Another employee's payslip returns
`FORBIDDEN_SCOPE` → `/403`; a missing id returns `NOT_FOUND` → 404 page.
Viewing writes audit `PAYSLIP_ACCESSED` (marked sensitive).

Fields: title **Payslip {number}**, employee code and name, period, payslip
number, status, gross, net, issued/paid timestamps (when present), deductions
table (component code and amount), masked notice only when masked. Actions:
**Back to payslips**, **Printable view** (`/payslips/[id]`), and **Download
document** only when a document exists and `hris.document.read` is held (not
for Employee).

`/payslips/[id]` is the printable payslip page: company name, period,
payslip number, employee, status, gross, deduction rows and net, plus
**Back to payslip** and **Print** (`window.print()`). Print styles hide the
action buttons and use full width. Masked values show `••••` with the masked
notice. See also the payroll section in
[the workflows chapter](#employee-workflow-payslip).

## Notifications {#employee-screen-notifications}

`/notifications` lists the signed-in user's notification messages (`tenantId`

- `userId`), newest first, with cursor pagination (50 per page).

::: table {#employee-notifications-fields caption="Notification page controls and row fields"}

| Region         | Content                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Header         | **Notifications**, description, filter group (**All** / **Unread only**), **Mark all read** button (disabled when unread count is 0) |
| Row            | Subject (or "Notification"), unread/read badge, body (or "No message content."), created timestamp                                   |
| Unread row     | Left accent border, muted background, **Mark read** button                                                                           |
| Footer         | "{count} notifications" and Previous/Next pagination links                                                                           |
| Empty (all)    | **No notifications** / "You're all caught up. New alerts will appear here." + **Back to dashboard**                                  |
| Empty (unread) | **No unread notifications** / "You have read every notification." + **Show all notifications**                                       |

:::

Actions: `markNotificationReadAction` marks one own message `SENT → READ`
(another user's id returns `NOT_FOUND`; a message not in `SENT` returns
`CONFLICT_STATE`); `markAllNotificationsReadAction` marks all own `SENT`
messages read. Success toasts: "Notification marked as read." / "All
notifications marked as read." The sidebar bell shows the unread badge capped
at `99+`. Unread count is hidden for the Employee demo because no
notifications are seeded (empty state).

## My performance {#employee-screen-performance-my}

`/performance/my` requires `hris.performance.cycle.read`. Only published
cycles are listed (`includeDraft: false`); the demo seed has no performance
cycles, so the page shows **No published cycles** with helper "Your performance
cycle will appear here once HRD publishes it." and a **Back to dashboard**
button.

When a cycle is published, the page renders a cycle selector and tabs:
**Goals**, **Self assessment** (when `assessment.self`), **Peer reviews** (when
`assessment.peer`) and **Result**.

::: table {#employee-performance-my-fields caption="My performance tabs, fields and rules"}

| Tab             | Content                                                           | Behaviour / rules                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Goals           | Goals for the selected cycle with title, weight, unit and version | Read-only for Employee (no `goal.manage`)                                                                                                                               |
| Self assessment | **Submit self assessment** / **Continue self assessment** dialog  | Scores per goal criterion within `1..ratingScale`; comments textarea; defaults to score 1; only editable while the cycle status is `IN_PROGRESS`; submitted scores lock |
| Peer reviews    | Assigned peer reviews for the cycle                               | Only visible when you are assigned as reviewer; `submitPeerAssessmentAction`                                                                                            |
| Result          | Final, calibrated or weighted rating and band                     | Manager scores are hidden; aggregate rating shown; **Result not available yet** until manager assessment is aggregated                                                  |

:::

Errors: `ASSESSMENT_WINDOW_CLOSED` when the cycle is not `IN_PROGRESS`;
`SCORE_OUT_OF_RANGE` for scores outside the rating scale;
`WEIGHT_CONFIG_INVALID` when weights do not sum to 100; `CONFLICT_STATE` when
submitted scores are overwritten; `FORBIDDEN_SCOPE` for a peer review you are
not assigned to; `SELF_APPROVAL_FORBIDDEN` does not apply to assessments.
Submitting a self assessment writes audit `SELF_ASSESSMENT_SUBMITTED`; when
self, manager and assigned peers have submitted, reviews auto-aggregate.

::: figure {#fig-employee-performance-desktop src="assets/en/desktop/performance-my.webp" alt="My performance page showing the empty state No published cycles with a Back to dashboard button" caption="My performance is empty in the seeded demo until HRD publishes a cycle"}

:::

## Competency {#employee-screen-competency}

`/performance/competency` requires at least one of `hris.competency.gap.read`,
`hris.competency.framework.manage` or `hris.competency.mapping.manage`. The
Employee role holds only `hris.competency.gap.read`, so the only tab shown is
**Gap results**; **Frameworks** and **Mappings** tabs and the **Compute gaps**
action are hidden (compute also requires mapping manage or manager assessment).

The gap results card lists competencies with gap status (`OPEN`,
`ACKNOWLEDGED`, `RESOLVED`) scoped to your own employee record. Empty state:
**No competency gaps yet** / "Compute gaps after mapping competencies to
positions." No gaps are seeded.

::: figure {#fig-employee-competency-desktop src="assets/en/desktop/performance-competency.webp" alt="Competency page with only the Gap results tab active and an empty competency gaps card" caption="Employee sees only the read-only Gap results tab on the competency page"}

:::

## Development plans {#employee-screen-development}

`/performance/development` requires `hris.developmentplan.manage`. Lists
development plans in your scope (own employee only) with columns Employee,
Status, Items, Cycle and Actions. Statuses: `DRAFT`, `ACTIVE`, `COMPLETED`,
`CLOSED`; a draft with a workflow instance shows a **Pending approval** badge.

::: table {#employee-development-dialogs caption="Development plan dialogs and fields"}

| Dialog               | Fields                                                                                                                                                                                               | Rules                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| New development plan | Employee (defaults to you; OWN scope limits options to self), Cycle (optional; none seeded), Items: **Action**, **Type**, **Target date** (required), **Success measure**, **Competency** (optional) | At least one item; target date required per item; competency must exist; `VALIDATION_FAILED` otherwise                                  |
| Edit (draft)         | Same item fields; plan must be `DRAFT` or `ACTIVE` (completed/closed returns `CONFLICT_STATE`)                                                                                                       | Audit `DEVELOPMENT_PLAN_UPDATED`                                                                                                        |
| Submit               | Confirmation dialog **Submit development plan**; only `DRAFT` plans; a rejected/cancelled workflow can resubmit                                                                                      | Starts `DEVELOPMENT_PLAN` workflow; notifies you and primary manager (`development.plan.submitted`); audit `DEVELOPMENT_PLAN_SUBMITTED` |
| Close                | **Evaluation note** textarea; only `ACTIVE` → `COMPLETED` → `CLOSED`                                                                                                                                 | `CONFLICT_STATE` for other statuses; notifies you (`development.plan.closed`); audit `DEVELOPMENT_PLAN_CLOSED`                          |

:::

Creating writes `DEVELOPMENT_PLAN_CREATED`. Empty state: **No development
plans yet** / "Create a development plan to track growth actions." with a
**New plan** action. Errors surface as translated messages such as
`FORBIDDEN_SCOPE` (outside own scope), `CONFLICT_STATE` and
`VALIDATION_FAILED`.

::: figure {#fig-employee-development-desktop src="assets/en/desktop/performance-development.webp" alt="Development plans page with the New plan button and the empty state No development plans yet" caption="Development plans starts empty for the seeded Employee account"}

:::

## Career {#employee-screen-career}

`/performance/career` requires `hris.performance.cycle.read` (or
`hris.careerpath.manage`, which Employee does not hold). The page shows the
**Promotion readiness** card for your own employee and the **Career paths**
card.

Readiness fields: status badge (`Ready`, `Not ready`, `Insufficient data`;
seeded: **Insufficient data**), **Descriptive only — never triggers
promotion.**, **Position** (Software Engineer), **Performance rating** (`—` /
missing data), **Tenure (years)** (about 2.99 for the seeded start date),
**Open development plans** (0), **Missing data** list (Performance rating,
Competency gaps), readiness criteria and failed criteria when present. The
**Career paths** card is empty (**No career paths yet**) because no paths are
seeded and no manage dialog is shown for Employee. Employee selector is hidden
when only yourself is in scope.

::: figure {#fig-employee-career-desktop src="assets/en/desktop/performance-career.webp" alt="Career page showing promotion readiness as Insufficient data with position Software Engineer, tenure, zero open development plans and missing data Performance rating and Competency gaps, plus the empty career paths card" caption="Career readiness is descriptive only and lists missing data instead of inventing a rating"}

:::

## Settings profile {#employee-screen-settings-profile}

`/settings` redirects to `/settings/profile`. The settings layout renders the
**Settings** heading, description and side navigation (Profile, Password,
Appearance, Security). The Profile form edits the Better Auth user record:

::: table {#employee-settings-profile-fields caption="Settings → Profile fields and validation"}

| Field        | Validation                                 | Notes                                                                                                                   |
| ------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Name         | 2–120 characters (`validation.nameLength`) | Required                                                                                                                |
| Email        | Valid email; lowercased on save            | Changing it sets `emailVerified=false` and sends a verification email; another user's email returns `errors.emailInUse` |
| Phone        | Optional, max 40                           | Empty becomes null                                                                                                      |
| Job title    | Optional, max 120                          | Empty becomes null                                                                                                      |
| Save profile | —                                          | Toast "Profile updated."; errors in form alert                                                                          |

:::

The form submits to `updateProfileAction` (`authActionClient`; no permission
token beyond the signed-in session; the action updates only the actor's own
`User` row, returns `errors.emailInUse` on a duplicate email and sends a
verification email when the email changes). This form is separate from the HR
self-service profile on `/me/profile`: it changes the login/account display
fields, not the employee master record.

## Settings password {#employee-screen-settings-password}

Fields: **Current password** (required), **New password** (8–128 characters),
**Confirm new password** (must match). Submit **Update password** calls Better
Auth `changePassword` with `revokeOtherSessions: true` (other sessions are
signed out). Success toast: "Password updated." Wrong current password shows
**Your password is incorrect.** Validation messages: required, password length
(8–128), passwords do not match.

## Settings appearance {#employee-screen-settings-appearance}

Immediate-apply controls without a save button: **Theme** toggle
(Light/Dark/System), **Language** select (English / Bahasa Indonesia — writes
the `locale` cookie through `setLocale` and refreshes), and **Color theme**
grid of generated palettes (default Stripe; all options from
`COLOR_THEME_OPTIONS`, including AMOLED, Aura, Catppuccin, Dracula, GitHub,
Gruvbox, Nord, One Dark, Solarized, Tokyo Night, Vercel and others). Theme and
colour theme are stored client-side and fixed to `light` / `default` for manual
screenshots.

## Settings security {#employee-screen-settings-security}

Shows **Two-factor authentication** with status badge **Disabled** (seed) or
**Enabled** and a single action: **Enable 2FA** or **Disable 2FA**.

Enable dialog: step 1 asks **Confirm your password.** (wrong password →
**Your password is incorrect.**); step 2 shows a QR code (TOTP, 6 digits, 30
second period), the label "Scan this QR code with your authenticator app.",
10 backup codes (10 characters each, single use), and a 6-digit code input
plus **Verify code**. Success toast: "Two-factor authentication enabled.";
status badge refreshes. Disable dialog asks for the password and shows toast
"Two-factor authentication disabled." Invalid code shows the server error /
**That code is invalid.** After enabling, the next sign-in redirects to
`/two-factor` for the TOTP or backup-code challenge.

::: figure {#fig-employee-security-desktop src="assets/en/desktop/settings-security.webp" alt="Settings Security page showing Two-factor authentication with a Disabled badge and an Enable 2FA button" caption="Two-factor authentication starts disabled for the seeded Employee account"}

:::

## Attendance administration (read-only) {#employee-screen-attendance-admin}

Because `hris.attendance.read` is granted and the scope is `OWN`, the Employee
can open the attendance area in a read-only capacity. All manage buttons
(site/shift/schedule create or archive) are hidden and lists are limited to
your scope.

::: table {#employee-attendance-admin-pages caption="Attendance pages reachable by Employee"}

| Page                      | Tabs / content                                                                                                                       | Employee view                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/attendance`             | Tabs **Sites**, **Shifts**, **Schedules**; header buttons **Attendance days**, **Attendance corrections**, **Attendance exceptions** | Sites table shows the seeded `STC HQ` site with timezone and geofence (`-6.30470, 107.30000 · 150 m`); no create/edit controls                        |
| `/attendance/days`        | Filter form (Employee ID, From, To, Status) + table                                                                                  | Own attendance days only; empty state **No attendance days found.**                                                                                   |
| `/attendance/corrections` | Inline correction form + **Correction requests** table                                                                               | Submit own correction; list scoped to own; `?submitted=1` or `?error=<CODE>` alert                                                                    |
| `/attendance/exceptions`  | Filter form (Employee ID, Work date, Status) + table                                                                                 | Own missing-punch exceptions only; empty state **No attendance exceptions found** / "Missing punch exceptions appear here when the job detects them." |

:::

Invalid filter values show **Check the entered values and try again.**
(`VALIDATION_FAILED`); an invalid status filter sets `errorCode` before
querying. These pages are secondary entry points; the primary self-service
screens remain `/me/attendance` and `/me/attendance/corrections`.

::: figure {#fig-employee-attendance-admin-desktop src="assets/en/desktop/attendance-admin.webp" alt="Attendance administration page in read-only mode showing the Sites tab with the seeded STC HQ site, timezone Asia/Jakarta and 150 metre geofence, and tabs for Shifts and Schedules" caption="The Employee sees the attendance admin pages read-only with own-scope data"}

:::

## Out-of-scope routes and 403 {#employee-screen-403}

The following routes render **403 Access denied** (title "Access denied",
description "You do not have permission to view this page." and a **Back to
dashboard** button) when requested by the Employee role:

::: table {#employee-403-routes caption="Routes denied to the Employee role"}

| Area                             | Denied routes                                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| People                           | `/people`, `/people/new`, `/people/[id]` (all tabs including timeline, documents, onboarding)                                                              |
| Organisation                     | `/organization`                                                                                                                                            |
| Approvals                        | `/approvals`, `/approvals/[id]`                                                                                                                            |
| Payroll admin                    | `/payroll`, `/payroll/adjustments`, `/payroll/runs/[id]`                                                                                                   |
| Attendance approvals/corrections | `/corrections/[correctionId]/decision`, `/corrections/bulk`                                                                                                |
| Hiring                           | `/hiring/vacancies`, `/hiring/vacancies/[id]`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/candidates/[id]`, `/hiring/interviews`, `/hiring/offers` |
| Performance admin                | `/performance`, `/performance/cycles/[id]`, `/performance/team`                                                                                            |
| Reports & exports                | `/reports`, `/reports/[key]`, `/exports`                                                                                                                   |
| Administration                   | `/admin/users`, `/admin/roles`, `/admin/roles/[id]`, `/admin/access`, `/admin/audit`                                                                       |

:::

Other out-of-scope behaviours:

- **Documents and timeline**: there is no employee self-service documents or
  timeline screen. `/people/[id]?tab=timeline` and `?tab=documents` require
  `hris.employee.read` (and the documents tab also `hris.document.read`), so
  the Employee only ever sees `/403` there. Your own attendance photos and
  leave attachments are stored as documents but are not exposed through a
  document browser for this role.
- **Other employees' records**: `/payroll/payslips/<other-id>` and
  `/payslips/<other-id>` pass the permission check but fail the own-scope
  check (`FORBIDDEN_SCOPE` → `/403`); a non-existent id returns the 404 page.
- **Unknown payslip id**: `/payslips/<unknown>` and
  `/payroll/payslips/<unknown>` render the 404 page ("Page not found").
- **Unknown cycle id**: `/performance/my?cycleId=<unknown>` redirects to
  `/403`.

## Complete cannot-do list {#employee-cannot-do}

::: table {#employee-cannot-do-table caption="Actions the Employee role cannot perform and the protecting rule"}

| Attempt                                               | Result                                                             | Protecting rule                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| View another employee                                 | `/403`                                                             | `hris.employee.read` missing; own scope                                                   |
| View another employee's payslip                       | `/403`                                                             | `FORBIDDEN_SCOPE` in `getPayslip`                                                         |
| View /people timeline or documents                    | `/403`                                                             | `hris.employee.read` / `hris.document.read` missing                                       |
| Approve leave/correction                              | `/403` on approvals routes; actions reject with `errors.forbidden` | `hris.leave.approve` / `hris.attendance.correction.approve` missing                       |
| Approve own review                                    | `SELF_APPROVAL_FORBIDDEN`                                          | Workflow decision guard                                                                   |
| Manage attendance sites, shifts, schedules            | Controls hidden; API returns 403                                   | `hris.attendance.*.manage` missing                                                        |
| Manage users/roles/scopes/audit                       | `/403`                                                             | `hris.identity.*`, `hris.audit.read` missing                                              |
| View reports or create exports                        | `/403`                                                             | `hris.report.view` / `hris.report.export` missing                                         |
| Manage hiring vacancies/candidates/offers             | `/403`                                                             | `hris.hiring.*` missing                                                                   |
| Manage performance cycles/team reviews                | `/403`                                                             | `hris.performance.cycle.manage`, `calibrate`, `assessment.manager`, `goal.manage` missing |
| Manage competency frameworks/mappings or compute gaps | Tabs/button hidden; API rejects                                    | `hris.competency.framework.manage` / `mapping.manage` missing                             |
| Manage career paths                                   | Create/edit hidden; API rejects                                    | `hris.careerpath.manage` missing                                                          |
| Upload HR documents / download payslip document       | Button hidden; API rejects                                         | `hris.document.upload` / `hris.document.read` missing                                     |
| Modify statutory or bank fields                       | `FIELD_RESTRICTED`                                                 | Self-service field whitelist                                                              |
| View salary for other employees                       | `/403` / masked                                                    | `OWN` scope + no `hris.salary.view`                                                       |
| Change security checks or disable approval            | Not available                                                      | No admin tokens                                                                           |
| Delete own account from UI                            | No delete-account UI on Employee security page                     | Only two-factor controls are rendered                                                     |

:::
