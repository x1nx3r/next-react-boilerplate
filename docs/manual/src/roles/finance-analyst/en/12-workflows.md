# Finance workflows {#finance-analyst-workflows}

The Finance Analyst's work sits at the end of the payroll cycle and in the
reporting/audit review loop. This chapter walks through each workflow step by
step, with the exact controls, confirmations, side effects and error codes
shown by the application. Every action is also re-checked on the server; the
UI only explains what the server will enforce.

## Daily review routine {#finance-analyst-daily}

1. Sign in as `finance@example.com` and land on `/dashboard`. Check the four
   stat cards (**Total users**, **Active users**, **Pending approval**,
   **Roles**), the **Users by role** and **User growth (30 days)** charts, and
   the **Recent users** table (latest five accounts).
2. Open **Payroll → Periods & runs** (`/payroll`) to see open/closed periods
   and runs for company `STC`. The role sees the current state only; it cannot
   create or move a run.
3. Open **Payroll → Payslips** (`/payroll/payslips`) when the Payroll Officer
   has finalized a run. Payslip amounts are visible and unmasked for this role
   because it holds `hris.salary.view`.
4. Open **Reports → Reports** (`/reports`) and run the periodic checks:
   **Payroll summary**, **Payroll variance**, **Employee headcount**,
   **Performance rating distribution**, **Identity access review** and
   **Audit events**.
5. Open **Administration → Audit log** (`/admin/audit`) to review company
   activity, and **Reports → Exports** (`/exports`) to track your export jobs.
6. Review **Notifications** for account alerts (none are seeded).

