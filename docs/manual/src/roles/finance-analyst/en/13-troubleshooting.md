# Finance Analyst troubleshooting {#finance-analyst-troubleshooting}

This chapter lists the role-specific errors, empty states and redirects seen
with `finance@example.com`. Shared symptoms are covered in
[Common errors](#common-errors).

## 403 and forbidden pages {#finance-analyst-403}

When a page guard or data-scope check fails, the app redirects to `/403`. The
English page reads **Access denied** / `You do not have permission to view
this page.` with a **Back to dashboard** button; the Indonesian UI reads
**Akses ditolak** / `Anda tidak punya izin untuk melihat halaman ini.` with
**Kembali ke dasbor**.

::: table {#tbl-fin-403 caption="Routes that redirect to /403 for the Finance Analyst"}

| Route                                                                                                                                                                                                          | Cause                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/me/payslips`                                                                                                                                                                                                 | Page requires `hris.payroll.payslip.read` AND `hris.self.read`; only the first is held |
| `/me/profile`, `/me/attendance`, `/me/leave`, `/me/leave/new`, `/me/attendance/corrections`                                                                                                                    | Missing `hris.self.read`, `hris.attendance.read` or `hris.leave.read`                  |
| `/approvals`, `/approvals/[id]`                                                                                                                                                                                | `hasAny(actor, APPROVAL_PERMISSIONS)` is false; no approve token is held               |
| `/payroll/adjustments`                                                                                                                                                                                         | Missing `hris.payroll.adjustment.read` and `hris.payroll.adjust`                       |
| `/admin/access`                                                                                                                                                                                                | Missing `hris.identity.access.manage`                                                  |
| `/people`, `/people/new`, `/people/[id]`                                                                                                                                                                       | Missing `hris.employee.read` (or employee scope)                                       |
| `/organization`                                                                                                                                                                                                | Missing `hris.org.read`                                                                |
| `/attendance`, `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions`                                                                                                                         | Missing `hris.attendance.read`                                                         |
| `/hiring/vacancies`, `/hiring/pipeline`, `/hiring/candidates`, `/hiring/interviews`, `/hiring/offers`                                                                                                          | Missing hiring read/manage tokens                                                      |
| `/performance`, `/performance/my`, `/performance/team`, `/performance/competency`, `/performance/development`, `/performance/career`                                                                           | Missing performance/competency/development/career tokens                               |
| `/reports/employee.directory`, `/reports/attendance.recap`, `/reports/leave.balances`, `/reports/leave.recap`, `/reports/hiring.pipeline`, `/reports/hiring.candidates`, `/reports/performance.competency_gap` | Report definition requires a token the role does not hold                              |
| `/payroll/payslips/[id]`, `/payslips/[id]` with another company's payslip                                                                                                                                      | `FORBIDDEN_SCOPE` in `getPayslip` redirects to `/403`                                  |
| `/payroll/runs/[id]` with another company's run                                                                                                                                                                | `FORBIDDEN_SCOPE` in `getRun` redirects to `/403`                                      |

:::

Unknown or out-of-scope identifiers do not render error boundaries: a missing
run, payslip or role yields the **404** page (`Page not found` / `The page you
are looking for does not exist.` in English, `Halaman tidak ditemukan` / `Halaman
yang Anda cari tidak ada.` in Indonesian, with **Back to home** / **Kembali ke
beranda**), and an unknown report key yields the same 404 page.

## Payroll workflow errors {#finance-analyst-payroll-errors}

The finance sign-off and payout dialogs map domain errors to the shared
`errors.*` messages and show them as a toast or, for the payout dialog, as a
red form alert. Field errors use the `payroll.field.*` messages.

::: table {#tbl-fin-payroll-errors caption="Payroll errors the Finance Analyst can trigger and how to resolve them"}

| Code or condition                       | Message shown (EN)                                                     | When it happens and what to do                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `CONFLICT_STATE` (`run_not_approved`)   | `This change conflicts with the current state. Refresh and try again.` | Finance sign-off attempted on a run whose status is not `APPROVED`; wait for the Payroll Officer to approve it         |
| `CONFLICT_STATE` (`already_signed_off`) | `This change conflicts with the current state. Refresh and try again.` | Another actor already recorded finance sign-off; refresh the run                                                       |
| `CONFLICT_STATE` (`stale_version`)      | `This change conflicts with the current state. Refresh and try again.` | The run changed since the page loaded; refresh and retry with the new version                                          |
| `CONFLICT_STATE` (`run_not_finalized`)  | `This change conflicts with the current state. Refresh and try again.` | Payout attempted before the run is `FINALIZED`; ask the Payroll Officer to finalize it after sign-off                  |
| `AMOUNT_MISMATCH` (422)                 | `The paid amount does not match the run net total.`                    | Paid amount differs from the run's net total (field `paidAmount: must_equal_total_net`); enter the exact net           |
| `SEPARATION_OF_DUTIES_VIOLATION`        | `The same user cannot perform these separated steps.`                  | The actor already verified, approved or finalized the run (or another conflicting step); use a different finance actor |
| `SELF_APPROVAL_FORBIDDEN`               | `The requester cannot approve or finalize their own run.`              | The actor created the run; a different actor must record sign-off                                                      |
| `FORBIDDEN_SCOPE`                       | `Your role or data scope does not cover this action.`                  | Run belongs to another company, or the actor is in read-only impersonation                                             |
| `TENANT_SCOPE_VIOLATION`                | `This record belongs to another tenant.`                               | Run or payslip belongs to another tenant; the page redirects to `/403` or 404                                          |
| `NOT_FOUND`                             | `The requested record was not found.`                                  | Unknown run ID; page renders 404                                                                                       |
| `VALIDATION_FAILED`                     | `Some fields are invalid. Check the highlighted inputs.`               | Missing payment reference, non-decimal amount, negative expected version                                               |
| `IDEMPOTENCY_CONFLICT`                  | `This request was retried with different data. Reload and try again.`  | Same client request ID reused with a different payload; reload the dialog                                              |
| `FINANCE_APPROVAL_REQUIRED`             | `Finance sign-off is required before this action.`                     | Returned to a Payroll Officer finalizing without sign-off; not triggered by this role's own actions                    |
| Field `payroll.field.required`          | `This field is required.`                                              | Payment reference left empty, or expected version invalid                                                              |
| Field `payroll.field.invalidMoney`      | `Enter a valid amount with up to 2 decimals.`                          | Paid amount not a decimal string with at most two decimals                                                             |
| Field `payroll.field.tooLong`           | `This value is too long.`                                              | Payment reference longer than 128 characters, or client request ID longer than 128                                     |

:::

::: callout {type="note" title="Blocked workflow controls"}
When a run step is visible but blocked by separation of duties, the button is
disabled and the reason line reads either
`You already performed another step on this run; separation of duties blocks
this action.` or `The actor who created this run cannot approve or finalize
it.` In Indonesian the same lines read
`Anda sudah melakukan langkah lain pada proses ini; pemisahan tugas memblokir
aksi ini.` and `Aktor yang membuat proses ini tidak dapat menyetujui atau
memfinalkannya.`
:::

## Report and saved-view errors {#finance-analyst-report-errors}

Filter values are validated on the server and rejection is rendered in an
alert titled **Filters were not accepted** above the Filters card. Saved view
errors appear inside the dialog as a form alert.

::: table {#tbl-fin-report-errors caption="Report and saved-view errors for the Finance Analyst"}

| Code or condition          | Message shown (EN)                                                                               | Cause and resolution                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`        | `Some fields are invalid. Check the highlighted inputs.`                                         | Bad JSON in the `filters` query parameter, prototype keys, non-scalar filters, invalid date or non-integer numeric filter; clear the filters |
| `VALIDATION_FAILED` (date) | `Some fields are invalid. Check the highlighted inputs.`                                         | A date input with an invalid value or `to` earlier than `from`; correct the dates                                                            |
| `FILTER_NOT_ALLOWED`       | `One or more report filters are not allowed.`                                                    | A query parameter not in the report's filter list was sent; use the Filters card only                                                        |
| `RANGE_TOO_LARGE`          | `The requested date range is too large.`                                                         | Date range pair spans more than 366 days; narrow the range                                                                                   |
| `REPORT_NOT_FOUND`         | `Report was not found.`                                                                          | Unknown report key; return to `/reports`                                                                                                     |
| `REPORT_VIEW_CONFLICT`     | `A saved view with this name already exists.`                                                    | Duplicate saved-view name for this user and report; choose another name                                                                      |
| `NOT_FOUND`                | `The requested record was not found.`                                                            | A saved view ID no longer exists; remove the `view` parameter                                                                                |
| `FORBIDDEN_SCOPE`          | `Your role or data scope does not cover this action.`                                            | Report run or saved-view mutation outside the role's permissions or company scope; navigate to `/403`                                        |
| `NOT_FOUND` (payslip/run)  | `The requested record was not found.`                                                            | Dynamic detail record missing; the page renders 404                                                                                          |
| Filter field length        | `This value is too long.`                                                                        | A filter value longer than 500 characters; shorten it                                                                                        |
| Saved view name required   | `This field is required.`                                                                        | Blank name; enter 1–120 characters                                                                                                           |
| Saved view name too long   | `This value is too long.`                                                                        | Name longer than 120 characters                                                                                                              |
| Invalid visibility         | `Choose a valid value.`                                                                          | Visibility outside `PRIVATE` / `SHARED`; only **Private** is selectable for this role                                                        |
| Masked columns             | `Some fields are masked for your role` / `Values your role cannot read are omitted: Rating`      | Performance rating distribution hides the `Rating` column because `hris.performance.cycle.read` is not held                                  |
| Empty report result        | `No rows match these filters` / `Adjust the filters or clear them to see the scoped data again.` | No seeded data or filters match; use **Clear filters** or **Reset**                                                                          |
| Invalid audit cursor       | `The pagination cursor expired; showing the first page.`                                         | Expired `/admin/audit` cursor; the page reloads the first page with this alert                                                               |

:::

## Export and download errors {#finance-analyst-export-errors}

::: table {#tbl-fin-export-errors caption="Export and download errors for the Finance Analyst"}

| Code or condition                      | Message shown (EN)                                                                    | Cause and resolution                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `EXPORT_FORMAT_UNSUPPORTED`            | `Only CSV and HTML exports are supported.`                                            | Format other than CSV/HTML; choose one of the two offered values                                                               |
| `EXPORT_FORMAT_UNSUPPORTED` (form)     | `Choose a valid value.`                                                               | Format field outside the enum; reload the dialog                                                                               |
| `EXPORT_NOT_READY`                     | `Export artifact is not ready.`                                                       | Download clicked before the job reached `DONE`; wait for **Ready**                                                             |
| `EXPORT_EXPIRED` / `URL_EXPIRED`       | `Export artifact has expired.` / `This download link has expired. Prepare a new one.` | Artifact or signed token expired (token TTL 300 seconds, artifact retention default 24 h); request a new export                |
| `NOT_FOUND` (artifact)                 | `The requested record was not found.`                                                 | Job or artifact was removed; refresh `/exports`                                                                                |
| `FORBIDDEN_SCOPE`                      | `Your role or data scope does not cover this action.`                                 | Requesting a sensitive report or another company's job; only non-sensitive reports and company jobs are allowed                |
| `CONFLICT_STATE`                       | `This change conflicts with the current state. Refresh and try again.`                | Idempotency state changed; reload and retry                                                                                    |
| `IDEMPOTENCY_CONFLICT`                 | `This request was retried with different data. Reload and try again.`                 | Same request ID with different payload                                                                                         |
| Disabled Export — sensitive report     | `This sensitive report also requires the sensitive export permission.`                | Export button on Payroll summary, Payroll variance, Performance rating distribution and Audit events is disabled for this role |
| Disabled Export — missing export token | `You need permission to request exports.`                                             | Not triggered for this role (it holds `hris.report.export`), shown for roles without it                                        |
| Disabled Export — no reports           | `No reports are available for export.`                                                | `/exports` request dialog when no exportable report remains; request from a non-sensitive report instead                       |
| Disabled Export — unavailable          | `Export is unavailable for these filters.`                                            | Export triggered without a computed result; apply valid filters first                                                          |
| Disabled Download                      | `The export artifact is not ready yet.` / `This export artifact has expired.`         | Download button title when the job is not ready or its artifact expired                                                        |

:::

## Empty states in the seeded baseline {#finance-analyst-empty-states}

The seeded database has no operational records, so these screens open in their
empty states on first sign-in. The table lists the exact English text; the
Indonesian UI uses the corresponding translations.

::: table {#tbl-fin-empty-states caption="Empty states at the seeded baseline"}

| Screen                       | Empty title / helper (EN)                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/payroll` periods card      | `No payroll periods yet` / `Open a period to start preparing a payroll run.`                                         |
| `/payroll` runs card         | `No payroll runs yet` / `Close a period, then create a run to calculate payroll.`                                    |
| `/payroll/payslips`          | `No payslips yet` / `Payslips are generated when a payroll run is finalized.`                                        |
| `/reports`                   | `No reports available` / `Your role does not currently include any report you may view.` (not reached for this role) |
| Report detail with no rows   | `No rows match these filters` / `Adjust the filters or clear them to see the scoped data again.`                     |
| Saved views card             | `No saved views yet` / `Save the current filters to reuse them later.`                                               |
| `/exports`                   | `No export jobs yet` / `Request an export from a report or from this page.` with **Browse reports**                  |
| `/notifications`             | `No notifications` / `You're all caught up. New alerts will appear here.` with **Back to dashboard**                 |
| `/notifications` unread only | `No unread notifications` / `You have read every notification.` with **Show all notifications**                      |
| `/admin/audit`               | `No audit events match these filters.` / `Adjust or clear the filters.`                                              |
| `/admin/users` (filtered)    | `No users match your filters.` / `No results.`                                                                       |
| `/admin/roles`               | `No roles yet.` / `System and tenant roles with their permission mappings.` (not reached at seed)                    |
| Run detail sub-cards         | `No population snapshot`, `No employees in this run`, `No variance rows`, `No adjustments for this run`              |

:::

## Validation messages {#finance-analyst-validation}

::: table {#tbl-fin-validation caption="Form validation messages used by Finance Analyst screens"}

| Form                    | Field / rule                          | Message shown (EN)                                                                                                     |
| ----------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Settings → Profile      | Name outside 2–120 characters         | `Name must be between 2 and 120 characters.`                                                                           |
| Settings → Profile      | Invalid email                         | `Enter a valid email address.`                                                                                         |
| Settings → Profile      | Email already in use (server)         | `That email is already in use.`                                                                                        |
| Settings → Password     | Current/new/confirm empty             | `This field is required.`                                                                                              |
| Settings → Password     | New password outside 8–128 characters | `Password must be between 8 and 128 characters.`                                                                       |
| Settings → Password     | Confirmation differs                  | `Passwords do not match.`                                                                                              |
| Payout dialog           | Paid amount / payment reference       | `This field is required.`, `Enter a valid amount with up to 2 decimals.`, `This value is too long.`                    |
| Saved view dialog       | Name / visibility                     | `This field is required.`, `This value is too long.`, `Choose a valid value.`                                          |
| Export dialog           | Report / format                       | `This field is required.`, `This value is too long.`, `Choose a valid value.`                                          |
| Report filters          | Any filter                            | `This value is too long.` (more than 500 characters), `This value is too long.` is also used for the `filters` payload |
| Security enable/disable | Wrong password / invalid code         | `Your password is incorrect.` / `That code is invalid.`                                                                |
| Notifications           | Already read conflict                 | `This notification is no longer unread.`                                                                               |

:::

## Self-service and security errors {#finance-analyst-security-errors}

- **Password change fails** — wrong current password shows
  `Your password is incorrect.` under the form alert; a successful change
  revokes other sessions and shows the toast `Password updated.`
- **Two-factor enable fails** — an incorrect password during enable shows
  `Your password is incorrect.`; an invalid 6-digit code shows the auth error
  (`That code is invalid.` fallback). Enabling succeeds with the toast
  `Two-factor authentication enabled.`; disabling with
  `Two-factor authentication disabled.`
- **Two-factor required on sign-in** — after enabling 2FA, the next sign-in
  redirects to `/two-factor` for a one-time code; there is no bypass.
- **Profile email change** — changing the email clears verification and sends
  a verification email through the configured mail transport; if email is not
  configured the update still saves and the failure is logged server-side.
- **Session loss** — an expired session redirects to `/login`; sign in again
  with `finance@example.com` / `password`.
