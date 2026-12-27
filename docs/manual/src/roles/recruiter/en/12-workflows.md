# Recruiter workflows {#recruiter-workflows}

Every task in this chapter runs inside the Recruiter's nine permission tokens and
the STC company scope. The seeded baseline contains zero vacancies, candidates,
applications, interviews, offers, offer templates, notifications, audit events,
export jobs and saved views, so list screens display their documented empty
states until records are created. All screenshots use the seeded Recruiter
account `recruiter@example.com` in the frozen-clock capture harness.

## Sign in and orient yourself {#recruiter-wf-start}

1. Open `/login` and sign in with `recruiter@example.com` / `password` (see
   [Logging in](#login)).
2. The app redirects to `/dashboard`. The account menu shows **Recruiter** and
   the sidebar contains four groups: **Home** (Dashboard), **Work**
   (Notifications), **Hiring** (Vacancies, Pipeline, Candidates, Interviews,
   Offers) and **Reports** (Reports).
3. The dashboard shows the self-service variant because the Recruiter lacks
   `hris.identity.user.read`. It contains the profile card, three stat cards
   and shortcut buttons to Profile, Password and Security.
4. Switch language from the header language switcher (`English` or
   `Bahasa Indonesia`) or from **Settings → Appearance**; the choice is stored
   in the `locale` cookie.
5. Use the sidebar to reach every screen; hidden items never render as dead
   links.

::: figure {#fig-recruiter-dashboard src="assets/en/desktop/dashboard-annotated.annotated.webp" alt="Recruiter dashboard showing the profile card, role, status and security stat cards, and profile shortcut buttons" caption="Recruiter dashboard with numbered regions: 1 profile card, 2 stat cards, 3 settings shortcuts"}
:::

1. **Profile card** — avatar initials `R`, **Profile**, name **Recruiter**,
   email `recruiter@example.com`, badges **Recruiter** and **Active**, **Job
   title** Recruiter and **Phone** em dash.
2. **Stat cards** — **Role** Recruiter, **Status** Active, **Security**
   Disabled (two-factor authentication is off in the seeded baseline).
3. **Settings shortcuts** — **Profile**, **Password** and **Security**
   buttons.

::: callout {type="tip" title="Dashboard differs from admin roles"}
Because the Recruiter does not hold `hris.identity.user.read`, the dashboard
does not render tenant-wide user statistics, role charts or the recent-users
table. Use **Reports** for the reports the role may view.
:::

## Vacancy lifecycle {#recruiter-wf-vacancy-lifecycle}

Open **Hiring → Vacancies** (`/hiring/vacancies`). The list is scoped to the
STC company and ordered by newest first, 20 rows per page with cursor
pagination.

::: figure {#fig-recruiter-vacancies src="assets/en/desktop/hiring-vacancies-annotated.annotated.webp" alt="Vacancies page with the New vacancy button, status filters and search bar above the empty state" caption="Vacancies page with numbered regions: 1 New vacancy, 2 status filters and search, 3 empty state"}
:::

### Create a vacancy {#recruiter-wf-vacancy-create}

1. Select **New vacancy** (region 1) or the **New vacancy** button in the empty
   state (region 3).
2. Complete every field in the dialog. Mandatory fields are **Title**,
   **Company**, **Headcount** and **Description**; optional fields are
   **Position**, **Organization unit**, **Employment type**, **Hiring manager**
   and **Requirements**.
3. Configure **Pipeline stages**. The form starts from the tenant's configured
   `HIRING.default_pipeline` (seeded default: `APPLIED`, `SCREENING`,
   `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`). Add rows with
   **Add** and remove rows with the trash button; at least one row is required
   and the last row cannot be removed. An `HIRED` stage must be marked
   **Terminal**.
4. Configure **Scorecard criteria**: key, label, weight and maximum score.
   Criteria may be empty while drafting, but at least one criterion is required
   before publishing.
5. Select **Create vacancy**. The vacancy is created with status `DRAFT`, a
   server audit `VACANCY_CREATED` is written and the dialog closes with the
   toast _Vacancy created._ / _Lowongan dibuat._

::: table {#tbl-recruiter-vacancy-form caption="Vacancy create and edit form fields"}

| Field              | Control         | Required | Validation and behaviour                                                                                                                                |
| ------------------ | --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title              | Text input      | yes      | Trimmed; 1–200 characters                                                                                                                               |
| Company            | Select          | yes      | Active company in the tenant and actor company scope; disabled when editing                                                                             |
| Headcount          | Number          | yes      | Whole number 1–10000; defaults to 1                                                                                                                     |
| Position           | Optional select | no       | Positions with no company or the selected company; same tenant                                                                                          |
| Organization unit  | Optional select | no       | Active organization unit in the selected company                                                                                                        |
| Employment type    | Optional select | no       | Active master value with type `EMPLOYMENT_TYPE`                                                                                                         |
| Hiring manager     | Optional select | no       | Active employee shown as `employeeCode — legalName`                                                                                                     |
| Description        | Textarea        | yes      | Trimmed; 1–20000 characters                                                                                                                             |
| Requirements       | Textarea        | no       | Trimmed; up to 20000 characters; empty becomes null                                                                                                     |
| Pipeline stages    | Repeatable rows | yes      | 1–50 rows; key `[A-Z][A-Z0-9_]{0,63}` normalized uppercase; label 1–100; unique keys; `allowSkip` and `terminal` switches; `HIRED` must be terminal     |
| Scorecard criteria | Repeatable rows | no       | Up to 50 rows; key `[A-Za-z][A-Za-z0-9_.-]{0,63}`; label 1–100; weight 0.01–1000 (strictly positive); max score 0.01–1000; unique keys case-insensitive |

:::

### Edit a vacancy {#recruiter-wf-vacancy-edit}

- Select **View details** on a row or open `/hiring/vacancies/{id}`, then
  **Edit**. The edit dialog is available while status is `DRAFT`, `OPEN` or
  `ON_HOLD`; it is hidden for `CLOSED` and `ARCHIVED` and the command returns
  `CONFLICT_STATE` (`status: vacancy_not_editable`) if called anyway.
- The company cannot be changed on edit. All other fields, pipeline stages and
  scorecard criteria can be changed; audit `VACANCY_UPDATED` records before and
  after snapshots.
- Saving shows _Vacancy updated._ / _Lowongan diperbarui._

### Publish, hold, close and archive {#recruiter-wf-vacancy-transitions}

The vacancy detail page exposes only the lifecycle actions valid for the
current status. Publishing requires a pipeline containing `APPLIED` and
`HIRED` in that order and at least one scorecard criterion; otherwise the
server returns `PIPELINE_CONFIG_INVALID` with the specific field key.

::: table {#tbl-recruiter-vacancy-transitions caption="Vacancy lifecycle transitions and rules"}

| Current status | Action  | Target status | Preconditions and side effects                                                                                                  |
| -------------- | ------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DRAFT`        | PUBLISH | `OPEN`        | Pipeline has `APPLIED` before `HIRED`; at least one scorecard criterion; sets `publishedAt` if empty; audit `VACANCY_PUBLISHED` |
| `DRAFT`        | ARCHIVE | `ARCHIVED`    | Terminal; audit `VACANCY_ARCHIVED`                                                                                              |
| `OPEN`         | HOLD    | `ON_HOLD`     | Pauses applications; audit `VACANCY_HELD`                                                                                       |
| `OPEN`         | CLOSE   | `CLOSED`      | Requires a non-empty reason 1–1000 characters and `activeApplications` mode HOLD or REJECT; audit `VACANCY_CLOSED`              |
| `ON_HOLD`      | PUBLISH | `OPEN`        | Same publish validation; reuses existing `publishedAt`; audit `VACANCY_PUBLISHED`                                               |
| `ON_HOLD`      | CLOSE   | `CLOSED`      | Same close requirements; audit `VACANCY_CLOSED`                                                                                 |
| `CLOSED`       | ARCHIVE | `ARCHIVED`    | Terminal; audit `VACANCY_ARCHIVED`                                                                                              |
| `ARCHIVED`     | none    | —             | Cannot be reopened, edited, published, held, closed or archived again                                                           |

:::

::: table {#tbl-recruiter-close-modes caption="Vacancy close modes for active applications"}

| Mode     | Label (EN / ID)                                  | Effect on active applications                                                                                                                                                                                                  |
| -------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HOLD`   | Keep on hold / Tetap ditahan                     | Active applications stay `IN_PROGRESS` and can be reviewed later                                                                                                                                                               |
| `REJECT` | Reject active applications / Tolak lamaran aktif | Each `IN_PROGRESS` application becomes `REJECTED`; an `APPLICATION_STAGE_CHANGED` audit row is written per application and the candidate portal notification `application.stage_changed` is sent where a candidate user exists |

:::

The close dialog confirmation is **Close vacancy** / **Tutup lowongan**, and
the success toast is _Vacancy closed._ / _Lowongan ditutup._ Archive cannot be
undone: _Archived vacancies cannot be reopened_ / _Lowongan yang diarsipkan
tidak dapat dibuka kembali._ From the vacancy detail page, **Open pipeline
board** opens `/hiring/pipeline?vacancyId={id}`.

## Candidate pipeline and stages {#recruiter-wf-pipeline}

Open **Hiring → Pipeline** (`/hiring/pipeline`). The page picks the requested
`vacancyId` query parameter, otherwise the first `OPEN` vacancy, otherwise the
first vacancy. When the company has no vacancies, the page shows _No vacancies
to show_ / _Belum ada lowongan_ and a **Go to vacancies** button.

::: figure {#fig-recruiter-pipeline src="assets/en/desktop/hiring-pipeline-annotated.annotated.webp" alt="Pipeline board with the empty state and the Go to vacancies button" caption="Pipeline board with numbered regions: 1 empty board state, 2 Go to vacancies"}
:::

1. Select a vacancy from the **Vacancy** / **Lowongan** selector. The URL
   carries `?vacancyId=...` so the board can be bookmarked.
2. The card header shows the vacancy title and a summary sentence: status,
   total applications, in progress, hired, rejected and withdrawn counts. In
   the seeded baseline the counts are all zero.
3. Every configured stage renders as a column with its label, application
   count badge and cards for applications in that stage. Cards show the
   candidate name (link to `/hiring/candidates/{id}` when the role holds
   `hris.hiring.candidate.read`), status badge, source, applied date and a
   **Move** button for `IN_PROGRESS` applications when the actor holds
   `hris.hiring.application.manage` or is the assigned hiring manager.
4. **Move** opens the move dialog. The **Target stage** selector lists later
   stages in the vacancy pipeline plus **Rejected** and **Withdrawn**. The
   **Reason** field is labelled **Reason (required)** when the target is
   `REJECTED`, `WITHDRAWN` or a terminal stage; otherwise it is optional.
5. Confirm with **Move application** / **Pindahkan lamaran**. The success toast
   is _Application stage updated._ / _Tahap lamaran diperbarui._

::: table {#tbl-recruiter-stage-rules caption="Application stage move rules enforced by the domain command"}

| Target                                                 | Result                                                       | Requirement                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Later configured stage, adjacent                       | `currentStage` becomes target, status stays `IN_PROGRESS`    | Target exists in vacancy pipeline; application is not terminal                                          |
| Later configured stage, skipping stages                | Same as above                                                | Target stage has `allowSkip: true`; otherwise `STAGE_TRANSITION_INVALID` with `stage: skip_not_allowed` |
| Earlier or same stage                                  | Rejected                                                     | `STAGE_TRANSITION_INVALID` with `stage: backward_transition`                                            |
| Unknown stage                                          | Rejected                                                     | `STAGE_TRANSITION_INVALID` with `stage: unknown_stage`                                                  |
| Terminal pipeline stage (for example `HIRED`)          | Status `HIRED`, stage becomes target                         | Non-empty reason; an `ACCEPTED` offer must exist for the application; enqueues `candidate.hired`        |
| `REJECTED` or `WITHDRAWN`                              | Status becomes `REJECTED` or `WITHDRAWN`, stage is preserved | Non-empty reason required; `STAGE_TRANSITION_INVALID` with `reason: required` otherwise                 |
| Application already `HIRED`, `REJECTED` or `WITHDRAWN` | Rejected                                                     | `STAGE_TRANSITION_INVALID` with `status: application_terminal`                                          |

:::

Every successful move writes audit `APPLICATION_STAGE_CHANGED` with before and
after stage/status and a reason whose candidate name, email and phone are
replaced with `[REDACTED]`, notifies the candidate via
`application.stage_changed` when a linked candidate user exists, and revalidates
the pipeline, candidates, candidate detail, vacancy detail and offers paths.
Concurrent moves that lose the optimistic check return `CONFLICT_STATE` with
`applicationId: stale_stage`.

## Candidates and conversion {#recruiter-wf-candidates}

Open **Hiring → Candidates** (`/hiring/candidates`). The filter bar accepts
**Vacancy**, **Stage** (APPLIED, SCREENING, INTERVIEW, ASSESSMENT, USER_REVIEW,
OFFER, HIRED), **Source** (configured sources, seeded CAREER_PORTAL,
REFERRAL, JOB_BOARD, SOCIAL, OTHER), **From** and **To** dates. Select **Apply
filters** to update the URL query or **Reset** to clear it.

- The table lists one row per candidate with **Name**, **Email**, **Phone**,
  **Applications** (vacancy title, stage badge and status badge for each
  matching application), **Source**, **Applied** and **View profile**.
- Select a name or **View profile** to open
  `/hiring/candidates/{candidateId}`. The profile card shows email, phone,
  candidate status and created date, plus any profile JSON entries rendered as
  key/value pairs (truncated after 400 characters).
- The applications section lists every in-scope application as a card with the
  vacancy link, current stage, applied date, source, stage and status badges,
  a **Move** dialog while `IN_PROGRESS`, and the stage history timeline built
  from `APPLICATION_STAGE_CHANGED` audit rows (from stage, to stage, status
  badge, reason and timestamp).
- When an application status is `HIRED` and the actor holds
  `hris.hiring.convert`, a **Convert** button opens the conversion dialog.
- An unknown candidate id renders the not-found page; an out-of-scope
  candidate returns `403` through the page error policy.

### Convert a hired candidate to an employee {#recruiter-wf-convert}

1. Confirm the application status is `HIRED` (which requires an accepted offer
   and a terminal stage move).
2. Select **Convert** on the application card. The dialog title is **Convert to
   employee** / **Konversi menjadi karyawan** and describes the candidate and
   vacancy.
3. Optionally choose **Start date**, **Employment type**, **Organization unit**
   and **Position**. Empty fields fall back to the vacancy configuration and
   the accepted offer start date, or today's date in the company timezone.
4. Select **Convert to employee**. The server creates or links a Person,
   creates the Employee and Employment (`PREBOARDING`) record, assigns the next
   employee code, links reusable candidate documents (CV, CERTIFICATE,
   OFFER_LETTER by default), sets `Application.convertedEmployeeId` and
   `Candidate.linkedPersonId`, writes audit `CANDIDATE_CONVERTED` and notifies
   HR Admin and Recruiter users in-app with `application.converted`.
5. The toast reports _Candidate converted to employee {code}._ or _Candidate
   was already converted to employee {code}._ when the command is idempotent.

::: table {#tbl-recruiter-convert-fields caption="Conversion dialog fields and fallbacks"}

| Field             | Required in UI | Server behaviour                                                                                                                  |
| ----------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Start date        | no             | Uses accepted offer `proposedStartDate` when omitted; otherwise today in the company timezone                                     |
| Employment type   | no             | Falls back to `vacancy.employmentTypeId`; if still missing returns `VALIDATION_FAILED` field `employmentTypeId: required`         |
| Organization unit | no             | Falls back to `vacancy.orgUnitId`; if still missing returns `VALIDATION_FAILED` field `orgUnitId: required`                       |
| Position          | no             | Falls back to `vacancy.positionId`; if still missing returns `VALIDATION_FAILED` field `positionId: required`                     |
| Profile fields    | not in dialog  | Legal name, personal email, phone, NIK, NPWP, BPJS, bank and education data come from the candidate profile or conversion payload |

:::

Identity matching checks active Person rows by personal email and NIK and
linked candidates by email or external subject. Multiple matches or an existing
active employment return `IDENTITY_AMBIGUOUS` (409); the dialog shows the
forbidden/conflict error and no employee is created.

## Interviews and scorecards {#recruiter-wf-interviews}

Open **Hiring → Interviews** (`/hiring/interviews`). Filters are **All
interviews**, **Upcoming** (`upcoming=true`, scheduled in the future) and the
statuses **Scheduled**, **Completed**, **No show** and **Cancelled**. The table
columns are **Candidate**, **Vacancy**, **Scheduled**, **Duration**, **Mode**,
**Interviewers** and **Status**.

::: figure {#fig-recruiter-interviews src="assets/en/desktop/hiring-interviews-annotated.annotated.webp" alt="Interviews page with the disabled Schedule interview button, status filters and empty state" caption="Interviews page with numbered regions: 1 Schedule interview, 2 status filters, 3 empty state"}
:::

1. **Schedule interview** is enabled only when the actor holds both
   `hris.hiring.application.manage` and `hris.hiring.candidate.read` and at
   least one `IN_PROGRESS` application exists. In the seeded baseline the
   button is disabled and the hint _There are no active applications available
   to schedule._ appears.
2. Choose an **Application**, a future **Scheduled at** date and time, a
   **Duration (minutes)** between 1 and 1440 (default 60), a **Mode** (`ONLINE`
   or `OFFLINE`), an optional **Location or URL** up to 500 characters and one
   or more active employees as **Interviewers**.
3. Select **Schedule**. Interviewer overlap with another scheduled interview
   returns a soft warning count shown in the toast _Interview scheduled with
   {count} interviewer conflict warning(s)._ and still creates the interview.
4. Scheduled rows expose **Edit** and **Cancel** when the actor holds
   `hris.hiring.application.manage`. **Edit** updates time, duration, mode,
   location and interviewers and sends `interview.rescheduled`. **Cancel**
   accepts an optional reason up to 1000 characters, sets status `CANCELLED`
   and sends `interview.cancelled`.
5. Rows that are not `CANCELLED` or `NO_SHOW` expose **Scorecard** when the
   actor holds `hris.hiring.scorecard.submit` and the vacancy has scorecard
   criteria. The scorecard form lists each criterion with its label, weight and
   maximum score, a **Score** field from 0 to the maximum, an optional
   **Comment** up to 2000 characters, a **Recommendation** (`HIRE`, `NO_HIRE`
   or `HOLD`, default `HOLD`) and **Notes** up to 5000 characters. Select
   **Submit scorecard**.
6. The server additionally requires the actor to resolve to an employee who is
   an assigned interviewer for that interview or the vacancy hiring manager. A
   recruiter who does not meet that condition sees the generic forbidden error
   even though the dialog opened.

::: table {#tbl-recruiter-interview-fields caption="Interview schedule, update and scorecard fields"}

| Field              | Applies to          | Validation and notes                                                                                                                           |
| ------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Application        | Schedule            | Required; must be an `IN_PROGRESS` application in scope; terminal applications return `CONFLICT_STATE` with `status: application_terminal`     |
| Scheduled at       | Schedule and update | Required on schedule; must be a valid date-time in the future; `scheduledAt: must_be_in_future` otherwise                                      |
| Duration (minutes) | Schedule and update | Whole number 1–1440; default 60                                                                                                                |
| Mode               | Schedule and update | `ONLINE` (default) or `OFFLINE`; displayed as Online/Offline or Daring/Tatap muka                                                              |
| Location or URL    | Schedule and update | Optional; up to 500 characters; blank becomes null                                                                                             |
| Interviewers       | Schedule and update | At least one active or probation employee in the tenant; invalid or inactive ids return `VALIDATION_FAILED` with `interviewerEmployeeIds.{id}` |
| Criterion score    | Scorecard           | Every criterion required; numeric 0–maxScore; `out_of_range`, `invalid_score` or `SCORECARD_INCOMPLETE` with `scores.{key}`                    |
| Criterion comment  | Scorecard           | Optional; up to 2000 characters per criterion                                                                                                  |
| Recommendation     | Scorecard           | `HIRE`, `NO_HIRE` or `HOLD`; required                                                                                                          |
| Notes              | Scorecard           | Optional; up to 5000 characters                                                                                                                |

:::

A scorecard is stored once per interview and interviewer. Submitting again
increments `version` and writes audit `SCORECARD_RESUBMITTED` instead of
`SCORECARD_SUBMITTED`. The weighted score summary is
`sum(score / maxScore * weight) / sum(weight)` rounded to four decimal places;
raw scores are never exposed to candidates. Interviews support one reminder
notification within 24 hours before `scheduledAt`; the reminder job is
idempotent per interview.

## Offers and approvals {#recruiter-wf-offers}

Open **Hiring → Offers** (`/hiring/offers`). The page header has **New offer**,
the status filter (All statuses, Draft, Ready to send, Sent, Accepted, Declined,
Expired), the offers table and the **Offer templates** card.

::: figure {#fig-recruiter-offers src="assets/en/desktop/hiring-offers-annotated.annotated.webp" alt="Offers page with New offer button, status filters, empty offers state and offer templates card" caption="Offers page with numbered regions: 1 New offer, 2 status filters, 3 empty offers and offer templates"}
:::

### Create an offer {#recruiter-wf-offer-create}

1. Move an application to the `OFFER` stage on the pipeline board; the
   **New offer** dialog is enabled only when an application is in `OFFER` and
   the actor holds `hris.hiring.offer.manage` and `hris.hiring.candidate.read`.
   The hint _There are no applications in the OFFER stage to create an offer
   for._ appears when none exist.
2. Choose the **Application**, an optional **Template** (active templates only;
   default latest active when left as **Default (latest active)**), optional
   **Offered salary (IDR)** with up to two decimals, required **Proposed start
   date**, optional expiry date and **Status** (`DRAFT` default or
   `READY_TO_SEND`).
3. Select **Create offer**. The server renders the template with variables
   `candidate_name`, `position`, `start_date`, `salary` plus scalar custom
   fields, stores a generated text/plain `OFFER_LETTER` document and writes
   audit `OFFER_CREATED`. Without an active template the command returns
   `TEMPLATE_NOT_FOUND`; without a template id it falls back to the most
   recently updated active template.
4. Expiry defaults to the company timezone's today plus the `HIRING` config
   `offer_expiry_days` (seeded 7 days) when no expiry date is entered.

::: table {#tbl-recruiter-offer-fields caption="Offer and offer template dialog fields"}

| Field                | Dialog         | Validation and notes                                                                                                                                                                                                     |
| -------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Application          | Create offer   | Required; application must be `IN_PROGRESS` and in stage `OFFER`; otherwise `CONFLICT_STATE` with `stage: application_not_in_offer_stage`                                                                                |
| Template             | Create offer   | Optional; active template in tenant; invalid id returns `TEMPLATE_NOT_FOUND` with `templateId: not_found`                                                                                                                |
| Offered salary (IDR) | Create offer   | Optional; `^\d+(\.\d{1,2})?$`; max 16 integer digits; `validation.number` in the form and `VALIDATION_FAILED` `offeredSalary: invalid_money` from the API                                                                |
| Proposed start date  | Create offer   | Required date-only `YYYY-MM-DD`; invalid dates return `proposedStartDate: invalid_date`                                                                                                                                  |
| Expiry date          | Create offer   | Optional date-only; blank means default from `offer_expiry_days`; invalid dates return `expiryDate: invalid_date`                                                                                                        |
| Status               | Create offer   | `DRAFT` (default) or `READY_TO_SEND`                                                                                                                                                                                     |
| Delivery channel     | Send offer     | `EMAIL` (default) or `PORTAL`; WhatsApp is rejected with `CHANNEL_DISABLED`                                                                                                                                              |
| Template name        | Offer template | Required; 1–200 characters                                                                                                                                                                                               |
| Body template        | Offer template | Required; 1–20000 characters; placeholders `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`, `&#123;&#123;start_date&#125;&#125;`, `&#123;&#123;salary&#125;&#125;` plus custom offer fields |
| Active               | Offer template | Boolean switch; default true; inactive templates are hidden from the offer picker                                                                                                                                        |

:::

### Send, respond, expire and approve {#recruiter-wf-offer-lifecycle}

1. Offers in `READY_TO_SEND` show **Send offer**. The dialog asks for
   **Delivery channel** and explains _Portal always creates an in-app candidate
   message; email additionally requires SMTP._
2. Confirm with **Send offer**. Status becomes `SENT`, `sentAt` is recorded,
   audit `OFFER_SENT` is written and `offer.sent` is sent to the linked
   candidate user (`EMAIL` and `IN_APP` for the Email channel; `IN_APP` only for
   Portal). If the candidate has no linked active user the notification is
   skipped.
3. **Approval is the candidate's response.** There is no recruiter-side offer
   approval step in this build. The candidate accepts or declines a `SENT`
   offer through `POST /api/v1/public/{tenantCode}/offers/{offerId}/respond`.
   Acceptance sets status `ACCEPTED`, records `respondedAt`, audits
   `OFFER_RESPONDED` and enqueues the `candidate.hired` outbox event; decline
   sets `DECLINED`. A response to an offer that is not `SENT` returns
   `CONFLICT_STATE` (`status: offer_not_pending_response`).
4. An accepted offer is a prerequisite for moving an application to the
   vacancy's terminal `HIRED` stage. The stage move is then audited and
   enqueues `candidate.hired` again for the application.
5. The `expireOffers` job moves `SENT` offers whose expiry date is before today
   in the company timezone to `EXPIRED`, writes `OFFER_EXPIRED` and notifies
   `HRIS-ROLE-005`, `HRIS-ROLE-003` users and the vacancy creator in-app with
   `offer.expired`.
6. The Recruiter cannot approve leave, attendance corrections, development
   plans or payroll runs; those approvals belong to other roles. The
   `VACANCY_PUBLISH` workflow completion handler also exists server-side for
   workflow-driven publication, but the Recruiter UI publishes directly from
   the vacancy detail dialog.

::: table {#tbl-recruiter-offer-statuses caption="Offer states and available recruiter actions"}

| Status          | Badge meaning (EN / ID)      | Allowed next states                                 | Recruiter UI action                                |
| --------------- | ---------------------------- | --------------------------------------------------- | -------------------------------------------------- |
| `DRAFT`         | Draft / Draf                 | `READY_TO_SEND` via edit or API                     | None on the list; create with status READY_TO_SEND |
| `READY_TO_SEND` | Ready to send / Siap dikirim | `SENT`                                              | **Send offer** dialog                              |
| `SENT`          | Sent / Terkirim              | `ACCEPTED`, `DECLINED` (candidate), `EXPIRED` (job) | None on the list; wait for the candidate           |
| `ACCEPTED`      | Accepted / Diterima          | Terminal                                            | Enables the terminal `HIRED` stage move            |
| `DECLINED`      | Declined / Ditolak           | Terminal                                            | None                                               |
| `EXPIRED`       | Expired / Kedaluwarsa        | Terminal                                            | None                                               |

:::

Because the Recruiter lacks `hris.salary.view`, `offeredSalary` (and
`fields.salary`) is returned masked as `••••` with the tooltip _Hidden because
your role cannot view this field_ / _Disembunyikan karena peran Anda tidak
dapat melihat bidang ini_, and the offers page shows the salary-masked hint
when any listed offer has a masked salary.

### Offer templates {#recruiter-wf-offer-templates}

- The **Offer templates** card lists **Name**, **Active** (Enabled/Disabled or
  Aktif/Nonaktif) and **Updated**, with **Edit** on each row and **New
  template** in the card header.
- **New template** and **Edit** open the template dialog with **Name**,
  **Body template** (with the placeholder hint) and an **Active** switch.
  Create and update are audited as `OFFER_TEMPLATE_CREATED` and
  `OFFER_TEMPLATE_UPDATED`.
- Reading templates requires `hris.hiring.offer.manage`,
  `hris.hiring.config.manage` or `hris.hiring.vacancy.read`; the Recruiter
  satisfies the first and third tokens.

## Reports and saved views {#recruiter-wf-reports}

Open **Reports** (`/reports`). The catalog lists only the four reports the
Recruiter can view, grouped into three sections: **People** (Employee
headcount), **Hiring** (Hiring pipeline, Hiring candidates) and **Performance**
(Performance rating distribution).

::: figure {#fig-recruiter-reports src="assets/en/desktop/reports-annotated.annotated.webp" alt="Reports catalog with People, Hiring and Performance sections showing four report cards" caption="Reports catalog with numbered sections: 1 People, 2 Hiring, 3 Performance"}
:::

1. Open a report card with **Open report**. The detail page header has **Back
   to reports**, **Save view** and **Export**. **Export** is disabled with the
   hint _You need permission to request exports._ because the role lacks
   `hris.report.export`.
2. Fill the report filter form. Only filters declared by the report definition
   are accepted; unknown filters return `FILTER_NOT_ALLOWED`, invalid dates or
   integers return `VALIDATION_FAILED`, reversed ranges return
   `VALIDATION_FAILED` with `must_be_on_or_after_from`, and ranges longer than
   366 days return `RANGE_TOO_LARGE`.
3. Select **Apply filters** to reload results with URL query parameters, or
   **Reset** to clear them. The summary line shows the row count and the
   frozen **As of** time.
4. Use **Save view** to store a named filter combination. The Recruiter cannot
   share views because `hris.report.catalog.manage` is not held; the visibility
   selector offers **Private** only and the hint explains that sharing requires
   the report catalog manager permission. Views are owned per user; duplicate
   names return `REPORT_VIEW_CONFLICT`.
5. On report detail, owners can **Edit** or **Delete** their own views;
   **Apply** pushes the saved filters into the URL. The Recruiter can apply any
   shared view for a report they can view, evaluated against their own scope.
6. When a visible column requires a permission the Recruiter lacks, the column
   is omitted and listed in the masking alert. For
   `performance.rating_distribution` the **Rating** column is masked; the
   `hiring.candidates` email and phone columns remain visible because the role
   holds `hris.hiring.candidate.read`.
7. `/exports` is not reachable: the page redirects to `/403`, and the Exports
   navigation item is hidden.

## Notifications and audit {#recruiter-wf-notifications-audit}

Open **Work → Notifications** (`/notifications`). The page lists the signed-in
user's notification messages, newest first, 50 per page with cursor pagination.
Use **All** or **Unread only** to filter; unread messages have a highlighted
left border and an **Unread** badge with **Mark read**. **Mark all read** is
disabled when the unread count is zero. In the seeded baseline the page shows
_No notifications_ / _Tidak ada notifikasi_ with a **Back to dashboard** button.

::: table {#tbl-recruiter-notifications caption="Hiring notification templates and recipients"}

| Template code               | Trigger                                              | Recipients and channels                                                                   | Variables                                                             |
| --------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `application.stage_changed` | Stage move, vacancy close with REJECT                | Linked active candidate user: `IN_APP`                                                    | `application_id`, `vacancy_title`, public `stage_label`               |
| `interview.scheduled`       | Interview scheduled                                  | Candidate: `EMAIL`; assigned interviewer users: `IN_APP`                                  | `interview_id`, `application_id`, `vacancy_title`, `scheduled_at` ISO |
| `interview.rescheduled`     | Interview updated                                    | Candidate: `EMAIL`; assigned interviewer users: `IN_APP`                                  | Same as scheduled                                                     |
| `interview.cancelled`       | Interview cancelled                                  | Candidate: `EMAIL`; assigned interviewer users: `IN_APP`                                  | Same as scheduled                                                     |
| `interview.reminder`        | Reminder job for scheduled interview within 24 hours | Candidate: `EMAIL`; interviewer users: `IN_APP`                                           | Same as scheduled; idempotent per interview id                        |
| `offer.sent`                | Offer sent                                           | Linked active candidate user: `EMAIL` and `IN_APP` for Email channel, `IN_APP` for Portal | `offer_id`, `application_id`, `vacancy_title`                         |
| `offer.expired`             | Expiry job marks a sent offer expired                | In-app to `HRIS-ROLE-005`, `HRIS-ROLE-003` users in the company plus the vacancy creator  | `offer_id`, `application_id`, `vacancy_title`                         |
| `application.converted`     | Application converted to employee                    | In-app to `HRIS-ROLE-003` and `HRIS-ROLE-005` users in the company                        | `application_id`, `employee_id`, `employee_code`, `vacancy_title`     |

:::

Public stage labels map internal stage keys and statuses to candidate-facing
text through `HIRING.public_stage_labels`. Seeded labels: applied `Diterima`,
screening `Sedang ditinjau`, interview `Wawancara`, offer `Penawaran`, hired
`Diterima kerja`, rejected `Belum sesuai`, withdrawn `Dibatalkan`. Internal
notes, scorecard scores and reasons are never sent to candidates.

::: table {#tbl-recruiter-audit-actions caption="Audit actions written by Recruiter-reachable commands"}

| Audit action                | Entity          | Written by                                                                |
| --------------------------- | --------------- | ------------------------------------------------------------------------- |
| `VACANCY_CREATED`           | Vacancy         | Create vacancy                                                            |
| `VACANCY_UPDATED`           | Vacancy         | Update vacancy with before/after snapshots                                |
| `VACANCY_PUBLISHED`         | Vacancy         | Publish vacancy or workflow completion                                    |
| `VACANCY_HELD`              | Vacancy         | Hold vacancy                                                              |
| `VACANCY_CLOSED`            | Vacancy         | Close vacancy with activeApplications mode and rejectedApplications count |
| `VACANCY_ARCHIVED`          | Vacancy         | Archive vacancy                                                           |
| `APPLICATION_STAGE_CHANGED` | Application     | Stage move, close with REJECT mode; drives candidate timeline             |
| `INTERVIEW_SCHEDULED`       | Interview       | Schedule interview                                                        |
| `INTERVIEW_UPDATED`         | Interview       | Update interview with before/after snapshots                              |
| `INTERVIEW_CANCELLED`       | Interview       | Cancel interview                                                          |
| `SCORECARD_SUBMITTED`       | Scorecard       | First scorecard submission                                                |
| `SCORECARD_RESUBMITTED`     | Scorecard       | Scorecard resubmission with incremented version                           |
| `OFFER_TEMPLATE_CREATED`    | OfferTemplate   | Create offer template                                                     |
| `OFFER_TEMPLATE_UPDATED`    | OfferTemplate   | Update offer template                                                     |
| `OFFER_CREATED`             | Offer           | Create offer and generated OFFER_LETTER document                          |
| `OFFER_SENT`                | Offer           | Send offer                                                                |
| `OFFER_RESPONDED`           | Offer           | Candidate accepts or declines                                             |
| `OFFER_EXPIRED`             | Offer           | Expiry job                                                                |
| `CANDIDATE_CONVERTED`       | Application     | Convert hired application                                                 |
| `REPORT_VIEW_CREATED`       | SavedReportView | Create private saved view                                                 |
| `REPORT_VIEW_UPDATED`       | SavedReportView | Update own saved view                                                     |
| `REPORT_VIEW_DELETED`       | SavedReportView | Delete own saved view                                                     |

:::

The Recruiter cannot open `/admin/audit` or run the `audit.events` report
because `hris.audit.read` is not granted. Audit events are still written and
the application timeline on the candidate profile shows stage history from
`APPLICATION_STAGE_CHANGED` rows. Reason text is redacted for candidate name,
email and phone before storage.

## Self-service surfaces {#recruiter-wf-self-service}

- **Profile** (`/settings/profile`): edit **Name**, **Email**, **Phone** and
  **Job title**, then **Save profile**. Changing the email checks uniqueness
  (`errors.emailInUse`), marks the email unverified and requests a verification
  email; the hint _Changing your email may require verification._ is shown.
- **Password** (`/settings/password`): enter **Current password**,
  **New password** (8–128 characters) and **Confirm new password**, then
  **Update password**. Mismatch shows _Passwords do not match._; an incorrect
  current password shows _Your password is incorrect._ Successful change
  revokes other sessions.
- **Appearance** (`/settings/appearance`): choose **Light**, **Dark** or
  **System**; choose the interface language (`English` or `Bahasa Indonesia`,
  stored in the `locale` cookie); choose one of the generated colour themes
  with the default **Stripe** palette.
- **Security** (`/settings/security`): shows **Two-factor authentication** as
  **Disabled** in the seeded baseline and an **Enable 2FA** button. Enabling
  asks to confirm the password, displays a QR code and backup codes, and
  verifies a 6-digit code. Disabling asks to confirm the password.
- **Confirm password** (`/confirm-password?next=...`): authenticated utility
  page that re-verifies the current password (rate limited to 5 attempts per
  minute) and marks a recent password confirmation for sensitive actions.
- **Notifications** (`/notifications`): described above; marking read is
  actor-scoped and `CONFLICT_STATE` is returned if a notification is not in the
  `SENT` state when marked read.

## Public career portal workflow {#recruiter-wf-careers}

The Recruiter can inspect the public portal to confirm a published vacancy is
visible. The seeded baseline has zero published vacancies, so the portal shows
its empty state.

1. Open `/careers/TCN` (or `/careers/STC` / `/careers/TCL`). Tenant codes are
   exact and case-sensitive; lowercase paths such as `/careers/tcn` render the
   not-found page.
2. The list shows only `OPEN` vacancies ordered by publication date, with
   **View details** links. A recruiter session still sees the public layout
   with the **Candidate area** button.
3. Opening `/careers/TCN/jobs/{vacancyId}` shows the published fields. With a
   recruiter session the apply card shows **Sign in to apply** and **Candidate
   area** instead of the apply form, because the session account type is
   `RECRUITER`, not `CANDIDATE`.
4. Opening `/careers/TCN/me/profile` shows the candidate-only notice _Candidate
   account required_ / _Akun kandidat diperlukan_ for a recruiter session.
5. To test the candidate flow, use a `CANDIDATE` account created through
   `POST /api/v1/public/{tenantCode}/candidate/register`; the Recruiter cannot
   apply, respond to offers or edit candidate profiles.
