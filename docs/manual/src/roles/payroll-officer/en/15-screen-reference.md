# Screen reference {#payroll-officer-screens}

This chapter is the field-by-field tour of every screen the Payroll Officer can
reach, plus the routes it cannot open. Each section gives the route, the guard,
the fields in reading order, the actions with their permission tokens, and the
loading, empty, error, disabled and 403 states. Shared navigation rules are in
[Navigation and permission model](#navigation-and-permissions).

## Dashboard {#payroll-officer-screen-dashboard}

**Route** `/dashboard` · **Guard** personal fallback when `hris.identity.user.read` is absent (the Payroll Officer lacks it) · **Navigation** Home → Dashboard.
**Fields.** Header **Dashboard** with description **A quick view of your team and access.** and action **Profile**. Profile card: avatar initials, **Profile** label, display name **Payroll Officer**, email `payroll@example.com`, role badge **Payroll**, status badge **Active**. Detail row: **Job title** (`Payroll Specialist`) and **Phone** (`—`). Three stat cards: **Role** (`Payroll`), **Status** (`Active`), **Security** (`Disabled`). Buttons **Profile**, **Password**, **Security**. The admin cards/charts/recent users are not rendered for this role.
**States.** Loading: app route skeleton from `src/app/(app)/loading.tsx`. Empty: not applicable (session user always present). Error: app segment error boundary. Disabled: no mutating controls. 403: `/dashboard` never redirects; without `hris.identity.user.read` it renders this personal view.

## Payroll periods and runs {#payroll-officer-screen-payroll}

**Route** `/payroll` · **Guard** `hris.payroll.period.read` OR `hris.payroll.run.read` · **Navigation** Payroll → Periods & runs.
**Fields.** Header **Payroll** with description **Manage payroll periods, runs, review, approvals, payslips and post-final adjustments.** The **Payroll periods** card has **Open period** (`hris.payroll.period.manage`, hidden without the token or when no company is in scope) and a table when rows exist: **Company**, **Period**, **Cut-off date**, **Status**, **Closed at**, **Actions** (**Close period** for OPEN rows when `period.manage`, otherwise `—`). The **Payroll runs** card has **Create run** (`hris.payroll.run.execute`; disabled when no period exists) and a table when rows exist: **Period**, **Company**, **Type**, **Status**, **Version**, **Employees**, **Gross**, **Net**, **Actions** (**View run**). Amounts render in company currency `IDR` because `hris.salary.view` is held.
**Dialogs.** **Open period**: **Company** (`STC — STC`), **Period month** (type month, default `2026-01`), **Cut-off date** (optional, hint **Optional. Defaults to the last day of the month.**), **Timezone** (optional, placeholder `Asia/Jakarta`, hint **Optional. Defaults to the company timezone.**), **Cancel**, **Open period**. **Close period**: alert **Close this payroll period?** with description **Closing {periodMonth} snapshots the population and locks the period.** and **Cancel** / **Close period**. **Create run**: **Period** (option label `{Month Year} · {Company} · {Status}` with hint **Regular runs require a closed period.**), **Run type** (`Regular` / `Special`), **Reason** (only for Special, hint **Required for special runs.**), **Cancel**, **Create run**.
**States.** Loading: `src/app/(app)/payroll/loading.tsx`. Empty: **No payroll periods yet** / **Open a period to start preparing a payroll run.** and **No payroll runs yet** / **Close a period, then create a run to calculate payroll.** Error: `payroll/error.tsx` boundary or toast (`CONFLICT_STATE`, `VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN_SCOPE`). Disabled: **Open period** hidden without `period.manage`; **Create run** disabled without periods; **Close period** shown only for OPEN rows and `period.manage`. 403: missing both read tokens redirects to `/403`.

## Payroll run detail {#payroll-officer-screen-run-detail}

**Route** `/payroll/runs/[id]` · **Guard** `hris.payroll.run.read` · **Reached from** **View run** on `/payroll`.
**Fields.** Header **Payroll run · {period}** with description `{company} · {type}` and **Back to periods & runs**. Five stat cards: **Status** (with hint **Version: N**), **Employees**, **Gross**, **Net**, **Finance sign-off** (timestamp or `—`). **Workflow controls** card: buttons **Calculate**, **Verify**, **Approve**, **Finance sign-off**, **Finalize**, **Record payout** conditioned by token, status and separation of duties; blocked controls render disabled with a reason line. **Population snapshot** card: **Employee** (`STC-000NN — Name`), **Eligibility** (`Eligible`, `Excluded`, `Joiner`, `Resigner`), **Snapshot at**. **Employee review** card: **Employee**, **Eligibility**, **Components** (code and amount, `(prorated)` suffix), **Gross**, **Deductions**, **Employer cost**, **Net**; amounts unmasked because `hris.salary.view` is held. **Variance** card: **Employee**, **Component**, **Current**, **Previous**, **Delta**, **Delta %**, **Flag**; description **Compared with the previous finalized run for this company.** with **Threshold: 10%.** and link **Open previous run** when one exists. **Monthly value** card (`hris.payroll.monthlyvalue.read`): **Employee**, **Effective date**, **Method**, **Components**, **Total**. **Adjustments** card: **Employee**, **Type**, **Amount**, **Reason**, **Status**, **Created at**, plus **Create adjustment** when `hris.payroll.adjust` and the run is FINALIZED or PAID.
**Dialogs.** **Verify**: **Notes** (optional) and **Verify**. **Approve / Finance sign-off / Finalize / Calculate**: confirmation dialogs with the matching title and description; finalize shows expected version. **Record payout**: **Paid amount** (defaults to total net), **Payment reference** (placeholder **Bank transfer reference**), **Attempt status** (`Succeeded` / `Failed` / `Returned`), **Cancel** / **Record payout**.
**States.** Loading: `payroll/runs/[id]/loading.tsx`. Empty: **No population snapshot** / **The snapshot is written when the run is created.**, **No employees in this run** / **The run population snapshot is empty.**, **No variance rows** / **Variance appears once there is a previous finalized run to compare.**, **No monthly value rows** / **Monthly value requires effective compensation in the period.**, **No adjustments for this run** / **Create an adjustment after the run is finalized or paid.**; `No workflow action is available for your role at this stage.` when no step applies. Error: `payroll/runs/[id]/error.tsx` or toast; unknown id renders 404; other-scope run redirects `/403`; stale version shows `CONFLICT_STATE`. Disabled: steps hidden when token/status absent and disabled with reason when separation-of-duties blocked; all buttons disabled while any lifecycle action is pending. 403: missing `run.read` or out-of-scope run redirects `/403`.

## Adjustments {#payroll-officer-screen-adjustments}

**Route** `/payroll/adjustments` · **Guard** `hris.payroll.adjustment.read` OR `hris.payroll.adjust` · **Navigation** Payroll → Adjustments.
**Fields.** Header **Payroll adjustments** with description **Create and track post-final payroll adjustments.** **Adjustment history** card with description **Adjustments stay pending until their workflow is approved and applied.** Table: **Run** (link to run when `run.read`), **Employee**, **Type** (`Earning` / `Deduction`), **Amount** (unmasked with `salary.view`), **Reason**, **Status** (`Pending approval`, `Approved`, `Rejected`, `Applied`), **Created at**, **Applied at**. **Create adjustment** button opens the dialog: **Run** (option `{period} · {company} · {type} · {status}`), **Employee** (snapshot employees; empty helper **This run has no snapshot employees.**), **Adjustment type**, **Amount** (placeholder `500000`), **Reason**, **Cancel**, **Create adjustment**.
**States.** Loading: `payroll/loading.tsx`. Empty: **No adjustments yet** / **Create an adjustment from a finalized or paid run.**; button disabled with helper **Finalize or pay a run before creating a post-final adjustment.** when no FINALIZED/PAID run exists. Error: `payroll/error.tsx` or `FormAlert` in the dialog (`ADJUSTMENT_ALREADY_EXISTS`, `VALIDATION_FAILED`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`). Disabled: dialog submit disabled when the selected run has no employees; **Create adjustment** hidden without `hris.payroll.adjust`. 403: missing both tokens redirects to `/403`.

## Payslips {#payroll-officer-screen-payslips}

**Route** `/payroll/payslips` · **Guard** `hris.payroll.payslip.read` · **Navigation** Payroll → Payslips.
**Fields.** Header **Payslips** with description **Payslips in your scope. Amounts are masked when your role cannot view salary.** Table when rows exist: **Payslip** (number or `—`), **Employee**, **Period**, **Company**, **Status** (`Generated`, `Issued`, `Paid`, `Failed`, `Revoked`), **Gross**, **Net**, **Actions** (**View**, **Print**). A masked notice line appears when any row has masked fields; for this role amounts are unmasked.
**States.** Loading: `payroll/loading.tsx`. Empty: **No payslips yet** / **Payslips are generated when a payroll run is finalized.** Error: `payroll/error.tsx` boundary. Disabled: not applicable. 403: missing `payslip.read` redirects to `/403`.

## Payslip detail {#payroll-officer-screen-payslip-detail}

**Route** `/payroll/payslips/[id]` · **Guard** `hris.payroll.payslip.read` · **Reached from** **View**.
**Fields.** Header **Payslip {number}** with description `{employee} · {period}`; actions **Back to payslips**, **Printable view** and, only when unmasked + `documentId` + `hris.document.read`, **Download document** (hidden for this role). **Payslip summary** card: **Employee**, **Period**, **Payslip number**, **Status**, **Gross**, **Net**, **Issued at**, **Paid at**. **Deductions** card: **Component**, **Amount** or **No deductions recorded.**
**States.** Loading: `payroll/loading.tsx`. Empty: **No deductions recorded.** Error: `payroll/error.tsx`; unknown id 404; other company `FORBIDDEN_SCOPE` → `/403`. Disabled: Download hidden without document token; masked role sees `••••` and **Payslip amounts are masked for your role.** 403: missing `payslip.read` or out-of-scope payslip redirects `/403`.

## Printable payslip {#payroll-officer-screen-printable-payslip}

**Route** `/payslips/[id]` · **Guard** `hris.payroll.payslip.read` · **Reached from** **Printable view** or **Print**.
**Fields.** Header **Printable payslip** with company name description; actions **Back to payslip** and **Print** (browser print). Card heading **Company: {name}** with description `{period} · {payslipNumber}`. Summary: **Employee**, **Period**, **Status**, **Payslip number**. Table **Description** / **Amount**: **Gross**, each deduction component line (or mask), **Net**. Footer note **Generated from the finalized payroll run. Amounts are shown in the company currency.**
**States.** Loading: `payslips/[id]/loading.tsx`. Empty: no deductions still renders Gross and Net rows. Error: `payslips/[id]/error.tsx`; unknown id 404; out-of-scope `/403`. Disabled: print controls hidden in print media (`print:hidden`). 403: missing `payslip.read` redirects `/403`.

## Reports catalog {#payroll-officer-screen-reports}

**Route** `/reports` · **Guard** `hris.report.view` · **Navigation** Reports → Reports.
**Fields.** Header **Reports** with description **Browse the report catalog grouped by module. Only reports in your permission scope are listed.** Groups with cards: **People → Employee headcount** (`employee.headcount`, 9 filters), **Payroll → Payroll summary** (`payroll.summary`, 7 filters) and **Payroll variance** (`payroll.variance`, 3 filters), **Performance → Performance rating distribution** (`performance.rating_distribution`, 4 filters). Each card has **Open report**.
**States.** Loading: `reports/loading.tsx`. Empty: **No reports available** / **Your role does not currently include any report you may view.** (not expected for this role). Error: `reports/error.tsx`. Disabled: not applicable. 403: missing `report.view` redirects `/403`.

## Report detail {#payroll-officer-screen-report-detail}

**Route** `/reports/[key]` · **Guard** `hris.report.view` plus the definition permission · **Reached from** **Open report**.
**Fields.** Header report title; actions **Back to reports**, **Save view** (when result loaded) and **Export** (`hris.report.export`; disabled with reason for sensitive reports). Reason line under header when export is unavailable. **Filters** card with only supported filters, **Apply filters**, **Reset**. Result line: `N rows` and **As of {time}**. Masked alert **Some fields are masked for your role** with `Values your role cannot read are omitted: {fields}`. **Saved views** card: each view name, **Private** / **Shared** / **Shared by another user** badge, **Applied** badge when selected, **Updated {time}**, **Apply**, **Edit**, **Delete** for owned views; **Save view** dialog **View name** (max 120, placeholder **e.g. Active Jakarta staff**) and **Visibility** (`Private`, with sharing note because `hris.report.catalog.manage` is absent). Table caption **{report} results** with per-report columns. Export dialog: **Report** (fixed title when opened from a report), **Format** `CSV` / `HTML`, **Request export**.
**Per-report fields.** **Employee headcount** (filters: **Organization unit ID**, **Status**, **Employment type ID**, **Date**, **As of date**, **From**, **To**, **Year**, **Period year**; columns: **Month**, **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Status**, **Employment Type Id**, **Employment Type Code**, **Headcount**; export enabled). **Payroll summary** (filters: **Company ID**, **Period ID**, **Run ID**, **Year**, **Month**, **Period month**, **Status**; columns: **Run Id**, **Company Id**, **Company Name**, **Company Code**, **Period Id**, **Period Month**, **Status**, **Finalized At**, **Employee Count**, **Gross**, **Deductions**, **Net**; export disabled). **Payroll variance** (filters: **Run ID**, **Current run ID**, **Company ID**; columns: **Run Id**, **Previous Run Id**, **Employee Id**, **Component Code**, **Current**, **Previous**, **Delta**, **Delta Pct**, **Flagged**; export disabled). **Performance rating distribution** (filters: **Cycle ID**, **Cycle**, **Organization unit ID**, **Company ID**; columns: **Cycle Id**, **Cycle Name**, **Org Unit Id**, **Org Unit Code**, **Org Unit Name**, **Rating** masked, **Count**; export disabled).
**States.** Loading: `reports/[key]/loading.tsx`. Empty: **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.** with **Clear filters** when filters are active; **No saved views yet** / **Save the current filters to reuse them later.** Error: unknown key renders 404; filter errors show **Filters were not accepted** and the resolved error; boundary for other errors. Disabled: **Export** disabled with **This sensitive report also requires the sensitive export permission.** on the three sensitive reports; **Shared** option absent from visibility; **Delete** only for own views. 403: missing `report.view` or definition permission redirects `/403`.

::: figure {#fig-po-report-mobile src="assets/screenshots/en/mobile/report-payroll-summary.webp" alt="Mobile view of the Payroll summary report showing the header actions, filter fields and empty result state stacked in one column" caption="Payroll summary report at the mobile viewport (390 × 844)"}

:::

## Exports {#payroll-officer-screen-exports}

**Route** `/exports` · **Guard** `hris.report.view` AND (`hris.report.export` OR `hris.audit.read`) · **Navigation** Reports → Exports.
**Fields.** Header **Exports** with description **Track export jobs, download ready artifacts and see when they expire.** Actions **Back to reports** and **Request export** (enabled; report selector offers only **Employee headcount**). Table: **Report** (title and dotted key), **Format** (`CSV` / `HTML`), **Status** (`Queued`, `Running`, `Ready`, `Failed`, `Expired`), **Rows** (`—` or count), **Requested**, **Expires**, **Actions** (**Download**). Footer **Showing {count} job(s)** and pagination **Newer jobs** / **Older jobs** / page number. Request dialog: **Report**, **Format**, **Request export**.
**States.** Loading: `exports/loading.tsx`. Empty: **No export jobs yet** / **Request an export from a report or from this page.** with **Browse reports**. Error: `exports/error.tsx`; download failures toast **This export artifact has expired.** or **The export artifact is not ready yet.**; unavailable request shows **You need permission to request exports.** or **No reports are available for export.** Disabled: **Download** only enabled for ready, unexpired `DONE` jobs; **Request export** disabled without `report.export` or exportable options. 403: missing `report.view` or both export/audit tokens redirects `/403`.

## Approvals {#payroll-officer-screen-approvals}

**Route** `/approvals` · **Guard** active session and any of `hris.leave.approve`, `hris.attendance.correction.approve`, `hris.developmentplan.approve`, `hris.payroll.run.approve` (held: `hris.payroll.run.approve`); otherwise redirects `/403` · **Navigation** Work → Approvals.
**Fields.** Header **Approvals** with description **Review leave and attendance tasks assigned to you.** Filter toggle **Pending** / **Completed** (`?status=PENDING|COMPLETED`). Cards show request type (**Leave request** or **Attendance correction**), due date, workflow status badge, request fields (**Leave type**, **Dates**, **Days**, **Status**, **Reason** or **Work date**, **Correction type**, **Proposed time**, **Status**, **Reason**), **Created** and **Review** link to `/approvals/[id]`. Only leave and attendance correction tasks are listed.
**States.** Loading: `approvals/loading.tsx`. Empty: **No approvals to review** / **Tasks assigned to you appear here when a request needs your decision.** Error: `approvals/error.tsx`; invalid status query shows a `VALIDATION_FAILED` form alert. Disabled: no payroll run tasks are listed on this screen. 403: no session redirects `/login`; `/approvals/[id]` redirects `/403` for this role because the detail guard/decision tokens require `hris.leave.approve` or attendance correction approval.

## Notifications {#payroll-officer-screen-notifications}

**Route** `/notifications` · **Guard** active session (no permission token) · **Navigation** Work → Notifications and the top-bar bell.
**Fields.** Header **Notifications** with description **Updates and alerts for your account.** Filter toggle **All** / **Unread only** and **Mark all read** (disabled at zero unread). Each row: unread accent bar or status, subject or **Notification**, body or **No message content.**, timestamp, **Unread** / **Read** badge, **Mark read** for unread rows. Footer **{count} notifications** and pagination.
**States.** Loading: `notifications/loading.tsx`. Empty: **No notifications** / **You're all caught up. New alerts will appear here.** with **Back to dashboard**; unread-only shows **No unread notifications** / **You have read every notification.** and **Show all notifications**. Error: `notifications/error.tsx` shows **Could not load notifications** / **Something went wrong while loading your notifications. Try again.** and **Try again**; stale mark-read returns **This notification is no longer unread.** Disabled: **Mark all read** disabled at zero unread. 403: no session redirects `/login`; a user sees only their own notifications.

## Settings redirect {#payroll-officer-screen-settings-root}

**Route** `/settings` · **Guard** session · **Behaviour** redirects to `/settings/profile`; it has no content or permission token.

## Profile settings {#payroll-officer-screen-settings-profile}

**Route** `/settings/profile` · **Guard** active session · **Navigation** account menu → Profile and Settings side nav.
**Fields.** Shared header **Settings** / **Manage your profile and preferences.** with side nav **Profile**, **Password**, **Appearance**, **Security**. Card **Profile** / **Update your personal information.** with **Name** (2–120), **Email** (valid; hint **Changing your email may require verification.**), **Phone** (max 40), **Job title** (max 120) and **Save profile**. Changing email clears verification and sends a verification email; a duplicate email returns **That email is already in use.**
**States.** Loading: app route skeleton. Empty: fields pre-filled from the session; optional fields may be blank. Error: `FormAlert` on the card (`errors.emailInUse`, `validation.nameLength`, `validation.email`, `errors.unexpected`). Disabled: **Save profile** disabled while pending. 403: no session redirects `/login`; no permission token beyond the session.

::: figure {#fig-po-settings-profile src="assets/screenshots/en/desktop/settings-profile.webp" alt="Profile settings screen showing Name, Email, Phone and Job title fields with the Save profile button" caption="Profile settings form for payroll@example.com"}

:::

## Password settings {#payroll-officer-screen-settings-password}

**Route** `/settings/password` · **Guard** active session · **Navigation** account menu → Password and Settings side nav.
**Fields.** Card **Password** / **Use a strong password you do not reuse.** with **Current password**, **New password** (8–128), **Confirm new password** and **Update password**. Successful change revokes other sessions and toasts **Password updated.**
**States.** Loading: app route skeleton. Empty: blank inputs. Error: `FormAlert` **Your password is incorrect.** or translated field messages (`validation.required`, `validation.passwordLength`, `validation.passwordMismatch`, `errors.tooManyRequests`). Disabled: submit disabled while submitting. 403: no session redirects `/login`.

::: figure {#fig-po-settings-password src="assets/screenshots/en/desktop/settings-password.webp" alt="Password settings screen with current password, new password and confirm new password inputs and Update password button" caption="Password settings form"}

:::

## Appearance settings {#payroll-officer-screen-settings-appearance}

**Route** `/settings/appearance` · **Guard** active session · **Navigation** account menu → Appearance and Settings side nav.
**Fields.** Card **Appearance** / **Choose how the app looks.** with **Theme** toggle (`Light`, `Dark`, `System`), **Language** select (`English`, `Bahasa Indonesia`; writes the `locale` cookie and refreshes), and **Color theme** grid of generated palette cards (default **Stripe**; description **Choose a palette for light and dark mode. The default is the Stripe-inspired palette.**).
**States.** Loading: app route skeleton. Empty: not applicable; preferences persist in cookies (`theme`, `color-theme`, `locale`). Error: no form error surface; failed language write leaves the current locale. Disabled: language select disabled while pending. 403: no session redirects `/login`.

::: figure {#fig-po-settings-appearance src="assets/screenshots/en/desktop/settings-appearance.webp" alt="Appearance settings screen with theme toggle, language select and a grid of colour theme cards starting with Stripe" caption="Appearance settings with theme, language and colour theme pickers"}

:::

## Security settings {#payroll-officer-screen-settings-security}

**Route** `/settings/security` · **Guard** active session · **Navigation** account menu → Security and Settings side nav.
**Fields.** Card **Security** / **Protect your account with two-factor authentication.** with **Two-factor authentication** state badge (**Enabled** / **Disabled**; Disabled on seed) and **Enable 2FA** / **Disable 2FA**. Enable dialog: **Confirm your password.**, **Enable 2FA**; then QR code with **Scan this QR code with your authenticator app.**, **Or enter this secret manually.**, **Save these backup codes somewhere safe. Each code works once.**, **6-digit code**, **Verify code**. Disable dialog: **Confirm your password.**, **Disable 2FA**.
**States.** Loading: app route skeleton. Empty: disabled state on clean seed. Error: **Your password is incorrect.** or **That code is invalid.**; no dialog closes on error. Disabled: verify disabled until 6 digits; submit disabled while password is empty or pending. 403: no session redirects `/login`.

::: figure {#fig-po-settings-security src="assets/screenshots/en/desktop/settings-security-annotated.annotated.webp" alt="Security settings screen with the two-factor authentication card boxed as 1 and its Enable 2FA button" caption="Security settings with two-factor authentication disabled (1)"}

:::

## Out-of-scope and unreachable routes {#payroll-officer-unreachable}

The coverage CLI classifies 36 routes as unreachable for this role. They are
listed here with their guard tokens so a reader can confirm the boundary; none
is a payment or payroll screen this role should reach.

::: table {#tbl-po-unreachable caption="Routes not reachable by the Payroll Officer"}

| Route                                  | Guard token or note                   | Result for this role                                 |
| -------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| `/admin/access`                        | `hris.identity.access.manage`         | `/403`                                               |
| `/admin/audit`                         | `hris.audit.read`                     | `/403`                                               |
| `/admin/roles`                         | `hris.identity.role.read`             | `/403`                                               |
| `/admin/roles/[id]`                    | `hris.identity.role.read`             | `/403`                                               |
| `/admin/users`                         | `hris.identity.user.read`             | `/403`                                               |
| `/approvals/[id]`                      | `hris.leave.approve` (coverage guard) | `/403` unless requester/assignee; no decision tokens |
| `/attendance`                          | `hris.attendance.read`                | `/403`                                               |
| `/attendance/corrections`              | `hris.attendance.read`                | `/403`                                               |
| `/attendance/days`                     | `hris.attendance.read`                | `/403`                                               |
| `/attendance/exceptions`               | `hris.attendance.read`                | `/403`                                               |
| `/corrections/[correctionId]/decision` | `hris.attendance.correction.approve`  | `/403`                                               |
| `/corrections/bulk`                    | `hris.attendance.correction.admin`    | `/403`                                               |
| `/hiring/candidates`                   | `hris.hiring.candidate.read`          | `/403`                                               |
| `/hiring/candidates/[id]`              | `hris.hiring.candidate.read`          | `/403`                                               |
| `/hiring/interviews`                   | `hris.hiring.application.manage`      | `/403`                                               |
| `/hiring/offers`                       | `hris.hiring.offer.manage`            | `/403`                                               |
| `/hiring/pipeline`                     | `hris.hiring.vacancy.read`            | `/403`                                               |
| `/hiring/vacancies`                    | `hris.hiring.vacancy.read`            | `/403`                                               |
| `/hiring/vacancies/[id]`               | `hris.hiring.vacancy.read`            | `/403`                                               |
| `/me/attendance`                       | `hris.attendance.read`                | `/403`; nav hidden                                   |
| `/me/attendance/corrections`           | no token (session only)               | not linked; Me group hidden                          |
| `/me/leave`                            | `hris.leave.read`                     | `/403`; nav hidden                                   |
| `/me/leave/new`                        | `hris.leave.request`                  | `/403`; nav hidden                                   |
| `/me/profile`                          | `hris.self.read`                      | `/403`; nav hidden                                   |
| `/organization`                        | `hris.org.read`                       | `/403`                                               |
| `/people`                              | `hris.employee.read`                  | `/403`                                               |
| `/people/[id]`                         | `hris.employee.read`                  | `/403`                                               |
| `/people/new`                          | `hris.employee.create`                | `/403`                                               |
| `/performance`                         | `hris.performance.cycle.manage`       | `/403`                                               |
| `/performance/career`                  | `hris.careerpath.manage`              | `/403`                                               |
| `/performance/competency`              | `hris.competency.gap.read`            | `/403`                                               |
| `/performance/cycles/[id]`             | `hris.performance.cycle.manage`       | `/403`                                               |
| `/performance/development`             | `hris.developmentplan.manage`         | `/403`                                               |
| `/performance/my`                      | `hris.performance.cycle.read`         | `/403`                                               |
| `/performance/team`                    | `hris.performance.cycle.read`         | `/403`                                               |
| `/settings`                            | no token (redirect)                   | redirects to `/settings/profile` (usable)            |

:::
