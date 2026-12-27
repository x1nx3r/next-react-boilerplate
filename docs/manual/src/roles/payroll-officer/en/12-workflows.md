# Daily workflows {#payroll-officer-workflows}

This chapter walks through the tasks a Payroll Officer performs day to day.
Each section lists the steps, the screen fields that matter, the permission
token behind the action and the states you can meet. Figures use the seeded
demo data captured for this edition. All records are in company `STC`; the
seeded database starts with no periods, runs, payslips, adjustments, exports or
notifications.

## Sign in and orient {#payroll-officer-daily}

1. Open `/login` and sign in with `payroll@example.com` and password `password`.
2. The app redirects to `/dashboard`. Because the role lacks
   `hris.identity.user.read`, the dashboard shows the personal profile card:
   avatar initials `PO`, name **Payroll Officer**, email
   `payroll@example.com`, role badge **Payroll**, status **Active**, job title
   **Payroll Specialist**, phone `—`, and three cards **Role** (`Payroll`),
   **Status** (`Active`) and **Security** (`Disabled`).
3. Use the top bar for the sidebar toggle, breadcrumb, notification bell,
   language switcher (`English` / `Bahasa Indonesia`) and theme toggle. The
   sidebar shows **Home → Dashboard**, **Work → Approvals / Notifications**,
   **Payroll → Periods & runs / Adjustments / Payslips**, and **Reports →
   Reports / Exports**.
4. Open the account menu at the bottom of the sidebar for **Profile**,
   **Password**, **Appearance**, **Security** and **Sign out**.

