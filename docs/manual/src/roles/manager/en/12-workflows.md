# Workflows and daily tasks {#manager-workflows}

This chapter walks through the tasks a Manager performs in the seeded STC HRIS environment. Every route, label and seeded value was checked against the live application with the `manager@example.com` demo account; figures reference committed screenshots from the frozen-clock capture harness.

## Routine 1: start the day on the dashboard {#mgr-flow-dashboard}

1. Open the application URL and sign in at `/login` with `manager@example.com` and password `password`.
2. The app lands on `/dashboard`. Because the role does not hold `hris.identity.user.read`, the dashboard renders the personal fallback: profile card with avatar initials, **Engineering Manager**, `manager@example.com`, badges **Manager** and **Active**, **Job title** `Engineering Manager` and **Phone** `—`.
3. Three summary cards show **Role** `Manager`, **Status** `Active` and **Security** `Disabled` (two-factor not enabled).
4. Use the sidebar to reach **People → Directory** or **People → Attendance**, **Me** self-service, **Work → Approvals** and **Notifications**, **Payroll → Payslips**, **Performance** views and **Reports → Reports**. Settings pages are not in the main sidebar; open them from the **Profile**, **Password** and **Security** dashboard shortcuts or from the `/settings` page navigation.
5. Shortcut buttons **Profile**, **Password** and **Security** open `/settings/profile`, `/settings/password` and `/settings/security`.

