# Screen reference {#hiring-manager-screens}

This chapter documents every screen, dialog and state reachable by the Hiring
Manager field by field: the visible labels, the controls rendered or hidden
for `HRIS-ROLE-006`, the states on the seeded baseline and the values produced
when a Recruiter or HR Admin assigns a vacancy to `STC-00006`. Figures use the
committed screenshots captured with the frozen-clock harness; the Indonesian
manual uses the matching `id` captures.

## App shell and responsive states {#hiring-manager-screen-shell}

The app shell consists of a left sidebar, a top header bar and the page
content area. On desktop (1440 × 900) the sidebar is 256 px wide and the
content starts at x=288. On mobile (390 × 844) the sidebar collapses behind a
hamburger button and the header keeps the breadcrumb, notification bell,
language switcher and theme toggle; page cards stack vertically and tables
scroll horizontally inside `overflow-x-auto rounded-lg border` wrappers.
::: table {#tbl-hm-screen-shell caption="App shell regions and what the Hiring Manager sees"}

| Region            | Content on desktop                                                                         | Content on mobile                            | Notes                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Sidebar brand     | App logo, app name `Next React Boilerplate`, role `Hiring Manager`                         | Hidden behind the hamburger header           | Brand text comes from environment configuration                                                     |
| Sidebar groups    | Home, Work, Hiring, Reports                                                                | Collapsed navigation drawer                  | Hidden groups do not render (see [Navigation map](#hiring-manager-navigation))                      |
| Sidebar footer    | Avatar `HM`, display name, role label, account menu trigger                                | Same inside the drawer                       | Menu: Profile, Password, Appearance, Security, Sign out                                             |
| Header bar        | Breadcrumb, bell, language switcher, theme toggle                                          | Hamburger, breadcrumb, bell, language, theme | Bell links to `/notifications` with unread badge                                                    |
| Page header       | Title (`h1`), description, optional actions                                                | Title, description, actions wrap below       | One `h1` per page; `PageHeader` component                                                           |
| Settings subnav   | Profile, Password, Appearance, Security on the left                                        | Same vertical list above the card            | Shown only inside `/settings/*`                                                                     |
| Feedback          | Sonner toasts for mutations, `FormAlert` for form errors, `Alert` for report filter errors | Same                                         | Toasts auto-dismiss; form alerts stay visible                                                       |
| Loading and error | Skeleton blocks on route load; error boundary with `Try again`                             | Same                                         | Error boundaries exist for hiring, candidates/[id], vacancies/[id], reports, exports, notifications |

:::

## Dashboard {#hiring-manager-screen-dashboard}

Because the role lacks `hris.identity.user.read`, `/dashboard` renders the
personal fallback instead of the admin dashboard. The page header shows the
title `Dashboard` (`Dasbor`), the description `A quick view of your team and
access.` (`Ringkasan tim dan akses Anda.`) and a `Profile` (`Profil`) button.
::: table {#tbl-hm-screen-dashboard caption="Dashboard fields and states"}

| Region or field    | Rendered content                                                                                                                                               | State notes                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Profile card       | Avatar initials `HM`; eyebrow `Profile`; display name `Hiring Manager`; email `hiring.manager@example.com`; role badge `Hiring Manager`; status badge `Active` | Status badge variant is default for ACTIVE, destructive for SUSPENDED/REVOKED, secondary otherwise |
| Profile details    | `Job title` `Hiring Manager`; `Phone` `—`                                                                                                                      | Values come from the Better Auth session user                                                      |
| Stat card Role     | Value `Hiring Manager`                                                                                                                                         | Role label from the user's role                                                                    |
| Stat card Status   | Value `Active` (`Aktif`)                                                                                                                                       | `Pending activation` and `Suspended` map to the localized status labels                            |
| Stat card Security | Value `Disabled` (`Nonaktif`) when two-factor is off; `Enabled` (`Aktif`) when on                                                                              | Read from `session.user.twoFactorEnabled`                                                          |
| Shortcut buttons   | `Profile`, `Password`, `Security`                                                                                                                              | Navigate to `/settings/profile`, `/settings/password`, `/settings/security`                        |
| Top-right action   | `Profile`                                                                                                                                                      | Navigates to `/settings/profile`                                                                   |
| Admin dashboard    | Not rendered for this role                                                                                                                                     | Requires `hris.identity.user.read` (user stats, charts, recent users)                              |

:::
::: figure {#fig-hm-screen-dashboard-annotated src="assets/en/desktop/dashboard-annotated.annotated.webp" alt="Annotated dashboard with box 1 around the four sidebar groups, box 2 around the personal fallback profile card and box 3 around the Role, Status and Security stat cards" caption="Annotated dashboard: 1 visible sidebar groups, 2 personal fallback profile, 3 role, status and security cards"}
:::

## Vacancies list {#hiring-manager-screen-vacancies}

`/hiring/vacancies` is guarded by `hris.hiring.vacancy.read` and lists only
vacancies assigned to `STC-00006` (assigned-only scope).
::: table {#tbl-hm-screen-vacancies caption="Vacancies list controls, columns and states"}

| Element             | Label or content                                                                                                     | Notes                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Page header         | `Vacancies` / `Manage job requisitions, pipeline configuration, and publication.`                                    | `New vacancy` hidden (no `vacancy.edit`)                                              |
| Status filter group | `All statuses`, `Draft`, `Open`, `On hold`, `Closed`, `Archived`                                                     | Query param `status`; active chip outlined; URL built by `buildHiringHref`            |
| Search form         | Input label `Search vacancies` (sr-only), placeholder `Search by title or description`, button `Search`              | Query param `q`; preserves `status` as hidden input                                   |
| Invalid cursor      | `The page cursor was invalid, so the first page is shown.`                                                           | Shown above the table when a stale cursor is rejected                                 |
| Empty state         | `No vacancies yet` / `Create a vacancy, configure its pipeline and scorecard, then publish it to the career portal.` | `New vacancy` CTA only when `canEdit` is true                                         |
| Table columns       | `Title`, `Company`, `Headcount`, `Status`, `Published`, `Actions`                                                    | Title links to detail; company renders `CODE — Name`; published uses company timezone |
| Row actions         | `View details`; `Edit` dialog only when `canEdit` and status is not `CLOSED`/`ARCHIVED`                              | `Edit` is absent for the Hiring Manager                                               |
| Pagination          | `Previous`, current page number, `Next`                                                                              | 20 rows per page; cursor history preserved in `history` query parameter               |

:::
::: figure {#fig-hm-screen-vacancies-annotated src="assets/en/desktop/vacancies-annotated.annotated.webp" alt="Annotated vacancies page with box 1 around the status chips and search form and box 2 around the empty No vacancies yet panel" caption="Annotated vacancies list: 1 status filter and search, 2 empty state"}
:::

## Vacancy detail {#hiring-manager-screen-vacancy-detail}

`/hiring/vacancies/[id]` is read-only for this role and shows the configuration
recorded by the Recruiter. A vacancy outside the assigned scope redirects to
`/403`; a missing id renders 404.
::: table {#tbl-hm-screen-vacancy-detail caption="Vacancy detail fields and sections"}

| Section or field        | Content                                                                                                             | State notes                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Page header             | Vacancy title as `h1`; description `{company} · {status}`; `Back to vacancies`                                      | `Edit`, `Publish`, `Hold`, `Close`, `Archive` hidden without `vacancy.edit`        |
| Vacancy summary         | `Status`, `Company`, `Position`, `Organization unit`, `Employment type`, `Headcount`, `Hiring manager`, `Published` | Missing optional values render `—`; company and status localized                   |
| Description card        | `Description` with preserved line breaks                                                                            | Required at creation                                                               |
| Requirements card       | `Requirements`; empty shows `No requirements listed.`                                                               | Optional field                                                                     |
| Pipeline configuration  | `Order`, `Key`, `Label`, `Allow skip`, `Terminal`; button `Open pipeline board`                                     | Empty shows `No pipeline stages configured.`; booleans render `Enabled`/`Disabled` |
| Scorecard configuration | `Key`, `Label`, `Weight`, `Max score`                                                                               | Empty shows `No scorecard criteria configured yet.`                                |
| Loading state           | Skeleton header, table rows and cards                                                                               | `loading.tsx` for the route                                                        |
| Error state             | Page header `Something went wrong` / `An unexpected error occurred. Try again.` with `Try again`                    | `error.tsx`; scope errors redirect away to `/403` instead                          |

:::

## Pipeline board {#hiring-manager-screen-pipeline}

`/hiring/pipeline` shows the stage board for one assigned vacancy at a time.
The selector lists visible vacancies only; the board columns follow the
vacancy pipeline configuration.
::: table {#tbl-hm-screen-pipeline caption="Pipeline board and stage-move dialog fields"}

| Element          | Content                                                                                                                                | State notes                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Page header      | `Pipeline board` / `Track applications by stage for each vacancy and move them forward.`; `All vacancies`                              | `All vacancies` links to `/hiring/vacancies`                                         |
| Vacancy selector | Label `Vacancy`, placeholder `Select a vacancy`                                                                                        | Updates `vacancyId` query parameter; first OPEN vacancy is preselected               |
| Empty state      | `No vacancies to show` / `Create a vacancy first, then track its applications here.`; `Go to vacancies`                                | Shown when no assigned vacancy exists                                                |
| Summary card     | Vacancy title; `{status} · {total} applications ({inProgress} in progress, {hired} hired, {rejected} rejected, {withdrawn} withdrawn)` | Localized status and counts                                                          |
| Stage columns    | Stage label, count badge, `No applications in this stage.` when empty                                                                  | Board has `role="group"` and each stage `aria-label` equal to its label              |
| Application card | Candidate name (link when `candidate.read`), status badge, source, applied timestamp, `Move` button                                    | `Move` only for assigned manager on `IN_PROGRESS` applications                       |
| Move dialog      | `Move application` / `Move {candidate} from {stage} to another stage.`; `Target stage`; `Reason (required)`; `Move application`        | Targets: later stages, `Rejected`, `Withdrawn`; reason required for terminal/adverse |
| Move success     | Toast `Application stage updated.`                                                                                                     | Revalidates pipeline, candidates, candidate detail, vacancy and offers               |

:::

## Candidates list {#hiring-manager-screen-candidates}

`/hiring/candidates` lists candidates that have at least one application on
an assigned vacancy, with filters and a 20-row page size.
::: table {#tbl-hm-screen-candidates caption="Candidates list filters, columns and states"}

| Element       | Label or content                                                                                                      | Notes                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Page header   | `Candidates` / `Browse candidate profiles and applications in your hiring scope.`                                     | No create action exists                                                                                                            |
| Filters       | `Vacancy` (`All vacancies`), `Stage` (`All stages`), `Source` (`All sources`), `From`, `To`, `Apply filters`, `Reset` | Stage options: `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`; sources come from hiring config |
| Empty state   | `No candidates found` / `Candidates appear here after they apply to a published vacancy.`                             | Shown on the seeded baseline                                                                                                       |
| Table columns | `Name`, `Email`, `Phone`, `Applications`, `Source`, `Applied`, `Actions`                                              | Phone `—` when null; applications cell lists vacancy title, stage badge and status badge                                           |
| Row action    | `View profile` link to `/hiring/candidates/[id]`                                                                      | Name also links to the same detail page                                                                                            |
| Pagination    | `Previous`, page number, `Next`; invalid cursor message                                                               | Cursor history stored in `history` query parameter                                                                                 |

:::
::: figure {#fig-hm-screen-candidates-annotated src="assets/en/desktop/candidates-annotated.annotated.webp" alt="Annotated candidates page with box 1 around the five filter fields and Apply filters and Reset buttons and box 2 around the empty No candidates found panel" caption="Annotated candidates list: 1 filters, 2 empty state"}
:::

## Candidate detail {#hiring-manager-screen-candidate-detail}

`/hiring/candidates/[id]` shows the reusable candidate profile and every
application in scope with its stage history.
::: table {#tbl-hm-screen-candidate-detail caption="Candidate detail cards, fields and actions"}

| Section or field   | Content                                                                                                                        | State notes                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Page header        | Candidate full name as `h1`; description `Candidate profile for {email}.`; `Back to candidates`                                | Back link returns to `/hiring/candidates`                                                           |
| Candidate profile  | `Email`, `Phone`, `Status` badge (`Active`/`Archived`), `Created`                                                              | Phone `—` when null                                                                                 |
| Profile fields     | `Profile fields` key/value grid from `candidate.profile`                                                                       | Hidden when the profile has no entries                                                              |
| Applications       | One card per application: vacancy title (link when `vacancy.read`), stage label, applied time, source, stage and status badges | Empty shows `No applications in scope` / `This candidate has no applications visible to your role.` |
| Stage history      | Ordered list `Moved from {from} to {to}` with status badge, reason when recorded and occurred time                             | Empty shows `No stage changes recorded yet.`                                                        |
| Actions            | `Move` when assigned manager + `IN_PROGRESS`; `Convert to employee` only with `hiring.convert`                                 | Convert is hidden for this role; move opens the same dialog as Pipeline                             |
| Errors and loading | 403 for out-of-scope candidate; 404 for unknown id; skeleton/error boundary                                                    | `error.tsx` shows `Something went wrong` with `Try again`                                           |

:::

## Interviews {#hiring-manager-screen-interviews}

`/hiring/interviews` is guarded by `candidate.read` OR `application.manage`;
the Hiring Manager reaches it through `candidate.read` and therefore sees the
list and scorecard action, not scheduling or management controls.
::: table {#tbl-hm-screen-interviews caption="Interviews list and scorecard dialog fields"}

| Element           | Label or content                                                                                                                                                                                                                                        | Notes                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Page header       | `Interviews` / `Schedule interviews, record scorecards, and track outcomes.`                                                                                                                                                                            | `Schedule interview` hidden (needs `application.manage` + `candidate.read`)                              |
| Status filters    | `All interviews`, `Upcoming`, `Scheduled`, `Completed`, `No show`, `Cancelled`                                                                                                                                                                          | `upcoming=true` combines with `status`                                                                   |
| Table columns     | `Candidate`, `Vacancy`, `Scheduled`, `Duration`, `Mode`, `Interviewers`, `Status`, `Actions`                                                                                                                                                            | Candidate links to profile; duration `{minutes} min`; mode `Online`/`Offline`                            |
| Empty state       | `No interviews found` / `Schedule an interview from an active application.`                                                                                                                                                                             | `noApplicationsHint` appears only for schedulers                                                         |
| Row actions       | `Scorecard` for statuses other than `Cancelled`/`No show`; `Update`/`Cancel` hidden                                                                                                                                                                     | Server still checks assigned interviewer or vacancy hiring manager                                       |
| Scorecard dialog  | `Submit scorecard` / `Score each criterion for {candidate}. Raw scores are never shown to candidates.`; per-criterion `Weight {weight} · max {maxScore}`, `Score`, `Comment`; `Recommendation` (`Hire`, `No hire`, `Hold`); `Notes`; `Submit scorecard` | No criteria message `This vacancy has no scorecard criteria configured.`; submit disabled if no criteria |
| Scorecard success | Toast `Scorecard submitted.`                                                                                                                                                                                                                            | Resubmission creates a new version and writes `SCORECARD_RESUBMITTED`                                    |

:::

## Offers {#hiring-manager-screen-offers}

`/hiring/offers` is guarded by `offer.manage` OR `candidate.read`; the Hiring
Manager reaches it read-only and sees salary fields masked. Offer management
(create/send/template edit) requires `hris.hiring.offer.manage`, held by the
Recruiter (`HRIS-ROLE-005`) and Platform Admin (`HRIS-ROLE-001`) roles in the
seeded registry; this role has no approval, create, send or manage control
(see [Offers and offer review](#hiring-manager-wf-offers)).
::: table {#tbl-hm-screen-offers caption="Offers list, masked salary and templates card"}

| Element         | Label or content                                                                                                              | Notes                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Page header     | `Offers` / `Create, preview, and send offer letters to candidates.`                                                           | `New offer` hidden (needs `offer.manage`)                                                                                       |
| Status filters  | `All statuses`, `Draft`, `Ready to send`, `Sent`, `Accepted`, `Declined`, `Expired`                                           | Query param `status`                                                                                                            |
| Masked hint     | `Offered salary is masked because your role cannot view salary fields.`                                                       | Shown only when a visible offer has a masked salary                                                                             |
| Table columns   | `Candidate`, `Vacancy`, `Status`, `Offered salary`, `Start date`, `Expiry date`, `Channel`, `Sent`, `Actions`                 | Candidate links to profile; masked salary `••••` tooltip `Hidden because your role cannot view this field`; `Send offer` hidden |
| Empty state     | `No offers found` / `Move an application to the OFFER stage, then create an offer.`                                           | Seeded baseline shows this panel                                                                                                |
| Offer templates | Title `Offer templates`, description `Templates available for offer letters.`; columns `Name`, `Active`, `Updated`, `Actions` | New/Edit hidden; empty `No offer templates yet.`; no `Send offer`, approval or management controls                              |

:::

## Reports catalog {#hiring-manager-screen-reports}

`/reports` renders only the report definitions whose permission the role
holds. The four cards are grouped under People, Hiring and Performance.
::: table {#tbl-hm-screen-reports caption="Reports catalog cards visible to the Hiring Manager"}

| Module      | Card title                        | Key                               | Filters shown | Action        |
| ----------- | --------------------------------- | --------------------------------- | ------------- | ------------- |
| People      | `Employee headcount`              | `employee.headcount`              | 9 filters     | `Open report` |
| Hiring      | `Hiring pipeline`                 | `hiring.pipeline`                 | 10 filters    | `Open report` |
| Hiring      | `Hiring candidates`               | `hiring.candidates`               | 11 filters    | `Open report` |
| Performance | `Performance rating distribution` | `performance.rating_distribution` | 4 filters     | `Open report` |

:::
::: figure {#fig-hm-screen-reports-catalog src="assets/en/desktop/reports-catalog.webp" alt="Reports catalog with People Employee headcount card, Hiring Hiring pipeline and Hiring candidates cards, and Performance Performance rating distribution card, each with a filter count and Open report button" caption="Reports catalog showing the four reports visible to the Hiring Manager"}
:::

## Report detail {#hiring-manager-screen-report-detail}

Every report shares the same layout: header with actions, filter card, result
meta, masked alert when relevant, saved views card and results table or empty
state. Filter fields accept plain values in the URL; the server normalizes,
rejects unknown keys and checks date ranges.
::: table {#tbl-hm-screen-report-matrix caption="Report detail matrix for the four reports in scope"}

| Report key                        | Filters (labels)                                                                                                  | Result columns (as rendered)                                                                                                                                                                           | Masked columns and notes                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `Organization unit ID`, `Status`, `Employment type ID`, `Date`, `As of date`, `From`, `To`, `Year`, `Period year` | `Month`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Status`, `Employment Type Id`, `Employment Type Code`, `Headcount`                                                                          | None; seeded company scope returns one aggregate row; no committed screenshot (see below)           |
| `hiring.pipeline`                 | `Vacancy ID`, `Stage`, `Source`, `Status`, `From`, `To`, `Start date`, `End date`, `Date from`, `Date to`         | `Vacancy Id`, `Vacancy Title`, `Company Id`, `Stage`, `Source`, `Count`                                                                                                                                | None; scoped to assigned vacancies                                                                  |
| `hiring.candidates`               | Same ten filters plus `Search` (`q`)                                                                              | `Candidate Id`, `Full Name`, `Email`, `Phone`, `Status`, `Latest Vacancy Id`, `Latest Vacancy Title`, `Company Id`, `Current Stage`, `Application Status`, `Source`, `Applied At`, `Application Count` | None: `email` and `phone` require `candidate.read` (held); scoped to assigned vacancies             |
| `performance.rating_distribution` | `Cycle ID`, `Cycle`, `Organization unit ID`, `Company ID`                                                         | `Cycle Id`, `Cycle Name`, `Org Unit Id`, `Org Unit Code`, `Org Unit Name`, `Count`                                                                                                                     | `Rating` masked (needs `performance.cycle.read`); alert lists `Rating`; no reviews seeded so 0 rows |

:::
::: table {#tbl-hm-screen-report-detail caption="Report detail regions and actions"}

| Region           | Content                                                                                                                                         | Notes                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Page header      | Report title as `h1`; `Back to reports`, `Save view`, `Export`                                                                                  | `Export` disabled; below header `You need permission to request exports.`                                                        |
| Filters card     | Title `Filters`; description `Only filters supported by this report are sent to the query.`; `Apply filters`, `Reset`                           | Typed inputs: date fields render a date picker, `Search` text                                                                    |
| Result meta      | `{count} rows`; `As of {time}`; `Applied: {name}` badge and `Clear view` when a saved view is applied                                           | Time formatted in reporting timezone (`Asia/Jakarta` on seed)                                                                    |
| Masked alert     | `Some fields are masked for your role` / `Values your role cannot read are omitted: {fields}`                                                   | Shown for `performance.rating_distribution` (`Rating`)                                                                           |
| Saved views card | Title `Saved views`; description `Private views are personal. Shared views evaluate your own scope when applied.`; list or `No saved views yet` | List rows have name, `Private`/`Shared`/`Shared by another user` badge, `Updated {time}`, `Apply`, `Edit`/`Delete` for own views |
| Results table    | Report table with caption `{report} results`                                                                                                    | Empty state `No rows match these filters` and `Clear filters` when filters are active                                            |
| Filter error     | Alert `Filters were not accepted` with coded error text                                                                                         | Triggered by `VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE`                                                        |

:::
::: figure {#fig-hm-screen-report-hiring-pipeline src="assets/en/desktop/report-hiring-pipeline.webp" alt="Hiring pipeline report with ten filter fields, zero rows as of January 1 2026, disabled Export, saved views empty state and empty result panel" caption="Hiring pipeline report filters, empty saved views and empty result"}
:::
::: figure {#fig-hm-screen-report-candidates-annotated src="assets/en/desktop/report-candidates-annotated.annotated.webp" alt="Annotated hiring candidates report with box 1 around the disabled Export button and box 2 around the filter panel" caption="Annotated hiring candidates report: 1 disabled Export, 2 filter panel"}
:::
::: figure {#fig-hm-screen-report-rating src="assets/en/desktop/report-rating-distribution.webp" alt="Performance rating distribution report with four filters, zero rows, masked alert listing Rating, saved views empty state and empty result panel" caption="Performance rating distribution report with the Rating column masked"}
:::

## Employee headcount state and capture limitation {#hiring-manager-screen-report-headcount-error}

The `employee.headcount` report requires `hris.report.view` (held) and renders
normally in the app: header `Employee headcount`, nine filters, `As of {time}`,
and one seeded aggregate row (`2026-12`, `ENG` `Engineering`, `ACTIVE`,
`FULL_TIME`, headcount `12`). No committed screenshot is shipped for this
route: under the current shared frozen-clock capture preload the bundled
server chunk calls `Date.UTC`, which is unavailable in that preloaded runtime,
so the route throws and renders the server error boundary (`Something went
wrong` / `An unexpected error occurred. Try again.`). Shipping that error page
as a screen capture would misrepresent the report, so the route is documented
here and in [Report detail](#hiring-manager-screen-report-detail) without a
figure. The shared tooling fix will allow the capture to be restored.

## Saved view dialogs {#hiring-manager-screen-saved-views}

Saved views are reached from the `Save view` button and each view row on a
report detail page. The Hiring Manager can create, edit and delete only
private views; sharing is hidden.
::: table {#tbl-hm-screen-saved-views caption="Saved view dialog fields, buttons and messages"}

| Dialog or control   | Field or message                                                                                                                                                            | Rule or state                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Save view dialog    | Title `Save view`; description `Name this filter combination for quick access.`; `View name` (placeholder `e.g. Active Jakarta staff`); `Visibility`; `Cancel`, `Save view` | Name required max 120 characters; Visibility offers `Private` only                          |
| Visibility hint     | `Sharing a view requires the report catalog manager permission.`                                                                                                            | Shown when `canShare` is false (`hris.report.catalog.manage` absent)                        |
| Edit saved view     | Title `Edit saved view`; description `Update the name or visibility of this view.`; `Save changes`                                                                          | Only the owner sees `Edit` and `Delete`; shared views by others are read-only for this role |
| Delete confirmation | `Delete saved view?`; `Delete "{name}"? This cannot be undone.`; `Cancel`, `Delete view`                                                                                    | AlertDialog for destructive confirmation                                                    |
| Success toasts      | `Saved view created.`, `Saved view updated.`, `Saved view deleted.`                                                                                                         | Localized in Indonesian as `Tampilan tersimpan dibuat.`, `diperbarui`, `dihapus`            |
| Error messages      | `validation.required`, `validation.maxLength`, `REPORT_VIEW_CONFLICT`                                                                                                       | Duplicate names show `A saved view with this name already exists.`                          |

:::

## Notifications {#hiring-manager-screen-notifications}

`/notifications` is session-gated and shows only the signed-in user's
notifications. It has no permission token.
::: table {#tbl-hm-screen-notifications caption="Notifications page regions, item anatomy and states"}

| Element           | Label or content                                                                                                                                                                                         | State notes                                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header       | `Notifications` / `Updates and alerts for your account.`; filter `All`/`Unread only`; `Mark all read`                                                                                                    | `Mark all read` disabled when unread count is 0                                                                                                     |
| Empty states      | All: `No notifications` / `You're all caught up. New alerts will appear here.` / `Back to dashboard`; unread: `No unread notifications` / `You have read every notification.` / `Show all notifications` | Empty panel uses bell-off icon                                                                                                                      |
| Notification item | Subject or `Notification`; `Unread` or `Read` badge; body or `No message content.`; timestamp                                                                                                            | Unread items have a left accent border, muted background and `Mark read` button                                                                     |
| Actions           | `Mark read` (`Marking read...` while pending); `Mark all read` (`Marking all...`)                                                                                                                        | Toasts `Notification marked as read.` / `All notifications marked as read.`; errors map `conflictState` to `This notification is no longer unread.` |
| Pagination        | `Previous`, page number, `Next`; `{count} notifications`                                                                                                                                                 | Cursor history preserved in `history` query parameter                                                                                               |

:::

## Settings — Profile {#hiring-manager-screen-settings-profile}

`/settings/profile` is wrapped by the settings layout with the `Settings` page
header, the `Manage your profile and preferences.` description and the
vertical settings subnav (Profile, Password, Appearance, Security).
::: table {#tbl-hm-screen-settings-profile caption="Profile settings fields and validation"}

| Field or control | Label          | Rule and state                                                                                                                          |
| ---------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Name             | `Name`         | Required; 2–120 characters (`validation.nameLength`)                                                                                    |
| Email            | `Email`        | Valid email (`validation.email`); changing it marks the email unverified and may send verification; duplicate shows `errors.emailInUse` |
| Phone            | `Phone`        | Optional; max 40 characters                                                                                                             |
| Job title        | `Job title`    | Optional; max 120 characters                                                                                                            |
| Save             | `Save profile` | Toast `Profile updated.`; button disabled while pending with spinner                                                                    |

:::
::: figure {#fig-hm-screen-settings-profile src="assets/en/desktop/settings-profile.webp" alt="Profile settings form with Name, Email, Phone and Job title fields and Save profile button inside the Settings layout" caption="Profile settings form"}
:::

## Settings — Password {#hiring-manager-screen-settings-password}

`/settings/password` uses Better Auth's change-password flow and revokes other
sessions on success.
::: table {#tbl-hm-screen-settings-password caption="Password settings fields and validation"}

| Field or control     | Label                  | Rule and state                                                                        |
| -------------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| Current password     | `Current password`     | Required (`validation.required`)                                                      |
| New password         | `New password`         | 8–128 characters (`validation.passwordLength`)                                        |
| Confirm new password | `Confirm new password` | Required; must match the new password (`validation.passwordMismatch`)                 |
| Submit               | `Update password`      | Toast `Password updated.`; wrong current password shows `Your password is incorrect.` |

:::
::: figure {#fig-hm-screen-settings-password src="assets/en/desktop/settings-password.webp" alt="Password settings form with Current password, New password and Confirm new password fields and Update password button" caption="Password settings form"}
:::

## Settings — Appearance {#hiring-manager-screen-settings-appearance}

`/settings/appearance` applies theme and color-theme preferences immediately
and stores the interface language through the `setLocale` action.
::: table {#tbl-hm-screen-settings-appearance caption="Appearance settings controls"}

| Control     | Options or content                                                                                     | Behaviour                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Theme       | `Light`, `Dark`, `System` toggle group                                                                 | Calls theme provider; applies immediately                               |
| Language    | Select showing `English` or `Bahasa Indonesia`                                                         | Calls `setLocale`, sets the `locale` cookie and refreshes               |
| Color theme | Grid of generated palette cards (`Stripe` default, `AMOLED`, `Aura`, and the other generated palettes) | Selecting a card calls `setColorTheme` and applies immediately          |
| Description | `Choose a palette for light and dark mode. The default is the Stripe-inspired palette.`                | Localized in Indonesian as `Pilih palet untuk mode terang dan gelap...` |

:::
::: figure {#fig-hm-screen-settings-appearance src="assets/en/desktop/settings-appearance.webp" alt="Appearance settings page with Light, Dark and System theme toggle, English language select and a grid of color theme cards with Stripe selected" caption="Appearance settings with theme, language and color theme controls"}
:::

## Settings — Security {#hiring-manager-screen-settings-security}

`/settings/security` renders a single `Security` card for two-factor
authentication. There is no account-deletion card on this page.
::: table {#tbl-hm-screen-settings-security caption="Security settings and two-factor dialogs"}

| Element or step | Label or content                                                                                                                                                            | State or error                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Card            | `Security` / `Protect your account with two-factor authentication.`; label `Two-factor authentication`; badge `Disabled` or `Enabled`; button `Enable 2FA` or `Disable 2FA` | Seeded demo account starts `Disabled`; opening and closing resets state                                |
| Enable step 1   | Dialog `Enable 2FA`; field `Confirm your password.`; buttons `Cancel`, `Enable 2FA`                                                                                         | Wrong password shows `Your password is incorrect.`                                                     |
| Enable step 2   | QR code; `Scan this QR code with your authenticator app.`; `Save these backup codes somewhere safe. Each code works once.`; `6-digit code`; `Verify code`                   | Invalid code falls back to `That code is invalid.`; success toast `Two-factor authentication enabled.` |
| Disable         | Dialog `Disable 2FA`; field `Confirm your password.`; buttons `Cancel`, `Disable 2FA`                                                                                       | Success toast `Two-factor authentication disabled.`                                                    |

:::
::: figure {#fig-hm-screen-settings-security src="assets/en/desktop/settings-security.webp" alt="Security settings page with the Two-factor authentication card showing Disabled status and an Enable 2FA button" caption="Security settings with two-factor authentication disabled"}
:::

## My attendance (session-only) {#hiring-manager-screen-my-attendance}

`/me/attendance` is reachable by direct URL even though the `My attendance`
navigation item is hidden (it requires `hris.attendance.read`). The page is
session-gated, resolves the employee record linked to the signed-in account
(`STC-00006`) and renders the punch card. No manifest shot is committed for
this route because the coverage CLI does not list it as reachable and the
manifest validator accepts only CLI reachable/direct routes; the screen is
documented field-by-field here.
::: table {#tbl-hm-screen-my-attendance caption="My attendance fields, controls and states"}

| Element             | Content                                                                                                                                                                                                  | State notes                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Page header         | `My attendance` / `Check in and out, review your attendance history and submit correction requests.` (`Kehadiran saya` / `Lakukan check-in dan check-out, lihat riwayat kehadiran, dan ajukan koreksi.`) | One `h1`; no nav entry                                                                                                                 |
| No employee         | `No employee record linked` / `Your account is not linked to an employee record. Contact HR to link it.`                                                                                                 | Empty panel when the session has no linked employee; `STC-00006` is linked on the seed                                                 |
| Today card          | Title `Today`; subtitle `{today} · {timezone}`; status badge `Not punched`, `Pending` or a day status (`Present`, `Late`, `Absent`, `Leave`, `Holiday`, `Exception`)                                     | `Not punched` on the seeded baseline before any punch                                                                                  |
| Today values        | `Check-in`, `Check-out` (`—` before punching), `Worked`, `Late` (`0 min`)                                                                                                                                | Rendered as a four-column definition list                                                                                              |
| Work mode           | Select `Work mode` with `At office (WFO)` and `Work from home (WFH)`                                                                                                                                     | WFH option disabled when `ATTENDANCE.wfh_enabled` is false; seed is true                                                               |
| Photo               | `Attendance photo` file input with hint `A photo is required for this punch.`                                                                                                                            | Rendered when `ATTENDANCE.photo_required` is true (seed)                                                                               |
| Coordinates         | `Latitude (optional)`, `Longitude (optional)` and hint to leave blank for device location                                                                                                                | Shown for WFO; manual coordinates for blocked browser location                                                                         |
| Buttons             | `Check-in`, `Check-out`                                                                                                                                                                                  | Check-in disabled while pending or an open check-in exists; Check-out disabled until an open check-in exists; call the attendance APIs |
| Corrections link    | `Correction requests` button linking to `/me/attendance/corrections`                                                                                                                                     | Always shown; `My leave` button hidden without `hris.leave.read`                                                                       |
| Hidden sections     | `Attendance history` and `Leave quota`                                                                                                                                                                   | Hidden for this role (needs `hris.attendance.read` / `hris.leave.read`)                                                                |
| Errors and feedback | Form alert for punch errors; toasts `Checked in.` / `Checked out.`                                                                                                                                       | Error codes include `CAMERA_PERMISSION_REQUIRED`, `OUTSIDE_GEOFENCE`, `WFH_QUOTA_EXCEEDED`                                             |

:::

## Attendance corrections (session-only) {#hiring-manager-screen-attendance-corrections}

`/me/attendance/corrections` is reachable by direct URL and from the
`Correction requests` button on `/me/attendance`. It is session-gated and
submits a correction for the signed-in user's own employee record through
`createCorrectionAction`. No manifest shot is committed for the same CLI
reason as `/me/attendance`.
::: table {#tbl-hm-screen-attendance-corrections caption="Attendance corrections fields, list and states"}

| Element                | Content                                                                                                                                 | State notes                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Page header            | `Attendance corrections` / `Submit a correction for a missing or incorrect punch and track its status.`; button `Back to my attendance` | Links to `/me/attendance`                                                                                      |
| No employee            | `No employee record linked` / `Your account is not linked to an employee record. Contact HR to link it.`                                | Replaces the form when no employee is linked                                                                   |
| Request card           | Title `Request a correction`; description `Tell us which punch needs fixing and when it should have been.`                              | Rendered when an employee is linked                                                                            |
| Work date              | `Work date` date input                                                                                                                  | Valid date; no future date; within `ATTENDANCE.correction_window_days` (7)                                     |
| Correction type        | `Correction type` select: `Missing check-in`, `Missing check-out`, `Wrong time`                                                         | Enum values `MISSING_IN`, `MISSING_OUT`, `WRONG_TIME`                                                          |
| Proposed punch time    | `Proposed punch time` datetime-local input                                                                                              | Required                                                                                                       |
| Reason                 | `Reason` textarea                                                                                                                       | Required, max 2000 characters                                                                                  |
| Submit                 | `Submit correction` (`Submitting...` while pending)                                                                                     | Success toast `Correction request submitted.`; duplicate pending returns `CORRECTION_ALREADY_EXISTS`           |
| My correction requests | Card `My correction requests` with columns `Work date`, `Type`, `Status`, `Reason`                                                      | Empty state `No correction requests yet.`; statuses `Pending`, `Approved`, `Rejected`, `Returned`, `Cancelled` |
| Side effects           | Creates a PENDING correction, starts `ATTENDANCE_CORRECTION` workflow, writes audit `ATTENDANCE_CORRECTION_REQUESTED`                   | The Hiring Manager cannot decide it; `/approvals` redirects to `/403`                                          |

:::

## Mobile layouts {#hiring-manager-screen-mobile}

The mobile captures (390 × 844) show the collapsed sidebar, stacked cards and
horizontally scrollable tables. The figures below show the dashboard, the
vacancies empty state, the notifications empty state and the appearance
settings on mobile; the same layouts exist for every captured screen and for
both locales in `docs/manual/src/roles/hiring-manager/assets/<locale>/mobile/`.
::: figure {#fig-hm-screen-mobile-dashboard src="assets/en/mobile/dashboard.webp" alt="Mobile dashboard with hamburger header, Dashboard title and Profile button, stacked profile card and Role stat card" caption="Mobile dashboard with collapsed navigation and stacked cards"}
:::
::: figure {#fig-hm-screen-mobile-vacancies src="assets/en/mobile/vacancies.webp" alt="Mobile vacancies page with collapsed header, title, status chips wrapping and the empty No vacancies yet panel" caption="Mobile vacancies page with wrapped filters and empty state"}
:::
::: figure {#fig-hm-screen-mobile-notifications src="assets/en/mobile/notifications.webp" alt="Mobile notifications page with collapsed header, All and Unread only filter, Mark all read button and the empty No notifications panel" caption="Mobile notifications page with filters and empty state"}
:::
::: figure {#fig-hm-screen-mobile-appearance src="assets/en/mobile/settings-appearance.webp" alt="Mobile appearance settings page with Settings subnav, theme toggle, language select and stacked color theme cards" caption="Mobile appearance settings with stacked controls"}
:::

## Error pages and states {#hiring-manager-screen-error-pages}

The Hiring Manager meets the same global 403 and 404 pages as every role and
route-level server error boundaries on the hiring, candidates, vacancies,
reports, exports and notifications segments.
::: table {#tbl-hm-screen-errors caption="Error pages, boundaries and feedback states"}

| State or page                | Content shown                                                                                                         | Trigger                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `/403`                       | `403`, `Access denied`, `You do not have permission to view this page.`, `Back to dashboard`                          | Failed page guard or scope check, including `/exports` and unassigned records |
| Not found (404)              | `Page not found` / `The page you are looking for does not exist.`                                                     | Unknown route or unknown vacancy/candidate/report key                         |
| Server error boundary        | `Something went wrong` / `An unexpected error occurred. Try again.` with `Try again`                                  | `error.tsx` in hiring, candidates/[id], vacancies/[id], reports, exports      |
| Notifications error boundary | `Could not load notifications` / `Something went wrong while loading your notifications. Try again.` with `Try again` | `notifications/error.tsx`                                                     |
| Loading skeleton             | Header, tab and row skeletons with `aria-busy="true"`                                                                 | `loading.tsx` for hiring and nested routes                                    |
| Toast feedback               | Sonner success and error toasts                                                                                       | Mutations such as stage move, scorecard, saved view and notifications         |
| Form alert                   | `FormAlert` under the form title                                                                                      | Action errors mapped to `errors.*` keys                                       |
| Report filter alert          | Destructive `Alert` titled `Filters were not accepted`                                                                | `VALIDATION_FAILED`, `FILTER_NOT_ALLOWED`, `RANGE_TOO_LARGE` on report detail |

:::
