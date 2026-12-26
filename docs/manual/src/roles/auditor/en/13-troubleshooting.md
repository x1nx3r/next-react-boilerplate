# Auditor troubleshooting {#auditor-troubleshooting}

Use this chapter when a screen redirects to `/403`, a list looks empty, an
export cannot be downloaded or a filter returns an error. It lists the causes
that apply to the Auditor role and links to the shared
[Common errors](#common-errors) and [Glossary](#glossary) chapters.

## 403 and scope troubleshooting {#auditor-ts-403}

A `/403` redirect means the page guard or a service rejected the role, the
record scope or a tab-specific permission. It is not a transient error; retry
will not change the result unless an administrator changes the role.

::: table {#tbl-ts-403-routes caption="Common 403 symptoms and their causes"}

| Symptom                                                                                              | Likely cause                                                                                                           | What to do                                                                                  |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `/admin/access` → `/403`                                                                             | Missing `hris.identity.access.manage`                                                                                  | Use Roles → **View role** for permission mapping; ask Tenant Admin for access scope changes |
| `/approvals` → `/403`                                                                                | No approval token (`leave.approve`, `attendance.correction.approve`, `developmentplan.approve`, `payroll.run.approve`) | Route approvals to the owning approver; the Auditor cannot approve                          |
| `/people/new` → `/403`                                                                               | Missing `hris.employee.create`                                                                                         | Ask HR Admin to create the employee                                                         |
| `/me/leave/new` → `/403`                                                                             | Missing `hris.leave.request`                                                                                           | Leave submission is outside the Auditor role                                                |
| `/corrections/bulk` or `/corrections/[id]/decision` → `/403`                                         | Missing `attendance.correction.admin` or `attendance.correction.approve`                                               | Ask Attendance Admin or an approved approver                                                |
| `/performance`, `/performance/cycles/[id]`, `/performance/team`, `/performance/development` → `/403` | Cycle management, calibration or team assessment tokens missing                                                        | Use `/performance/my`, `/performance/competency` and `/performance/career` only             |
| `/performance/competency?tab=frameworks` or `?tab=mappings` → `/403`                                 | Missing `competency.framework.manage` or `competency.mapping.manage`                                                   | Remain on the gap results tab                                                               |
| `/performance/my?tab=self` or `?tab=peers` → `/403`                                                  | Missing `performance.assessment.self` or `peer`                                                                        | Use goals and result tabs                                                                   |
| Employee detail or payslip detail → `/403`                                                           | Record belongs to another tenant (`TENANT_SCOPE_VIOLATION`) or is outside scope                                        | Confirm the record belongs to the STC tenant; cross-tenant reads are prohibited             |
| API call → 403 `FORBIDDEN_SCOPE` or `TENANT_SCOPE_VIOLATION`                                         | Missing token or cross-tenant record                                                                                   | Check the token listed in [Permission tokens](#auditor-permission-tokens)                   |

:::

## Empty lists that are expected {#auditor-ts-empty}

The seed creates baseline master data, 12 demo users and 12 employees, but no
transactional records in most modules. An empty list is not an error when the
counter or helper text matches the seeded state.

::: table {#tbl-ts-empty caption="Seeded empty states and populated reference data"}

| Screen                                                                  | Seeded state                                                                        | Explanation                                                           |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/admin/audit`                                                          | _No audit events match these filters_                                               | Seed creates no audit events; events appear after server writes       |
| `/exports`                                                              | _No export jobs yet_                                                                | No export job in seed; request one from a report                      |
| `/payroll`                                                              | _No payroll periods yet_ / _No payroll runs yet_                                    | Seed creates salary components and compensations, not periods or runs |
| `/payroll/adjustments`                                                  | _No adjustments yet_                                                                | No finalized run exists to adjust                                     |
| `/payroll/payslips` and `/me/payslips`                                  | _No payslips yet_                                                                   | Payslips are generated when a run is finalized                        |
| `/attendance/days`, `/attendance/corrections`, `/attendance/exceptions` | Empty list messages                                                                 | Seed creates sites, shifts and one schedule, not attendance days      |
| `/me/leave` and `/me/payslips`                                          | Empty request/payslip lists; 3 leave balance cards exist                            | Leave balances are seeded (Annual 12, Sick 0, Unpaid 0)               |
| `/hiring/*`                                                             | _No vacancies yet_, _No candidates found_, _No interviews found_, _No offers found_ | Seed creates no hiring transactions                                   |
| `/performance/my`, `/performance/competency`, `/performance/career`     | _No published cycles_, _No competency gaps yet_, _No career paths yet_              | Seed creates no cycles, gaps or career paths                          |
| `/notifications`                                                        | _No notifications_                                                                  | Seed creates no notification messages for the Auditor                 |
| `/people` and `/admin/users` and `/admin/roles`                         | 12 employees, 12 users, 12 roles                                                    | These lists are populated in the seed                                 |
| `/organization`                                                         | 5 units, 5 positions, master values                                                 | Organization tree and reference data are populated                    |

:::

## Validation and error codes {#auditor-ts-validation}

Reporting uses typed error codes that map to localized messages. The table
below lists every code the Auditor can meet, the HTTP status and the remedy.

::: table {#tbl-ts-error-codes-1 caption="Validation and resource errors in Auditor screens"}

| Code                               | HTTP | Where it appears                                                                 | Remediation                                                                                                         |
| ---------------------------------- | ---- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`                | 422  | Report filters, export dialog, audit filter dates, correction form, profile form | Fix highlighted fields; dates must parse; numeric filters must be integers; correction date cannot be in the future |
| `FILTER_NOT_ALLOWED`               | 422  | Report URL or export request with an unsupported filter key                      | Remove the parameter; allowed filters are listed on the report page                                                 |
| `RANGE_TOO_LARGE`                  | 422  | Report date range longer than 366 days                                           | Narrow `from`/`to` or equivalent aliases to 366 days or fewer                                                       |
| `REPORT_NOT_FOUND`                 | 404  | Unknown report key or export request for an unknown key                          | Use one of the 13 keys in [Report reference](#auditor-wf-report-reference)                                          |
| `REPORT_VIEW_CONFLICT`             | 409  | Saving a view with a duplicate name                                              | Choose another view name                                                                                            |
| `NOT_FOUND`                        | 404  | Unknown employee, payslip, run, vacancy, candidate or export job id              | Return to the list and open an existing record                                                                      |
| `CONFLICT_STATE`                   | 409  | Notification already read or entity changed                                      | Refresh the page and retry the read action                                                                          |
| `IDEMPOTENCY_CONFLICT`             | 409  | Same request id reused with different payload                                    | Reload the page and submit again; the client generates a fresh request id                                           |
| `FORBIDDEN_SCOPE`                  | 403  | Missing permission or out-of-scope record                                        | See [403 troubleshooting](#auditor-ts-403) and [Permission tokens](#auditor-permission-tokens)                      |
| `TENANT_SCOPE_VIOLATION`           | 403  | Record belongs to another tenant                                                 | Use only STC tenant records                                                                                         |
| `FIELD_RESTRICTED`                 | 403  | Tried to write a restricted field through an API                                 | Use the UI self-service fields only                                                                                 |
| `UNAUTHORIZED` / `SESSION_REVOKED` | 401  | Session missing, expired or revoked                                              | Sign in again at `/login`                                                                                           |

:::

::: table {#tbl-ts-error-codes-2 caption="Export, download and operational errors"}

| Code                        | HTTP | Where it appears                                                  | Remediation                                                          |
| --------------------------- | ---- | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `EXPORT_NOT_READY`          | 409  | Download button or download token before the job is DONE          | Wait for the job to become Ready and refresh Exports                 |
| `EXPORT_EXPIRED`            | 410  | Artifact past its retention window (default 24 hours)             | Request a new export job                                             |
| `URL_EXPIRED`               | 403  | Signed download URL older than 5 minutes                          | Return to Exports and select Download to mint a fresh token          |
| `EXPORT_FORMAT_UNSUPPORTED` | 422  | Export format other than CSV or HTML                              | Choose CSV or HTML                                                   |
| `RATE_LIMITED`              | 429  | Repeated failed auth or confirm-password attempts                 | Wait at least one minute before retrying                             |
| `AUDIT_UNAVAILABLE`         | 503  | Audit write unavailable; write operation fails closed             | Retry later or contact operations; do not bypass audit               |
| `INTERNAL_ERROR`            | 500  | Unexpected server failure                                         | Retry once; record page path, time and request id if it persists     |
| `CORRECTION_ALREADY_EXISTS` | 409  | Duplicate pending correction for same employee/date/type          | Open My attendance corrections and edit the existing request instead |
| `CORRECTION_WINDOW_EXPIRED` | 422  | Correction date older than the configured window (default 7 days) | Pick a date inside the window or ask Attendance Admin                |

:::

## Export and download troubleshooting {#auditor-ts-export-errors}

- **Export button disabled on a report** — inspect the reason under the page
  header. The Auditor normally sees no disabled reason because it holds
  `hris.report.export`, `hris.export` and every report read token. If a rule
  changes, the reasons are _You need permission to request exports_,
  _This sensitive report also requires the sensitive export permission_ or
  _Export is unavailable for these filters_.
- **Job stuck in Queued** — the background runner processes queued jobs; a
  job stays Queued until `export.process` runs. Do not change the database;
  ask operations to run the internal job runner.
- **Job Failed** — the status badge is destructive and the localized error is
  shown below it. Re-run the report and request a fresh export; if the same
  error repeats, capture the report key and filters for operations.
- **Download opens JSON error** — a 401/403/404/410 response from
  `/api/v1/files/<token>` means the token expired, the job is not ready, the
  job expired or the session principal lost permission. Return to Exports and
  refresh the page.
- **Row count differs from the report page** — export jobs re-run the query at
  processing time with the requester's current scope and filters; the job row
  count is authoritative for that artifact.

## Settings and security troubleshooting {#auditor-ts-settings}

::: table {#tbl-ts-settings-errors caption="Profile, password and two-factor messages"}

| Symptom                                    | Cause                                               | Remedy                                                                |
| ------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------- |
| Email field error `validation.email`       | Address is not valid                                | Enter an address such as `auditor@example.com`                        |
| _That email is already in use_             | Another account uses the email                      | Use a unique address; ask Tenant Admin if this is a duplicate account |
| Name field error `validation.nameLength`   | Name shorter than 2 or longer than 120 characters   | Enter 2–120 characters                                                |
| Phone or job title validation              | Phone over 40 or job title over 120 characters      | Shorten the value                                                     |
| _Your password is incorrect_               | Current password mismatch                           | Re-enter the current password; use Forgot password if unknown         |
| Password confirmation error                | New and confirm fields differ or length rule failed | Match both fields and satisfy the password length policy              |
| _Too many attempts_                        | Rate limit after repeated failures                  | Wait one minute and retry                                             |
| _That code is invalid_                     | TOTP code outside the time window or wrong code     | Wait for the next 6-digit code and retry                              |
| _Your password is incorrect_ in 2FA dialog | Password confirmation failed                        | Re-enter the account password                                         |

:::

## Masking troubleshooting {#auditor-ts-masking}

- **Why does the directory show `••••` for everyone except me?** The Auditor
  has `hris.employee.read` but not `hris.employee.update` (HR flag), no direct
  reports (manager flag) and is only the subject of its own employee record.
  The masking policy hides identity, contact, family/emergency/education and
  administrative fields for every other row.
- **Why are NIK, NPWP, BPJS numbers, bank name, account number and holder
  masked on my own profile?** The role lacks `hris.statutory.view`. Those
  fields are masked to `••••` even for the subject.
- **Why are gross, net, deductions and variance amounts missing from reports
  and payslips?** The role lacks `hris.salary.view`. Report columns are
  omitted entirely and listed in the masking alert; payslip values render as
  `••••`.
- **Why does the report alert list fields that are visible on my own row?** The alert aggregates every field masked in any row of the result,
  for example Employee Code and Legal Name are masked on colleagues but
  visible on the Auditor's own row. Individual cells stay visible where the
  backend returned a value.
- **Can the Auditor request unmasking?** Masking is permission-based; ask a
  Tenant Admin for a role/scope review. The Auditor cannot change its own
  role or access scopes.

## Frequently asked questions {#auditor-ts-faq}

**Can the Auditor edit or delete audit events?**
No. `/admin/audit` is read-only and the API exposes no delete or update path for
audit events.

**How do I export the audit log?**
Open **Reports → Audit events** (`/reports/audit.events`), apply filters, select
**Export**, choose CSV or HTML, then download the ready artifact from
**Exports** within 24 hours.

**Which reports can the Auditor see?**
All 13 seeded report keys: `employee.directory`, `employee.headcount`,
`attendance.recap`, `leave.balances`, `leave.recap`, `payroll.summary`,
`payroll.variance`, `hiring.pipeline`, `hiring.candidates`,
`performance.rating_distribution`, `performance.competency_gap`,
`identity.access_review` and `audit.events`.

**Why is `/performance/team` in the coverage output but redirects to 403?**
The static coverage tool records the first page guard token
(`hris.performance.cycle.read`). The page also requires
`hris.performance.assessment.manager` or `hris.performance.goal.manage`, which
the Auditor does not hold. See
[Coverage method and results](#auditor-coverage-method).

**Why is the audit log empty?**
The seed creates no audit events. Once an audited write occurs (for example an
export request), events appear and the filters and detail expansion work.

**Can I see my own payslip amounts?**
Payslip access is `hris.payroll.payslip.read`; the payroll detail rule applies
the `hris.salary.view` mask for the Auditor. The seeded database has no
payslips, and any payslip detail shows the masked notice.

**What happens when I change my email in Settings → Profile?**
The account email updates, verification is reset and the app sends a
verification email through the configured mail transport. If SMTP is not
configured, the profile update still succeeds and the email send failure is
logged.

**Can I use the API directly?**
Yes within your permissions and tenant scope. Read endpoints behave like the
screens; write endpoints outside self-service return `FORBIDDEN_SCOPE`. Signed
download URLs are single-purpose and short-lived.

**Why do export download buttons sometimes stay disabled?**
A job must be `DONE` with an artifact storage key that has not passed its
expiry. Queued, Running, Failed or Expired jobs keep the button disabled with
a reason.

**How many rows are returned by default?**
The audit log page returns 50 events per page; the Exports page returns 20
jobs per page; reports apply their query limits (for example audit.events
defaults to 200 rows and maximum 200).

**Can I see another tenant's data?**
No. The default scope is `TENANT` for the STC tenant; cross-tenant records
return `TENANT_SCOPE_VIOLATION` (403) or 404 depending on the endpoint.

**Does the Auditor have any write action?**
Only own-account self-service actions: profile, password, 2FA, appearance,
locale, notifications, own attendance punches/corrections, saved report views
and export requests. No business record, payroll, identity, hiring, performance
or configuration write is available.

## How to report an error {#auditor-ts-report-error}

Include the page path, the signed-in account, the base version printed on the
cover, the exact error text or code, the request id from the error response or
audit detail, and the filters or record ids used. Compare the page with the
[Reachable pages matrix](#auditor-reachable-core) and
[Forbidden routes](#auditor-forbidden-routes) before reporting a defect.