::: figure {#fig-fin-reports-annotated src="assets/screenshots/en/desktop/reports-annotated.annotated.webp" alt="Annotated Reports catalog showing four report cards grouped under People, Payroll and Performance with numbered boxes around Employee headcount, Payroll summary, Payroll variance and Performance rating distribution" caption="Report catalog entries visible to the Finance Analyst" width="100%"}
:::

## Finance sign-off on an approved payroll run {#finance-analyst-signoff-workflow}

Finance sign-off is the control step between payroll approval and
finalization. The Finance Analyst records it on an **approved** run, and the
Payroll Officer can then finalize the run (board approval remains a distinct
actor under separation of duties).

1. From `/payroll`, click **View run** on a run whose status badge reads
   **Approved**. Alternatively open `/payroll/runs/[run-id]` directly; the page
   guard requires `hris.payroll.run.read`.
2. Review the five summary cards: **Status** (with a `Version` hint),
   **Employees**, **Gross**, **Net** and **Finance sign-off** (dash until
   signed off). Amounts are shown because the role holds `hris.salary.view`.
3. Review the **Population snapshot** table (Employee, Eligibility, Snapshot
   at), **Employee review** table (Employee, Eligibility, Components, Gross,
   Deductions, Employer cost, Net) and the **Variance** block (compared with the
   previous finalized run for the company). The **Monthly value** block is not
   rendered for this role, and the **Adjustments** card is absent.
4. In the **Workflow controls** card (`Actions are gated by your permissions,
run state and separation of duties.`), the **Finance sign-off** button is
   shown only when the run status is `APPROVED` and `financeSignOffAt` is
   empty. If another lifecycle step records the same actor, the button is
   disabled with one of the two reason lines:
   `You already performed another step on this run; separation of duties
blocks this action.` or `The actor who created this run cannot approve or
finalize it.`
5. Click **Finance sign-off** to open the confirmation dialog titled
   **Record finance sign-off?** with the description
   `Finance sign-off is required before finalizing the run and must be a
distinct actor.` Confirm with the **Finance sign-off** action button, or
   **Cancel**.
6. On success the toast reads `Finance sign-off recorded.`
   (`Persetujuan keuangan dicatat.` in Indonesian). The server:
   - requires `hris.payroll.finance.signoff` and a writable (non read-only
     impersonation) actor;
   - loads the run inside the actor's company scope and checks
     `expectedVersion`;
   - returns `CONFLICT_STATE` (`runId: run_not_approved`) if status is not
     `APPROVED` and `CONFLICT_STATE` (`financeSignOffAt: already_signed_off`)
     if sign-off already exists;
   - rejects the same actor who verified, approved or finalized the run with
     `SEPARATION_OF_DUTIES_VIOLATION`, and the actor who created it with
     `SELF_APPROVAL_FORBIDDEN`;
   - sets `financeSignOffAt` and `financeSignOffBy`, increments the run
     `version`, and writes an audit event `FINANCE_SIGN_OFF` on `PayrollRun`
     with before `{ status: "APPROVED", financeSignOffAt: null }` and an after
     snapshot including `financeSignOffBy`, `financeSignOffAt` and
     `totalNet`, marked **sensitive**;
   - revalidates `/payroll`, `/payroll/runs/[id]`, `/payroll/adjustments` and
     `/payroll/payslips`.
7. The dialog closes and the page refreshes. The **Finance sign-off** card now
   shows the sign-off timestamp in the company timezone (`Asia/Jakarta`), the
   **Finance sign-off** button disappears (the state is now signed off), and
   the Payroll Officer's **Finalize** button becomes available to a distinct
   actor.

::: callout {type="warning" title="Sign-off is one-way in the UI"}
There is no undo button for finance sign-off. If the wrong run was signed off,
the run must be handled through the payroll lifecycle by the Payroll Officer;
the Finance Analyst cannot finalize, edit or reverse the run from this role.
:::

## Recording a payout and failed attempts {#finance-analyst-payout-workflow}

After finalization the run status is `FINALIZED` and payslips exist for the
snapshot employees. The Finance Analyst records the payment attempt against
the finalized run using `hris.payroll.paid`.

1. Open the finalized run from `/payroll` with **View run**, or navigate to
   `/payroll/runs/[run-id]`.
2. The **Workflow controls** card now shows **Record payout** for a `FINALIZED`
   run (the button is tied to the permission and the run status only).
3. Click **Record payout**. The dialog titled **Record payout** explains:
   `Record the payment reference. The paid amount must match the run net
total.` It contains three fields plus hidden values:
   - **Paid amount** — prefilled with the run's total net from the page
     (blank when net cannot be viewed); decimal string with up to two decimals.
   - **Payment reference** — free text, placeholder
     `Bank transfer reference`, required, maximum 128 characters.
   - **Attempt status** — select with `Succeeded`, `Failed` and `Returned`;
     defaults to `Succeeded`.
   - Hidden `expectedVersion` and `clientRequestId` values protect the
     optimistic lock and idempotency.
4. Submit with **Record payout** or cancel with **Cancel**. Client validation
   uses the payroll messages `This field is required.`,
   `Enter a valid amount with up to 2 decimals.` and `This value is too long.`
5. Server behaviour (`recordPayout`):
   - requires `hris.payroll.paid` and rejects read-only impersonation with
     `FORBIDDEN_SCOPE`;
   - verifies the run belongs to company `STC`, checks `expectedVersion`
     (`CONFLICT_STATE` `stale_version`) and status `FINALIZED`
     (`CONFLICT_STATE` `run_not_finalized`);
   - compares the paid amount with `run.totalNet`; any difference returns
     `AMOUNT_MISMATCH` (HTTP 422, field `paidAmount: must_equal_total_net`,
     message `The paid amount does not match the run net total.`);
   - on **Succeeded**: sets the run to `PAID` with `paidAt`, increments the
     version, marks every payslip in the run `PAID` with `paidAt`, creates a
     `PaymentAttempt` with status `SUCCEEDED`, enqueues the domain event
     `payroll.payment.recorded`, and writes a **sensitive** audit event
     `PAYROLL_RUN_PAID` with the payment reference and amount;
   - on **Failed** or **Returned**: leaves the run `FINALIZED`, creates a
     `PaymentAttempt` with that status, and writes a **sensitive** audit event
     `PAYROLL_PAYMENT_FAILED` (with a reason field when supplied; the screen
     does not send one);
   - revalidates the payroll pages.
6. On success the toast reads `Payout recorded.` (`Pembayaran dicatat.`), the
   dialog closes and the page refreshes. A failed attempt keeps the dialog open
   with a form-level error (`FORM` alert) so the operator can correct the
   amount or reference; the run remains `FINALIZED` and **Record payout**
   remains available.
7. A payout recorded for a `PAID` run is no longer offered because the status
   no longer matches `FINALIZED`.

::: callout {type="danger" title="The paid amount must equal the run net total"}
The server never accepts a partial or over payment. Enter the exact net total
shown on the run; otherwise the dialog returns the red form alert
`The paid amount does not match the run net total.` and no audit event is
written.
:::

## Filtering a report, saving and applying a view {#finance-analyst-report-workflow}

Every report detail page (`/reports/[key]`) shares the same flow: filters,
saved views and the result table.

1. Open `/reports` and click **Open report** on one of the six cards.
2. On the report page, fill any of the listed filter inputs (**Filters** card,
   description `Only filters supported by this report are sent to the
query.`) and click **Apply filters** (or **Reset** to clear them). Filters
   travel in the query string and the server validates them against the
   report's allow-list.
3. The status line shows `{count} rows` and `As of {time}` in the company
   timezone. Wide reports extend horizontally and the table scrolls inside its
   bordered wrapper.
4. To keep a filter combination, click **Save view** in the page header. The
   dialog **Save view** asks for **View name** (required, 1–120 characters,
   placeholder `e.g. Active Jakarta staff`) and **Visibility**. Because the
   role does not hold `hris.report.catalog.manage`, the Visibility select offers
   only **Private** and the hint reads `Sharing a view requires the report
catalog manager permission.` Submit with **Save view**.
5. On success the toast reads `Saved view created.` The **Saved views** card
   lists the view with a **Private** badge and `Updated {time}` metadata, plus
   **Apply**, **Edit** and **Delete** buttons for the owner.
6. Click **Apply** (a `?view=<id>` link) to re-run the report with the saved
   filters. The status line shows an `Applied` badge with the view name and a
   **Clear view** button. URL filters override the saved filters for the same
   key.
7. **Edit** opens **Edit saved view** with the same name and visibility fields
   and **Save changes**; **Delete** opens the confirmation **Delete saved
   view?** (`Delete "<name>"? This cannot be undone.`) with **Delete view**.
   Toasts read `Saved view updated.` and `Saved view deleted.`
8. A duplicate name for the same user and report returns `REPORT_VIEW_CONFLICT`
   (`A saved view with this name already exists.`). Filter validation errors
   appear in an alert titled **Filters were not accepted** (see
   [Report and saved-view errors](#finance-analyst-report-errors)).

## Requesting, tracking and downloading an export {#finance-analyst-export-workflow}

The Finance Analyst can request exports only for reports the role can view and
that are not flagged sensitive (no `hris.export`).

1. Open `/exports` and click **Request export** in the header (or use the
   **Export** button on a report detail page, which preselects that report and
   passes its current filters).
2. In the dialog **Request export** (`Choose a format. The job runs in the
background and appears in Exports.`):
   - on `/exports`, choose **Report** from the select; for this role the list
     contains **Employee headcount** and **Identity access review** only;
   - on a report page the **Report** field is fixed text showing the report
     title;
   - choose **Format**: `CSV` or `HTML` (default `CSV`);
   - submit with **Request export** or cancel with **Cancel**.
3. On success the toast reads `Export requested. Track progress in Exports.`
   The server `requestExport` requires `hris.report.export`, the report view
   permission, and `hris.export` when the report is sensitive or its
   `exportPermission` is `hris.export`; it validates filters, `requestExport`
   accepts only `CSV`/`HTML` (`EXPORT_FORMAT_UNSUPPORTED` otherwise), queues a
   `ReportExportJob` in status `QUEUED`, and writes an audit event
   `EXPORT_REQUESTED` (the `q` filter is redacted in the audit summary).
4. `/exports` lists the job with columns **Report** (title plus report key),
   **Format**, **Status**, **Rows**, **Requested**, **Expires** and
   **Actions**. Status badges map to **Queued**, **Running**, **Ready**,
   **Failed** and **Expired**; a failed job also prints the mapped error text.
   Pagination uses `50` jobs per page with **Newer jobs** and **Older jobs**.
5. When a job is **Ready**, click **Download**. The button calls
   `createExportDownloadTokenAction`, which issues a signed token URL valid
   for 300 seconds (`/api/v1/files/<token>`), and then downloads the artifact
   without the session cookie. On success the toast reads `Download started.`
6. Download errors surface as mapped codes: `Export artifact has expired.`
   (`EXPORT_EXPIRED` / `URL_EXPIRED`), `Export artifact is not ready.`
   (`EXPORT_NOT_READY` / `NOT_FOUND`), or `Only CSV and HTML exports are
supported.` (`EXPORT_FORMAT_UNSUPPORTED`). Artifacts expire after the
   retention period (default 24 hours, configurable via `DOCUMENTS` /
   `export_retention_hours`); an expired ready job shows the badge **Expired**
   and its Download button is disabled with the title `This export artifact
has expired.`
7. Because the role holds `hris.audit.read`, `/exports` lists jobs requested
   by users in the company scope as well as the actor's own jobs, matching the
   company-scoped audit visibility.

::: figure {#fig-fin-summary-annotated src="assets/screenshots/en/desktop/report-payroll-summary-annotated.annotated.webp" alt="Annotated Payroll summary report page with numbered boxes around the Back to reports link, Save view button, disabled Export button, Filters card, Saved views card and empty result state" caption="Report detail controls, filters, saved views and empty result state" width="100%"}
:::

::: figure {#fig-fin-exports-annotated src="assets/screenshots/en/desktop/exports-annotated.annotated.webp" alt="Annotated Exports page with numbered boxes around the sidebar, the Request export button and the empty export jobs state with Browse reports" caption="Exports page: request control and empty job list" width="100%"}
:::

## Reviewing the audit trail {#finance-analyst-audit-workflow}

1. Open **Administration → Audit log** (`/admin/audit`). The page explains
   `Audit records are append-only and cannot be edited or deleted.`
2. Filter by **Actor** (select of the tenant's users when
   `hris.identity.user.read` is held), **Action** (placeholder
   `e.g. IDENTITY_USER_CREATED`), **Entity type** (placeholder `e.g. User`),
   **Entity ID** (placeholder `Record ID`), **From** and **To** dates. Click
   **Apply filters** or **Clear**.
3. Results are limited to the company scope (`companyId` in the resolved
   company ids) and paginated `50` per page. The table columns are
   **Occurred**, **Actor**, **Action**, **Entity** and **Details**. The
   **Show details** button expands a row to show **Reason**, **Request ID**,
   **IP address**, **Sensitive** (`Yes`/`No`) and the **Before** and **After**
   JSON snapshots (or `No snapshot`).
4. The audit log is empty at the seeded baseline. Company-scoped events from
   other roles and from your own finance sign-off, payout and payslip detail
   views appear here; your export requests write `EXPORT_REQUESTED` with
   `company_id = NULL`, so they do not appear in this company-scoped audit
   log. An expired pagination cursor shows the alert
   `The pagination cursor expired; showing the first page.`
5. The same audit data is available as the **Audit events** report with
   filters for actor user ID, actor name, action, entity type, entity name,
   entity ID, date range and limit (results remain company-scoped).

## What happens behind the scenes {#finance-analyst-behind-the-scenes}

::: table {#tbl-fin-side-effects caption="Side effects of the Finance Analyst's mutations"}

| User action               | Permission                        | Rows and state                                                                                                 | Audit event (sensitivity)                                                                                          | Event or notification                                                    |
| ------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Finance sign-off          | `hris.payroll.finance.signoff`    | `PayrollRun.financeSignOffAt/By` set, `version` incremented                                                    | `FINANCE_SIGN_OFF` on `PayrollRun` (sensitive)                                                                     | None                                                                     |
| Payout — Succeeded        | `hris.payroll.paid`               | Run `PAID` with `paidAt`, payslips `PAID`, `PaymentAttempt` `SUCCEEDED`, version incremented                   | `PAYROLL_RUN_PAID` on `PayrollRun` (sensitive)                                                                     | Event `payroll.payment.recorded`                                         |
| Payout — Failed/Returned  | `hris.payroll.paid`               | Run stays `FINALIZED`, `PaymentAttempt` created with that status                                               | `PAYROLL_PAYMENT_FAILED` on `PayrollRun` (sensitive)                                                               | None                                                                     |
| Request export            | `hris.report.export`              | `ReportExportJob` `QUEUED` (idempotent per `client_request_id`), revalidates `/exports` and report page        | `EXPORT_REQUESTED` with redacted `q` filter summary (`company_id` NULL; not shown in company-scoped audit screens) | Background processing sets `RUNNING`/`DONE`/`FAILED` and artifact expiry |
| Download export           | `hris.report.export` (re-checked) | Signed token URL valid 300 seconds; job and company scope re-checked                                           | Audit entries written by the export pipeline                                                                       | None                                                                     |
| Create/update/delete view | `hris.report.view`                | Private saved view row for the actor and report; duplicate names rejected                                      | Reporting mutation audit trail                                                                                     | None                                                                     |
| Refresh users             | `hris.identity.user.read`         | Revalidates `/admin/users` only                                                                                | None                                                                                                               | None                                                                     |
| Profile update            | session                           | Updates user name, email, phone, job title; email change clears verification and triggers a verification email | —                                                                                                                  | Verification email when the email changes                                |

:::

All finance mutations accept a `client_request_id` (or idempotency key) and
are written through the reporting/payroll mutation wrappers so retries with the
same key do not duplicate work. A retry with different data under the same key
returns `IDEMPOTENCY_CONFLICT` (`This request was retried with different data.
Reload and try again.`). While a run is being signed off or paid, an optimistic
version check returns `CONFLICT_STATE`
(`This change conflicts with the current state. Refresh and try again.`) when
another request changed the run first.

## Handoffs and notifications {#finance-analyst-handoffs}

- **Payroll Officer → Finance Analyst:** the Payroll Officer verifies and
  approves a run (distinct actors), then the Finance Analyst signs it off and
  the Payroll Officer finalizes it. Finalization marks payslips `GENERATED`
  and sends the in-app template `payroll.payslip_available` to active users
  whose personal email matches a snapshot employee; the Finance Analyst does
  not receive an automatic notification for this handoff in the seeded
  configuration.
- **Finance Analyst → Payroll Officer:** a successful payout event
  `payroll.payment.recorded` is enqueued for downstream consumers, and the run
  moves to `PAID`. A failed or returned attempt leaves the run `FINALIZED` so
  the payout can be retried.
- **Finance Analyst notifications:** `/notifications` shows only messages
  addressed to the actor. No notification templates target the Finance Analyst
  role specifically; the seeded account has zero notifications.
- **Approvals workflow boundary:** the seeded `PAYROLL_ADJUSTMENT` workflow
  definition lists an `HRIS-ROLE-009` finance approval step after the payroll
  owner, but the Finance Analyst holds no approval permission tokens, so the
  `/approvals` page redirects to `/403` and the role cannot act on approval
  tasks from the UI. Post-final adjustment creation itself belongs to the
  Payroll Officer (`hris.payroll.adjust`).
