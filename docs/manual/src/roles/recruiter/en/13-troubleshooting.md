# Recruiter troubleshooting {#recruiter-troubleshooting}

This chapter lists the errors, empty states, validation rules and 403 boundaries
you can meet with the seeded Recruiter account, plus answers to common
questions and the handoff map for actions the Recruiter cannot perform. See
also [Common errors](#common-errors) for shared HTTP and session guidance.

## Why a screen redirects to /403 {#recruiter-403-causes}

Every page guard fails closed and redirects to `/403`. Server actions return
`errors.forbidden` (`You do not have permission to do that.` / `Anda tidak punya
izin untuk melakukan itu.`) and the API returns HTTP 403 with
`FORBIDDEN_SCOPE` or `TENANT_SCOPE_VIOLATION`.

::: table {#tbl-recruiter-403-causes caption="Recruiter 403 causes and resolutions"}

| Screen or endpoint                                                                           | Missing check or cause                                                       | Resolution                                                                  |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `/exports`                                                                                   | Needs `hris.report.view` AND (`hris.report.export` OR `hris.audit.read`)     | Ask an administrator for export permission; Recruiter cannot open this page |
| `/people`, `/organization`, `/me/*`, `/attendance`, `/payroll`, `/performance`, `/approvals` | Role lacks the module read token                                             | Use the owning role's manual or request a different role                    |
| `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`                              | Role lacks `hris.identity.*` or `hris.audit.read`                            | Identity or audit administrators own these screens                          |
| `/reports/{deniedKey}`                                                                       | Report definition permission not held                                        | Only the four recruiter reports are visible                                 |
| `/hiring/vacancies/{id}` or `/hiring/candidates/{id}`                                        | Record belongs to another company or out of scope                            | Use an STC company record; scope does not cross companies                   |
| Interview scorecard action                                                                   | Recruiter employee is not an assigned interviewer and not the hiring manager | Ask the interviewer or hiring manager to submit the scorecard               |
| `PATCH /api/v1/hiring/config`                                                                | Requires `hris.hiring.config.manage` or `hris.hiring.portal.manage`          | Hiring configuration is read-only for the Recruiter                         |
| Candidate portal endpoints                                                                   | Session account type is `RECRUITER`, not `CANDIDATE`                         | Use a candidate account created through the public register endpoint        |
| Saved view share option                                                                      | Requires `hris.report.catalog.manage`                                        | Keep views private                                                          |
| Offer salary masked                                                                          | Requires `hris.salary.view`                                                  | Salary visibility is controlled by field permission                         |
| Interview scorecard dialog not opening                                                       | `hris.hiring.scorecard.submit` missing or candidate read absent              | Request the missing token; the button is hidden without the token           |

:::

## Empty states {#recruiter-empty-states}

The seeded database starts with zero hiring records, zero notifications, zero
audit events, zero export jobs and zero saved views. The following empty states
are expected in the baseline.

::: table {#tbl-recruiter-empty-states caption="Seeded empty states on Recruiter screens"}

| Screen                 | Empty title (EN / ID)                                                                       | Helper text (EN / ID)                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Dashboard              | No list; own profile card always renders                                                    | Profile fields show seeded values and Phone em dash                                                    |
| Notifications          | No notifications / Tidak ada notifikasi                                                     | You're all caught up. New alerts will appear here. / Semua beres. Peringatan baru akan muncul di sini. |
| Vacancies              | No vacancies yet / Belum ada lowongan                                                       | Create a vacancy, configure its pipeline and scorecard, then publish it to the career portal.          |
| Vacancy detail         | No requirements listed; No pipeline stages configured; No scorecard criteria configured yet | Shown per card when the stored value is empty                                                          |
| Pipeline board         | No vacancies to show / Belum ada lowongan                                                   | Create a vacancy first, then track its applications here.                                              |
| Candidates             | No candidates found / Tidak ada kandidat                                                    | Candidates appear here after they apply to a published vacancy.                                        |
| Candidate detail       | No applications in scope / Tidak ada lamaran dalam cakupan                                  | This candidate has no applications visible to your role.                                               |
| Candidate timeline     | No stage changes recorded yet / Belum ada perubahan tahap                                   | Shown when no `APPLICATION_STAGE_CHANGED` audit rows exist                                             |
| Interviews             | No interviews found / Tidak ada wawancara                                                   | Schedule an interview from an active application.                                                      |
| Offers                 | No offers found / Tidak ada penawaran                                                       | Move an application to the OFFER stage, then create an offer.                                          |
| Offer templates        | No offer templates yet. / Belum ada templat penawaran.                                      | Card lists templates collected from tenant offer templates                                             |
| Reports catalog        | No reports available / Tidak ada laporan tersedia                                           | Only shown if the role has no viewable report; Recruiter sees four                                     |
| Report detail          | No rows match these filters / Tidak ada baris yang cocok                                    | Adjust the filters or clear them to see the scoped data again.                                         |
| Saved views section    | No saved views yet / Belum ada tampilan tersimpan                                           | Save the current filters to reuse them later.                                                          |
| Public career portal   | No open positions / Belum ada posisi terbuka                                                | There are no published vacancies right now. Please check back later.                                   |
| Candidate profile area | Profile not found / Profil tidak ditemukan                                                  | Shown to candidates without a profile; recruiters see the candidate-only card                          |

:::

## Validation rules {#recruiter-validation-rules}

Form validation runs in the browser with Zod messages translated through
`validation.*`; server commands repeat the checks and return
`VALIDATION_FAILED` (HTTP 422) with a `fields` map. Both layers reject invalid
input.

::: table {#tbl-recruiter-validation-rules caption="Recruiter form validation rules and messages"}

| Field or object         | Rule                                                                 | Message key / text                                                            |
| ----------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Required text fields    | Non-empty after trim                                                 | `validation.required` — This field is required. / Kolom ini wajib diisi.      |
| Text maximum length     | Over the field limit                                                 | `validation.maxLength` — This value is too long. / Nilai ini terlalu panjang. |
| Headcount               | Integer 1–10000                                                      | `validation.positive`, `validation.max`, `validation.integer`                 |
| Pipeline stage key      | Uppercase pattern `[A-Z][A-Z0-9_]{0,63}` after normalisation         | `validation.invalid` — Choose a valid value. / Pilih nilai yang valid.        |
| Pipeline stages         | At least 1 and at most 50; unique keys; `HIRED` stage terminal       | `validation.atLeastOne`, `validation.maxLength`, `validation.invalid`         |
| Scorecard criterion key | `[A-Za-z][A-Za-z0-9_.-]{0,63}`, unique case-insensitively            | `validation.invalid`                                                          |
| Weight and max score    | Finite numbers greater than 0 and at most 1000                       | `validation.positive`, `validation.number`, `validation.max`                  |
| Dates                   | Valid `YYYY-MM-DD` date-only                                         | `validation.date` — Enter a valid date. / Masukkan tanggal yang valid.        |
| Money input             | Digits with up to 2 decimals                                         | `validation.number` — Enter a valid number. / Masukkan angka yang valid.      |
| Interview duration      | Integer 1–1440                                                       | `validation.positive`, `validation.max`, `validation.integer`                 |
| Interviewers            | At least 1 and at most 50 employee ids                               | `validation.atLeastOne`, `validation.maxLength`                               |
| Scorecard scores        | Every criterion scored between 0 and its maximum                     | `validation.scoreRange` — Enter a value within the rating scale.              |
| Stage-move reason       | Required when target is REJECTED, WITHDRAWN or terminal              | `validation.required`                                                         |
| Close reason            | Required 1–1000 characters                                           | `validation.required`, `validation.maxLength`                                 |
| Saved view name         | Required; max 120 characters                                         | `validation.required`, `validation.maxLength`                                 |
| Password change         | New password 8–128 characters; confirmation matches                  | `validation.passwordLength`, `validation.passwordMismatch`                    |
| Profile email           | Valid email format                                                   | `validation.email` — Enter a valid email address.                             |
| Report filter numbers   | Integers for `year`, `periodYear`, `limit` and other numeric filters | `validation.integer`                                                          |
| Date ranges             | End on or after start; span at most 366 days                         | `validation.dateRange`, `RANGE_TOO_LARGE`                                     |

:::

### Server field error keys {#recruiter-field-errors}

::: table {#tbl-recruiter-field-errors caption="Server VALIDATION_FAILED field keys for hiring commands"}

| Field path                                                               | Values returned                                                                                                                                                                                                                                                                                                                                             | Meaning                                                                             |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `body`                                                                   | `required`, `invalid_json`                                                                                                                                                                                                                                                                                                                                  | Missing or malformed JSON body                                                      |
| `idempotencyKey`, `client_request_id`                                    | `required`, `must_not_be_empty`                                                                                                                                                                                                                                                                                                                             | Mutation lacks an idempotency key                                                   |
| `companyId`                                                              | `invalid_company`, `inactive_company`, `not_in_tenant`                                                                                                                                                                                                                                                                                                      | Company missing, inactive or outside tenant                                         |
| `positionId`, `orgUnitId`, `employmentTypeId`, `hiringManagerEmployeeId` | `invalid_position`, `invalid_org_unit`, `invalid_employment_type`, `invalid_employee`, `not_in_tenant`                                                                                                                                                                                                                                                      | Reference invalid or outside tenant; employment type must be active EMPLOYMENT_TYPE |
| `pipelineConfig`                                                         | `must_be_an_array`, `must_not_be_empty`, `too_many_stages`, `stage_{i}_invalid_key`, `duplicate_stage_{KEY}`, `stage_{i}_label_too_long`, `requires_applied_and_hired`, `hired_after_applied`                                                                                                                                                               | Pipeline structure or publish precondition failure                                  |
| `scorecardConfig`                                                        | `must_be_an_array`, `too_many_criteria`, `criterion_{i}_invalid_key`, `duplicate_criterion_{KEY}`, `criterion_{i}_invalid_label`, `criterion_{i}_invalid_weight`, `criterion_{i}_invalid_max_score`, `must_not_be_empty`                                                                                                                                    | Scorecard structure or publish precondition failure                                 |
| `vacancyId`, `applicationId`, `interviewId`, `offerId`, `templateId`     | `must_not_be_empty`, `not_in_tenant`                                                                                                                                                                                                                                                                                                                        | Empty or cross-tenant identifier                                                    |
| `reason`                                                                 | `required`, `too_long`                                                                                                                                                                                                                                                                                                                                      | Missing reason on terminal move or over 1000 characters                             |
| `stage`                                                                  | `required`, `provide_one_target`, `unknown_stage`, `backward_transition`, `skip_not_allowed`, `accepted_offer_required`                                                                                                                                                                                                                                     | Stage move shape or transition failure                                              |
| `status`, `applicationId`                                                | `invalid_status`, `vacancy_not_editable`, `cannot_publish_from_{status}`, `cannot_hold_from_{status}`, `cannot_close_from_{status}`, `cannot_archive_from_{status}`, `application_not_in_offer_stage`, `offer_not_ready_to_send`, `offer_not_pending_response`, `interview_not_scheduled`, `interview_not_evaluable`, `application_terminal`, `stale_stage` | State conflict on vacancy, application, interview or offer                          |
| `scheduledAt`                                                            | `must_be_in_future`, `invalid_date`, `too_long`                                                                                                                                                                                                                                                                                                             | Interview time invalid or in the past                                               |
| `interviewerEmployeeIds`                                                 | `must_not_be_empty`, plus `interviewerEmployeeIds.{id}` = `invalid_employee` or `not_active_employee`, or `not_in_tenant`                                                                                                                                                                                                                                   | Interviewer list failure                                                            |
| `scores`                                                                 | `invalid_scores`, `invalid_criterion_key`, `unknown_criterion`, `duplicate_criterion`, `scores.{key}` = `required`, `invalid_score`, `out_of_range`, `invalid_entry`, `invalid_string`, `too_long`                                                                                                                                                          | Scorecard payload failure                                                           |
| `offeredSalary`, `expiryDate`, `proposedStartDate`                       | `invalid_money`, `too_large`, `invalid_date`                                                                                                                                                                                                                                                                                                                | Offer money or date failure                                                         |
| `deliveryChannel`                                                        | `whatsapp_disabled` (via `CHANNEL_DISABLED`)                                                                                                                                                                                                                                                                                                                | WhatsApp channel deferred                                                           |
| `employmentTypeId`, `orgUnitId`, `positionId` during conversion          | `required`                                                                                                                                                                                                                                                                                                                                                  | No conversion value and no vacancy fallback                                         |
| `candidateId`, `candidate`                                               | `email: already_registered` (register), `must_not_be_empty`                                                                                                                                                                                                                                                                                                 | Candidate identity failure                                                          |
| `filters`, `cursor`, `limit`, `q`                                        | `must_be_an_object`, `must_be_scalar`, `invalid_key`, `invalid_cursor`, `must_be_positive_integer`, `too_long`, `invalid_status`, `invalid_date`, `must_be_on_or_after_from`                                                                                                                                                                                | List and report filter failure                                                      |

:::

## Error codes {#recruiter-error-codes}

### Global and permission errors {#recruiter-error-codes-global}

::: table {#tbl-recruiter-errors-global caption="Global error codes returned to the Recruiter"}

| Code                     | HTTP | Message (EN)                                                     | Typical trigger and remedy                                               |
| ------------------------ | ---- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `UNAUTHORIZED`           | 401  | Authentication is required.                                      | Missing or expired session; sign in again                                |
| `FORBIDDEN_SCOPE`        | 403  | Role or data scope does not cover this resource.                 | Missing token or out-of-scope record; see the 403 table above            |
| `TENANT_SCOPE_VIOLATION` | 403  | Resource belongs to another tenant.                              | Cross-tenant id; use only STC records                                    |
| `FIELD_RESTRICTED`       | 403  | One or more fields are outside the caller's field scope.         | A field permission is missing; salary fields are masked instead          |
| `VALIDATION_FAILED`      | 422  | Input validation failed.                                         | Invalid input; inspect `fields` and fix the marked inputs                |
| `NOT_FOUND`              | 404  | Resource was not found.                                          | Unknown vacancy, candidate, application, interview, offer or template id |
| `CONFLICT_STATE`         | 409  | State transition is not allowed.                                 | Status changed or transition invalid; refresh and retry with valid state |
| `IDEMPOTENCY_CONFLICT`   | 409  | The idempotency key was reused with a different request payload. | Reload and use a fresh idempotency key                                   |
| `RATE_LIMITED`           | 429  | Too many requests.                                               | Public portal or confirm-password rate limit; wait and retry             |
| `INTERNAL_ERROR`         | 500  | Internal server error.                                           | Unexpected failure; capture the request id and contact support           |

:::

### Hiring module errors {#recruiter-error-codes-hiring}

::: table {#tbl-recruiter-errors-hiring caption="Hiring module error codes returned to the Recruiter"}

| Code                       | HTTP | Message (EN)                                                       | Typical trigger and remedy                                                                             |
| -------------------------- | ---- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `PIPELINE_CONFIG_INVALID`  | 422  | Vacancy pipeline or scorecard configuration is invalid.            | Missing APPLIED/HIRED order, empty scorecard on publish, duplicate keys; fix configuration             |
| `VACANCY_CLOSED`           | 409  | Vacancy is not open for applications.                              | Candidate apply to non-OPEN vacancy; publish the vacancy first                                         |
| `DUPLICATE_APPLICATION`    | 409  | An active application already exists for this vacancy.             | Candidate already has an `IN_PROGRESS` application                                                     |
| `STAGE_TRANSITION_INVALID` | 409  | Application stage transition is not allowed.                       | Backward move, unpermitted skip, missing reason, terminal without accepted offer, terminal application |
| `SCORECARD_INCOMPLETE`     | 422  | All scorecard criteria must be scored.                             | Missing criterion score or vacancy has no criteria                                                     |
| `TEMPLATE_NOT_FOUND`       | 404  | Offer template was not found.                                      | Template id inactive or missing, or no active template exists                                          |
| `CHANNEL_DISABLED`         | 422  | Delivery channel is not enabled.                                   | Sending an offer over WhatsApp                                                                         |
| `IDENTITY_AMBIGUOUS`       | 409  | The candidate matches multiple or conflicting existing identities. | Conversion matches several Person rows or an active employee already exists                            |

:::

### Reporting errors {#recruiter-error-codes-reporting}

::: table {#tbl-recruiter-errors-reporting caption="Reporting error codes returned to the Recruiter"}

| Code                        | HTTP | Message (EN)                                | Typical trigger and remedy                                              |
| --------------------------- | ---- | ------------------------------------------- | ----------------------------------------------------------------------- |
| `REPORT_NOT_FOUND`          | 404  | Report was not found.                       | Unknown report key; use one of the four visible keys                    |
| `FILTER_NOT_ALLOWED`        | 422  | One or more report filters are not allowed. | Filter key outside the report definition                                |
| `RANGE_TOO_LARGE`           | 422  | The requested date range is too large.      | Date range span exceeds 366 days                                        |
| `REPORT_VIEW_CONFLICT`      | 409  | A saved view with this name already exists. | Duplicate private view name for the same report                         |
| `EXPORT_FORMAT_UNSUPPORTED` | 422  | Only CSV and HTML exports are supported.    | Invalid export format; Recruiter export is disabled by permission first |
| `EXPORT_NOT_READY`          | 409  | Export artifact is not ready.               | Download before job completion                                          |
| `EXPORT_EXPIRED`            | 410  | Export artifact has expired.                | Download before retention expiry                                        |

:::

Each API error response includes `requestId` and a matching `X-Request-Id`
header; include it when reporting an unexpected failure.

## Cannot-do list and handoffs {#recruiter-cannot-do}

::: table {#tbl-recruiter-handoffs caption="Recruiter cannot-do list and owning role handoffs"}

| Task the Recruiter cannot do                                             | Owner or workaround                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Create, edit, disable or delete user accounts                            | Platform Admin or HR Admin                                               |
| Assign roles, create tenant roles or manage access scopes                | Platform Admin or Tenant Admin                                           |
| Change hiring sources, default pipeline or public labels                 | Role with `hris.hiring.config.manage` or `hris.hiring.portal.manage`     |
| Request or download report exports, open the Exports page                | Role with `hris.report.export` (and `hris.export` for sensitive reports) |
| Read the audit log or audit events report                                | Auditor or administrator with `hris.audit.read`                          |
| View offered salary values                                               | Role with `hris.salary.view`                                             |
| Approve leave, attendance corrections, development plans or payroll runs | Approvers and Finance / Payroll roles                                    |
| Manage employee profiles, documents, onboarding or status                | HR Admin / People roles                                                  |
| Approve or decline an offer on the candidate's behalf                    | Candidate through the candidate portal                                   |
| Apply to a vacancy or edit a candidate portal profile                    | Candidate account                                                        |
| Manage performance cycles, goals, reviews or competencies                | HR Admin or Manager roles                                                |
| Manage attendance sites, shifts, schedules or corrections                | Attendance Admin or HR Admin                                             |
| Open another tenant or company                                           | Platform/tenant scoped roles; the Recruiter stays within STC company     |

:::

## FAQ {#recruiter-faq}

### Why does my dashboard have no user charts? {#recruiter-faq-dashboard}

The dashboard renders tenant statistics only when the actor holds
`hris.identity.user.read`. The Recruiter does not, so the page renders the
self-service profile view with role, status, security and settings shortcuts.

### Why does the Vacancies page show an empty state? {#recruiter-faq-empty-vacancies}

The seeded baseline creates zero vacancies. Select **New vacancy**, fill the
form, create a `DRAFT`, then publish it from the vacancy detail page. After
publishing, an `OPEN` vacancy appears on `/careers/{TENANT}` and in the public
API.

### Why can I not publish my vacancy? {#recruiter-faq-publish}

Publishing requires a pipeline containing `APPLIED` and `HIRED` with `APPLIED`
before `HIRED`, and at least one scorecard criterion. Each violation returns
`PIPELINE_CONFIG_INVALID` with a field such as `pipelineConfig:
requires_applied_and_hired` or `scorecardConfig: must_not_be_empty`.

### Why is the Move target limited? {#recruiter-faq-move}

The move dialog lists only stages after the current stage plus **Rejected** and
**Withdrawn**. Backward moves are rejected by the state machine. Skipping a
stage requires the target stage to have **Allow skip** enabled. Terminal moves
and rejection or withdrawal require a reason, and moving to `HIRED` requires an
accepted offer.

### Why does the Scorecard dialog open but submission fail? {#recruiter-faq-scorecard}

`hris.hiring.scorecard.submit` is not enough by itself. The submitting user
must resolve to an employee record that is an assigned interviewer for the
interview or the hiring manager of the vacancy. Otherwise the server returns
`FORBIDDEN_SCOPE` and the form shows the forbidden message. Assign the
Recruiter employee as an interviewer or hiring manager if the scorecard is
expected to be submitted by this account.

### Why is offered salary shown as bullets? {#recruiter-faq-salary}

The role lacks `hris.salary.view`. `maskOfferForActor` clears `offeredSalary`
and `fields.salary` and lists them in `maskedFields`; the UI renders `••••`
with the tooltip _Hidden because your role cannot view this field_. The offers
page also shows the salary-masked hint.

### Why is the Export button disabled and `/exports` forbidden? {#recruiter-faq-export}

Exporting requires `hris.report.export`; the Recruiter holds `hris.export` but
not `hris.report.export`. The report detail button is disabled with _You need
permission to request exports._ and `/exports` requires `hris.report.view` and
either `hris.report.export` or `hris.audit.read`, so it redirects to `/403`.
Saved views still work with `hris.report.view`.

### Why does the performance rating report hide the Rating column? {#recruiter-faq-rating-masked}

The `rating` column requires `hris.performance.cycle.read`. The report lists
it under _Some fields are masked for your role_ and omits it from the table;
the other columns remain visible per the report definition.

### Why does the Recruiter page show "Candidate account required" on the careers portal? {#recruiter-faq-careers-account}

The candidate area checks `session.user.accountType === "CANDIDATE"`. The
seeded Recruiter account type is `RECRUITER`, so the portal shows the
candidate-only card and the apply card shows **Sign in to apply**. Use a
candidate account registered through the public API to exercise the candidate
journey.

### Why does `/careers/stc` return the not-found page? {#recruiter-faq-tenant-case}

`resolvePublicTenant` looks up the tenant code exactly. Seeded tenant codes are
uppercase `STC`, `TCN` and `TCL`; `/careers/TCN` works while `/careers/tcn`
returns 404 `NOT_FOUND`. The same exact lookup applies to public API tenant
codes.

### Why does `PATCH /api/v1/hiring/config` return 403? {#recruiter-faq-config}

Reading hiring configuration is allowed with `hris.hiring.vacancy.read`, but
updating sources or the default pipeline requires `hris.hiring.config.manage`,
and updating public stage labels requires `hris.hiring.portal.manage`. The
Recruiter holds neither, so the response is `FORBIDDEN_SCOPE`.

### Why do I see an error on `employee.headcount` under the frozen-clock capture harness? {#recruiter-faq-headcount}

The report works on a normal application server and is documented field by
field in [Recruiter screens and fields](#recruiter-screens). Under the
manual's frozen-clock preload the report's server-side `Date.UTC` call fails
and the error boundary renders; for that reason the committed screenshot set
covers the hiring reports and performance report instead of
`employee.headcount`. This is a capture-harness limitation, not a role
permission issue.

### Where can I see stage history without audit access? {#recruiter-faq-stage-history}

Open a candidate profile (`/hiring/candidates/{id}`). The **Stage history**
timeline under each application is built from `APPLICATION_STAGE_CHANGED`
audit rows and shows from/to stages, status badge, reason and timestamp. The
full audit log screen remains restricted to roles with `hris.audit.read`.

### Why is there no Approvals item in my sidebar? {#recruiter-faq-approvals}

The Approvals nav item requires at least one of `hris.leave.approve`,
`hris.attendance.correction.approve`, `hris.developmentplan.approve` or
`hris.payroll.run.approve`. The Recruiter holds none. Offer approval in this
build is the candidate's accept or decline response, not an internal approval
queue.
