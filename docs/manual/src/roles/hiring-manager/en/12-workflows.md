# Daily workflows {#hiring-manager-workflows}

The Hiring Manager works with the vacancies assigned to the employee record
`STC-00006`. Daily tasks are read-heavy: orient from the dashboard, review the
assigned requisitions, follow candidates, move applications along the approved
pipeline, submit interview scorecards, keep an eye on offers, run reports and
keep personal settings and notifications in order. This chapter walks through
each task with the exact labels, rules and error codes. All figures use the
frozen-clock capture harness on the seeded demo database; where the seed has
no hiring records the screens show the documented empty states.

## Sign in and orient {#hiring-manager-wf-start}

1. Open `/login` and sign in with `hiring.manager@example.com` and the
   password `password`. The shared [Logging in](#login) chapter covers
   two-factor prompts, session safety and password reset.
2. On success the app opens `/dashboard`. Because the role does not hold
   `hris.identity.user.read`, the page renders the personal fallback view
   instead of the user-management dashboard.
3. Read the page header `Dashboard` and description `A quick view of your team
and access.` The Profile button at the top right opens
   `/settings/profile`.
4. Use the sidebar groups Home (`Dasbor` in Indonesian), Work
   (`Pekerjaan`), Hiring (`Rekrutmen`) and Reports (`Laporan`). The account
   menu at the bottom-left shows the avatar initials `HM`, the display name
   `Hiring Manager`, the role label `Hiring Manager`, and links to Profile,
   Password, Appearance, Security and Sign out.
5. The top bar carries the breadcrumb, the notification bell (links to
   `/notifications` with an unread count badge), the language switcher
   (`English` / `Bahasa Indonesia`) and the light/dark theme toggle. Changing
   the language stores the `locale` cookie and re-renders the page.

::: figure {#fig-hm-wf-dashboard src="assets/en/desktop/dashboard.webp" alt="Dashboard for the Hiring Manager showing the sidebar groups Home, Work, Hiring and Reports, the personal fallback profile card and the Role, Status and Security stat cards" caption="Dashboard with the personal fallback profile, stat cards and settings shortcuts"}

:::

::: callout {type="note" title="The dashboard is a personal fallback"}
The three stat cards show Role `Hiring Manager`, Status `Active` and Security
`Disabled` (from the account's two-factor state). The profile card shows the
job title `Hiring Manager` and an empty phone value `—`. The shortcut buttons
are Profile, Password and Security. No user totals, charts or recent-user
tables are rendered for this role.

:::

## Review assigned vacancies {#hiring-manager-wf-vacancies}

1. Open **Hiring → Vacancies** (`/hiring/vacancies`). The page header reads
   `Vacancies` with the description `Manage job requisitions, pipeline
configuration, and publication.`
2. Use the status chips to filter: `All statuses`, `Draft`, `Open`,
   `On hold`, `Closed`, `Archived`. The active chip is outlined and the
   selection is carried in the `status` query parameter. Use the search box
   `Search by title or description` (`q`) and the `Search` button to filter by
   title or description. An invalid pagination cursor shows
   `The page cursor was invalid, so the first page is shown.`
3. On the seeded baseline the list shows the empty state `No vacancies yet` /
   `Create a vacancy, configure its pipeline and scorecard, then publish it to
the career portal.` The `New vacancy` button is not rendered because the
   role lacks `hris.hiring.vacancy.edit`.
4. When a Recruiter or HR Admin assigns `STC-00006` as the hiring manager, the
   vacancy row appears with columns `Title`, `Company`, `Headcount`, `Status`,
   `Published` and `Actions`. Each row links the title to
   `/hiring/vacancies/[id]` and offers `View details`; the `Edit` dialog is
   hidden for this role. Pagination uses `Previous`, the current page number
   and `Next` with a 20-row page size.
5. Open a vacancy to see the detail page. The title is the vacancy title and
   the description is `{company} · {status}`. The `Back to vacancies` button
   returns to the list. The summary card shows Status, Company, Position,
   Organization unit, Employment type, Headcount, Hiring manager and
   Published. Two cards show the Description and Requirements (or
   `No requirements listed.`). The Pipeline configuration card lists Order,
   Key, Label, Allow skip and Terminal (`Enabled`/`Disabled`) and offers
   `Open pipeline board`, which opens `/hiring/pipeline?vacancyId=...`. The
   Scorecard configuration card lists Key, Label, Weight and Max score, or
   `No scorecard criteria configured yet.`
6. The detail page is read-only for this role: the `Edit`, `Publish`, `Hold`,
   `Close` and `Archive` controls are not rendered. Requesting a vacancy
   outside the assigned scope redirects to `/403`; an unknown id renders the
   not-found page.

::: figure {#fig-hm-wf-vacancies src="assets/en/desktop/vacancies.webp" alt="Vacancies page with status filter chips All statuses through Archived, a search field and the empty No vacancies yet panel with no New vacancy button" caption="Vacancies list on the seeded baseline with status filters and empty state"}

:::

## Review candidates and applications {#hiring-manager-wf-candidates}

1. Open **Hiring → Candidates** (`/hiring/candidates`). The header reads
   `Candidates` with the description `Browse candidate profiles and
applications in your hiring scope.`
2. Filter the list with the five controls: `Vacancy` (`All vacancies` or an
   assigned vacancy title), `Stage` (`All stages`, `APPLIED`, `SCREENING`,
   `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`), `Source`
   (`All sources` or a configured source), `From` and `To` date fields. Press
   `Apply filters` to reload the page with query parameters or `Reset` to
   clear them. An invalid cursor shows the same cursor message as the vacancy
   list.
3. On the seeded baseline the table is replaced by the empty state
   `No candidates found` / `Candidates appear here after they apply to a
published vacancy.`
4. With data, each row shows `Name` (link to the candidate profile), `Email`,
   `Phone` (`—` when empty), `Applications` (each application's vacancy
   title, stage badge and status badge), `Source`, `Applied` and `Actions`
   (`View profile`). Pages hold up to 20 candidates and use `Previous`/`Next`.
5. Open a candidate profile at `/hiring/candidates/[id]`. The header shows the
   candidate name and `Candidate profile for {email}.` with a `Back to
candidates` button.
6. The `Candidate profile` card shows Email, Phone, Status (`Active` or
   `Archived`) and Created, followed by `Profile fields` (key/value entries
   from the candidate's reusable profile) when present. The `Applications`
   card lists every application in scope: the vacancy title links to the
   vacancy detail, followed by the stage label, applied timestamp, source and
   stage/status badges. `Stage history` lists each move as `Moved from {from}
to {to}` with the resulting status badge, reason when present and
   timestamp; with no history it shows `No stage changes recorded yet.` With
   no visible applications it shows `No applications in scope` / `This
candidate has no applications visible to your role.`
7. The `Move` button opens the stage-move dialog only when the signed-in
   employee is the vacancy's hiring manager, the application is `In progress`
   and the vacancy has pipeline stages. The `Convert to employee` button is
   never rendered because `hris.hiring.convert` is not held. Another candidate
   id outside the assigned scope redirects to `/403`; an unknown id renders
   the not-found page.

::: figure {#fig-hm-wf-candidates src="assets/en/desktop/candidates.webp" alt="Candidates page with Vacancy, Stage, Source, From and To filters, Apply filters and Reset buttons and the empty No candidates found panel" caption="Candidates list with vacancy, stage, source and date filters"}

:::

## Move an application through the pipeline {#hiring-manager-wf-pipeline}

1. Open **Hiring → Pipeline** (`/hiring/pipeline`). The header reads
   `Pipeline board` with the description `Track applications by stage for each
vacancy and move them forward.` and an `All vacancies` button. When no
   vacancy is visible the page shows `No vacancies to show` / `Create a
vacancy first, then track its applications here.` with the `Go to
vacancies` button.
2. With an assigned vacancy, choose it in the `Vacancy` selector (label
   `Vacancy`, placeholder `Select a vacancy`). The card below shows the
   vacancy title and a summary `{status} · {total} applications ({inProgress}
in progress, {hired} hired, {rejected} rejected, {withdrawn} withdrawn)`.
3. The board renders one column per pipeline stage with the stage label and a
   count badge. An empty stage shows `No applications in this stage.` Each
   application card shows the candidate name (linked to the profile when
   `hris.hiring.candidate.read` is held), the application status badge, the
   source, the applied timestamp and, when the actor is the assigned hiring
   manager and the application is `In progress`, a `Move` button.
4. In the `Move application` dialog, the description reads `Move {candidate}
from {stage} to another stage.` The `Target stage` selector offers only
   stages after the current stage, plus `Rejected` and `Withdrawn`. The
   `Reason (required)` field is required when the target is terminal
   (`HIRED` or any stage flagged terminal) or when the target is `Rejected`
   or `Withdrawn`. Press `Move application` to submit. On success a toast
   shows `Application stage updated.`
5. The move is validated by `evaluateStageMove` on the server before the
   application is updated. The rules are recorded below.

::: table {#tbl-hm-wf-stage-rules caption="Stage movement rules enforced for an assigned Hiring Manager"}

| Rule                      | Behaviour                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actor authorization       | `hris.hiring.application.manage` OR assigned hiring manager of the vacancy; `resolveHiringScope` must not be company-wide                           |
| Terminal application      | An application already `HIRED`, `REJECTED` or `WITHDRAWN` cannot move (`STAGE_TRANSITION_INVALID`, `application_terminal`)                          |
| Target statuses           | `REJECTED` or `WITHDRAWN` keep the current stage and set the terminal status; a reason is required (`STAGE_TRANSITION_INVALID`, `reason: required`) |
| Pipeline stage target     | The target must exist in the vacancy pipeline; moves must go forward (`backward_transition` rejected)                                               |
| Skipping a stage          | Allowed only when the target stage has `allowSkip` enabled; otherwise `STAGE_TRANSITION_INVALID` (`skip_not_allowed`)                               |
| Reaching a terminal stage | Requires a reason and an `ACCEPTED` offer; otherwise `STAGE_TRANSITION_INVALID` (`accepted_offer_required`)                                         |
| Hired side effects        | Sets status `HIRED`, enqueues the `candidate.hired` event and notifies the candidate portal user with the public stage label                        |
| Concurrency               | Update is guarded by current stage and status; a stale write returns `CONFLICT_STATE` (`stale_stage`)                                               |
| Audit                     | Writes `APPLICATION_STAGE_CHANGED` with before/after stage and status and the redacted reason                                                       |
| Candidate notification    | Sends `application.stage_changed` in-app to the linked active candidate user, using public stage labels                                             |

:::

::: callout {type="warning" title="Never skip the accepted offer"}
Even the assigned hiring manager cannot move an application to `HIRED`
without an `ACCEPTED` offer on that application. The server checks the offer
state inside the transaction (`accepted_offer_required`). When the move fails,
the dialog shows the translated error code and the application stays in its
current stage.

:::

::: figure {#fig-hm-wf-pipeline src="assets/en/desktop/pipeline.webp" alt="Pipeline board page on the seeded baseline showing the empty No vacancies to show panel and the Go to vacancies button" caption="Pipeline board empty state with the Go to vacancies action"}

:::

## Participate in interviews and submit scorecards {#hiring-manager-wf-interviews}

1. Open **Hiring → Interviews** (`/hiring/interviews`). The page reads
   `Interviews` with the description `Schedule interviews, record scorecards,
and track outcomes.` The `Schedule interview` button is not rendered
   because scheduling requires `hris.hiring.application.manage`. Filter with
   `All interviews`, `Upcoming`, `Scheduled`, `Completed`, `No show`,
   `Cancelled`.
2. The table columns are `Candidate`, `Vacancy`, `Scheduled`, `Duration`,
   `Mode` (`Online`/`Offline`), `Interviewers`, `Status` and `Actions`. With
   no data the page shows `No interviews found` / `Schedule an interview from
an active application.` Rows for `Scheduled` interviews show no `Update`
   or `Cancel` buttons for this role.
3. Scheduling, rescheduling and cancelling belong to Recruiter/HR Admin users
   with `hris.hiring.application.manage`. The server requires a future
   `scheduledAt`, active employee interviewers, and returns soft interviewer
   conflict warnings; it audits `INTERVIEW_SCHEDULED`, `INTERVIEW_UPDATED` or
   `INTERVIEW_CANCELLED` and notifies the candidate by email and interviewers
   in-app using the `interview.scheduled`, `interview.rescheduled` and
   `interview.cancelled` templates. A reminder job notifies interviews
   starting within 24 hours.
4. The `Scorecard` button appears on every row whose status is not `Cancelled`
   or `No show`, because the role holds `hris.hiring.scorecard.submit`. The
   backend still verifies that the signed-in user is an assigned interviewer
   on the interview or the hiring manager of the vacancy, and that the actor
   has a linked employee record.
5. The `Submit scorecard` dialog description reads `Score each criterion for
{candidate}. Raw scores are never shown to candidates.` Each criterion
   from the vacancy scorecard configuration shows its label and hint `Weight
{weight} · max {maxScore}`, a `Score` number field (0 to max score) and a
   `Comment` textarea. Choose `Recommendation` (`Hire`, `No hire`, `Hold`)
   and optionally add `Notes`. Press `Submit scorecard`. If the vacancy has no
   criteria the dialog shows `This vacancy has no scorecard criteria
configured.` and submission is disabled.
6. Scorecard validation: every criterion must be present with a finite score
   between `0` and `maxScore` (`validation.scoreRange`, server
   `SCORECARD_INCOMPLETE`); the recommendation is required; comments are
   limited to 2000 characters and notes to 5000. One scorecard exists per
   interview and interviewer; resubmitting replaces it as a new version. The
   audit action is `SCORECARD_SUBMITTED` or `SCORECARD_RESUBMITTED`. Success
   shows the toast `Scorecard submitted.` Cancelled or no-show interviews
   return `CONFLICT_STATE` (`interview_not_evaluable`).

::: figure {#fig-hm-wf-interviews src="assets/en/desktop/interviews.webp" alt="Interviews page with status filter chips All interviews through Cancelled and the empty No interviews found panel, without a Schedule interview button" caption="Interviews list with status filters and no scheduling controls"}

:::

## Offers and offer review (read-only) {#hiring-manager-wf-offers}

1. Open **Hiring → Offers** (`/hiring/offers`). The page is reachable because
   the role holds `hris.hiring.candidate.read`, which satisfies the page guard
   together with `hris.hiring.offer.manage`. The header reads `Offers` with
   the description `Create, preview, and send offer letters to candidates.`
   The `New offer` button is not rendered.
2. Filter with `All statuses`, `Draft`, `Ready to send`, `Sent`, `Accepted`,
   `Declined`, `Expired`. When any visible offer has a masked salary, the page
   shows `Offered salary is masked because your role cannot view salary
fields.`
3. The table columns are `Candidate` (linked to the candidate profile),
   `Vacancy`, `Status`, `Offered salary`, `Start date`, `Expiry date`,
   `Channel` (`Email`, `Portal`, `WhatsApp`) and `Sent`. Masked salary renders
   as `••••` with the accessible tooltip `Hidden because your role cannot
view this field`. The `Send offer` action is hidden; `Actions` stays empty.
4. The `Offer templates` card is readable because the role holds
   `hris.hiring.vacancy.read`: it lists `Name`, `Active` (`Enabled`/`Disabled`)
   and `Updated`, or `No offer templates yet.` on the seeded baseline. The
   `New template` and `Edit` controls are not rendered.
5. For this role `/hiring/offers` is read-only review: the Hiring Manager can
   read offers for assigned vacancies and the offer templates card (salary
   fields masked) but cannot approve, create, send, edit or expire offers.
   Product source contains no offer approval workflow, approval task or
   approve/reject action on the offers page, and the role does not hold
   `hris.hiring.offer.manage`. Per `src/lib/identity/permission-registry.ts`,
   `hris.hiring.offer.manage` is granted to Recruiter (`HRIS-ROLE-005`) and
   Platform Admin (`HRIS-ROLE-001`); those users handle `DRAFT → READY_TO_SEND
→ SENT`, the candidate accepts or declines through the public career portal
   (`ACCEPTED`/`DECLINED`), and the scheduled expiry job moves stale sent
   offers to `EXPIRED`. The Hiring Manager tracks the resulting status and
   dates on this page and relies on the accepted-offer check before moving an
   application to `HIRED` (see [Move an application through the
   pipeline](#hiring-manager-wf-pipeline)).

::: callout {type="warning" title="No offer approval or management control for Hiring Managers"}
Do not expect an Approve, Reject, `New offer` or `Send offer` control on
`/hiring/offers`. No offer approval workflow or action exists in the product,
the Hiring Manager does not hold `hris.hiring.offer.manage`, and attempting
`POST /api/v1/hiring/offers` or `/send` returns `FORBIDDEN_SCOPE`. Offers are
managed by users holding `hris.hiring.offer.manage` — the Recruiter
(`HRIS-ROLE-005`) and Platform Admin (`HRIS-ROLE-001`) roles in the seeded
registry. If a business process needs Hiring Manager input before an offer is
sent, that decision is not modeled in this build; the application cannot reach
`HIRED` until the candidate accepts the issued offer.

:::

::: figure {#fig-hm-wf-offers src="assets/en/desktop/offers.webp" alt="Offers page with status filter chips, empty No offers found panel and a read-only Offer templates card saying No offer templates yet" caption="Offers list with read-only offer templates card"}

:::

## Run reports and manage saved views {#hiring-manager-wf-reports}

1. Open **Reports → Reports** (`/reports`). The catalog groups the four
   reports in scope by module: **People** — `Employee headcount`
   (`employee.headcount`, 9 filters); **Hiring** — `Hiring pipeline`
   (`hiring.pipeline`, 10 filters) and `Hiring candidates`
   (`hiring.candidates`, 11 filters); **Performance** — `Performance rating
distribution` (`performance.rating_distribution`, 4 filters). Each card
   has an `Open report` button.
2. Open a report at `/reports/[key]`. The header shows the report title and
   buttons `Back to reports`, `Save view` and `Export`. The Export button is
   disabled and the page explains `You need permission to request exports.`
   because the role lacks `hris.report.export`.
3. The `Filters` card says `Only filters supported by this report are sent to
the query.` Filter fields are rendered per report definition (see the
   table in [Screen reference](#hiring-manager-screen-report-detail)). Press
   `Apply filters` to run the query or `Reset` to clear. The result meta line
   shows `{count} rows` and `As of {time}` in the reporting timezone (the
   seeded company timezone is `Asia/Jakarta`; the frozen clock displays
   `As of Jan 1, 2026, 7:00 AM`). When a saved view is applied, a badge shows
   `Applied: {name}` and `Clear view` clears it.
4. When a report has masked columns, an alert shows `Some fields are masked
for your role` and `Values your role cannot read are omitted: Rating` for
   `performance.rating_distribution`. The table omits those columns; the
   `rating` column requires `hris.performance.cycle.read`, which this role
   does not hold.
5. `Hiring pipeline` and `Hiring candidates` query only applications on
   assigned vacancies. `Employee headcount` and `Performance rating
distribution` use the seeded company scope row and return data for company
   `STC` (the seeded headcount report has one aggregate row for `2026-12`,
   organization unit `ENG` `Engineering`, status `ACTIVE`, employment type
   `FULL_TIME`, headcount `12`; performance reviews are not seeded, so the
   rating distribution shows no rows). No committed screenshot is included for
   `employee.headcount`: the shared frozen-clock preload currently makes that
   route hit the server error boundary (`Date.UTC` is unavailable in the
   preloaded runtime), and the manual does not ship an error-boundary image as
   a screen capture. The report itself renders normally as described; see
   [Employee headcount state and capture
   limitation](#hiring-manager-screen-report-headcount-error).
6. Saved views: press `Save view` to open the dialog `Save view` /
   `Name this filter combination for quick access.` Enter `View name`
   (placeholder `e.g. Active Jakarta staff`) and note that `Visibility` offers
   only `Private`; the dialog explains `Sharing a view requires the report
catalog manager permission.` because `hris.report.catalog.manage` is not
   held. Press `Save view`; the toast shows `Saved view created.` The `Saved
views` card lists your views with the `Private` badge and `Updated {time}`
   and offers `Apply`, `Edit` and `Delete` for your own views. `Edit` uses the
   same dialog with `Save changes`; `Delete` opens `Delete saved view?` /
   `Delete "{name}"? This cannot be undone.` with `Cancel` and `Delete view`.
   A duplicate name returns `REPORT_VIEW_CONFLICT` (`A saved view with this
name already exists.`).
7. When no rows match, the report shows `No rows match these filters` /
   `Adjust the filters or clear them to see the scoped data again.` and, when
   filters are active, a `Clear filters` button. Invalid query parameters are
   rejected before the query with the alert `Filters were not accepted` and
   the coded error text (`VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`,
   `RANGE_TOO_LARGE`).

::: figure {#fig-hm-wf-report src="assets/en/desktop/report-hiring-candidates.webp" alt="Hiring candidates report with eleven filter fields, 0 rows, the disabled Export button and the You need permission to request exports message, Saved views card and empty result panel" caption="Hiring candidates report with filters, disabled Export and empty result"}

:::

## Read and clear notifications {#hiring-manager-wf-notifications}

1. Open **Work → Notifications** (`/notifications`). The header reads
   `Notifications` with the description `Updates and alerts for your account.`
2. Use the segmented filter `All` / `Unread only` and the `Mark all read`
   button (disabled while the unread count is zero). With no notifications
   the page shows `No notifications` / `You're all caught up. New alerts will
appear here.` and a `Back to dashboard` button. The unread-only view shows
   `No unread notifications` / `You have read every notification.` and `Show
all notifications`.
3. Each notification row shows the subject (or `Notification`), an `Unread`
   or `Read` badge, the body (or `No message content.`), the localized
   timestamp and, for unread rows, a `Mark read` button. Success toasts show
   `Notification marked as read.` or `All notifications marked as read.`
   Pagination uses `Previous`, the page number and `Next`.
4. The seeded baseline creates no notification rows for
   `hiring.manager@example.com`, so the page starts empty. Once the user is an
   assigned interviewer, `interview.scheduled`, `interview.rescheduled` and
   `interview.cancelled` are delivered in-app; the reminder job sends the
   same template code `interview.reminder`. Candidate-facing events (stage
   change, offer sent) go to the candidate portal user, not to the Hiring
   Manager.

::: figure {#fig-hm-wf-notifications src="assets/en/desktop/notifications.webp" alt="Notifications page with All and Unread only filter, disabled Mark all read button and the empty No notifications panel with Back to dashboard" caption="Notifications page with All and Unread only filters and empty state"}

:::

## Update self-service settings {#hiring-manager-wf-settings}

1. Open the account menu and choose **Profile** (`/settings/profile`). The
   `Profile` card has fields `Name`, `Email`, `Phone` and `Job title`. `Name`
   must be 2–120 characters (`validation.nameLength`), `Email` must be valid
   (`validation.email`), `Phone` is optional up to 40 characters and `Job
title` optional up to 120. `Save profile` shows the toast `Profile
updated.` Changing the email marks it unverified, sends a verification
   email when mail is configured, and refuses an address used by another
   account with `errors.emailInUse` (`That email is already in use.`).
2. Choose **Password** (`/settings/password`). Fields are `Current password`,
   `New password` (8–128 characters) and `Confirm password` (must match). The
   form uses `validation.passwordLength` and `validation.passwordMismatch`;
   `Update password` calls Better Auth `changePassword`, revokes other
   sessions, and shows `Password updated.` A wrong current password shows
   `Your password is incorrect.`
3. Choose **Appearance** (`/settings/appearance`). Controls are `Theme`
   (`Light`, `Dark`, `System`), `Language` (`English`, `Bahasa Indonesia`)
   and `Color theme` (the generated palette cards, with `Stripe` selected by
   default and the description `Choose a palette for light and dark mode. The
default is the Stripe-inspired palette.`). Theme and color theme apply
   immediately; language calls the `setLocale` action, sets the `locale`
   cookie and refreshes the page.
4. Choose **Security** (`/settings/security`). The `Security` card shows
   `Two-factor authentication` with a `Disabled` or `Enabled` badge and the
   `Enable 2FA` or `Disable 2FA` button. Enabling asks `Confirm your
password.`, then shows a QR code (`Scan this QR code with your
authenticator app.`), backup codes (`Save these backup codes somewhere
safe. Each code works once.`) and a `6-digit code` field with `Verify
code`. Success shows `Two-factor authentication enabled.` Disabling asks
   for the password and shows `Two-factor authentication disabled.` A wrong
   password shows `Your password is incorrect.`; an invalid code falls back
   to `That code is invalid.`
5. There is no account-deletion card on `/settings/security` in this build;
   the `Danger zone` translation keys exist but the page renders only the
   two-factor card.

## Record own attendance and request a correction {#hiring-manager-wf-attendance}

The Hiring Manager has an own-employee self-service surface outside the hidden **Me** group: the punch card at `/me/attendance` and the correction request form at `/me/attendance/corrections`. Both are session-gated and resolve the employee record linked to the signed-in account (`STC-00006`); no permission token is required.

1. Open `/me/attendance` directly (or follow `Correction requests` from the punch card). The header shows `My attendance` and `Check in and out, review your attendance history and submit correction requests.` The `Today` card shows today's date and timezone, a status badge (`Not punched`, `Pending` or a day status such as `Present`), four values (`Check-in`, `Check-out`, `Worked`, `Late`; `—` and `0 min` before punching) and the controls: `Work mode` (`At office (WFO)` / `Work from home (WFH)`), `Attendance photo` when the tenant requires a photo (`ATTENDANCE.photo_required` is `true` in the seed), optional `Latitude` and `Longitude` for WFO, and the `Check-in` / `Check-out` buttons.
2. Because the role lacks `hris.attendance.read` and `hris.leave.read`, the `Attendance history` and `Leave quota` sections and the `My leave` button are not rendered; the `Correction requests` link is always shown. If the account has no linked employee, the page shows `No employee record linked` / `Your account is not linked to an employee record. Contact HR to link it.` On the seeded demo the linked employee `STC-00006` is active, so the punch card renders.
3. `Check-in` and `Check-out` call `POST /api/v1/attendance/check-in` and `POST /api/v1/attendance/check-out` with an idempotency key. `Check-out` stays disabled until an open check-in exists. Success toasts read `Checked in.` / `Checked out.`; failures appear in the form alert and use the attendance error codes, for example `CAMERA_PERMISSION_REQUIRED` (`A camera photo is required for this attendance punch.`), `GEOFENCE_NOT_CONFIGURED`, `OUTSIDE_GEOFENCE`, `WFH_NOT_ELIGIBLE`, `WFH_QUOTA_EXCEEDED` or `NO_OPEN_CHECK_IN`.
4. Open `/me/attendance/corrections` (direct URL or the `Correction requests` button). The header shows `Attendance corrections` / `Submit a correction for a missing or incorrect punch and track its status.` and a `Back to my attendance` button. The `Request a correction` card has four fields: `Work date` (date input), `Correction type` (`Missing check-in`, `Missing check-out`, `Wrong time`), `Proposed punch time` (datetime-local input) and `Reason` (textarea). Press `Submit correction`; success shows the toast `Correction request submitted.`
5. Validation requires a valid work date, a correction type, a proposed punch time and a reason of at most 2000 characters (`validation.date`, `validation.required`, `validation.maxLength`). On the server the work date cannot be in the future (`VALIDATION_FAILED`), cannot be older than `ATTENDANCE.correction_window_days` (seeded value 7; `CORRECTION_WINDOW_EXPIRED`) and only one PENDING correction per employee, work date and correction type is allowed (`CORRECTION_ALREADY_EXISTS`). Submission creates a PENDING correction, starts the `ATTENDANCE_CORRECTION` workflow, writes audit `ATTENDANCE_CORRECTION_REQUESTED` and shows the row in the `My correction requests` card (`Work date`, `Type`, `Status`, `Reason`; empty state `No correction requests yet.`). The Hiring Manager cannot approve the correction; `/approvals` redirects to `/403`.

::: table {#tbl-hm-wf-attendance caption="Own attendance self-service actions and rules"}

| Action            | Entry point                                                                                        | Gate and key rules                                                                                                                | Audit or workflow effect                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Check-in          | `Check-in` button; `POST /api/v1/attendance/check-in`                                              | Signed-in session + own active employee (`resolveOwnEmployee`); idempotency key; photo, geofence, WFH quota and shift rules apply | Records CLOCK_IN event and recomputes the attendance day                                                      |
| Check-out         | `Check-out` button; `POST /api/v1/attendance/check-out`                                            | Requires an open check-in (`NO_OPEN_CHECK_IN`); idempotency key                                                                   | Records CLOCK_OUT event and recomputes the attendance day                                                     |
| Submit correction | `/me/attendance/corrections` form; `createCorrectionAction`; `POST /api/v1/attendance/corrections` | Own employee; valid date, type, proposed time and reason; no future date; 7-day window; one PENDING correction per date and type  | Creates PENDING correction, starts `ATTENDANCE_CORRECTION` workflow, writes `ATTENDANCE_CORRECTION_REQUESTED` |
| Decide correction | Not reachable for this role                                                                        | Requires an approval permission; `/approvals` redirects to `/403`                                                                 | None                                                                                                          |

:::

## Cross-module handoffs {#hiring-manager-handoffs}

The Hiring Manager is one participant in the hiring flow. The table records
who creates the records the Hiring Manager reads and who consumes the results
of the Hiring Manager's write participations (stage moves, scorecards and own attendance self-service).
::: table {#tbl-hm-wf-handoffs caption="Hiring workflow handoffs around the Hiring Manager"}

| Step                                    | Owner role or actor                                      | Surface or command                                   | Hiring Manager involvement                                               |
| --------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Create, configure and publish a vacancy | Recruiter or HR Admin (`vacancy.edit`)                   | `/hiring/vacancies`, `POST /api/v1/hiring/vacancies` | Reads the assigned vacancy and its pipeline/scorecard                    |
| Assign the hiring manager               | Recruiter or HR Admin                                    | Vacancy form field `Hiring manager`                  | Assignment to `STC-00006` makes the vacancy visible                      |
| Candidate applies                       | Candidate (public portal)                                | `/careers/[tenant]`, public apply endpoint           | Sees the application in Candidates and Pipeline                          |
| Screen and move stages                  | Recruiter/HR Admin or assigned Hiring Manager            | `/hiring/pipeline` or candidate detail               | Moves stages on assigned vacancies; cannot edit vacancy                  |
| Schedule, update, cancel interview      | Recruiter or HR Admin (`application.manage`)             | `/hiring/interviews`                                 | Sees the row and submits a scorecard when assigned                       |
| Submit feedback                         | Interviewers and assigned Hiring Manager                 | Scorecard dialog / `submitScorecardAction`           | Submits scorecard; raw scores are never shown to candidates              |
| Create, send and expire offers          | Recruiter or Platform Admin (`hris.hiring.offer.manage`) | `/hiring/offers`, offer actions                      | Reads masked offers and offer templates; cannot approve or manage offers |
| Candidate responds to offer             | Candidate (public portal)                                | Public offer respond endpoint                        | Tracks status; `HIRED` move requires accepted offer                      |
| Convert hired candidate                 | HRD or Recruiter (`hiring.convert`)                      | Convert dialog / convert API                         | Convert control hidden; conversion creates employee record               |
| Reports and saved views                 | Any role with `report.view`                              | `/reports`, `/reports/[key]`                         | Runs four reports; saves private views                                   |
| Audit and notifications                 | System and owning roles                                  | Audit trail and `/notifications`                     | Own actions write audit rows; receives interviewer alerts                |

:::

## Audit, notifications and queues written by hiring actions {#hiring-manager-wf-audit}

The Hiring Manager cannot open the audit log (`hris.audit.read` is not held),
but actions in the hiring module still write immutable audit rows and enqueue
notifications. The tables record what is produced so that a Hiring Manager can
ask an auditor or HR Admin to trace an action or a delivery.
::: table {#tbl-hm-wf-audit caption="Audit and notification effects of hiring commands"}

| Command or action                           | Audit actions                                                             | Notification or queue effect                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Create/update vacancy (not HM)              | `VACANCY_CREATED`, `VACANCY_UPDATED`                                      | None                                                                                       |
| Publish/hold/close/archive vacancy (not HM) | `VACANCY_PUBLISHED`, `VACANCY_HELD`, `VACANCY_CLOSED`, `VACANCY_ARCHIVED` | Close with `REJECT` notifies affected candidates with `application.stage_changed`          |
| Candidate applies (not HM)                  | `APPLICATION_CREATED`                                                     | None at apply; candidate sees the new application in the portal                            |
| Move application stage (HM allowed)         | `APPLICATION_STAGE_CHANGED` (before/after, redacted reason)               | `candidate.hired` event on `HIRED`; `application.stage_changed` in-app to linked candidate |
| Schedule interview (not HM)                 | `INTERVIEW_SCHEDULED`                                                     | `interview.scheduled`: candidate email, interviewers in-app; soft conflict warnings        |
| Update/cancel interview (not HM)            | `INTERVIEW_UPDATED`, `INTERVIEW_CANCELLED`                                | `interview.rescheduled` or `interview.cancelled`                                           |
| Reminder job (system)                       | None                                                                      | `interview.reminder` for scheduled interviews starting within 24 hours                     |
| Submit/resubmit scorecard (HM allowed)      | `SCORECARD_SUBMITTED`, `SCORECARD_RESUBMITTED` with version before/after  | None; raw scores are never shown to candidates                                             |
| Create/send offer (not HM)                  | `OFFER_CREATED`, `OFFER_SENT`                                             | `offer.sent`: candidate email (EMAIL channel) and in-app; `offer.expired` on expiry        |
| Convert application (not HM)                | `CANDIDATE_CONVERTED`                                                     | `application.converted` in-app to HRD and Recruiter users                                  |

:::

## Daily checklist {#hiring-manager-wf-checklist}

1. Sign in and confirm the dashboard shows the personal fallback cards and the
   sidebar has four groups only.
2. Check the notification bell and clear new interviewer alerts on
   `/notifications`.
3. Open **Vacancies** and review new assigned requisitions; check the
   pipeline and scorecard configuration on each detail page.
4. Open **Pipeline** for each assigned vacancy and move in-progress
   applications that are ready for the next stage. Provide a reason for
   terminal moves and never attempt `HIRED` before the offer is accepted.
5. Open **Candidates** to read profiles and stage history; filter by vacancy or
   stage only when the list grows.
6. Open **Interviews**, review upcoming interviews where you are an
   interviewer or the vacancy hiring manager, and submit scorecards after the
   interview. Do not look for scheduling controls; ask your Recruiter for
   changes.
7. Open **Offers** to track offer status and dates; salary is intentionally
   masked. Remember there is no approval button on this screen.
8. Run **Reports** for pipeline and candidate progress; save a private view
   when a filter combination is reused. Export stays disabled.
9. Keep **Profile**, **Password**, **Appearance** and **Security** current,
   especially language and two-factor authentication.
10. Use `/me/attendance` to check in or out when working, and
    `/me/attendance/corrections` to request a fix for a missing or wrong punch
    within the 7-day correction window.