::: figure {#fig-mgr-workflow-mobile src="assets/screenshots/en/mobile/dashboard.webp" alt="Mobile dashboard at 390 by 844 pixels showing the collapsed navigation header, profile card with Engineering Manager, role and status cards and settings shortcut buttons" caption="Mobile dashboard with collapsed navigation and personal fallback cards"}
:::

::: callout {type="note" title="Why the dashboard shows profile cards"}
The dashboard only renders identity statistics and the recent-users table when `hris.identity.user.read` is granted. Manager does not hold that token, so the dashboard is a personal summary and never lists users outside the role's scope.
:::

## Routine 2: inspect a direct report {#mgr-flow-person}

1. Open **People → Directory** (`/people`). The page title is **Employee directory** with the description **Search and browse employees within your access scope.**
2. The table shows exactly one row: **Employee code** `STC-00008`, **Legal name** `Software Engineer`, **Organization unit** `Engineering`, **Position** `Software Engineer`, **Status** `Active`, and the footer **Showing 1 rows** with pagination **Previous**, `1`, **Next** (both arrows disabled).
3. Filters are **Search** (placeholder **Code, name or email**), **Organization unit** (default **All organization units**; options include `ENG · Engineering`, `PLATFORM · Platform`, `PLATFORM_TEAM · Platform Team`, `PRODUCT · Product`, `PRODUCT_TEAM · Product Team`), **Status** (default **All statuses**; options **Preboarding**, **Probation**, **Active**, **Notice period**, **Terminated**, **Archived**), **Apply** and **Clear**. Search matches employee code, legal/preferred name and, for manager rows, administrative fields only; contact fields are not searchable for a manager.
4. Select the legal name to open `/people/<employee-id>`. The header shows **Software Engineer** with meta **STC-00008 · Active** and a **Back to directory** button.
5. A read-only alert lists masked fields: **Some fields are masked for your role: Date of birth, Gender, Photo document, Personal email, Phone, Address, Marital status, Dependents, Emergency contact, Education, NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** Masked values render as `••••`.
6. The **Profile** tab shows visible sections: **Identity** (Legal name, Preferred name), **Contact and family** (masked), **Statutory** (masked), **Bank** (masked), **Employment** (Employee code, Status, Organization unit `ENG · Engineering`, Position, Employment type, Start date `Jan 1, 2024`, End date, Contract end date, Probation end date) and **Reporting lines** (`Manager` `Engineering Manager`, `Type` `Primary`, `From` `Jan 1, 2024`, `To` `—`, `Note` `—`).
7. The **Timeline** tab shows **No timeline entries** and **Employment events will appear here after they are created.** There is no Create event button because `hris.event.create` is not granted.
8. The **Documents** and **Onboarding** tabs are visible in the tab strip, but opening either tab URL (`?tab=documents` or `?tab=onboarding`) redirects to `/403` because the role lacks `hris.document.read` and `hris.onboarding.read`.

::: figure {#fig-mgr-workflow-person src="assets/screenshots/en/desktop/person-detail-annotated.annotated.webp" alt="Direct report profile with the masked fields alert boxed as 1, the Profile, Timeline, Documents and Onboarding tabs boxed as 2, the Identity card boxed as 3 and a label that masked fields stay hidden" caption="Direct report profile: masked alert (1), tabs (2), identity card (3)"}
:::

::: callout {type="warning" title="Own record is not in the directory"}
The `DIRECT_REPORTS` scope does not include the manager's own employee record. `/people/<own-id>` redirects to `/403`; use **Me → My profile** for `STC-00007`.
:::

## Routine 3: review team attendance views {#mgr-flow-attendance}

1. Open **People → Attendance** (`/attendance`). Header buttons open **Attendance days**, **Attendance corrections** and **Attendance exceptions**.
2. The **Sites** tab lists `STC HQ` · company `STC` · address `Karawang` · timezone `Asia/Jakarta` · geofence `-6.30470, 107.30000 · 150 m` · **Active**. There is no New site or Edit control because `hris.attendance.site.manage` is not granted.
3. The **Shifts** tab lists `DAY` **Day Shift** (`08:00–17:00`, break `60 min`, late tolerance `0 min`, **Active**) and `NIGHT` **Night Shift** (`20:00–05:00 (crosses midnight)`, break `60 min`, late tolerance `0 min`, **Active**). Controls for create, edit and archive are hidden.
4. The **Schedules** tab lists `STC-00008 — Software Engineer`, shift `DAY — Day Shift`, from `2026-01-01`, to `—`, work days `Monday, Tuesday, Wednesday, Thursday, Friday`, **Active**. Create, edit and archive controls are hidden.
5. Open **Attendance days** (`/attendance/days`) and filter by **Employee ID** (the employee ULID shown in the profile URL, not the `STC-00008` code), **From**, **To** and **Status** (**All statuses**, **Present**, **Late**, **Absent**, **Leave**, **Holiday**, **Exception**, **Pending**). Submit with **Filter**.
6. Open **Attendance exceptions** (`/attendance/exceptions`) to filter by **Employee ID**, **Work date** and **Status** (**All statuses**, **Open**, **Pending**, **Approved**, **Rejected**, **Cancelled**). The empty panel reads **No attendance exceptions found** and **Missing punch exceptions appear here when the job detects them.**
7. Both pages use the direct-report scope (plus an explicit requested employee only when that employee is in scope). In the seeded baseline neither has rows because the seed creates no attendance events or days.

::: figure {#fig-mgr-workflow-attendance src="assets/screenshots/en/desktop/attendance-annotated.annotated.webp" alt="Attendance administration page with the three shortcut buttons boxed as 1, the Sites, Shifts and Schedules tabs boxed as 2, the site table boxed as 3 and a label naming sites, shifts and schedules" caption="Attendance administration: shortcuts (1), tabs (2), read-only site table (3)"}
:::

::: callout {type="tip" title="Time zone context"}
Employee faces and exception detection times use the employee timezone or tenant default `Asia/Jakarta`; the frozen-clock manual figures show `2026-01-01` in Asia/Jakarta and report "As of Jan 1, 2026, 7:00 AM" for the same clock instant.
:::

## Routine 4: submit your own attendance correction {#mgr-flow-correction-submit}

1. Open **Me → My attendance** (`/me/attendance`) and choose **Correction requests**, or open **Attendance → Attendance corrections** (`/attendance/corrections`).
2. Both pages render the same **Request a correction** form: **Work date** (date), **Correction type** (options **Missing check-in**, **Missing check-out**, **Wrong time**), **Proposed punch time** (datetime-local), **Reason** (required textarea) and **Submit correction**.
3. The form submits for the signed-in manager's own employee record; there is no employee selector. Limits come from tenant configuration: `correction_window_days` is 7 and future work dates are rejected.
4. On success the page returns `?submitted=1` and shows **Correction request submitted.** The workflow instance is `ATTENDANCE_CORRECTION` with sequential **Manager** then **HRD** tiers and `allowSelfApproval: false`.
5. `/attendance/corrections` lists corrections for direct reports in scope; `/me/attendance/corrections` lists your own corrections. Because the manager scope excludes the manager's own employee, a newly submitted own correction appears on `/me/attendance/corrections`, not in the team list.
6. `CORRECTION_WINDOW_EXPIRED` means the date is older than the 7-day window; `CORRECTION_ALREADY_EXISTS` means a pending correction already exists for the same date and type; `VALIDATION_FAILED` covers future dates and missing fields.

## Routine 5: decide a leave or attendance correction task {#mgr-flow-approvals}

1. Open **Work → Approvals** (`/approvals`). The filter toggles **Pending** (default) and **Completed**. The seeded inbox shows **No approvals to review** and **Tasks assigned to you appear here when a request needs your decision.**
2. When a direct report submits a leave request or attendance correction, the first workflow task resolves to the subject's PRIMARY manager, which is `manager@example.com`. The card shows a type badge (**Leave request** or **Attendance correction**), request fields (leave type, dates, days, status, reason; or work date, correction type, proposed time, status, reason), **Created** time and **Review**.
3. Select **Review** to open `/approvals/<workflow-id>`. The page shows **Workflow** details, **Request details**, **Timeline** with **Approval tasks** and **Decision history**, and the **Decision** card when you hold a pending task.
4. Enter an optional **Comment** and choose **Approve**, **Reject** or **Return**. Reject and return require a comment: the form shows **A comment is required for reject or return.** and the server rejects with `COMMENT_REQUIRED` if bypassed.
5. A manager cannot approve their own request (`SELF_APPROVAL_FORBIDDEN`); another assignee's task returns `FORBIDDEN_SCOPE`. After a first-tier approval the workflow advances to the HRD step; final approval applies the leave projection or corrected attendance event.
6. `CONFLICT_STATE` means the request was already decided or is no longer pending; refresh and review the current state.

::: figure {#fig-mgr-workflow-approvals src="assets/screenshots/en/desktop/approvals-annotated.annotated.webp" alt="Approvals page with the Pending and Completed filter boxed as 1, the empty approvals panel boxed as 2 and a label saying tasks assigned to you appear here" caption="Approvals inbox: Pending and Completed filter (1) and empty assigned-task panel (2)"}
:::

::: callout {type="danger" title="Decisions are workflow actions"}
Approving, rejecting or returning writes a workflow action, updates the leave or correction status and records an audit event (`LEAVE_APPROVED` or `ATTENDANCE_CORRECTION_APPROVED`, and siblings). Make sure the request details and comment are correct before submitting.
:::

## Routine 6: punch your own attendance {#mgr-flow-punch}

1. Open **Me → My attendance** (`/me/attendance`). The **Today** card reads `2026-01-01 · Asia/Jakarta`, badge **Not punched**, **Check-in** `—`, **Check-out** `—`, **Worked** `0 min`, **Late** `0 min`.
2. Choose **Work mode** (**At office (WFO)** or **Work from home (WFH)**), attach **Attendance photo** (a photo is required because `photo_required` is true), and optionally enter **Latitude (optional)** and **Longitude (optional)**. Leaving coordinates blank uses device geolocation; if the browser blocks location, enter both manually within -90 to 90 and -180 to 180.
3. **Check-in** is enabled; **Check-out** stays disabled until an open check-in exists. Successful punches toast **Checked in.** or **Checked out.** and appear in **Attendance history** once the day is computed.
4. Errors are mapped from the API: `CAMERA_PERMISSION_REQUIRED` when the photo is missing, `OUTSIDE_GEOFENCE` when the point is outside the 150 m radius, `GEOFENCE_NOT_CONFIGURED` when the site has no geofence, `NO_OPEN_CHECK_IN` when checking out without an open check-in, `WFH_NOT_ELIGIBLE` / `WFH_QUOTA_EXCEEDED` for work-from-home rules.
5. The **Leave quota** card shows own balances for period 2026: **Annual Leave** available 12, entitlement 12, used 0, pending 0; **Sick Leave** and **Unpaid Leave** all 0.

::: figure {#fig-mgr-workflow-me-attendance src="assets/screenshots/en/desktop/me-attendance.webp" alt="My attendance page showing the Today card for 2026-01-01 Asia/Jakarta with work mode, photo and coordinate fields, Check-in and Check-out buttons, Attendance history empty state and Leave quota cards" caption="My attendance: own punch card, history empty state and leave quota"}
:::

## Routine 7: run team performance work {#mgr-flow-performance}

1. Open **Performance → Team reviews** (`/performance/team`). In the seeded baseline there are no performance cycles, so the page shows **No published cycles** and **Your performance cycle will appear here once HRD publishes it.**
2. Once HRD publishes a cycle and moves it to `IN_PROGRESS`, the page lists direct reports in scope with columns **Employee**, **Goals**, **Self**, **Manager**, **Peers** and **Actions**, plus a **Team goals** card. The cycle selector uses the cycle name and period.
3. **Set goals** opens the goal dialog for a direct report while the cycle is published or in progress and no goals exist. Goals need titles, weights that add to 100 (`WEIGHT_CONFIG_INVALID`) and targets; saving records audit `PERFORMANCE_GOALS_SET`.
4. **Assess** opens the manager assessment form while the cycle is `IN_PROGRESS`, goals exist and the manager review is absent or draft. Scores must be whole numbers in the rating scale (`SCORE_OUT_OF_RANGE`); saving or submitting records `MANAGER_ASSESSMENT_SUBMITTED`. A closed window returns `ASSESSMENT_WINDOW_CLOSED`.
5. When the cycle enables 360 reviews, **Peer assignment** is available; assigning reviewers records `PEER_REVIEWER_ASSIGNED`. The role can do this because it holds `hris.performance.assessment.manager`.
6. **Performance → My performance** (`/performance/my`) reads the manager's own goals and result for published cycles; because the role lacks self and peer assessment tokens, `?tab=self` and `?tab=peers` redirect to `/403`.

::: figure {#fig-mgr-workflow-team src="assets/screenshots/en/desktop/performance-team.webp" alt="Team reviews page with the description set goals assess direct reports and track team review progress and the No published cycles empty state" caption="Team reviews in the seeded baseline: no published cycles"}
:::

## Routine 8: manage development plans, gaps and career readiness {#mgr-flow-development}

1. Open **Performance → Development** (`/performance/development`). The seeded page shows **No development plans yet** / **Create a development plan to track growth actions.** and **New plan** buttons.
2. **New plan** opens **New development plan** with **Employee** (manager self `STC-00007 — Engineering Manager` and direct report `STC-00008 — Software Engineer`), **Cycle** (**No cycle** when none is published), item rows with **Action**, **Type**, **Target date**, **Competency** (**No competency**), **Success measure**, **Add item**, **Submit for approval**, **Cancel** and **Create plan**.
3. Each item needs a target date (`validation.targetDateRequired`). Plans start in `DRAFT`; drafts expose **Edit** (`updateDevelopmentPlanAction`), **Submit** (`submitDevelopmentPlanAction`) and the closing flow for `ACTIVE`/`COMPLETED` plans (`closeDevelopmentPlanAction` with **Evaluation note**). Creating, updating, submitting, approving, rejecting and closing write `DEVELOPMENT_PLAN_*` audit events and emit `development.plan.submitted`, `.approved` or `.closed` notifications.
4. Open **Performance → Competency** (`/performance/competency`). Only **Gap results** is visible because the role holds `hris.competency.gap.read` and lacks the framework and mapping management tokens. The seeded page shows **No competency gaps yet** / **Compute gaps after mapping competencies to positions.**
5. **Compute gaps** opens **Compute competency gaps** with **Cycle** (**Any cycle**), **Employee** (**All employees in scope** or `STC-00008 — Software Engineer`) and **Position** (**All positions**), plus **Cancel** and **Run computation**. Running records `COMPETENCY_GAPS_COMPUTED`; incomplete data is flagged instead of inventing a gap.
6. Open **Performance → Career** (`/performance/career`). The selector lists `STC-00007 — Engineering Manager` and `STC-00008 — Software Engineer`; the default is the manager's own record. **Promotion readiness** shows badge **Insufficient data**, the note **Descriptive only — never triggers promotion.**, **Position** `Engineering Manager`, **Performance rating** `—`, **Tenure (years)** `2`, **Open development plans** `0`, **Missing data** **Performance rating** and **Competency gaps**, then **Competency gaps** and **Career paths** empty panels. No New career path button appears because `hris.careerpath.manage` is absent.

::: figure {#fig-mgr-workflow-development src="assets/screenshots/en/desktop/performance-development.webp" alt="Development plans page showing the description My and team development plans with approval workflow, New plan buttons and the No development plans yet empty state" caption="Development plans in the seeded baseline: New plan and empty state"}
:::

## Routine 9: run and save a scoped report {#mgr-flow-reports}

1. Open **Reports → Reports** (`/reports`). Seven cards appear in three module sections: **People** (Employee directory, Employee headcount), **Attendance & leave** (Attendance recap, Leave balances, Leave recap) and **Performance** (Performance rating distribution, Competency gap). Each card shows the report key, filter count and **Open report**.
2. Select **Open report** for **Employee directory** (`/reports/employee.directory`). The page shows **Back to reports**, **Save view**, a disabled **Export** button with **You need permission to request exports.**, a **Filters** card with **Search**, **Organization unit ID**, **Status**, **Employment type ID**, **Apply filters** and **Reset**, then `1 rows`, **As of Jan 1, 2026, 7:00 AM**.
3. The alert **Some fields are masked for your role** states **Values your role cannot read are omitted: Bank Account Holder, Bank Account Number, Bank Name, Base Salary, Bpjs Kesehatan No, Bpjs Tk No, Nik, Npwp, Personal Email, Phone.** The result table has 14 columns (Employee Id through Start Date) and one row for `STC-00008`, with Personal Email and Phone rendered as `••••`.
4. **Saved views** starts empty: **No saved views yet** / **Save the current filters to reuse them later.** Use **Save view** to open the dialog with **View name** and **Visibility** (**Private** only; **Sharing a view requires the report catalog manager permission.**) and **Save view**. Saved views can be **Apply**, **Edit** or **Delete** by their owner; saved view mutations write `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED` and `REPORT_VIEW_DELETED` audit events.
5. Use **Leave balances** to see the direct report's three balance rows (`Annual Leave` 12, `Sick Leave` 0, `Unpaid Leave` 0 for 2026). The other four accessible reports show **No rows match these filters** with **Adjust the filters or clear them to see the scoped data again.** and a **Clear filters** button when filters were supplied.
6. Filter values are validated: unsupported filters return `FILTER_NOT_ALLOWED`, invalid values `VALIDATION_FAILED`, oversized ranges `RANGE_TOO_LARGE`, and the page alert title is **Filters were not accepted**.

::: figure {#fig-mgr-workflow-report src="assets/screenshots/en/desktop/report-detail-annotated.annotated.webp" alt="Employee directory report with the Filters card boxed as 1, the masked fields alert boxed as 2 and a label pointing to scoped rows and saved views" caption="Employee directory report: filters (1), masked fields alert (2), scoped rows and saved views"}
:::

::: callout {type="warning" title="Exports are out of scope"}
The Exports page (`/exports`) and the Export button require `hris.report.export` (plus `hris.export` for sensitive reports) and the page also accepts `hris.audit.read`. Manager holds none of those tokens: Export stays disabled with the permission hint and `/exports` redirects to `/403`.
:::

## Routine 10: self-service profile, notifications and security {#mgr-flow-self-service}

1. Open **Me → My profile** (`/me/profile`). The masked alert lists **NIK, NPWP, BPJS Kesehatan number, BPJS Ketenagakerjaan number, Bank name, Bank account number, Bank account holder.** **Identity and employment** shows read-only `Legal name` Engineering Manager, `Employee code` `STC-00007`, `Status` Active, `Organization unit` Engineering, `Position` Engineering Manager, `Employment type` Full Time, `Gender` `—`, `Start date` Jan 1, 2024, `End date` `—`.
2. **Editable details** shows the seeded `self_service_fields` (`phone`, `address`, `emergencyContact`, `education`, `photo`): **Photo document** is read-only with **Photos are managed by HR and are read-only here.**; **Phone**, **Address line**, **City**, **Province**, **Postal code**, **Emergency contact name**, **Emergency contact phone**, **School or university**, **Level**, **Year** and **Save changes** are editable. Saving calls `updateSelfProfileAction` and writes an `EMPLOYEE_UPDATED` audit diff.
3. **Me → My leave** (`/me/leave`) shows balances and **My leave requests** empty (**No leave requests yet** / **Submit a leave request to see it here.**). There is no **Request leave** button because `hris.leave.request` is not granted; `/me/leave/new` redirects to `/403`. Cancellation appears only if an own request exists.
4. **Me → My payslips** (`/me/payslips`) shows **No payslips yet** / **Your payslips will appear here after payroll is finalized.** **Payroll → Payslips** shows the same empty state with **No payslips yet** / **Payslips are generated when a payroll run is finalized.**
5. **Work → Notifications** (`/notifications`) offers **All**, **Unread only**, **Mark all read** (disabled at 0 unread) and the empty panel **No notifications** / **You're all caught up. New alerts will appear here.** with **Back to dashboard**. Unread rows would offer **Mark read**.
6. **Settings → Profile** edits the account `Name`, `Email`, `Phone` and `Job title` with **Save profile**; changing email shows **Changing your email may require verification.** **Settings → Password** validates current, new (8–128 characters) and confirm passwords. **Settings → Appearance** switches **Theme** (**Light**, **Dark**, **System**), **Language** (`English`, `Bahasa Indonesia`) and colour theme palettes. **Settings → Security** shows **Two-factor authentication** `Disabled` with **Enable 2FA**, which opens a password confirmation dialog and then a QR/secret verification step with backup codes.

## Notifications, audit events and hand-offs {#mgr-flow-notifications-audit}

::: table {#tbl-manager-audit-notifications caption="Workflow actions, audit events and notification templates reachable from Manager screens"}

| Manager action                     | Workflow / effect                                   | Audit action                                                                       | Notification template                                                          |
| ---------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Submit attendance correction       | `ATTENDANCE_CORRECTION` workflow; manager then HRD  | `ATTENDANCE_CORRECTION_REQUESTED`                                                  | Missing-punch job sends `attendance.correction_required`; no decision template |
| Decide correction                  | Approve creates corrected event and recomputes day  | `ATTENDANCE_CORRECTION_APPROVED`, `_REJECTED`, `_RETURNED`, `ATTENDANCE_CORRECTED` | None configured on decision                                                    |
| Review leave request               | `LEAVE_REQUEST` workflow; manager then HRD          | `LEAVE_APPROVED`, `LEAVE_REJECTED`, `LEAVE_RETURNED`                               | `leave.approved` or `leave.rejected` to requester                              |
| Cancel own leave request           | Releases reservation; approved cancel needs reason  | `LEAVE_CANCELLED`                                                                  | None configured                                                                |
| Punch check-in / check-out         | Computes attendance day                             | `ATTENDANCE_CHECKED_IN`, `ATTENDANCE_CHECKED_OUT`                                  | None configured                                                                |
| Set goals / change target          | Goals and version history                           | `PERFORMANCE_GOALS_SET`, `GOAL_TARGET_CHANGED`                                     | None configured                                                                |
| Submit manager assessment          | Reviews and auto-aggregation when complete          | `MANAGER_ASSESSMENT_SUBMITTED`, `RATING_AGGREGATED`                                | None configured                                                                |
| Assign peer reviewers              | 360 review assignments                              | `PEER_REVIEWER_ASSIGNED`                                                           | None configured                                                                |
| Compute competency gaps            | Gap snapshot for scope                              | `COMPETENCY_GAPS_COMPUTED`                                                         | None configured                                                                |
| Create, update, submit, close plan | `DEVELOPMENT_PLAN` workflow; approve activates      | `DEVELOPMENT_PLAN_CREATED`, `_UPDATED`, `_SUBMITTED`, `_APPROVED`, `_CLOSED`       | `development.plan.submitted`, `.approved`, `.closed`                           |
| Save, edit, delete saved view      | Private or shared view records                      | `REPORT_VIEW_CREATED`, `REPORT_VIEW_UPDATED`, `REPORT_VIEW_DELETED`                | None configured                                                                |
| Update own employee profile        | Self-service fields and masked fields stay HR-owned | `EMPLOYEE_UPDATED`                                                                 | None configured                                                                |
| View own payslip                   | Masking flags recorded                              | `PAYSLIP_ACCESSED`                                                                 | None configured                                                                |

:::

::: table {#tbl-manager-handoffs caption="How Manager actions hand off to other roles and modules"}

| Manager action                          | Hand-off                                                                 | Destination / result                                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Approve a direct report's leave         | Leaves manager tier and enters HRD tier                                  | HRD approves or rejects; on final approval days project as `LEAVE` on the attendance calendar           |
| Approve a correction                    | Workflow completion calls the correction handler                         | New corrected attendance event is created and the `AttendanceDay` is recomputed; exception status syncs |
| Set goals and submit manager assessment | Feeds review scoring and HRD calibration                                 | Rating distribution and competency-gap reports reflect the cycle once HRD finalises it                  |
| Create and submit a development plan    | `DEVELOPMENT_PLAN` workflow with manager then HRD tiers                  | Plan activates on approval; employee receives `development.plan.approved`                               |
| Save a report view                      | Private by default; shared visibility needs `hris.report.catalog.manage` | Other roles never see a private view; shared views evaluate the viewer's own scope when applied         |
| Update self-service profile             | Writes person contact, address, emergency contact and education fields   | HR, Payroll and Manager views read the updated data; statutory and bank fields stay masked              |

:::
