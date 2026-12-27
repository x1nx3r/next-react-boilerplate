# Troubleshooting {#payroll-officer-troubleshooting}

This chapter lists the role-specific errors, empty states, validation messages
and 403 boundaries a Payroll Officer meets. Generic HTTP and form errors are in
the shared [Common errors](#common-errors) chapter.

## Access and 403 cases {#payroll-officer-access-errors}

::: table {#tbl-po-access-errors caption="Payroll Officer access and 403 cases"}

| Symptom                                                                           | Cause                                                                                 | Resolution                                                              |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `/me/payslips` redirects to `/403`                                                | The page also requires `hris.self.read`, which the role lacks; the nav item is hidden | Use `Payroll → Payslips` (`/payroll/payslips`) for company payslips     |
| `/approvals/[id]` redirects to `/403` or you cannot decide                        | The role has neither `hris.leave.approve` nor `hris.attendance.correction.approve`    | Use the Approvals list only to see that no leave/correction tasks exist |
| `/approvals` is visible but empty                                                 | The list shows only leave and attendance correction tasks, not payroll workflows      | Do not treat this as missing payroll data; use `/payroll`               |
| `/reports/<other key>` redirects to `/403`                                        | Report definition requires a token not held (for example `hris.employee.read`)        | Use the four visible reports listed in chapter 11                       |
| `/reports/unknown.key` shows the 404 card                                         | Unknown report key                                                                    | Check the dotted key from `/reports`                                    |
| Entire sidebar lacks People, Me, Hiring, Performance, Administration              | The role lacks every required token for those groups                                  | Those surfaces are out of scope for `HRIS-ROLE-004`                     |
| `/admin/*`, `/people`, `/organization`, `/attendance`, `/me/*` redirect to `/403` | Missing corresponding read/manage token                                               | Request access from an administrator only if the job requires it        |
| `/payroll/payslips/<id>` or `/payslips/<id>` redirects to `/403`                  | Payslip belongs to another company/tenant or is out of scope                          | Open payslips from `/payroll/payslips` in company `STC`                 |
| `/payroll/runs/<id>` redirects to `/403`                                          | Run belongs to another company/tenant or the company is outside `COMPANY` scope       | Open runs from `/payroll` for company `STC`                             |
| Generated **Download document** hidden on payslip detail                          | The button requires `hris.document.read`, which is not held                           | Use **Printable view** (`/payslips/[id]`) and the browser Print button  |
| Export button disabled on a report                                                | Sensitive report export requires `hris.export`, which is not held                     | Only Employee headcount is exportable for this role                     |
| Login redirects to `/login?next=…`                                                | No session or the session expired                                                     | Sign in again with `payroll@example.com`                                |

:::

## Empty states on the clean seeded baseline {#payroll-officer-empty-states}

The seed ships no payroll periods, runs, payslips, adjustments, exports or
notifications, so these screens open in their empty state until you create
records.

::: table {#tbl-po-empty-states caption="Empty states and what to do next"}

| Screen                                     | Empty title and helper                                                                                   | What to do next                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/payroll` periods card                    | **No payroll periods yet** / **Open a period to start preparing a payroll run.**                         | Choose **Open period** and fill company, month, optional cut-off and timezone              |
| `/payroll` runs card                       | **No payroll runs yet** / **Close a period, then create a run to calculate payroll.**                    | Close an open period, then choose **Create run** (disabled until a period exists)          |
| `/payroll/adjustments`                     | **No adjustments yet** / **Create an adjustment from a finalized or paid run.**                          | Finalize or pay a run first; **Create adjustment** stays disabled until then               |
| `/payroll/payslips`                        | **No payslips yet** / **Payslips are generated when a payroll run is finalized.**                        | Finalize a payroll run so payslips are generated                                           |
| `/reports/employee.headcount`              | **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.**     | Apply a year/date filter or clear filters; the default month returns the current headcount |
| `/reports/payroll.summary`                 | **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.**     | Create, calculate and finalize a run for company `STC`, then reopen                        |
| `/reports/payroll.variance`                | **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.**     | Finalize two runs for company `STC` so a previous run exists                               |
| `/reports/performance.rating_distribution` | **No rows match these filters** / **Adjust the filters or clear them to see the scoped data again.**     | Seed has no performance cycles; rows appear when cycles and ratings exist                  |
| `/exports`                                 | **No export jobs yet** / **Request an export from a report or from this page.** and **Browse reports**   | Request the Employee headcount export and return once the worker finishes                  |
| `/notifications`                           | **No notifications** / **You're all caught up. New alerts will appear here.** with **Back to dashboard** | Finalize a run to trigger `payroll.payslip_available` for matching demo users              |
| `/approvals`                               | **No approvals to review** / **Tasks assigned to you appear here when a request needs your decision.**   | Expected for this role; the list only covers leave/correction tasks                        |
| Report saved views card                    | **No saved views yet** / **Save the current filters to reuse them later.**                               | Choose **Save view** with **Private** visibility                                           |

:::

## Validation rules and messages {#payroll-officer-validation}

Field validation runs in the browser (Zod) and again on the server. Field
messages are translation keys resolved in the form.

::: table {#tbl-po-validation caption="Payroll form validation rules and messages"}

| Form or field              | Rule                                                                                           | Message shown                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Required select or input   | Non-empty (`companyId`, `periodId`, `runId`, `employeeId`, payment reference)                  | **This field is required.**                                                                           |
| Text maximum               | `timezone` 100, `reason` 500, `paymentRef` 128, saved-view name 120                            | **This value is too long.**                                                                           |
| Period month               | Matches `YYYY-MM`                                                                              | **Use YYYY-MM format.**                                                                               |
| Cut-off date               | Valid date or empty; if present must be inside the period month                                | **Enter a valid date.** / server `VALIDATION_FAILED` (`must_be_inside_period`)                        |
| Money field                | Digits with up to 2 decimals (`^\d+(\.\d{1,2})?$`)                                             | **Enter a valid amount with up to 2 decimals.**                                                       |
| Adjustment amount          | Numeric and greater than zero                                                                  | **Amount must be greater than zero.**                                                                 |
| Special run reason         | Required when run type is `SPECIAL`                                                            | **A reason is required for special runs.**                                                            |
| Run type / adjustment type | One of `REGULAR`, `SPECIAL` / `EARNING`, `DEDUCTION`                                           | **Choose a valid value.**                                                                             |
| Payout attempt status      | One of `SUCCEEDED`, `FAILED`, `RETURNED`                                                       | **Choose a valid value.**                                                                             |
| Report filter values       | Allowed key, scalar value; numeric keys are integers; dates valid; date range at most 366 days | **Some fields are invalid. Check the highlighted inputs.** / `FILTER_NOT_ALLOWED` / `RANGE_TOO_LARGE` |

:::

## Payroll error codes {#payroll-officer-payroll-errors}

::: table {#tbl-po-error-codes caption="Payroll error codes and resolution"}

| Code                             | Message shown (EN)                                                        | When and how to resolve                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `CONFLICT_STATE`                 | **This change conflicts with the current status. Refresh and try again.** | Duplicate period, active run blocks close, open run exists, invalid transition, closed period, stale version; refresh and re-read the run |
| `VALIDATION_FAILED`              | **Some fields are invalid. Check the highlighted inputs.**                | Cut-off outside month, special reason missing, employee not in run, blank ids; fix the highlighted field                                  |
| `NOT_FOUND`                      | **The requested record was not found.**                                   | Unknown period/run/payslip/adjustment id; return to the list                                                                              |
| `FORBIDDEN_SCOPE`                | **Your role or data scope does not cover this action.**                   | Company/tenant outside scope, missing permission, read-only impersonation; use a scoped record or another actor                           |
| `TENANT_SCOPE_VIOLATION`         | **This record belongs to another tenant.**                                | Record in `TCN`/`TCL`; only tenant `STC` records are in scope                                                                             |
| `UNAUTHORIZED`                   | **Sign in to continue.**                                                  | Session expired; sign in again                                                                                                            |
| `INPUT_DATA_MISSING`             | **Some employees are missing compensation or employment inputs.**         | Calculation found a snapshot employee without employment or effective compensation; add inputs and recalculate                            |
| `FINANCE_APPROVAL_REQUIRED`      | **Finance sign-off is required before this action.**                      | Finalize attempted before finance sign-off; ask a finance actor to sign off                                                               |
| `AMOUNT_MISMATCH`                | **The paid amount does not match the run net total.**                     | Payout amount differs from `totalNet`; enter the exact total net                                                                          |
| `SELF_APPROVAL_FORBIDDEN`        | **The requester cannot approve or finalize their own run.**               | Same account created and tries to approve/finalize; use another approver/finalizer                                                        |
| `SEPARATION_OF_DUTIES_VIOLATION` | **The same user cannot perform these separated steps.**                   | Same actor did a conflicting step; use a distinct actor for verify/approve/finance/finalize                                               |
| `ADJUSTMENT_ALREADY_EXISTS`      | **An open adjustment already exists for this employee and run.**          | Resolve or reject the open adjustment before creating another                                                                             |
| `IDEMPOTENCY_CONFLICT`           | **This request was retried with different data. Reload and try again.**   | Reused idempotency key with a different payload; reload and submit fresh                                                                  |
| `INTERNAL_ERROR`                 | **An unexpected server error occurred.**                                  | Payslip number sequence failure or unexpected adapter error; retry, then report with request id                                           |
| `EXPORT_EXPIRED`                 | **Export artifact has expired.**                                          | Download token requested after expiry; request a new export                                                                               |

:::

::: callout {type="warning" title="Separation of duties in practice"}
The UI disables a lifecycle step and shows **The actor who created this run
cannot approve or finalize it.** or **You already performed another step on
this run; separation of duties blocks this action.** The server enforces the
same rule with `SELF_APPROVAL_FORBIDDEN` (403) and
`SEPARATION_OF_DUTIES_VIOLATION` (422). In the seeded demo there is one Payroll
Officer account, so use a distinct role (for example Platform Admin
`platform@example.com` or Finance Analyst `finance@example.com`) for the
conflicting step.

:::

## Report and export errors {#payroll-officer-report-errors}

::: table {#tbl-po-report-errors caption="Reporting and export errors"}

| Code                        | Message shown (EN)                                                                         | Resolution                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `REPORT_NOT_FOUND`          | **Report was not found.**                                                                  | Unknown report key; return to `/reports`                                 |
| `FILTER_NOT_ALLOWED`        | **One or more report filters are not allowed.**                                            | Use only the filters rendered for that report                            |
| `RANGE_TOO_LARGE`           | **The requested date range is too large.**                                                 | Narrow the from/to range to at most 366 days                             |
| `REPORT_VIEW_CONFLICT`      | **A saved view with this name already exists.**                                            | Choose another view name for that report                                 |
| `EXPORT_FORMAT_UNSUPPORTED` | **Only CSV and HTML exports are supported.**                                               | Choose `CSV` or `HTML`                                                   |
| `EXPORT_NOT_READY`          | **Export artifact is not ready.**                                                          | Wait until the job status is **Ready**; Download is disabled until then  |
| `EXPORT_EXPIRED`            | **Export artifact has expired.** / **This export artifact has expired.**                   | Request a new export job                                                 |
| `URL_EXPIRED`               | **This download link has expired. Prepare a new one.**                                     | Use **Download** again to request a fresh signed URL (valid 300 seconds) |
| Permission error on export  | **This sensitive report also requires the sensitive export permission.**                   | Only Employee headcount is exportable; do not attempt sensitive reports  |
| Sharing saved view blocked  | **Sharing a view requires the report catalog manager permission.** (note under visibility) | Only **Private** visibility is available to this role                    |

:::

## Self-service and notification errors {#payroll-officer-self-service-errors}

::: table {#tbl-po-self-service-errors caption="Self-service, notification and auth errors"}

| Symptom or code                        | Meaning                                                              | What to do                                                     |
| -------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- |
| `errors.emailInUse`                    | **That email is already in use.**                                    | Choose an email not used by another account                    |
| `validation.nameLength`                | **Name must be between 2 and 120 characters.**                       | Shorten or complete the name                                   |
| `validation.passwordLength`            | **Password must be between 8 and 128 characters.**                   | Use 8–128 characters                                           |
| `validation.passwordMismatch`          | **Passwords do not match.**                                          | Re-enter the confirmation                                      |
| `errors.incorrectPassword`             | **Your password is incorrect.**                                      | Enter the current password; repeated failures are rate limited |
| Two-factor code rejected               | `errors.invalidCode` — **That code is invalid.**                     | Enter the current 6-digit TOTP code from the authenticator     |
| Notification stale mark-read           | `errors.conflictState` — **This notification is no longer unread.**  | Refresh the list; the row was already read                     |
| `errors.tooManyRequests`               | **Too many attempts. Try again later.**                              | Wait before retrying sign-in or password confirmation          |
| Profile saved email needs verification | Email changed sets verification false and sends a verification email | Check mail transport and open the verification link            |

:::

## Frequently asked questions {#payroll-officer-faq}

::: table {#tbl-po-faq caption="Payroll Officer frequently asked questions"}

| Question                                                                       | Answer                                                                                                                                              |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Why is **Create run** disabled on `/payroll`?                                  | No payroll period exists yet. Open a period first; the dialog needs at least one period option.                                                     |
| Why does a Regular run fail on an OPEN period?                                 | Regular runs require a CLOSED period (`period_not_closed`). Close the period or create a Special run with a reason.                                 |
| Why can I not see **Finance sign-off**?                                        | The role lacks `hris.payroll.finance.signoff`. Ask Finance Analyst (`finance@example.com`) or Platform Admin to sign off the APPROVED run.          |
| Why can I not finalize an approved run?                                        | Finalize appears only after finance sign-off (`financeSignOffAt` set) and only for a distinct actor who did not verify/approve or create the run.   |
| Why can I not approve my own run?                                              | Separation of duties forbids requester approval/finalization (`SELF_APPROVAL_FORBIDDEN`). Use another approver account.                             |
| Why is the dashboard not the admin dashboard?                                  | The role lacks `hris.identity.user.read`; `/dashboard` falls back to the personal profile view.                                                     |
| Why is `/me/payslips` forbidden?                                               | It requires `hris.self.read` as well as `payslip.read`; the role lacks `self.read`. Use `/payroll/payslips`.                                        |
| Why is **Download document** missing on a payslip?                             | It requires `hris.document.read`; use **Printable view** (`/payslips/[id]`).                                                                        |
| Why can I export Employee headcount but not Payroll summary?                   | Employee headcount is non-sensitive; Payroll summary, Payroll variance and Performance rating distribution are sensitive and require `hris.export`. |
| Why is the Rating column empty on Performance rating distribution?             | The role lacks `hris.performance.cycle.read`; the field is masked and listed in the masking alert.                                                  |
| Why can I not share a saved view?                                              | Sharing requires `hris.report.catalog.manage`; only **Private** visibility is offered.                                                              |
| Why is the Approvals page empty even though I have `hris.payroll.run.approve`? | `/approvals` lists only leave and attendance correction tasks; payroll run approval happens on `/payroll/runs/[id]`.                                |
| Why does a closed period show a snapshot I cannot edit?                        | Closing writes an immutable `PopulationSnapshot`; later changes require a new period/run or adjustment.                                             |
| Why did my payout attempt leave the run FINALIZED?                             | **Failed** or **Returned** attempts are recorded without moving the run; only **Succeeded** marks it PAID.                                          |
| Why does a second adjustment for the same employee fail?                       | Only one PENDING_APPROVAL/APPROVED adjustment per run and employee is allowed (`ADJUSTMENT_ALREADY_EXISTS`).                                        |
| Where do I see audit events for my payroll actions?                            | This role cannot open `/admin/audit`; an Auditor or Platform Admin reads the audit trail. Events listed in chapter 16 are still written.            |

:::
