# Workflows and cross-module handoffs {#hr-head-workflows}

This chapter turns the screen reference into repeatable daily tasks for the HR Head. Each workflow starts from the signed-in `hr.head@example.com` account and lists the permissions involved, the expected states, and the audit/notification handoffs to other modules. Use [Logging in](#login) and [Navigation and permission model](#navigation-and-permissions) for shared behaviour.

## Before you start {#hr-head-workflow-start}

1. Sign in at `/login` with `hr.head@example.com` / `password`. The role badge should read `HRD / HR Admin` (primary `HRIS-ROLE-003`; the account also holds tenant `LEAVE_HR_HEAD`); the default locale is whichever `locale` cookie is active.
2. Confirm the sidebar groups: Home, People, Me, Work, Payroll (Payslips only), Performance, Reports and Administration (Audit log only). The absence of Hiring, Payroll periods/runs and Admin users/roles is expected.
3. Use the header language switcher or **Settings → Appearance** to switch `EN` / `ID`; use the theme toggle for light/dark/system.
4. Every accepted mutation raises a Sonner toast; failures appear in a `FormAlert`. Record the exact code when reporting an issue.

::: callout {type="tip" title="Work in company scope"}
Every list is filtered to the `COMPANY` scope of `hr.head@example.com`. If a seeded employee is missing, check the status filter and search text before assuming a permission problem; a record from another company or tenant is intentionally out of reach and returns `/403` or not found.
:::

## WF-01 — Find or create an employee {#hr-head-wf-employee}

1. Open **People → Directory** (`/people`).
2. Search by code, name or email and optionally filter by organisation unit and status; press **Apply**. Use **Clear** to reset.
3. To create, press **New employee** (`hris.employee.create`) and complete [the new employee form](#hr-head-people-new):
   - Identity: Legal name is required; provide preferred name, personal email, phone, date of birth and gender as available.
   - Statutory and bank: optional; NIK must be exactly 16 digits, NPWP 15–16 digits or formatted, bank account digits only.
   - Employment: choose Employment type, Organization unit and Position, set Start date (required) and optional Probation end date.
4. Submit **Create employee**. Success shows _Employee created._ and the employee is available in the directory; the seeded code template allocates the next `STC-######` code.
5. Open the new employee from the directory name link to continue with profile, timeline, documents and onboarding.

See [the new employee form](#fig-hr-head-people-new).
::: callout {type="warning" title="Duplicate contacts and codes"}
A duplicate contact returns `EMPLOYEE_DUPLICATE`; code allocation failure returns `EMPLOYEE_CODE_CONFLICT` and can be retried. Fix the highlighted field instead of creating a second person record.
:::

## WF-02 — Maintain the profile, timeline and documents {#hr-head-wf-profile}

1. Open `/people/[id]?tab=profile`. Review masked-field banners; masked values are intentionally `••••` for your role/scope.
2. Press **Edit** (`hris.employee.update`) to update person fields (identity, contact, statutory, bank, emergency contact, education). Employment-controlled fields are not in this dialog; save with **Save changes**.
3. Switch to **Timeline** (`?tab=timeline`):
   - Press **Create event** (`hris.event.create`), choose a type, effective date and reason.
   - Add type-specific values: Promotion requires New position; Transfer requires New organization unit; Manager change requires New manager; Company change requires Target company, unit and position; Contract change requires a contract date; Status change requires a valid next status; Resignation status must be Notice period or Terminated.
   - Promotion, Transfer and Company change require a Supporting document; upload it in the Documents tab first. Effective dates older than 30 days return `EFFECTIVE_DATE_INVALID`.
   - Submit **Create event**. The event appears as Pending approval or Scheduled; cancel a Pending approved/scheduled event with **Cancel event** and optional reason.
4. Switch to **Documents** (`?tab=documents`):
   - Press **Upload document**, choose a file (PDF, PNG, JPEG, DOCX, XLSX), select Document type and optional Title, then **Upload**.
   - Download an existing document with **Download**; the button uses a signed token flow.
5. Switch to **Onboarding** (`?tab=onboarding`):
   - Review the progress and activation-gate cards. If tasks are missing, press **Generate tasks** (`hris.onboarding.manage`).
   - Press **Complete** on a task, attach the required evidence document when the task says _Evidence required_, then **Complete task**.
   - Press **Waive** when the task is not required, enter a waiver reason and **Waive task**.
   - The activation gate shows Blocked with open required task codes until all required tasks are completed or waived in preboarding.

::: callout {type="note" title="Documents are the evidence source"}
Timeline events and onboarding tasks reference employee documents by document ID. If the document selector shows _No employee documents available_, upload the evidence in the Documents tab first and reload the tab.
:::

## WF-03 — Maintain organisation and master data {#hr-head-wf-organization}

1. Open **People → Organization** (`/organization`).
2. **Organization tree** tab (`?tab=tree`):
   - Press **New unit** (`hris.org.manage`) and fill Company, Type (Division/Department/Team), Code, Name and optional Parent unit.
   - Edit or Archive existing units. Archive is blocked with `MASTER_IN_USE` or other dependency errors when the unit is still required.
   - Prevent cycles and depth overflow; those return `ORG_CYCLE_DETECTED` and `ORG_DEPTH_EXCEEDED`.
3. **Positions** tab (`?tab=positions`):
   - Press **New position** (`hris.position.manage`), set Title, optional Organization unit, Job family, Level, Grade and Status.
   - Edit or Archive rows; archived positions are hidden from active selection in the employee form.
4. **Master data** tab (`?tab=masters`):
   - Choose a master type in the filter (Job family, Role category, Level, Grade, Employment type, Employment status).
   - Press **New value** (`hris.master.manage`), fill Code, Name, optional Rank (whole number), Description, Parent value and Active.
   - Edit or Archive values; archiving an in-use value returns `MASTER_IN_USE`.

See [the positions tab](#fig-hr-head-organization-positions).

## WF-04 — Administer attendance, corrections and bulk batches {#hr-head-wf-attendance}

1. Open **People → Attendance** (`/attendance`).
2. **Sites** tab: create/edit a work site with Company, Name, Address, Timezone, paired Latitude/Longitude and Radius; archive an active site when no longer used. `SITE_IN_USE` prevents archiving referenced sites.
3. **Shifts** tab: create/edit shifts with Code, Name, optional Company, Start/End time, Crosses midnight, Break minutes and Late tolerance; duplicate codes return `SHIFT_CODE_CONFLICT`; overlapping schedules return `SCHEDULE_OVERLAP`.
4. **Schedules** tab: assign an Employee, optional Shift, Effective from/to and at least one Work day, then save. Use **Archive** to end a schedule without deleting history.
5. Open **Attendance days** (`/attendance/days`) from the header; filter by Employee ID, From/To dates and Status. Instants are shown in the employee timezone; invalid filters show `VALIDATION_FAILED`.
6. Open **Attendance exceptions** (`/attendance/exceptions`); filter by employee, work date and status to review missing check-in/check-out exceptions.
7. Open **Correction requests** (`/attendance/corrections`):
   - Submit a correction from the inline form (Work date, Correction type, Proposed punch time, Reason) when testing the flow; success shows _Correction request submitted._
   - Review pending rows; with `hris.attendance.correction.approve`, press **Review** on a Pending row to open `/corrections/[correctionId]/decision`.
   - On the decision page approve, reject or return. Reject and Return require a comment; the page shows _Decision recorded._ on success. Self-approval returns `SELF_APPROVAL_FORBIDDEN`.
8. With `hris.attendance.correction.admin`, press **Bulk corrections** (`/corrections/bulk`):
   - Enter a Batch reason and a JSON array of rows with `employeeId`, `workDate`, `correctionType`, `proposedTime` and optional `reason`.
   - Tick **Dry run only** to validate without applying; submit. Dry-run shows valid/invalid counts; a real run shows batch ID and applied/failed counts. Maximum 200 rows; invalid JSON returns `VALIDATION_FAILED`.

See [the attendance corrections page](#fig-hr-head-attendance-corrections).
::: callout {type="danger" title="Bulk corrections affect real attendance"}
A non-dry-run batch writes admin corrections and audit records. Validate the JSON with **Dry run only** first, keep the batch under 200 rows and use a clear reason so the audit trail is defensible.
:::

## WF-05 — Own attendance, corrections and leave cancellation {#hr-head-wf-self-service}

1. Open **Me → My attendance** (`/me/attendance`).
2. In the **Today** card choose Work mode (WFO/WFH), attach the attendance photo when required, optionally enter Latitude/Longitude for manual geolocation, then press **Check-in** or **Check-out**. Errors such as `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `NO_OPEN_CHECK_IN` explain the blocked punch.
3. Review **Attendance history** and **Leave quota** cards. Use **Correction requests** to open `/me/attendance/corrections` and submit a correction with Work date, Type, Proposed punch time and Reason.
4. Open **Me → My leave** (`/me/leave`):
   - Review balances and own request list.
   - Because `hris.leave.request` is not granted, there is no **Request leave** button; `/me/leave/new` is a 403 boundary.
   - To cancel an existing own request, press **Cancel request**. The dialog explains the request will be cancelled and reserved balance released. Enter a reason when the request is Approved or Completed; confirm **Cancel leave**. The cancellation uses `hris.leave.override` and records the reason.
5. Open **Me → My profile** (`/me/profile`) to update only the self-service fields enabled by the organisation configuration; use the account menu for account-level profile, password, appearance and 2FA.

See [the my leave page](#fig-hr-head-my-leave).

## WF-06 — Work through the approvals centre {#hr-head-wf-approvals}

1. Open **Work → Approvals** (`/approvals`). The default filter is **Pending**; **Completed** shows decided work. Invalid `status` values show `VALIDATION_FAILED`.
2. Review a card for a leave request or attendance correction. The card shows type, due date, workflow status, requested values and reason.
3. Press **Review** to open `/approvals/[id]`.
4. Read the Workflow, Request details, Approval tasks and Decision history cards. The decision form appears only when the workflow is `IN_REVIEW` and you hold a pending task with the matching permission.
5. Choose **Approve**, **Reject** or **Return**. Add a comment; reject and return require one (`COMMENT_REQUIRED` if absent). The page shows _Decision recorded._ and the task leaves your pending list.
6. If the page says _No pending task is assigned to you for this request_, another approver owns the current step; do not attempt to bypass the workflow.
7. Development-plan approvals are part of the approval permission set but are not rendered in this leave/correction approvals list; use the API/workflow surfaces documented in [the route and API audit](#hr-head-route-api-audit) if an integration owns those tasks.

::: callout {type="warning" title="Separation of duties and state"}
Approvals enforce self-approval and state checks in the workflow service. If a request is already decided, expired or returned, the decision call fails with `CONFLICT_STATE`; refresh and review the current step instead of retrying blindly.
:::

## WF-06A — HR Head leave tier, delegation and correction decisions {#hr-head-wf-leave-tier}

This workflow is specific to the HR Head role assignment union (`HRIS-ROLE-003` + `LEAVE_HR_HEAD`) and covers the leave tier, delegation and correction boundaries that differ from a generic HR Admin checklist.

1. Sign in at `/login` with `hr.head@example.com` / `password`. The shell badge reads `HRD / HR Admin` because the primary system role is `HRIS-ROLE-003`; the account also holds the tenant role `LEAVE_HR_HEAD`. Confirm the effective set in [the permission matrix](#hr-head-permission-matrix) is 55 tokens.
2. Check the tenant leave tiers: the seeded `LEAVE.approval_tiers` value is `["MANAGER", "HRD"]` and the active `LEAVE_REQUEST` workflow definition has sequential `manager` and `hrd` steps (`allowSelfApproval: false`). To add the HR Head tier, a Tenant Admin or Platform Admin holding `hris.config.manage` posts `{"area":"LEAVE","key":"approval_tiers","value":["MANAGER","HRD","HR_HEAD"]}` to `POST /api/v1/config` (idempotency key required). HR Head cannot change this configuration.
3. Ask a user who holds `hris.leave.request` (for example `employee@example.com`) to submit a leave request, or use the leave API. On submission the active `LEAVE_REQUEST` definition is synchronised to the configured tiers (an audit `WORKFLOW_DEFINITION_UPDATED` with reason `leave_approval_tiers_sync` is written when it changes) and the `leave.submitted` notification is sent to the requester and pending assignees.
4. Open **Work → Approvals** (`/approvals`). The pending list contains tasks assigned to the HR Head user or to a delegator who has an active delegation to the HR Head. Seeded data has no workflow instances, so the list is empty until step 3. The list shows leave and attendance-correction workflow types only.
5. Press **Review** on a task to open `/approvals/[id]`. Read Workflow, Request details, Approval tasks and Decision history. When the current step is `hrd` or `hr_head` and HR Head owns a pending task, the decision form appears because `hris.leave.approve` is held. Choose **Approve**, **Reject** or **Return**; Reject/Return require a comment (`COMMENT_REQUIRED`), success shows _Decision recorded._, and the task leaves the pending list. Self-approval fails with `SELF_APPROVAL_FORBIDDEN`; stale or already-decided tasks fail with `CONFLICT_STATE`.
6. Delegation coverage: HR Head cannot create or end delegations because `hris.workflow.delegate` is absent (`POST/DELETE /api/v1/delegations*` returns `/403`). An approver with the delegate permission can delegate to the HR Head user for an active window (`startsAt <= now < endsAt`). Delegated tasks then appear in the pending list, the detail page is readable, and decisions record `delegatedFromUserId`; if more than one delegated pending leave task matches without a direct assignment, the leave decision fails with `CONFLICT_STATE` (`taskId: "ambiguous"`). Delegation creation/ending writes `WORKFLOW_DELEGATION_CREATED` / `WORKFLOW_DELEGATION_ENDED` under the delegator's session.
7. Attendance corrections are **in scope** for the seeded HR Head: open **People → Attendance → Correction requests** (`/attendance/corrections`), press **Review** on a pending row to open `/corrections/[correctionId]/decision`, or use **Bulk corrections** (`/corrections/bulk`) with a dry run first (maximum 200 rows). `hris.attendance.correction.approve` and `hris.attendance.correction.admin` are both held. A hypothetical user whose only role is `LEAVE_HR_HEAD` would not have these tokens.
8. Self-service surfaces: use `/me/attendance` for check-in/out, history and quota; `/me/attendance/corrections` to submit your own correction; `/me/leave` to review balances and cancel an own request (a reason is required for Approved/Completed, using `hris.leave.override`); `/me/profile` for configured self-service fields; `/me/payslips` for own payslips. `/me/leave/new` redirects to `/403` because `hris.leave.request` is not held.
9. Confirm outcomes in the notification bell/`/notifications` and in **Administration → Audit log** (`/admin/audit`), or through the `audit.events` report. Approval decisions write workflow/leave audit events (`WORKFLOW_TRANSITIONED`, `LEAVE_APPROVED`/`LEAVE_REJECTED`/`LEAVE_RETURNED`, `ATTENDANCE_CORRECTION_*`) and notification templates drive in-app messages.

::: callout {type="warning" title="Do not assume an approve-only HR Head"}
The seeded HR Head has the full 55-token HR Admin permission set plus the tenant role `LEAVE_HR_HEAD`. It can decide attendance corrections, manage people/attendance/performance and use HR Admin APIs; only delegation creation, workflow cancellation after approval for non-leave types and payroll-run approval are outside its tokens. If your organisation needs a leave-only approver, assign only `LEAVE_HR_HEAD` to a separate user — do not expect `hr.head@example.com` to behave that way.
:::

## WF-07 — Run a performance cycle {#hr-head-wf-performance}

1. Open **Performance → Cycles** (`/performance`).
2. Press **New cycle** (`hris.performance.cycle.manage`) and fill Cycle name, Company, Period start/end, Frequency, Rating scale, KPI weight (%), Competency weight (%) and the 360/calibration toggles. Weights must total 100 (`WEIGHT_CONFIG_INVALID`). Save; the cycle starts as Draft.
3. Edit the Draft if needed; press **Publish** to snapshot participants and notify them. Publishing changes the state and closes configuration.
4. Open **My performance** (`/performance/my`) and **Team reviews** (`/performance/team`) to verify the cycle selector.
5. In **Team reviews**, select the cycle:
   - With `hris.performance.goal.manage`, press **Set goals** for an employee when the cycle is Published or In progress. Add at least one goal; weights must total 100; provide a behavioural definition for every score. Save.
   - Use **Change target** to append a version with effective date and reason; previous versions remain in history.
   - With `hris.performance.goal.manage` or manager assessment, press **Assign peers** when 360 is enabled.
   - Press **Assess** to submit a manager assessment while the assessment window is open and the review is absent or Draft.
6. In **My performance**, use the tabs to manage your own goals, submit self assessment, complete assigned peer reviews, and review the result once aggregated. Submitted self scores are locked.
7. On the cycle detail page (`/performance/cycles/[id]`):
   - Use **Aggregate** on Submitted/In review reviews (`hris.performance.cycle.manage`).
   - Use **Calibrate** on eligible reviews when calibration is enabled (`hris.performance.calibrate`); enter a calibrated rating between 1 and scale and optional notes.
   - Review progress counts and rating distribution.
8. Press **Close cycle** when the cycle is In progress or Calibration. Resolve or waive every outstanding review in the dialog; closing finalises the cycle.

See [the performance cycles page](#fig-hr-head-performance-cycles).

## WF-08 — Competencies, development plans and career paths {#hr-head-wf-talent}

1. Open **Performance → Competency** (`/performance/competency`).
2. **Frameworks** tab: press **New framework**, optionally keep **Clone SHINE template** on, save. Add competencies with Code, Name, Category, Description and optional Levels JSON. Edit frameworks/competencies as needed.
3. **Mappings** tab: press **New mapping**, select Position, Framework, Competency, optional Expected level and Required; save. Optional mappings are informational.
4. **Gap results** tab: press **Compute gaps** (requires mapping management or manager assessment), choose Any cycle/employee/position filters and **Run computation**. Gaps with missing data show _Incomplete_ rather than inventing a value.
5. Open **Performance → Development** (`/performance/development`):
   - Press **New plan**, pick Employee and optional Cycle, add at least one item with Action, Type, Target date (required for at least one item), optional Success measure and Competency; save as Draft.
   - Edit the Draft; press **Submit** to start the approval workflow. **Close plan** is only enabled for Active or Completed plans and asks for an evaluation note.
6. Open **Performance → Career** (`/performance/career`):
   - Choose an employee; review the descriptive promotion-readiness card (never triggers a promotion).
   - Press **New career path** (`hris.careerpath.manage`), set From position, Job family, next-role rows, readiness criteria and Active; save. Edit existing paths from the table.

## WF-09 — Read and print payslips {#hr-head-wf-payslips}

1. Open **Payroll → Payslips** (`/payroll/payslips`) to list payslips in `COMPANY` scope. Columns: Payslip, Employee, Period, Company, Status, Gross, Net and Actions. HR Head holds `hris.salary.view`, so amounts render unless a field is masked by another rule.
2. Press **View** to open `/payroll/payslips/[id]` for the summary and deductions; press **Printable view** for `/payslips/[id]` with a **Print** button.
3. If a payslip has a linked document and you hold `hris.document.read`, press **Download document**. Masked payslips show `••••` and hide deduction details.
4. Open **Me → My payslips** (`/me/payslips`) for your own employee record. Seeded data has no finalized payslips yet, so this list starts empty.
5. Payroll periods, runs, run detail, adjustments and payroll reports are outside this role and redirect to `/403`.

## WF-10 — Reports, saved views and exports {#hr-head-wf-reports}

1. Open **Reports → Reports** (`/reports`). Only the nine reports visible to HR Head are listed: Employee directory, Employee headcount, Attendance recap, Leave balances, Leave recap, Performance rating distribution, Competency gap, Identity access review (via audit read) and Audit events.
2. Press **Open report** and set the filters declared by that report; press **Apply filters** or **Reset**. Invalid, disallowed or oversized filters show the translated error alert (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`).
3. Review the result summary (`{count} rows`, `As of`), masked-field banner and results table. Press **Clear filters** from the empty state when no rows match.
4. Press **Save view** to store the current filters with a View name and Visibility Private; sharing requires `hris.report.catalog.manage`, which is not granted, so keep views private. Apply, edit or delete your own views from the Saved views card; shared views from others are readable and evaluate your own scope when applied.
5. Press **Export** (enabled when you hold `hris.report.export` and, for sensitive reports, `hris.export`) and choose CSV or HTML; **Request export** shows _Export requested. Track progress in Exports._
6. Open **Reports → Exports** (`/exports`) to track statuses Queued, Running, Ready, Failed or Expired. Press **Download** only when Ready and not expired; download calls `createExportDownloadTokenAction` to issue a signed URL. Use **Request export** here to choose any accessible report.
7. Export jobs are asynchronous; if status is still Queued/Running, refresh later. Failed jobs show the translated error from the job record; expired artifacts require a new request.

See [the employee directory report](#fig-hr-head-report-employee-directory).
::: callout {type="warning" title="Sensitive data in reports and exports"}
`employee.directory`, `performance.rating_distribution` and `audit.events` are marked sensitive. Exports of sensitive reports require `hris.export` (which HR Head holds), but projects or audiences without that permission see the export disabled. Only seeded demo data appears in this manual.
:::

## WF-11 — Notifications, approvals and audit follow-up {#hr-head-wf-notifications-audit}

1. Use the header bell or **Work → Notifications** (`/notifications`) to review announcement and workflow alerts. Filter **All** or **Unread only**; use **Mark read** on an item or **Mark all read**. Unread count updates in the bell badge.
2. If **Mark all read** is disabled, there are no unread items; if a notification changes state concurrently, the action returns _This notification is no longer unread._ Refresh.
3. Open **Administration → Audit log** (`/admin/audit`) to inspect append-only tenant activity. Filter by Actor (dropdown only if identity user read is available; otherwise the actor filter component shows its available input), Action, Entity type, Entity ID, From and To.
4. Expand **Show details** on an event to read Before, After, Reason, Request ID, IP address and Sensitive flag. Audit records cannot be edited or deleted.
5. Cross-check a workflow decision, bulk correction, export request or profile change in the audit log; the audit trail is the source of truth for sensitive actions.

See [the notifications page](#fig-hr-head-notifications).

## WF-12 — Account settings and two-factor authentication {#hr-head-wf-settings}

1. Open the account menu at the bottom of the sidebar and choose **Profile** (`/settings/profile`). Update Name, Email, Phone or Job title and press **Save profile**. Changing email may require verification; invalid input shows field errors.
2. Choose **Password** (`/settings/password`) to set a new password (8–128 characters, confirmed twice). Other sessions are revoked after a successful change.
3. Choose **Appearance** (`/settings/appearance`) to switch theme (Light/Dark/System), language (English/Bahasa Indonesia) and color theme.
4. Choose **Security** (`/settings/security`) to enable 2FA: confirm your password, scan the QR code with an authenticator app, store the backup codes and enter the 6-digit code. To disable, confirm the password in the disable dialog.
5. Sign out from the account menu when finished; the session is revoked server-side.

See [the security settings page](#fig-hr-head-settings-security).

## Cross-module handoffs {#hr-head-handoffs}

The following table lists what changes in other modules after an HR Head action. The column "Actor cost" notes that some workflows require a second actor (separation of duties) or a different role.

::: table {#hr-head-handoffs-table caption="Cross-module handoffs from HR Head actions"}

| Action                                   | Immediate effect                                                                                   | Cross-module effect / notification                                                                                | Notes                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Create employee                          | Person, employee, preboarding employment and initial assignment created                            | Directory and reports update; onboarding tasks can be generated; audit event written                              | Code allocated by active template; duplicate returns `EMPLOYEE_DUPLICATE` |
| Update employee profile                  | Person/contact/statutory fields updated                                                            | Directory/report fields change; audit event written                                                               | Employment fields unchanged by design                                     |
| Create employment event                  | Event created as Pending approval or Scheduled (or applied immediately when no approval is needed) | Timeline updates; approval task or scheduled job may apply later; notifications and audit events written          | Supporting document may be mandatory; effective date max 30 days back     |
| Upload document                          | Document + current version created                                                                 | Timeline/onboarding selectors and document lists update; audit event written                                      | Supported PDF/PNG/JPEG/DOCX/XLSX                                          |
| Complete/waive onboarding task           | Task status changes; activation gate recalculates                                                  | Employee activation may unblock; notification/audit written                                                       | Waiver requires reason; evidence required for evidence tasks              |
| Organise unit/position/master            | Organisation/master record created, edited or archived                                             | Employee forms, reports and directories use the new labels; audit event written                                   | Archive blocked when in use                                               |
| Create site/shift/schedule               | Attendance configuration changes                                                                   | Punch validation and schedule resolution use it; audit event written                                              | Overlap/duplicate errors are explicit                                     |
| Submit or decide correction              | Correction enters/resolves workflow                                                                | Attendance days/exceptions recalculate after approval; approvals list updates; notifications/audit written        | Bulk corrections create batch records and audit                           |
| Cancel own leave request                 | Request becomes Cancelled; reserved balance released                                               | Leave balances and reports update; approval tasks skipped; audit written                                          | Reason required for approved/completed; override permission used          |
| Decide leave/correction task             | Workflow action recorded; task completed                                                           | Entity status changes (approved/rejected/returned); next approver task or completion; notifications/audit written | Comment required for reject/return; self-approval blocked                 |
| Publish performance cycle                | Participants snapshotted; status Published                                                         | Goals/assessments open; notifications to participants; audit written                                              | Draft configuration locks                                                 |
| Submit assessment/aggregate/calibrate    | Review status/rating fields change                                                                 | Cycle progress/distribution and results update; reports change; audit written                                     | Raw scores locked after submission                                        |
| Create development plan / submit / close | Plan lifecycle changes                                                                             | Approval workflow starts on submit; notifications/audit written                                                   | Draft-only edit; close needs evaluation note                              |
| Request export                           | Export job queued                                                                                  | Job appears in `/exports`; when ready a download token is available; notification/audit written                   | Sensitive report needs `hris.export`                                      |
| Create/update/delete saved view          | Saved view stored for the report                                                                   | Other users with access can see shared views (HR Head cannot share)                                               | Shared views evaluate viewer scope                                        |
| Report run or payslip view               | Read-only data shown                                                                               | Masked fields respect role; no mutation                                                                           | Audit read is separate                                                    |
| Profile/password/2FA change              | Account updated; sessions may be revoked                                                           | Security stat on dashboard updates; audit/security events recorded                                                | Password change revokes other sessions                                    |
| Notification read                        | Notification status READ                                                                           | Bell unread count decreases                                                                                       | Own notifications only                                                    |

:::

## Audit and notification reference {#hr-head-audit-notifications-reference}

::: table {#hr-head-audit-notifications-table caption="Where HR Head sees audit and notification outcomes"}

| Trigger                                                                                       | Notification surface                                                         | Audit surface                                       |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------- |
| Employee created/updated, event created/cancelled, document uploaded, onboarding task changed | In-app notification when a template is configured; bell and `/notifications` | `/admin/audit`, `audit.events` report               |
| Organisation, position, master changes                                                        | None by default; UI toast                                                    | `/admin/audit` with entity type/id and before/after |
| Attendance site/shift/schedule and correction decisions                                       | Workflow notifications to requester/approvers where configured               | `/admin/audit`, attendance correction records       |
| Leave request decision/cancellation                                                           | Workflow notification to requester                                           | `/admin/audit`, leave request history               |
| Performance cycle publish, assessment, calibration, closing                                   | Cycle published notification to participants; workflow notifications         | `/admin/audit`                                      |
| Export requested/ready/failed                                                                 | Notification where configured; status on `/exports`                          | `/admin/audit` `/api/v1/exports` events             |
| Profile/password/2FA changes                                                                  | Success toast; security status updates                                       | Security audit events                               |
| Notification read                                                                             | Bell badge count changes                                                     | No audit event expected for read-only inbox state   |

:::

::: callout {type="note" title="Notifications are template-driven"}
Notification text comes from tenant templates (`notification_templates`) and the seeded templates use the `en` and `id` locales. If no template is active for a channel/locale, the action still succeeds and the audit log remains the evidence. Do not treat a missing notification as a failed mutation; check `/admin/audit` and the entity screen.
:::
