# Screen and field reference {#manager-screens}

This chapter documents every screen, dialog and state reachable by `HRIS-ROLE-007`, including coverage-omitted pages. Labels are the exact interface strings for the English manual; the Indonesian manual uses the equivalent localized strings. Each screen lists its route, guard, navigation entry, fields, states and actions. Fields that are masked show `••••` and are listed in the role's masked-fields alert.

## Dashboard {#mgr-screen-dashboard}

**Route** `/dashboard` · **Guard** authenticated session (page checks `hris.identity.user.read` and falls back when absent) · **Navigation** Home → Dashboard.
**Fields.** Page header **Dashboard** with description **A quick view of your team and access.** and action **Profile**. Profile card: avatar initials `EM`, label **Profile**, display name **Engineering Manager**, email `manager@example.com`, badges **Manager** and **Active**; grid rows **Job title** `Engineering Manager` and **Phone** `—`. Summary cards **Role** `Manager`, **Status** `Active` and **Security** `Disabled`. Shortcut buttons **Profile**, **Password** and **Security** link to `/settings/profile`, `/settings/password` and `/settings/security`.
**States.** Loading: app skeleton (`src/app/(app)/loading.tsx`). Empty: not applicable. Error: app error boundary **Something went wrong** with **Try again**. 403: not applicable. Disabled: not applicable. The full user-statistics dashboard is hidden because the role lacks `hris.identity.user.read`.
**Actions.** Navigation to settings only; no record mutations.