::: figure {#fig-po-dashboard src="assets/screenshots/en/desktop/dashboard-annotated.annotated.webp" alt="Payroll Officer dashboard with the profile identity card boxed as 1, job and phone details boxed as 2 and the sidebar boxed as 3" caption="Payroll Officer dashboard personal view with profile card (1), contact details (2) and sidebar (3)"}

:::

::: callout {type="tip" title="Deterministic view"}
Manual screenshots fix `theme=light`, `color-theme=default` and the page locale
so figures are reproducible. Your own browser may show a different colour theme
from **Settings → Appearance**.

:::

## Open and close a payroll period {#payroll-officer-period-tasks}

1. Open **Payroll → Periods & runs** (`/payroll`). The page has two cards:
   **Payroll periods** and **Payroll runs**.
2. Choose **Open period**. Fill **Company** (defaults to `STC — STC`, the only
   in-scope company), **Period month** (`YYYY-MM`, defaults to the current UTC
   month, `2026-01` under the fixed manual clock), **Cut-off date** (optional;
   defaults to the last day of the month and must stay inside the month) and
   **Timezone** (optional; defaults to the company timezone `Asia/Jakarta`).
3. Submit. The toast reads **Payroll period opened.** and the period appears in
   the **Payroll periods** table with columns **Company**, **Period**,
   **Cut-off date**, **Status** (`Open`), **Closed at** (`—`) and **Actions**.
   The period is OPEN and can be chosen in the Create run dialog.
4. To lock the period, choose **Close period** on an OPEN row. The confirmation
   dialog **Close this payroll period?** explains that closing `{periodMonth}`
   snapshots the population and locks the period. Confirm to receive
   **Payroll period closed.**
5. Closing is refused with `CONFLICT_STATE` when an active (non-FINALIZED,
   non-PAID) run exists; the error toast shows **This change conflicts with the
   current status. Refresh and try again.**

::: figure {#fig-po-payroll src="assets/screenshots/en/desktop/payroll-annotated.annotated.webp" alt="Payroll screen with the Payroll periods card boxed as 1 and the Payroll runs card boxed as 2, each showing its empty state and action button" caption="Periods and runs screen with the periods card (1) and runs card (2) on the clean seed"}

:::

::: callout {type="warning" title="Period rules and audit"}
`periodMonth` must match `YYYY-MM` and is unique per company; a duplicate
returns `CONFLICT_STATE` (`period_already_exists`). A cut-off date outside the
month returns `VALIDATION_FAILED` (`must_be_inside_period`). Opening audits
`PAYROLL_PERIOD_OPENED`; closing takes the immutable `PopulationSnapshot` and
audits `PAYROLL_PERIOD_CLOSED`. Closing a closed period returns
`CONFLICT_STATE` (`already_closed`).

:::

## Create and calculate a payroll run {#payroll-officer-run-tasks}

1. On `/payroll`, choose **Create run** in the **Payroll runs** card. The
   button is disabled while no period exists (the clean seed). In the dialog
   fill **Period** (choices read `{Month Year} · {Company} · {Status}`), **Run
   type** (`Regular` or `Special`) and, only for **Special**, **Reason**
   (required, maximum 500 characters).
2. Submit. The toast reads **Payroll run created.** and the run appears with
   status **Draft**, version `0`, employee count from the population snapshot,
   and **—** for gross/net until calculated. Choose **View run** to open
   `/payroll/runs/[id]`.
3. On the run detail page the **Workflow controls** card shows only the steps
   available for the run state, your permissions and separation of duties.
   For a DRAFT run choose **Calculate** and confirm **Calculate this payroll
   run?**. The run moves DRAFT → CALCULATING → REVIEW, items are written with
   trace JSON and totals are stored; the toast reads **Payroll run calculated.**
4. Review the **Population snapshot** table (Employee, Eligibility, Snapshot
   at), the **Employee review** table (per-employee component breakdown, gross,
   deductions, employer cost, net), the **Variance** card, the **Monthly value**
   card and the **Adjustments** card.

::: table {#tbl-po-run-steps caption="Run workflow controls, states and tokens"}

| Step             | Visible when (permission and state)                                  | Form or dialog fields                                      | Success message and audit event                                               |
| ---------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Calculate        | `hris.payroll.run.execute` and status `DRAFT`                        | Confirmation only                                          | **Payroll run calculated.** / `PAYROLL_RUN_CALCULATED`                        |
| Verify           | `hris.payroll.run.verify` and status `REVIEW`                        | **Notes** (optional, max 500)                              | **Payroll run verified.** / `PAYROLL_RUN_VERIFIED`                            |
| Approve          | `hris.payroll.run.approve` and status `VERIFIED`                     | Confirmation only                                          | **Payroll run approved.** / `PAYROLL_RUN_APPROVED`                            |
| Finance sign-off | `hris.payroll.finance.signoff` and `APPROVED` with no sign-off yet   | Confirmation only                                          | **Finance sign-off recorded.** / `FINANCE_SIGN_OFF` (not shown for this role) |
| Finalize         | `hris.payroll.finalize` and `APPROVED` with finance sign-off present | Confirmation showing expected version                      | **Payroll run finalized.** / `PAYROLL_RUN_FINALIZED`                          |
| Record payout    | `hris.payroll.paid` and status `FINALIZED`                           | **Paid amount**, **Payment reference**, **Attempt status** | **Payout recorded.** / `PAYROLL_RUN_PAID` or `PAYROLL_PAYMENT_FAILED`         |

:::

::: callout {type="warning" title="Regular versus special runs"}
A **Regular** run requires a CLOSED period; creating one on an OPEN period
returns `CONFLICT_STATE` (`period_not_closed`). A **Special** run requires a
**Reason** (`reasonRequired`) and may use employee ids in the API only; the web
dialog does not expose an employee subset. Only one open (non-FINALIZED,
non-PAID) run per period is allowed (`CONFLICT_STATE`, `open_run_exists`).
Calculation fails with `INPUT_DATA_MISSING` (422) when any snapshot employee
lacks employment or effective compensation, and `VALIDATION_FAILED` when a
compensation allowance payload is invalid.

:::

## Verify, approve and hand off finance sign-off {#payroll-officer-approval-tasks}

1. On a REVIEW run choose **Verify**. Enter optional **Notes** and bind the
   expected version. The run moves to **Verified** and the toast reads **Payroll
   run verified.**
2. On a VERIFIED run choose **Approve** and confirm. The run moves to
   **Approved** and the toast reads **Payroll run approved.**
3. The actor who created the run cannot approve or finalize it
   (`SELF_APPROVAL_FORBIDDEN`); the button is disabled and shows **The actor
   who created this run cannot approve or finalize it.** The verifier cannot be
   the approver, finance signer or finalizer
   (`SEPARATION_OF_DUTIES_VIOLATION`); the button shows **You already performed
   another step on this run; separation of duties blocks this action.**
4. The **Finance sign-off** control is not visible for this role because it
   lacks `hris.payroll.finance.signoff`. Hand the approved run id to a finance
   actor (seed: `finance@example.com`, `HRIS-ROLE-009`, or the Platform Admin)
   to record finance sign-off on the APPROVED run. The stat card **Finance
   sign-off** shows the timestamp once recorded.
5. After finance sign-off, the APPROVED run shows **Finalize** for this role.
   Confirm **Finalize this payroll run?** (submits expected version). Finalizing
   freezes payroll items, generates payslips with numbers `PS-YYYYMM-00001…`,
   issues them, notifies employees and the toast reads **Payroll run
   finalized.**

::: callout {type="danger" title="Finalizing is the point of no return"}
Finalization requires the separate finance sign-off; without it the server
returns `FINANCE_APPROVAL_REQUIRED` (422). Finalization is also blocked for the
run requester (`SELF_APPROVAL_FORBIDDEN`) and for any actor who verified or
approved the run (`SEPARATION_OF_DUTIES_VIOLATION`). Once FINALIZED the items
are `FROZEN`; later corrections use post-final adjustments only.

:::

## Record the payout {#payroll-officer-payout-tasks}

1. Open a FINALIZED run and choose **Record payout**.
2. Fill **Paid amount** (defaults to the run total net; must equal `totalNet`
   with up to 2 decimals), **Payment reference** (required, max 128; placeholder
   **Bank transfer reference**) and **Attempt status** (`Succeeded` default,
   `Failed`, `Returned`).
3. A **Succeeded** attempt moves the run FINALIZED → PAID, marks payslips PAID
   with paid timestamp, creates a SUCCEEDED payment attempt, enqueues
   `payroll.payment.recorded`, audits `PAYROLL_RUN_PAID` and toasts **Payout
   recorded.** A `Failed` or `Returned` attempt leaves the run FINALIZED,
   writes a PaymentAttempt with that status and audits
   `PAYROLL_PAYMENT_FAILED`; you can retry with a new reference.
4. A paid amount different from `totalNet` returns `AMOUNT_MISMATCH` (422);
   the form keeps the dialog open and shows **The paid amount does not match the
   run net total.** A stale expected version returns `CONFLICT_STATE`
   (`stale_version`); refresh the run and retry.

::: figure {#fig-po-mobile-payroll src="assets/screenshots/en/mobile/payroll.webp" alt="Mobile view of the Payroll screen showing the stacked periods and runs cards, Open period button and empty-state text" caption="Payroll screen at the mobile viewport (390 × 844)"}

:::

## Payslips {#payroll-officer-payslip-tasks}

1. Open **Payroll → Payslips** (`/payroll/payslips`). The table shows
   **Payslip**, **Employee**, **Period**, **Company**, **Status**, **Gross**,
   **Net** and **Actions** (**View**, **Print**). On the clean seed the card
   shows **No payslips yet** with **Payslips are generated when a payroll run
   is finalized.**
2. Choose **View** to open `/payroll/payslips/[id]`. The header shows **Payslip
   {number}** and `{employee} · {period}`; actions are **Back to payslips** and
   **Printable view**. The summary lists **Employee**, **Period**, **Payslip
   number**, **Status**, **Gross**, **Net**, **Issued at** and **Paid at**; the
   **Deductions** card lists **Component** and **Amount** or **No deductions
   recorded.**
3. Because this role lacks `hris.document.read`, the **Download document**
   button is not rendered; use **Printable view** (`/payslips/[id]`). The
   printable page shows company, period, payslip number, employee, status, a
   Gross / deduction lines / Net table and **Generated from the finalized
   payroll run. Amounts are shown in the company currency.**, with **Back to
   payslip** and a browser **Print** button.
4. The role holds `hris.salary.view`, so gross, net and deductions are not
   masked; a role without that token would see `••••` and **Payslip amounts are
   masked for your role.** Opening a payslip writes `PAYSLIP_ACCESSED` with
   `own` and `masked` flags.

::: figure {#fig-po-payslips src="assets/screenshots/en/desktop/payroll-payslips-annotated.annotated.webp" alt="Payslips screen with the empty payslip panel boxed as 1, explaining that payslips are generated when a run is finalized" caption="Payslips screen on the clean seed with the empty-state panel (1)"}

:::

## Post-final adjustments {#payroll-officer-adjustment-tasks}

1. Open **Payroll → Adjustments** (`/payroll/adjustments`). The page shows the
   **Adjustment history** table and a **Create adjustment** button. The button
   is disabled when no FINALIZED or PAID run exists; a helper says **Finalize or
   pay a run before creating a post-final adjustment.**
2. Choose **Create adjustment**. Fill **Run** (only FINALIZED or PAID runs in
   company `STC`), **Employee** (snapshot employees of that run), **Adjustment
   type** (`Earning` or `Deduction`), **Amount** (positive, up to 2 decimals)
   and **Reason** (required, max 500). Submit. The toast reads **Adjustment
   submitted for approval.**
3. The adjustment is stored as **Pending approval**, the run version is bumped
   and a `PAYROLL_ADJUSTMENT` workflow starts with the seeded steps
   `payroll_owner` (role `HRIS-ROLE-004`) then `finance` (role
   `HRIS-ROLE-009`), `allowSelfApproval: false`. Audit event
   `ADJUSTMENT_CREATED` is written.
4. Only one open (PENDING_APPROVAL or APPROVED) adjustment per run and employee
   is allowed; a second returns `ADJUSTMENT_ALREADY_EXISTS` (409, **An open
   adjustment already exists for this employee and run.**). When the workflow
   completes, the adjustment becomes **Applied**, a delta payslip document and
   `ADJUSTMENT_<TYPE>` frozen item are written, `ADJUSTMENT_APPLIED` and
   `payroll.adjustment.applied` are emitted. A rejected/cancelled workflow sets
   **Rejected** and audits `ADJUSTMENT_REJECTED`, freeing the slot.

::: figure {#fig-po-adjustments src="assets/screenshots/en/desktop/payroll-adjustments-annotated.annotated.webp" alt="Adjustments screen with the Create adjustment button boxed as 1 and the empty Adjustment history card boxed as 2" caption="Adjustments screen with Create adjustment (1) and empty history (2)"}

:::

::: callout {type="note" title="Approvals boundary for adjustments"}
The Approvals sidebar item is visible because the role holds
`hris.payroll.run.approve`, but `/approvals` lists only leave requests and
attendance corrections; the detail page decision controls require
`hris.leave.approve` or `hris.attendance.correction.approve`. The Payroll
Officer therefore submits adjustments but does not decide them from this UI.
See [Troubleshooting](#payroll-officer-troubleshooting).

:::

## Reports, saved views and exports {#payroll-officer-report-tasks}

1. Open **Reports → Reports** (`/reports`). The catalog groups the four visible
   reports: **People → Employee headcount**, **Payroll → Payroll summary /
   Payroll variance**, **Performance → Performance rating distribution**.
   Each card shows the dotted key, filter count and **Open report**.
2. Open a report. **Filters** shows only the report's supported filters with
   **Apply filters** and **Reset**; the result line shows `N rows` and **As of
   {time}**. The **Saved views** card lists your views; **Save view** stores the
   current filter combination with **View name** (max 120) and **Visibility**;
   because the role lacks `hris.report.catalog.manage`, only **Private** is
   offered with the note **Sharing a view requires the report catalog manager
   permission.** Owned views show **Apply**, **Edit** and **Delete**; **Delete**
   confirms `Delete "{name}"? This cannot be undone.`
3. **Payroll summary**, **Payroll variance** and **Performance rating
   distribution** render **Export** disabled with **This sensitive report also
   requires the sensitive export permission.** The rating column is masked on
   **Performance rating distribution** with **Some fields are masked for your
   role** and `Values your role cannot read are omitted: Rating`.
4. **Employee headcount** is not sensitive. Its **Export** button opens the
   **Request export** dialog with **Format** `CSV` or `HTML` and **Request
   export**; the toast reads **Export requested. Track progress in Exports.**
   Export jobs queue as `Queued`, render as `Running`, finish as `Ready`
   (`Done`) or `Failed`, and expire after the configured retention window
   (default 24 hours) to `Expired`.
5. Open **Reports → Exports** (`/exports`). The header has **Back to reports**
   and **Request export** (offers only **Employee headcount**). The table shows
   **Report**, **Format**, **Status**, **Rows**, **Requested**, **Expires** and
   **Download**; pagination uses **Newer jobs** / **Older jobs**. **Download**
   is enabled only for a ready, unexpired artifact; it requests a signed URL
   valid 300 seconds and downloads the file. Expired or not-ready artifacts show
   **This export artifact has expired.** or **The export artifact is not ready
   yet.**

::: figure {#fig-po-report-summary src="assets/screenshots/en/desktop/report-summary-annotated.annotated.webp" alt="Payroll summary report with the Save view and disabled Export buttons boxed as 1 and the Filters card boxed as 2" caption="Payroll summary report with action buttons (1) and supported filters (2)"}

:::

::: figure {#fig-po-report-variance src="assets/screenshots/en/desktop/report-payroll-variance.webp" alt="Payroll variance report showing the disabled sensitive export reason, three filters, empty result count and empty saved views" caption="Payroll variance report on the empty seeded payroll baseline"}

:::

::: figure {#fig-po-report-rating src="assets/screenshots/en/desktop/report-performance-rating.webp" alt="Performance rating distribution report showing the masked rating alert, four filters and empty result state" caption="Performance rating distribution report with the masked Rating field"}

:::

## Review notifications {#payroll-officer-notification-tasks}

1. Open the bell in the top bar or **Work → Notifications** (`/notifications`).
2. Use **All** / **Unread only** to filter; **Mark all read** is disabled when
   the unread count is zero. Each row shows the subject (or **Notification**),
   body (or **No message content.**), timestamp, unread/read badge and **Mark
   read**.
3. The clean seed shows **No notifications** with **You're all caught up. New
   alerts will appear here.** and **Back to dashboard**; unread-only mode shows
   **No unread notifications** and **Show all notifications**.
4. Finalizing a run sends `payroll.payslip_available` in-app notifications
   (**Payslip available** / **Your payslip for {period} is available.**) to
   active users whose email matches a snapshot employee personal email.

::: figure {#fig-po-notifications src="assets/screenshots/en/desktop/notifications-annotated.annotated.webp" alt="Notifications screen with the All and Unread only filter boxed as 1 and the empty notifications panel boxed as 2" caption="Notifications page with filters (1) and empty state (2)"}

:::

## Approvals and self-service {#payroll-officer-self-service}

1. **Work → Approvals** (`/approvals`) shows **Pending** / **Completed**
   filters and the empty text **No approvals to review**; it lists only leave
   and attendance correction tasks, and this role has neither approval token.
2. **Settings → Profile** (`/settings/profile`): edit **Name** (2–120), **Email**
   (valid, unique; changing it sets email verification false and triggers a
   verification email), **Phone** (max 40), **Job title** (max 120) and choose
   **Save profile**; toast **Profile updated.**
3. **Settings → Password** (`/settings/password`): **Current password**, **New
   password** (8–128), **Confirm new password** (must match); change revokes
   other sessions and toasts **Password updated.** A wrong current password
   shows **Your password is incorrect.**
4. **Settings → Appearance** (`/settings/appearance`): choose **Theme**
   (`Light`, `Dark`, `System`), **Language** (`English` / `Bahasa Indonesia`,
   stored in the `locale` cookie) and a **Color theme** card from the generated
   palette list (default **Stripe**).
5. **Settings → Security** (`/settings/security`): the **Two-factor
   authentication** card shows **Disabled** on the seed. Choose **Enable 2FA**,
   confirm the password, scan the QR code or copy the secret, enter the
   **6-digit code** and save the backup codes; choose **Disable 2FA** and
   confirm the password to turn it off.

::: figure {#fig-po-approvals src="assets/screenshots/en/desktop/approvals-annotated.annotated.webp" alt="Approvals screen with the Pending and Completed filter boxed as 1 and the empty approvals panel boxed as 2" caption="Approvals screen for the Payroll Officer with only leave/correction tasks"}

:::

::: figure {#fig-po-exports src="assets/screenshots/en/desktop/exports-annotated.annotated.webp" alt="Exports screen with the Request export button boxed as 1 and the empty export jobs panel boxed as 2" caption="Exports screen with Request export (1) and empty jobs (2)"}

:::

## Cross-module handoffs {#payroll-officer-handoffs}

::: table {#tbl-po-handoffs caption="Payroll Officer actions and their downstream effects"}

| Action                          | Downstream effect                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Open period                     | Period available for run creation; audit `PAYROLL_PERIOD_OPENED`                                                     |
| Close period                    | Population snapshot locked; period closed; active runs block close; audit `PAYROLL_PERIOD_CLOSED`                    |
| Create run                      | Snapshot rows written with eligibility; one open run per period; audit `PAYROLL_RUN_CREATED`                         |
| Calculate run                   | Payroll items with trace JSON; totals stored; status REVIEW; audit `PAYROLL_RUN_CALCULATED`                          |
| Verify / Approve                | Version increments; recorded actors gate later steps; audit events written                                           |
| Finance sign-off (other actor)  | Sets `financeSignOffAt/By`; enables Finalize for this role; audit `FINANCE_SIGN_OFF`                                 |
| Finalize                        | Items FROZEN; payslips GENERATED→ISSUED with documents; notification; `payroll.finalized`; audit                     |
| Record payout (Succeeded)       | Run PAID; payslips PAID; payment attempt SUCCEEDED; `payroll.payment.recorded`; audit `PAYROLL_RUN_PAID`             |
| Record payout (Failed/Returned) | Run stays FINALIZED; payment attempt recorded; audit `PAYROLL_PAYMENT_FAILED`                                        |
| Create adjustment               | PENDING_APPROVAL adjustment + PAYROLL_ADJUSTMENT workflow; run version bump; audit `ADJUSTMENT_CREATED`              |
| Workflow completes adjustment   | APPLIED adjustment; delta payslip document and frozen item; `payroll.adjustment.applied`; audit `ADJUSTMENT_APPLIED` |
| Request export                  | QUEUED export job; worker output; audit `EXPORT_REQUESTED` / `EXPORT_COMPLETED` / `EXPORT_DOWNLOADED`                |
| Save, edit or delete saved view | Private view persisted for the actor; conflicts return `REPORT_VIEW_CONFLICT`                                        |

:::