::: figure {#fig-mgr-screen-dashboard src="assets/screenshots/en/desktop/dashboard.webp" alt="Manager dashboard showing the sidebar, the Engineering Manager profile card and the role, status and security cards with settings shortcuts" caption="Manager dashboard personal fallback"}
:::

## Employee directory {#mgr-screen-directory}

**Route** `/people` · **Guard** `hris.employee.read` · **Navigation** People → Directory.
**Fields.** Filters: **Search** (`#people-search`, placeholder **Code, name or email**), **Organization unit** select (default **All organization units**; options **All organization units**, `ENG · Engineering`, `PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`, `PRODUCT_TEAM · Product Team`), **Status** select (default **All statuses**; options **Preboarding**, **Probation**, **Active**, **Notice period**, **Terminated**, **Archived**), buttons **Apply** and **Clear**. Table columns **Employee code**, **Legal name**, **Organization unit**, **Position**, **Status**. Seeded row: `STC-00008`, link **Software Engineer**, `Engineering`, `Software Engineer`, **Active**. Footer **Showing 1 rows**, pagination **Previous**, `1`, **Next** (both disabled with one page).
**States.** Loading: people loading skeleton. Empty: **No employees found** / **Employees matching your filters will appear here.** Invalid cursor: **The page cursor was invalid. Showing the first page instead.** Error: people error boundary **Something went wrong**. 403: missing `hris.employee.read`; direct visit redirects `/403`.
**Actions.** Legal name opens `/people/[id]`; filters are GET query parameters; no create or edit button because `hris.employee.create` and `hris.employee.update` are absent.

::: figure {#fig-mgr-screen-directory src="assets/screenshots/en/desktop/directory.webp" alt="Employee directory with Search, Organization unit and Status filters above a one-row table listing STC-00008 Software Engineer in Engineering" caption="Employee directory scoped to the single direct report"}
:::

## Employee detail (direct report) {#mgr-screen-person}

**Route** `/people/[id]` · **Guard** `hris.employee.read` plus in-scope check · **Reached from** directory legal name.
**Fields.** Header legal name `Software Engineer`, meta **STC-00008 · Active**, **Back to directory**. Masked alert **Some fields are masked for your role: Date of birth, Gender, Photo document, Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education, NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** Tabs **Profile**, **Timeline**, **Documents**, **Onboarding**. Profile cards: **Identity** (Legal name, Preferred name, Date of birth, Gender, Photo document); **Contact and family** (Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education); **Statutory** (NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number); **Bank** (Bank name, Bank account number, Bank account holder); **Employment** (Employee code, Status, Organization unit, Position, Employment type, Start date, End date, Contract end date, Probation end date); **Reporting lines** table columns **Manager**, **Type**, **From**, **To**, **Note** with row `Engineering Manager`, `Primary`, `Jan 1, 2024`, `—`, `—`.
**States.** Loading: detail loading skeleton. Profile visible values: Legal name `Software Engineer`, Preferred name `—`, Employee code `STC-00008`, Status **Active**, Organization unit `ENG · Engineering`, Position `Software Engineer`, Employment type `—`, Start date `Jan 1, 2024`, other dates `—`; masked fields render `••••`. Timeline: **No timeline entries** / **Employment events will appear here after they are created.** Documents and Onboarding tab URLs redirect `/403` (`hris.document.read` / `hris.onboarding.read` absent). Unknown id 404; out-of-scope or own id `/403`.
**Actions.** Read-only; no Edit button (`hris.employee.update` absent), no Create event (`hris.event.create` absent), no document upload or onboarding controls.

## Attendance administration {#mgr-screen-attendance}

**Route** `/attendance` · **Guard** `hris.attendance.read` · **Navigation** People → Attendance.
**Fields.** Header **Attendance administration** with description **Manage work sites and geofences, shifts and employee schedules.**; action buttons **Attendance days**, **Attendance corrections**, **Attendance exceptions**. Tabs **Sites**, **Shifts**, **Schedules**.
**Sites tab.** Columns **Name**, **Company**, **Address**, **Timezone**, **Geofence**, **Status**. Seeded row: `STC HQ`, `STC`, `Karawang`, `Asia/Jakarta`, `-6.30470, 107.30000 · 150 m`, **Active**.
**Shifts tab.** Columns **Code**, **Name**, **Company**, **Time**, **Break**, **Late tolerance**, **Status**. Seeded rows: `DAY` / **Day Shift** / `STC` / `08:00–17:00` / `60 min` / `0 min` / **Active**; `NIGHT` / **Night Shift** / `STC` / `20:00–05:00 (crosses midnight)` / `60 min` / `0 min` / **Active**.
**Schedules tab.** Columns **Employee**, **Shift**, **From**, **To**, **Work days**, **Status**. Seeded row: `STC-00008 — Software Engineer`, `DAY — Day Shift`, `2026-01-01`, `—`, `Monday, Tuesday, Wednesday, Thursday, Friday`, **Active**.
**States.** Empty: **No work sites yet** / **Create a site with a geofence so attendance can be captured.**; **No shifts yet** / **Create a shift so schedules can reference working hours.**; **No schedules yet** / **Assign a shift and working days to an employee.** Loading and error boundaries exist at `/attendance`. 403: missing `hris.attendance.read`. Disabled: New, Edit and Archive controls are hidden because site and schedule manage tokens are absent.
**Actions.** Read-only tables; deep links to days, corrections and exceptions.

::: figure {#fig-mgr-screen-attendance-shifts src="assets/screenshots/en/desktop/attendance-shifts.webp" alt="Attendance administration Shifts tab with Day Shift and Night Shift rows showing times, breaks, late tolerance and Active status" caption="Attendance administration Shifts tab"}
:::

::: figure {#fig-mgr-screen-attendance-schedules src="assets/screenshots/en/desktop/attendance-schedules.webp" alt="Attendance administration Schedules tab with STC-00008 Software Engineer assigned to the Day Shift from 2026-01-01 on Monday through Friday" caption="Attendance administration Schedules tab"}
:::

## Attendance days {#mgr-screen-attendance-days}

**Route** `/attendance/days` · **Guard** `hris.attendance.read` · **Reached from** Attendance administration **Attendance days**.
**Fields.** Header **Attendance days**, description **Computed daily attendance across employees in your scope.**, action **Correction requests**. Filter card: **Employee ID**, **From**, **To**, **Status** (default **All statuses**; options **Present**, **Late**, **Absent**, **Leave**, **Holiday**, **Exception**, **Pending**), button **Filter**. Table columns **Employee**, **Work date**, **Clock in**, **Clock out**, **Worked (min)**, **Late (min)**, **Status**.
**States.** Empty: **No attendance days found.** Error: alert **Could not load attendance days: {code}** for `VALIDATION_FAILED` or another domain code. Loading: attendance loading skeleton; error boundary **Something went wrong**. 403: missing `hris.attendance.read` or out-of-scope explicit employee id.
**Actions.** GET filter; no mutations. Rows show employee ids; clock values are formatted in the employee timezone or tenant default.

::: figure {#fig-mgr-screen-attendance-days src="assets/screenshots/en/desktop/attendance-days.webp" alt="Attendance days page with Employee ID, From, To and Status filters and the No attendance days found empty state" caption="Attendance days filters and seeded empty state"}
:::

## Attendance exceptions {#mgr-screen-attendance-exceptions}

**Route** `/attendance/exceptions` · **Guard** `hris.attendance.read` · **Reached from** Attendance administration **Attendance exceptions**.
**Fields.** Header **Attendance exceptions**, description **Missing punches and attendance exceptions across employees in your scope.**, actions **Back to attendance** and **Correction requests**. Filters **Employee ID**, **Work date**, **Status** (default **All statuses**; options **Open**, **Pending**, **Approved**, **Rejected**, **Cancelled**), **Filter**. Table columns **Employee**, **Work date**, **Type**, **Status**, **Detected at**; types **Missing check-in** and **Missing check-out**.
**States.** Empty: **No attendance exceptions found** / **Missing punch exceptions appear here when the job detects them.** Error: resolved domain message alert (`VALIDATION_FAILED`, `FORBIDDEN_SCOPE`). Loading and error boundaries exist. 403 for missing token or out-of-scope employee filter.
**Actions.** Read-only filter; no create or decide controls on this page.

## Attendance corrections {#mgr-screen-attendance-corrections}

**Route** `/attendance/corrections` · **Guard** `hris.attendance.read` · **Reached from** Attendance administration and days links.
**Fields.** Header **Attendance corrections**, description **Submit and track attendance correction requests.** Request card **Request a correction**: **Work date** (date), **Correction type** (options **Missing check-in**, **Missing check-out**, **Wrong time**), **Proposed punch time** (datetime-local), **Reason** (required textarea), **Submit correction**. List card **Correction requests** with columns **Employee**, **Work date**, **Type**, **Status**, **Reason**, **Actions** (Actions present because `hris.attendance.correction.approve` is held); pending rows expose **Review** linking to `/corrections/[correctionId]/decision`.
**States.** Submitted: **Correction request submitted.** Error: **Could not complete the action: {code}** for `CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`, `FORBIDDEN_SCOPE`. Empty list: **No correction requests found.** Status filter values invalid return `VALIDATION_FAILED`. 403: missing `hris.attendance.read`.
**Actions.** `submitCorrection` inline server action creates a correction for the signed-in employee only; column review decision is available to approvers. The team list is scoped to direct reports, so an own submission appears under `/me/attendance/corrections`.

::: figure {#fig-mgr-screen-attendance-corrections src="assets/screenshots/en/desktop/attendance-corrections.webp" alt="Attendance corrections page with Work date, Correction type, Proposed punch time and Reason fields above an empty Correction requests card" caption="Attendance corrections request form and empty list"}
:::

## Correction decision {#mgr-screen-correction-decision}

**Route** `/corrections/[correctionId]/decision` · **Guard** `hris.attendance.correction.approve` plus correction scope · **Reached from** **Review** in a pending correction row.
**Fields.** Header **Correction decision** with description **Review and decide attendance correction {id}.**, action **Back to corrections**. **Correction details** card: **Employee**, **Work date**, **Type**, **Status**, **Proposed time**, **Requested by**, **Reason**. **Decision** card: **Comment** (placeholder **Required for reject or return.**), buttons **Approve**, **Reject**, **Return**.
**States.** Success: alert **Decision recorded.** Error: **Could not decide correction: {code}** (`COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`). Loading and error boundaries exist. Unknown correction id renders 404; missing token or out-of-scope record redirects `/403`.
**Actions.** Inline `decideCorrection` action records a workflow decision; reject/return require a comment; approving creates the corrected attendance event and recomputes the day.

## Approvals {#mgr-screen-approvals}

**Route** `/approvals` · **Guard** authenticated session plus any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` · **Navigation** Work → Approvals.
**Fields.** Header **Approvals**, description **Review leave and attendance tasks assigned to you.** Filter group **Approval status** with **Pending** (`/approvals?status=PENDING`, default) and **Completed** (`/approvals?status=COMPLETED`). Each card: type title **Leave request** or **Attendance correction**, **Due**, status badge (**Submitted**, **In review**, **Approved**, **Rejected**, **Returned**, **Completed**, **Cancelled**), request fields (leave: **Leave type**, **Dates**, **Days**, **Status**, **Reason**; correction: **Work date**, **Correction type**, **Proposed time**, **Status**, **Reason**), **Created** time and **Review**.
**States.** Empty: **No approvals to review** / **Tasks assigned to you appear here when a request needs your decision.** Invalid status filter alert `VALIDATION_FAILED` message. Loading and error boundaries exist. 403: no approval permission; tasks assigned to other users never appear.
**Actions.** Read-only list with **Review** navigation.

## Approval detail {#mgr-screen-approval-detail}

**Route** `/approvals/[id]` · **Guard** authenticated session plus workflow visibility in `getWorkflowInstance` (requester, task assignee or active delegate, `hris.workflow.config` or `hris.audit.read`); the leave decision control is gated by `hris.leave.approve` and the correction decision control by `hris.attendance.correction.approve` · **Reached from** **Review**.
**Fields.** Header **Approval detail**, description **Review workflow {id} and its history.**, action **Back to approvals**. **Workflow** card: **Request type**, **Status**, **Current step**, **Requested by**, **Started at**, **Completed at**, **Cancelled at**. **Request details** card: leave fields (**Employee**, **Leave type**, **Dates**, **Days**, **Status**, **Requested by**, **Reason**) or correction fields (**Employee**, **Work date**, **Correction type**, **Proposed time**, **Status**, **Requested by**, **Reason**), or **Linked request details are not available to your role.** **Timeline** card: **Approval tasks** (step label, task status, **Assignee**, **Due**) and **Decision history** (action label, actor id, time, comment), or **No workflow activity yet.** **Decision** card: description **Approve, reject or return this request. Reject and return require a comment.**, **Comment** (placeholder **Required for reject or return.**), **Approve**, **Reject**, **Return**.
**States.** Decision form is hidden when no pending task is assigned: **No pending task is assigned to you for this request.** Form validation: **A comment is required for reject or return.** Success: **Decision recorded.** Server errors: `COMMENT_REQUIRED`, `SELF_APPROVAL_FORBIDDEN`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`. Loading and error boundaries exist. Unknown id 404; other tenant or scope 403.
**Actions.** `decideLeaveAction` or `decideCorrectionAction` depending on request type; approving advances to the HRD tier, rejecting or returning closes/returns the task.

## My profile {#mgr-screen-me-profile}

**Route** `/me/profile` · **Guard** `hris.self.read` · **Navigation** Me → My profile.
**Fields.** Header **My profile**, description **View your identity summary and update the fields your organization allows.** Masked alert **Some fields are masked for your role: NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** Card **Identity and employment** (`Read-only summary from your employee record.`): **Legal name** `Engineering Manager`, **Employee code** `STC-00007`, **Status** `Active`, **Organization unit** `Engineering`, **Position** `Engineering Manager`, **Employment type** `Full Time`, **Gender** `—`, **Start date** `Jan 1, 2024`, **End date** `—`. Card **Editable details** (`Only fields enabled by your organization's self-service configuration are shown.`): **Photo document** input read-only with **Photos are managed by HR and are read-only here.**; **Phone**, **Address line**, **City**, **Province**, **Postal code**, **Emergency contact name**, **Emergency contact phone**, **School or university**, **Level**, **Year**; button **Save changes**.
**States.** No employee linked: **No employee record linked** / **Your account is not linked to an employee record with this email. Contact HR to link it.** No editable fields: **No self-service fields are editable for your account right now.** Read-only role: **You can view your profile, but your role does not allow self-service edits.** Saving shows **Profile updated.** and validates field formats (`validation.maxLength`, email/phone formats). Loading and error boundaries exist. 403: missing `hris.self.read`.
**Actions.** `updateSelfProfileAction` saves the whitelisted fields (`phone`, `address`, `emergencyContact`, `education`, `photo`) with an `EMPLOYEE_UPDATED` audit diff; statutory and bank fields stay masked and are not editable.

::: figure {#fig-mgr-screen-me-profile src="assets/screenshots/en/desktop/me-profile.webp" alt="My profile page for Engineering Manager with the masked fields alert, Identity and employment summary cards and editable self-service fields ending in Save changes" caption="My profile with read-only summary and editable self-service fields"}
:::

## My attendance and own correction requests {#mgr-screen-me-attendance}

**Route** `/me/attendance` · **Guard** `hris.attendance.read` · **Navigation** Me → My attendance.
**Fields.** Header **My attendance**, description **Check in and out, review your attendance history and submit correction requests.** **Today** card: date/timezone `2026-01-01 · Asia/Jakarta`, badge **Not punched**, **Check-in** `—`, **Check-out** `—`, **Worked** `0 min`, **Late** `0 min`, **Work mode** select (**At office (WFO)**, **Work from home (WFH)**), **Attendance photo** (file input, hint **A photo is required for this punch.**), **Latitude (optional)**, **Longitude (optional)**, hint **Leave blank to use your device location. If the browser blocks location, enter coordinates manually.**, buttons **Check-in** (enabled) and **Check-out** (disabled without open check-in). Links **Correction requests** and **My leave**. **Attendance history** card: **No attendance records yet** / **Your daily attendance appears here after your first punch.** **Leave quota** card: **Annual Leave** period 2026 available 12, entitlement 12, used 0, pending 0; **Sick Leave** 0/0/0; **Unpaid Leave** 0/0/0.
**States.** Client errors: **Take or choose a photo before punching.**; **Could not get your location. Allow location access and try again.**; **Enter a valid latitude (-90 to 90) and longitude (-180 to 180).** Server API errors map to `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `GEOFENCE_NOT_CONFIGURED`, `NO_OPEN_CHECK_IN`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED`. Success toasts **Checked in.** / **Checked out.** Loading and error boundaries exist.
**Actions.** Check-in/out multipart calls to `/api/v1/attendance/check-in` and `/check-out`; **Correction requests** opens `/me/attendance/corrections`.

## My attendance corrections (coverage-omitted page) {#mgr-screen-me-attendance-corrections}

**Route** `/me/attendance/corrections` · **Guard** authenticated session (no permission token) · **Reached from** **Correction requests** on My attendance.
**Fields.** Header **Attendance corrections**, description **Submit a correction for a missing or incorrect punch and track its status.**, action **Back to my attendance**. Form **Request a correction** (`Tell us which punch needs fixing and when it should have been.`): **Work date**, **Correction type** (**Missing check-in**, **Missing check-out**, **Wrong time**), **Proposed punch time**, **Reason**, **Submit correction**. List **My correction requests** with columns **Work date**, **Type**, **Status**, **Reason**.
**States.** Submitted: **Correction request submitted.** Empty list: **No correction requests yet.** Error mapping same as the team form (`CORRECTION_WINDOW_EXPIRED`, `CORRECTION_ALREADY_EXISTS`, `VALIDATION_FAILED`). Loading and error boundaries exist. No manifest screenshot is committed because coverage does not list the route as reachable.
**Actions.** `createCorrectionAction` creates the manager's own correction; the list is own-only.

## My leave {#mgr-screen-me-leave}

**Route** `/me/leave` · **Guard** `hris.leave.read` · **Navigation** Me → My leave.
**Fields.** Header **My leave**, description **Review your leave balances, submit requests and cancel when plans change.** **Leave balances** card: **Annual Leave** period 2026 **Available** 12, **Entitlement** 12, **Used** 0, **Pending** 0; **Sick Leave** and **Unpaid Leave** all 0 with helper **No leave balances available.** when empty. **My leave requests** card: **No leave requests yet** / **Submit a leave request to see it here.**
**States.** There is **no Request leave button** for Manager because `hris.leave.request` is not granted. Cancellation controls appear only when an own request exists; use **Cancel request** with **Reason** (required when the request is already approved) and confirm **Cancel leave** / **Keep request**. Loading and error boundaries exist. `/me/leave/new` redirects to `/403`.
**Actions.** Read balances and own requests; `cancelLeaveAction` is available only on own cancellable requests (none seeded).

::: figure {#fig-mgr-screen-me-leave src="assets/screenshots/en/desktop/me-leave.webp" alt="My leave page showing Annual Leave 12, Sick Leave 0 and Unpaid Leave 0 balance cards for period 2026 above the No leave requests yet empty state" caption="My leave balances and seeded empty request list"}
:::

## My payslips {#mgr-screen-me-payslips}

**Route** `/me/payslips` · **Guard** `hris.payroll.payslip.read` AND `hris.self.read` · **Navigation** Me → My payslips.
**Fields.** Header **My payslips**, description **View your own payslips and open the printable view.** Empty card **No payslips yet** / **Your payslips will appear here after payroll is finalized.** When rows exist, the table shows columns **Payslip**, **Employee**, **Period**, **Status**, **Gross**, **Net**, **Actions** (**View**, **Print**), and employee labels in the form `CODE — Name` without the company column.
**States.** Empty seeded; loading and error boundaries exist. 403: missing either token. Masked notice **Amounts are masked for your role.** appears if any row is masked; own rows are unmasked for personal scopes.
**Actions.** View opens `/payroll/payslips/[id]`; Print opens `/payslips/[id]`.

::: figure {#fig-mgr-screen-me-payslips src="assets/screenshots/en/desktop/me-payslips.webp" alt="My payslips page with the description View your own payslips and open the printable view and the No payslips yet empty state" caption="My payslips seeded empty state"}
:::

## Notifications {#mgr-screen-notifications}

**Route** `/notifications` · **Guard** authenticated session · **Navigation** Work → Notifications and the top-bar bell.
**Fields.** Header **Notifications**, description **Updates and alerts for your account.** Filter links **All** (`/notifications`) and **Unread only** (`/notifications?unreadOnly=1`), button **Mark all read** (disabled when unread count is 0). Each row: unread accent, subject or **Notification**, body or **No message content.**, timestamp, badge **Unread** or **Read**, and **Mark read** for unread rows. Footer **{count} notifications** with **Previous** / page / **Next**.
**States.** Empty: **No notifications** / **You're all caught up. New alerts will appear here.** with **Back to dashboard**; in unread mode **No unread notifications** / **You have read every notification.** with **Show all notifications**. Error boundary **Could not load notifications** / **Try again**. Success toasts **Notification marked as read.** / **All notifications marked as read.**
**Actions.** `markNotificationReadAction` and `markAllNotificationsReadAction` update only the actor's notifications.

::: figure {#fig-mgr-screen-notifications src="assets/screenshots/en/desktop/notifications.webp" alt="Notifications page with All and Unread only filters, disabled Mark all read button and the No notifications empty state" caption="Notifications page with filters and seeded empty inbox"}
:::

## Payslips (own scope) {#mgr-screen-payroll-payslips}

**Route** `/payroll/payslips` · **Guard** `hris.payroll.payslip.read` · **Navigation** Payroll → Payslips.
**Fields.** Header **Payslips**, description **Payslips in your scope. Amounts are masked when your role cannot view salary.** Empty card **No payslips yet** / **Payslips are generated when a payroll run is finalized.** When rows exist, columns **Payslip**, **Employee**, **Period**, **Company**, **Status**, **Gross**, **Net**, **Actions** (**View**, **Print**). For this role the query returns the manager's own employee row only; direct-report rows are not returned.
**States.** Empty seeded; masked notice when any row is masked; loading/error boundaries under `/payroll`. 403: missing `hris.payroll.payslip.read`.
**Actions.** View and Print links for own payslips.

::: figure {#fig-mgr-screen-payroll-payslips src="assets/screenshots/en/desktop/payroll-payslips.webp" alt="Payslips page with the description Payslips in your scope and the No payslips yet empty state" caption="Payroll payslips list in own scope"}
:::

## Payslip detail and printable view {#mgr-screen-payslip-detail}

**Route** `/payroll/payslips/[id]` and `/payslips/[id]` · **Guard** `hris.payroll.payslip.read`; printable route is outside the app shell · **Reached from** **View** and **Print**.
**Fields (detail).** Header **Payslip {number}** with description `{employee} · {period}`, actions **Back to payslips** and **Printable view**. **Payslip summary**: **Employee**, **Period**, **Payslip number**, **Status**, **Gross**, **Net**, **Issued at**, **Paid at**, with masked values shown as `••••`; notice **Payslip amounts are masked for your role.** when masked. **Deductions** card with **Deduction components captured on this payslip.**, columns **Component**, **Amount**, or **Deduction details are masked for your role.** / **No deductions recorded.**
**Fields (print).** Header **Printable payslip**, description company name, actions **Back to payslip** and **Print**; notice **Payslip amounts are masked for your role.**; company, period, payslip number, **Employee**, **Status**; table **Description** / **Amount** with **Gross**, deduction rows, **Net**; footnote **Generated from the finalized payroll run. Amounts are shown in the company currency.**
**States.** Unknown id renders 404; another employee's payslip returns `FORBIDDEN_SCOPE` and redirects `/403`; missing token 403. Loading/error boundaries exist for both routes. `PAYSLIP_ACCESSED` audit is written on detail access. No download document button unless `hris.document.read` is held and the payslip is unmasked.

## My performance {#mgr-screen-performance-my}

**Route** `/performance/my` · **Guard** `hris.performance.cycle.read` · **Navigation** Performance → My performance.
**Fields.** Header **My performance**, description **Your goals, assessments and result for each published cycle.** Empty card **No published cycles** / **Your performance cycle will appear here once HRD publishes it.** with **Back to dashboard** button. With published cycles: cycle selector **Select a cycle**, tabs **Goals** and **Result** only for Manager (self and peer tabs require tokens the role lacks), **Open team reviews** button when a cycle is selected and `hris.performance.goal.manage` is held.
**States.** `?tab=self` and `?tab=peers` redirect `/403`; unknown `cycleId` redirects `/403`. Loading and error boundaries exist. 403: missing `hris.performance.cycle.read`.
**Actions.** Read-only for Manager; no self assessment submission.

::: figure {#fig-mgr-screen-performance-my src="assets/screenshots/en/desktop/performance-my.webp" alt="My performance page with the description Your goals, assessments and result for each published cycle and the No published cycles empty state with Back to dashboard" caption="My performance seeded empty state"}
:::

## Team reviews {#mgr-screen-performance-team}

**Route** `/performance/team` · **Guard** `hris.performance.cycle.read` AND (`hris.performance.goal.manage` OR `hris.performance.assessment.manager`) · **Navigation** Performance → Team reviews.
**Fields.** Header **Team reviews**, description **Set goals, assess direct reports and track team review progress.** Empty state **No published cycles** / **Your performance cycle will appear here once HRD publishes it.** With a published cycle: cycle selector buttons, **Team reports** card with columns **Employee**, **Goals**, **Self**, **Manager**, **Peers**, **Actions**; row actions **Set goals** / **Goals** (goal dialog), **Assess** (manager assessment dialog), **Assign peers** (360 cycles only); **Team goals** card columns **Employee**, **Goals**, **Weight**, **Target value**, **Status**, **Actions** with **Change target** on active/changed goals.
**States.** Empty team: **No team members in scope** / **Direct reports or employees in your access scope appear here.** Goals empty: **No goals yet** / helper from the goals namespace. Unknown `cycleId` 403. Loading and error boundaries exist. Dialogs validate weights sum 100 (`WEIGHT_CONFIG_INVALID`), scores (`SCORE_OUT_OF_RANGE`) and assessment window (`ASSESSMENT_WINDOW_CLOSED`).
**Actions.** `setGoalsAction`, `changeGoalTargetAction`, `submitManagerAssessmentAction`, `assignPeerReviewersAction`; audit events `PERFORMANCE_GOALS_SET`, `GOAL_TARGET_CHANGED`, `MANAGER_ASSESSMENT_SUBMITTED`, `PEER_REVIEWER_ASSIGNED`.

## Competency {#mgr-screen-competency}

**Route** `/performance/competency` · **Guard** any of `hris.competency.gap.read`, `hris.competency.framework.manage`, `hris.competency.mapping.manage` · **Navigation** Performance → Competency.
**Fields.** Header **Competency**, description **Frameworks, position mappings and competency gap results.** Manager sees the **Gap results** tab only. Card **Competency gaps** with description **Latest computed gaps; incomplete data is flagged instead of inventing a gap.** Empty state **No competency gaps yet** / **Compute gaps after mapping competencies to positions.** with **Compute gaps** button. When gaps exist: columns **Employee**, **Competency**, **Expected**, **Current**, **Gap**, **Status**, **Computed**. **Compute competency gaps** dialog: **Cycle** (**Any cycle**), **Employee** (**All employees in scope** or `STC-00008 — Software Engineer`), **Position** (**All positions**), **Cancel**, **Run computation**.
**States.** `?tab=frameworks` and `?tab=mappings` redirect `/403`. Loading and error boundaries exist. 403: none of the three tokens.
**Actions.** `computeGapsAction` (action guard `hris.competency.mapping.manage` OR `hris.competency.gap.read`; the page also shows the control when `hris.performance.assessment.manager` is held) records `COMPETENCY_GAPS_COMPUTED`.

::: figure {#fig-mgr-screen-performance-competency src="assets/screenshots/en/desktop/performance-competency.webp" alt="Competency page with Gap results tab, Compute gaps buttons and the No competency gaps yet empty state" caption="Competency Gap results tab and Compute gaps control"}
:::

## Development plans {#mgr-screen-development}

**Route** `/performance/development` · **Guard** `hris.developmentplan.manage` · **Navigation** Performance → Development.
**Fields.** Header **Development plans**, description **My and team development plans with approval workflow.** **New plan** opens **New development plan** (`Add at least one item with a target date.`): **Employee** (manager self and direct report), **Cycle** (**No cycle** when none published), item rows **Action**, **Type**, **Target date**, **Competency** (**No competency**), **Success measure**, **Add item**, **Submit for approval** toggle with hint **The plan starts the development plan approval workflow right away.**, **Cancel**, **Create plan**. Plan table columns **Employee**, **Status**, **Items**, **Cycle**, **Actions**; badges include **Pending approval**; actions **Edit** (drafts), **Submit** (drafts), **Close plan** (active/completed). **Submit development plan** dialog has **Submit plan**; **Close development plan** dialog has **Evaluation note** and **Close plan**.
**States.** Empty: **No development plans yet** / **Create a development plan to track growth actions.** Validation target date message; `CONFLICT_STATE` when the plan state does not allow the transition. Loading and error boundaries exist. 403: missing `hris.developmentplan.manage`.
**Actions.** `createDevelopmentPlanAction`, `updateDevelopmentPlanAction`, `submitDevelopmentPlanAction`, `closeDevelopmentPlanAction`.

## Career {#mgr-screen-career}

**Route** `/performance/career` · **Guard** `hris.careerpath.manage` OR `hris.performance.cycle.read` · **Navigation** Performance → Career.
**Fields.** Header **Career**, description **Career paths and descriptive promotion readiness.** Employee selector buttons `STC-00007 — Engineering Manager` and `STC-00008 — Software Engineer` (default self). **Promotion readiness** card description `Descriptive readiness view for {name}. This never triggers a promotion.`; badge **Insufficient data**, note **Descriptive only — never triggers promotion.**; fields **Position**, **Performance rating**, **Tenure (years)** `2`, **Open development plans** `0`; lists **Missing data** (**Performance rating**, **Competency gaps**), **Competency gaps** (**No competency gaps yet**), **Career paths** (**No career paths yet** / **Create a career path to show growth options.**). No **New career path** button because `hris.careerpath.manage` is not granted.
**States.** No employee linked: **No employee record linked** / **Readiness appears when the account links to an employee record.** Loading and error boundaries exist. 403: neither token.
**Actions.** Read-only descriptive view; no promotion or write action.

::: figure {#fig-mgr-screen-performance-career src="assets/screenshots/en/desktop/performance-career.webp" alt="Career page with employee selector, Promotion readiness card showing Insufficient data, Position Engineering Manager, tenure 2 years and empty Competency gaps and Career paths panels" caption="Career readiness for the seeded manager and direct report"}
:::

## Reports catalog {#mgr-screen-reports}

**Route** `/reports` · **Guard** `hris.report.view` · **Navigation** Reports → Reports.
**Fields.** Header **Reports**, description **Browse the report catalog grouped by module. Only reports in your permission scope are listed.** Sections **People** (Employee directory `employee.directory` 4 filters; Employee headcount `employee.headcount` 9 filters), **Attendance & leave** (Attendance recap `attendance.recap` 9 filters; Leave balances `leave.balances` 6 filters; Leave recap `leave.recap` 12 filters), **Performance** (Performance rating distribution `performance.rating_distribution` 4 filters; Competency gap `performance.competency_gap` 7 filters). Each card has **Open report**.
**States.** Empty: **No reports available** / **Your role does not currently include any report you may view.** Loading and error boundaries exist. 403: missing `hris.report.view`.
**Actions.** Open report navigates to `/reports/[key]`.

::: figure {#fig-mgr-screen-reports src="assets/screenshots/en/desktop/reports.webp" alt="Reports catalog grouped into People, Attendance and leave and Performance sections with seven report cards showing keys, filter counts and Open report buttons" caption="Reports catalog with the seven reports visible to Manager"}
:::

## Report detail {#mgr-screen-report-detail}

**Route** `/reports/[key]` · **Guard** `hris.report.view` AND the definition permission · **Reached from** **Open report**.
**Fields.** Header report title with actions **Back to reports**, **Save view**, disabled **Export** (reason **You need permission to request exports.**). **Filters** card with **Only filters supported by this report are sent to the query.** and only supported fields, **Apply filters** and **Reset**. Result line `{count} rows` and **As of {time}**; applied view badge **Applied: {name}** with **Clear view**. Masked alert **Some fields are masked for your role** / **Values your role cannot read are omitted: {fields}**. **Saved views** card (`Private views are personal. Shared views evaluate your own scope when applied.`) with empty text **No saved views yet** / **Save the current filters to reuse them later.** or rows showing view name, badge **Private** / **Shared** / **Shared by another user**, **Updated {time}**, **Apply**, and for owners **Edit** and **Delete**. Results table caption `{report} results` with report-specific columns; empty state **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.** with **Clear filters** when filters were set.
**Save view dialog.** **View name** (placeholder **e.g. Active Jakarta staff**), **Visibility** (**Private** only; hint **Sharing a view requires the report catalog manager permission.**), **Cancel**, **Save view**. **Edit saved view** dialog has **View name**, **Visibility**, **Cancel**, **Save changes**; **Delete saved view?** confirms **Delete {name}? This cannot be undone.** with **Delete view**.
**Report column sets.** Employee directory: Employee Id, Employee Code, Legal Name, Preferred Name, Personal Email, Phone, Status, Org Unit Id, Org Unit Code, Org Unit Name, Position Title, Employment Type Id, Employment Type Code, Start Date (sensitive NIK, NPWP, BPJS, bank and salary columns are omitted and named in the masked alert). Employee headcount: Month, Org Unit Id, Org Unit Code, Org Unit Name, Status, Employment Type Id, Employment Type Code, Headcount. Attendance recap: Record Type, Employee Id, Employee Code, Employee Name, Work Date, Day Status, Clock In At, Clock Out At, Worked Minutes, Late Minutes, Work Mode, Geofence Result, Days. Leave balances: Employee Id, Leave Type Id, Leave Type Code, Leave Type Name, Period Year, Opening, Granted, Carried Forward, Used, Pending, Expired, Available. Leave recap: Request Id, Employee Id, Employee Code, Employee Name, Leave Type Id, Leave Type Code, Leave Type Name, Start Date, End Date, Days Requested, Status, Decided At, Created At. Performance rating distribution: Cycle Id, Cycle Name, Org Unit Id, Org Unit Code, Org Unit Name, Rating (sensitive, gated by `hris.performance.cycle.read`), Count. Competency gap: Gap Id, Employee Id, Employee Code, Employee Name, Org Unit Id, Org Unit Code, Org Unit Name, Cycle Id, Competency Id, Competency Code, Competency Name, Expected Level, Current Level, Gap, Status, Computed At.
**States.** Error alert title **Filters were not accepted** with messages for `FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`. Unknown key 404; out-of-scope definition 403; loading and error boundaries exist. Saved-view conflict returns `REPORT_VIEW_CONFLICT`.
**Actions.** `createSavedViewAction`, `updateSavedViewAction`, `deleteSavedViewAction`; filter form GET; report queries run on page load; no export or sharing mutation.

::: figure {#fig-mgr-screen-report-leave src="assets/screenshots/en/desktop/report-leave-balances.webp" alt="Leave balances report with six filters, three rows for Annual Leave, Sick Leave and Unpaid Leave in 2026, saved views empty state and a disabled Export button" caption="Leave balances report showing the direct report's three balance rows"}
:::

## Exports (forbidden) {#mgr-screen-exports}

**Route** `/exports` · **Guard** `hris.report.view` AND (`hris.report.export` OR `hris.audit.read`) · **Coverage** listed as reachable by first token, refused by the live page guard.
**Result.** Direct visit redirects to `/403` (Access denied). No manifest screenshot is committed because the page is an error boundary for this role. The report Export button is disabled with **You need permission to request exports.**
**Actions.** None; export request and download token actions are unreachable.

## Settings: profile {#mgr-screen-settings-profile}

**Route** `/settings/profile` · **Guard** authenticated session · **Navigation** Settings page navigation → Profile (from `SettingsNav`, not the main sidebar; `/settings` redirects here and dashboard shortcuts open Profile, Password and Security).
**Fields.** Header **Settings** with page navigation tabs **Profile**, **Password**, **Appearance**, **Security**. Card **Profile** (`Update your personal information.`): **Name** (`#profile-name`), **Email** (`#profile-email`) with hint **Changing your email may require verification.**, **Phone**, **Job title**, **Save profile**.
**States.** Validation **Name must be between 2 and 120 characters.**, **Enter a valid email address.**; server **emailInUse** error if another account owns the email; success toast **Profile updated.** Loading and error boundaries exist.
**Actions.** `updateProfileAction` updates the account name, email, phone and job title; email changes clear verification and may send a verification email.

::: figure {#fig-mgr-screen-settings-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Settings Profile page with Name, Email, Phone and Job title fields and a Save profile button" caption="Settings profile form"}
:::

## Settings: password {#mgr-screen-settings-password}

**Route** `/settings/password` · **Guard** authenticated session · **Navigation** Settings page navigation → Password (not the main sidebar).
**Fields.** Header **Settings**; card **Password** (`Use a strong password you do not reuse.`): **Current password**, **New password**, **Confirm new password**, **Update password**.
**States.** Validation **This field is required.**, **Password must be between 8 and 128 characters.**, **Passwords do not match.**; wrong current password shows **Wrong password.**; success toast **Password updated.** Loading and error boundaries exist.
**Actions.** Submits to the Better Auth change-password endpoint; no audit event is written by this screen.

::: figure {#fig-mgr-screen-settings-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Settings Password page with Current password, New password and Confirm new password fields and Update password button" caption="Settings password form"}
:::

## Settings: appearance {#mgr-screen-settings-appearance}

**Route** `/settings/appearance` · **Guard** authenticated session · **Navigation** Settings page navigation → Appearance (not the main sidebar).
**Fields.** Header **Settings**; card **Appearance** (`Choose how the app looks.`): **Theme** toggle group **Light**, **Dark**, **System**; **Language** select (`English`, `Bahasa Indonesia`); **Color theme** grid (`Choose a palette for light and dark mode. The default is the Stripe-inspired palette.`) with options **Stripe default**, **AMOLED amoled**, **Aura aura**, **Ayu ayu**, **Carbonfox carbonfox**, **Catppuccin Frappe catppuccin-frappe**, **Catppuccin Macchiato catppuccin-macchiato**, **Catppuccin catppuccin**, **Cobalt2 cobalt2**, **Cursor cursor**, **Dracula dracula**, **Everforest everforest**, **Flexoki flexoki**, **GitHub github**, **Gruvbox gruvbox**, **Kanagawa kanagawa**, **Lucent Orng lucent-orng**, **Material material**, **Matrix matrix**, **Mercury mercury**, **Monokai monokai**, **Night Owl nightowl**, **Nord nord**, **OC-2 oc-2**, **One Dark one-dark**, **One Dark Pro onedarkpro**, **OpenCode opencode**, **Orng orng**, **Osaka Jade osaka-jade**, **Palenight palenight**, **Rose Pine rosepine**, **Shades of Purple shadesofpurple**, **Solarized solarized**, **Synthwave '84 synthwave84**, **Tokyonight tokyonight**, **Vercel vercel**, **Vesper vesper**, **Zenburn zenburn**.
**States.** Language change calls `setLocale` and refreshes; selection is stored in the `locale` cookie. Theme and colour theme are stored in cookies; success message key `settings.appearance.saved`.
**Actions.** `setLocale`; theme choices; no server-side permission.

## Settings: security {#mgr-screen-settings-security}

**Route** `/settings/security` · **Guard** authenticated session · **Navigation** Settings page navigation → Security (not the main sidebar; also reachable from the dashboard Security shortcut).
**Fields.** Header **Settings**; card **Security** (`Protect your account with two-factor authentication.`): **Two-factor authentication** badge **Disabled**, button **Enable 2FA**. Enable dialog title **Enable 2FA** with description **Protect your account with two-factor authentication.**, field **Confirm your password.**, **Cancel**, **Enable 2FA** (disabled until a password is entered). Verify step (after a valid password) shows **Scan this QR code with your authenticator app.**, **Or enter this secret manually.**, **6-digit code**, **Verify code**, then **Save these backup codes somewhere safe. Each code works once.** and **Confirm your password.**
**States.** Incorrect password shows **Your password is incorrect.**; invalid code shows **That code is invalid.**; success toasts **Two-factor authentication enabled.** or **Two-factor authentication disabled.** When enabled the card shows badge **Enabled** and button **Disable 2FA** with a password confirmation dialog.
**Actions.** Better Auth two-factor enable, verify and disable calls; no permission token required beyond the session.

::: figure {#fig-mgr-screen-settings-security src="assets/screenshots/en/desktop/settings-security.webp" alt="Settings Security page showing Two-factor authentication with a Disabled badge and an Enable 2FA button" caption="Settings security with two-factor authentication disabled"}
:::

## Access denied page {#mgr-screen-403}

**Route** `/403` · **Guard** public error page used by page redirects.
**Fields.** Large `403`, heading **Access denied**, description **You do not have permission to view this page.**, button **Back to dashboard** linking `/dashboard`.
**States.** Rendered whenever a route guard redirects for missing permission, scope or tenant; no manifest screenshot is committed because error-boundary images are excluded by convention. Unknown records render the 404 page **Page not found** / **The page you are looking for does not exist.** with **Back to home** instead.
