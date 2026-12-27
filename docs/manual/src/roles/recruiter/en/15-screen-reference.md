# Recruiter screens and fields {#recruiter-screens}

This chapter is the field-by-field reference for every screen the Recruiter can
reach in the seeded baseline, including the two dynamic detail routes and the
three public career portal pages. Screenshots are captured from the seeded dev
database through the frozen-clock harness in English (`en`) and Bahasa
Indonesia (`id`), desktop 1440×900 and mobile 390×844. Indonesian UI labels are
quoted in parentheses where they differ from English.

## Shared shell and header {#recruiter-screen-shared}

Every authenticated screen renders inside the application shell:

- A collapsible sidebar with the Recruiter's four groups and eight application
  links (Home, Work, Hiring, Reports) plus the settings sub-navigation inside
  `/settings/*` and the account menu.
- A header with the sidebar toggle, breadcrumbs, notifications bell, language
  switcher (`English` / `Bahasa Indonesia`), theme toggle and account menu
  (Profile, Password, Appearance, Security).
- One `h1` per page rendered by `PageHeader`; `/settings/*` pages share the
  `h1` **Settings** (`Pengaturan`) and render the active sub-page card below
  the settings sub-navigation (Profile, Password, Appearance, Security).
- Feedback uses toasts on success and `FormAlert` for form-level errors. All
  dialogs have a title, Cancel/confirm footer, loading spinner and preserve the
  form state on error.

## Dashboard {#recruiter-screen-dashboard}

`/dashboard` renders the self-service dashboard branch because the Recruiter
lacks `hris.identity.user.read`. It never shows tenant user counts, charts or
the recent-users table.

::: figure {#fig-recruiter-screen-dashboard src="assets/en/desktop/dashboard.webp" alt="Recruiter dashboard with profile card, Role, Status and Security stat cards and Profile, Password and Security shortcuts" caption="Recruiter dashboard self-service view"}
:::

::: table {#tbl-recruiter-screen-dashboard caption="Dashboard regions and fields"}

| Region             | Field or control            | Value and behaviour                                                                        |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------ |
| Page header        | Title and description       | Dashboard (Dasbor) — A quick view of your team and access. (Ringkasan tim dan akses Anda.) |
| Page header action | Profile button              | Links to `/settings/profile` (Profil)                                                      |
| Profile card       | Avatar initials             | First letters of the display name, shown as `R` for Recruiter                              |
| Profile card       | Profile label, name, email  | Profile (Profil); Recruiter; `recruiter@example.com`                                       |
| Profile card       | Role and status badges      | Recruiter (role label) and Active (Aktif)                                                  |
| Profile card       | Job title, Phone            | Job title (Jabatan) Recruiter; Phone (Telepon) em dash because seeded phone is null        |
| Stat cards         | Role, Status, Security      | Recruiter; Active; Disabled (Keamanan Nonaktif) — two-factor is not enabled                |
| Shortcut buttons   | Profile, Password, Security | Links to `/settings/profile`, `/settings/password`, `/settings/security`                   |

:::

## Notifications {#recruiter-screen-notifications}

`/notifications` lists the signed-in user's notification messages (in-app
messages from hiring events and other modules). The seeded baseline has zero
notifications.

::: figure {#fig-recruiter-screen-notifications src="assets/en/desktop/notifications.webp" alt="Notifications page with All and Unread only filter, Mark all read button and the No notifications empty state" caption="Notifications page with filters and seeded empty state"}
:::

::: table {#tbl-recruiter-screen-notifications caption="Notifications page controls and fields"}

| Field or control      | Behaviour                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title and description | Notifications (Notifikasi) — Updates and alerts for your account. (Pembaruan dan peringatan untuk akun Anda.)                                                                                     |
| Filter group          | All (Semua) and Unread only (Belum dibaca); active filter shows `aria-current=page`                                                                                                               |
| Mark all read         | Disabled when unread count is zero; marks all `SENT` notifications for the actor as `READ`                                                                                                        |
| Notification row      | Unread rows have a highlighted left border, title (fallback Notification), Unread badge, body (fallback No message content.), formatted date/time and **Mark read** button (hidden for read rows) |
| Read row              | Read badge in secondary style, no Mark read button                                                                                                                                                |
| Empty state           | No notifications (Tidak ada notifikasi) with helper text, **Back to dashboard** button (or **Show all notifications** when filtered to unread)                                                    |
| Pagination            | 50 notifications per page; Previous, current page number and Next; showing count text                                                                                                             |
| Errors                | Could not load notifications with Try again action on query failure                                                                                                                               |

:::

## Vacancies {#recruiter-screen-vacancies}

`/hiring/vacancies` is the vacancy list and creation entry point. It requires
`hris.hiring.vacancy.read`; edit controls additionally require
`hris.hiring.vacancy.edit`.

::: figure {#fig-recruiter-screen-vacancies src="assets/en/desktop/hiring-vacancies.webp" alt="Vacancies page with status filter buttons, search form, New vacancy button and No vacancies yet empty state" caption="Vacancies page with status filters, search and seeded empty state"}
:::

::: table {#tbl-recruiter-screen-vacancies caption="Vacancies list columns, filters and states"}

| Element             | Details                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header         | Vacancies (Lowongan) — Manage job requisitions, pipeline configuration, and publication.; **New vacancy** (Lowongan baru) action when edit token held                           |
| Status filter group | All statuses, Draft, Open, On hold, Closed, Archived; links add `?status=` and keep `q`                                                                                         |
| Search form         | Label Search vacancies; input placeholder Search by title or description; GET form to `/hiring/vacancies`; **Search** button; preserves status filter                           |
| Invalid cursor      | Message The page cursor was invalid, so the first page is shown. when the cursor is invalid                                                                                     |
| Table columns       | Title (linked to detail), Company (`CODE — Name`), Headcount, Status badge, Published (date-time in company timezone), Actions                                                  |
| Row actions         | **View details**; **Edit** dialog when edit token held and status is not `CLOSED` or `ARCHIVED`                                                                                 |
| Pagination          | 20 rows per page; Previous, page number and Next links using cursor and history query parameters                                                                                |
| Empty state         | No vacancies yet (Belum ada lowongan) with helper text and **New vacancy** button when edit token held                                                                          |
| Create/Edit dialog  | Title Create vacancy / Edit vacancy; fields defined in [Vacancy create and edit form fields](#tbl-recruiter-vacancy-form); success toasts Vacancy created. and Vacancy updated. |

:::

## Vacancy detail {#recruiter-screen-vacancy-detail}

`/hiring/vacancies/{id}` requires `hris.hiring.vacancy.read`. The seeded
baseline has no vacancies, so this screen is documented from source and guarded
behaviour; an unknown id renders not found and an out-of-scope vacancy
redirects to `/403`.

::: table {#tbl-recruiter-screen-vacancy-detail caption="Vacancy detail cards, fields and lifecycle actions"}

| Card or area      | Fields and actions                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header       | Title is vacancy title; description is `{company} · {status}`; actions **Back to vacancies**, **Edit**, **Publish**, **Hold**, **Close**, **Archive** when permitted and valid for status |
| Vacancy summary   | Status badge; Company; Position; Organization unit; Employment type; Headcount; Hiring manager (employee label or em dash); Published date-time in company timezone                       |
| Description card  | Full description text with preserved line breaks                                                                                                                                          |
| Requirements card | Requirements text or No requirements listed.                                                                                                                                              |
| Pipeline card     | Ordered table: Order, Key, Label, Allow skip, Terminal (Enabled/Disabled); empty text No pipeline stages configured.; **Open pipeline board** link to `/hiring/pipeline?vacancyId={id}`   |
| Scorecard card    | Table: Key, Label, Weight, Max score; empty text No scorecard criteria configured yet.                                                                                                    |
| Lifecycle dialogs | Publish, Hold and Archive dialogs require confirmation only; Close dialog requires Close reason 1–1000 characters and Active applications mode HOLD or REJECT with helper text            |

:::

## Pipeline board {#recruiter-screen-pipeline}

`/hiring/pipeline` requires `hris.hiring.vacancy.read`; move controls also
require `hris.hiring.application.manage` or assigned hiring-manager scope.

::: figure {#fig-recruiter-screen-pipeline src="assets/en/desktop/hiring-pipeline.webp" alt="Pipeline board page with All vacancies link, vacancy selector and No vacancies to show empty state with Go to vacancies button" caption="Pipeline board with seeded empty state"}
:::

::: table {#tbl-recruiter-screen-pipeline caption="Pipeline board regions and fields"}

| Region             | Fields and behaviour                                                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header        | Pipeline board (Papan pipeline) — Track applications by stage for each vacancy and move them forward.; **All vacancies** action                                                                                                          |
| Vacancy selector   | Label Vacancy (Lowongan); select placeholder Select a vacancy; changing selection navigates to `?vacancyId=`                                                                                                                             |
| Empty state        | No vacancies to show (Belum ada lowongan), helper text and **Go to vacancies** button to `/hiring/vacancies`                                                                                                                             |
| Board summary card | Card title is vacancy title; description shows status, total, in progress, hired, rejected and withdrawn counts                                                                                                                          |
| Stage columns      | One column per configured stage with stage label, application count badge and either No applications in this stage. or application cards                                                                                                 |
| Application card   | Candidate name link when candidate read token held; status badge; source; applied date-time; **Move** button for `IN_PROGRESS` applications when actor can manage                                                                        |
| Move dialog        | Title Move application; description names candidate and current stage; Target stage select of later stages plus Rejected and Withdrawn; Reason textarea labelled Reason (required) for adverse or terminal targets; **Move application** |

:::

## Candidates {#recruiter-screen-candidates}

`/hiring/candidates` requires `hris.hiring.candidate.read`.

::: table {#tbl-recruiter-screen-candidates caption="Candidates page filters, columns and states"}

| Element        | Details                                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header    | Candidates (Kandidat) — Browse candidate profiles and applications in your hiring scope.                                                                                                                                           |
| Filters        | Vacancy (All vacancies), Stage (All stages; APPLIED through HIRED), Source (All sources; configured sources), From date, To date; **Apply filters** and **Reset**                                                                  |
| Table columns  | Name (linked to candidate detail), Email, Phone (or em dash), Applications (each application: vacancy title, stage badge with humanized stage key, status badge), Source (latest application), Applied (latest date-time), Actions |
| Row action     | **View profile** link to `/hiring/candidates/{id}`                                                                                                                                                                                 |
| Invalid cursor | The page cursor was invalid, so the first page is shown.                                                                                                                                                                           |
| Pagination     | 20 rows per page with cursor history controls and page number                                                                                                                                                                      |
| Empty state    | No candidates found (Tidak ada kandidat) with helper text Candidates appear here after they apply to a published vacancy.                                                                                                          |

:::

## Candidate detail {#recruiter-screen-candidate-detail}

`/hiring/candidates/{id}` requires `hris.hiring.candidate.read`; the candidate
must have at least one application in the actor's vacancy scope or the page
returns `403`. The seeded baseline has no candidates, so the screen is
documented from source.

::: table {#tbl-recruiter-screen-candidate-detail caption="Candidate detail cards, badges and actions"}

| Region              | Fields and actions                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page header         | Candidate full name; description Candidate profile for `{email}.`; **Back to candidates** action                                                                                                                   |
| Profile card        | Email; Phone (or em dash); Status badge (Active/Archived); Created date-time; Profile entries section lists profile JSON key/value pairs truncated at 400 characters                                               |
| Applications card   | Empty state No applications in scope when none visible; each application card shows vacancy link when vacancy read held, stage text, applied date-time, source, stage badge, status badge                          |
| Application actions | **Move** when actor holds `hris.hiring.application.manage` or is assigned manager, application is `IN_PROGRESS` and vacancy stages exist; **Convert** when actor holds `hris.hiring.convert` and status is `HIRED` |
| Stage history       | Heading Stage history; list entries Move from `{from}` to `{to}`, optional status badge, reason, occurred timestamp; empty text No stage changes recorded yet.                                                     |
| Convert dialog      | Title Convert to employee; description names candidate and vacancy; fields Start date, Employment type, Organization unit, Position; **Convert to employee**; success toast with employee code                     |

:::

## Interviews {#recruiter-screen-interviews}

`/hiring/interviews` requires `hris.hiring.candidate.read` OR
`hris.hiring.application.manage`. Scheduling requires both candidate read and
application manage.

::: figure {#fig-recruiter-screen-interviews src="assets/en/desktop/hiring-interviews.webp" alt="Interviews page with disabled Schedule interview button, All interviews and Upcoming filters, status filters and No interviews found empty state" caption="Interviews page with schedule control, filters and seeded empty state"}
:::

::: table {#tbl-recruiter-screen-interviews caption="Interviews page controls, columns and dialogs"}

| Element           | Details                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header       | Interviews (Wawancara) — Schedule interviews, record scorecards, and track outcomes.; **Schedule interview** action when schedule allowed                                                           |
| Schedule hint     | There are no active applications available to schedule. when schedule allowed and no `IN_PROGRESS` applications exist                                                                               |
| Filter group      | All interviews, Upcoming, Scheduled, Completed, No show, Cancelled; links add `status` and `upcoming` parameters                                                                                    |
| Table columns     | Candidate (link when candidate read held), Vacancy, Scheduled date-time, Duration (`{minutes} min`), Mode (Online/Offline), Interviewers (employee labels joined or em dash), Status badge, Actions |
| Row actions       | **Edit** and **Cancel** for `SCHEDULED` rows when actor holds application manage; **Scorecard** for rows not `CANCELLED` or `NO_SHOW` when actor holds scorecard token and vacancy criteria exist   |
| Empty state       | No interviews found (Tidak ada wawancara) with helper text Schedule an interview from an active application.                                                                                        |
| Schedule dialog   | Fields Application, Scheduled at, Duration (minutes), Mode, Location or URL, Interviewers checkbox list; **Schedule**; conflict warnings reflected in toast                                         |
| Update dialog     | Same fields without Application; **Save changes**; sends interview.rescheduled                                                                                                                      |
| Cancel dialog     | Optional reason textarea; **Cancel interview**; sends interview.cancelled                                                                                                                           |
| Scorecard dialog  | Per-criterion Score and Comment, Recommendation select, Notes; **Submit scorecard**; disabled when no criteria configured                                                                           |
| No employees text | No active employees available as interviewers. when no active employees exist                                                                                                                       |

:::

## Offers {#recruiter-screen-offers}

`/hiring/offers` requires `hris.hiring.offer.manage` OR
`hris.hiring.candidate.read`. Creating and sending offers requires offer manage
and candidate read.

::: figure {#fig-recruiter-screen-offers src="assets/en/desktop/hiring-offers.webp" alt="Offers page with New offer button, status filters, No offers found empty state and Offer templates card with New template button" caption="Offers page with filters, empty offers state and offer templates card"}
:::

::: table {#tbl-recruiter-screen-offers caption="Offers page controls, columns, dialogs and templates"}

| Element              | Details                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header          | Offers (Penawaran) — Create, preview, and send offer letters to candidates.; **New offer** (Penawaran baru) when offer manage held                                                                                         |
| Offer hint           | There are no applications in the OFFER stage to create an offer for. when offer manage held and no `OFFER` applications exist                                                                                              |
| Status filter group  | All statuses, Draft, Ready to send, Sent, Accepted, Declined, Expired                                                                                                                                                      |
| Salary masked hint   | Offered salary is masked because your role cannot view salary fields. when any listed offer has masked salary                                                                                                              |
| Offers table columns | Candidate (link when candidate read held), Vacancy, Status badge, Offered salary (formatMoney or `••••`), Start date, Expiry date, Channel (EMAIL/PORTAL/WhatsApp or em dash), Sent date-time in company timezone, Actions |
| Row action           | **Send offer** for offers in `READY_TO_SEND` when offer manage held                                                                                                                                                        |
| Empty state          | No offers found (Tidak ada penawaran) with helper text Move an application to the OFFER stage, then create an offer.                                                                                                       |
| Create offer dialog  | Fields Application, Template, Offered salary (IDR), Status, Proposed start date, Expiry date; **Create offer**                                                                                                             |
| Send offer dialog    | Delivery channel select (Email/Portal) with helper text Portal always creates an in-app candidate message; email additionally requires SMTP.; **Send offer**                                                               |
| Offer templates card | Title Offer templates; description Templates available for offer letters.; **New template** when offer manage held; table Name, Active, Updated, Actions (**Edit**); empty text No offer templates yet.                    |
| Template dialog      | Fields Name, Body template with placeholder hint, Active switch; **Create template** or **Save changes**                                                                                                                   |

:::

### Offer template placeholders {#recruiter-screen-offer-placeholders}

The body template supports `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`,
`&#123;&#123;start_date&#125;&#125;`, `&#123;&#123;salary&#125;&#125;` and any scalar key present in the offer custom
fields. The rendered body is stored as a generated text/plain document of type
`OFFER_LETTER` with file name `offer-{offerId}.txt`.

## Reports catalog {#recruiter-screen-reports}

`/reports` requires `hris.report.view` and lists only viewable reports.

::: figure {#fig-recruiter-screen-reports src="assets/en/desktop/reports.webp" alt="Reports catalog with People section containing Employee headcount, Hiring section containing Hiring pipeline and Hiring candidates, and Performance section containing Performance rating distribution" caption="Reports catalog with the four reports visible to the Recruiter"}
:::

::: table {#tbl-recruiter-screen-reports caption="Reports catalog sections and cards"}

| Section (EN / ID)     | Report card (EN / ID)                                       | Key                               | Filters shown | Notes                                                      |
| --------------------- | ----------------------------------------------------------- | --------------------------------- | ------------- | ---------------------------------------------------------- |
| People / Karyawan     | Employee headcount / Jumlah karyawan                        | `employee.headcount`              | 9             | Requires `hris.report.view`                                |
| Hiring / Perekrutan   | Hiring pipeline / Pipeline rekrutmen                        | `hiring.pipeline`                 | 10            | Requires `hris.hiring.vacancy.read`                        |
| Hiring / Perekrutan   | Hiring candidates / Kandidat rekrutmen                      | `hiring.candidates`               | 11            | Requires `hris.hiring.candidate.read`                      |
| Performance / Kinerja | Performance rating distribution / Distribusi rating kinerja | `performance.rating_distribution` | 4             | Rating column masked without `hris.performance.cycle.read` |

:::

Each card shows the localized title, monospace key, `{count} filters`
(`{count} filter`), and **Open report** (`Buka laporan`). Empty catalog state:
No reports available / Tidak ada laporan tersedia.

## Report detail {#recruiter-screen-report-detail}

`/reports/{key}` requires `hris.report.view` and the report definition
permission. The Recruiter can open four keys; others redirect to `/403` and
unknown keys render not found.

::: figure {#fig-recruiter-screen-report-hiring-pipeline src="assets/en/desktop/report-hiring-pipeline.webp" alt="Hiring pipeline report page with Back to reports, Save view, disabled Export, ten filter inputs, zero rows and No rows match these filters empty state" caption="Hiring pipeline report detail with disabled export, filters and empty seeded result"}
:::

::: table {#tbl-recruiter-screen-report-detail caption="Report detail page elements and states"}

| Element              | Details                                                                                                                                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page header          | Report title; actions **Back to reports**, **Save view**, **Export** (disabled with reason text below header)                                                                                                                                                                       |
| Disabled export note | You need permission to request exports. (requiresExportPermission); other reasons include sensitive permission and unavailable                                                                                                                                                      |
| Filters card         | Title Filters; description Only filters supported by this report are sent to the query.; inputs labelled by report filter keys; **Apply filters** and **Reset**                                                                                                                     |
| Result summary       | `{count} rows`; As of `{time}` in reporting timezone; applied view badge and **Clear view** link when a saved view is applied                                                                                                                                                       |
| Masking alert        | Some fields are masked for your role with Values your role cannot read are omitted: `{fields}`                                                                                                                                                                                      |
| Saved views card     | Title Saved views; description Private views are personal. Shared views evaluate your own scope when applied.; empty text No saved views yet; items show name, visibility badge, updated time, **Apply**, owner **Edit** and **Delete**; **Delete saved view?** confirmation dialog |
| Result table         | Caption `{report} results`; one column per visible column with localized column labels; masked cells render `••••`                                                                                                                                                                  |
| Empty result         | No rows match these filters with helper text and **Clear filters** button when filters are active                                                                                                                                                                                   |
| Filter error alert   | Title Filters were not accepted with translated error message (`FILTER_NOT_ALLOWED`, `VALIDATION_FAILED`, `RANGE_TOO_LARGE`)                                                                                                                                                        |
| Save view dialog     | Fields View name (max 120, placeholder e.g. Active Jakarta staff), Visibility (Private only; Shared hidden without `hris.report.catalog.manage`), hint Sharing a view requires the report catalog manager permission.; **Save view** or **Save changes**                            |

:::

### Visible report filters {#recruiter-report-filter-list}

::: table {#tbl-recruiter-report-filters caption="Filters exposed by the four visible reports"}

| Report key                        | Filters                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `employee.headcount`              | `orgUnitId`, `status`, `employmentTypeId`, `date`, `asOfDate`, `from`, `to`, `year`, `periodYear`         |
| `hiring.pipeline`                 | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`      |
| `hiring.candidates`               | `vacancyId`, `stage`, `source`, `status`, `from`, `to`, `startDate`, `endDate`, `dateFrom`, `dateTo`, `q` |
| `performance.rating_distribution` | `cycleId`, `cycle`, `orgUnitId`, `companyId`                                                              |

:::

## Hiring candidates report {#recruiter-screen-report-hiring-candidates}

`/reports/hiring.candidates` adds the `q` search filter to the hiring report
filters and returns candidate rows with name, email and phone visible because
the role holds `hris.hiring.candidate.read`. The `hiringCandidatesReport`
columns are candidateId, fullName, email, phone, status, latestVacancyId,
latestVacancyTitle, companyId, currentStage, applicationStatus, source,
appliedAt and applicationCount.

::: figure {#fig-recruiter-screen-report-hiring-candidates src="assets/en/desktop/report-hiring-candidates.webp" alt="Hiring candidates report page with eleven filter inputs including Search, disabled Export and No rows match these filters empty state" caption="Hiring candidates report detail with search filter and empty seeded result"}
:::

::: table {#tbl-recruiter-screen-report-hiring-candidates caption="Hiring candidates report filters and columns"}

| Category     | Values                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filters (11) | Vacancy ID, Stage, Source, Status, From, To, Start date, End date, Date from, Date to, Search (`q`)                                                                          |
| Columns (13) | Candidate Id, Full Name, Email, Phone, Status, Latest Vacancy Id, Latest Vacancy Title, Company Id, Current Stage, Application Status, Source, Applied At, Application Count |
| Masking      | None for the Recruiter: email and phone require `hris.hiring.candidate.read`, which is held                                                                                  |
| Scope        | Company hiring scope; `vacancyId` filter must be in scope                                                                                                                    |

:::

## Performance rating distribution report {#recruiter-screen-report-performance}

`/reports/performance.rating_distribution` is visible with `hris.report.view`.
The `rating` column requires `hris.performance.cycle.read`, so it is masked and
listed in the masking alert; remaining columns are visible.

::: figure {#fig-recruiter-screen-report-performance src="assets/en/desktop/report-performance-rating.webp" alt="Performance rating distribution report page with four filters, masked fields alert listing Rating and zero rows empty state" caption="Performance rating distribution report with masked Rating column"}
:::

::: table {#tbl-recruiter-screen-report-performance caption="Performance rating distribution filters, columns and masking"}

| Category    | Values                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------- |
| Filters (4) | Cycle ID (`cycleId`), Cycle (`cycle`), Organization unit ID (`orgUnitId`), Company ID (`companyId`)            |
| Columns     | Cycle Id, Cycle Name, Org Unit Id, Org Unit Code, Org Unit Name, Rating (masked), Count                        |
| Masking     | Rating requires `hris.performance.cycle.read`; the page shows Some fields are masked for your role with Rating |
| Query scope | Recruiter company scope; report query enforces reporting scope                                                 |

:::

## Settings: Profile {#recruiter-screen-settings-profile}

`/settings/profile` is available to every signed-in user.

::: table {#tbl-recruiter-screen-settings-profile caption="Settings Profile fields"}

| Field     | Control             | Rules and notes                                                                                                             |
| --------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Name      | Text input          | Required; profile schema name constraints; prefilled with Recruiter                                                         |
| Email     | Email input         | Valid email; uniqueness check; hint Changing your email may require verification.; email change requests verification email |
| Phone     | Text input          | Optional; blank becomes null; seeded value empty                                                                            |
| Job title | Text input          | Optional; blank becomes null; seeded value Recruiter                                                                        |
| Save      | Save profile button | Toast Profile updated. / Profil diperbarui.; header shows current user values                                               |

:::

## Settings: Password {#recruiter-screen-settings-password}

`/settings/password` is available to every signed-in user and changes the
Better Auth credential password.

::: figure {#fig-recruiter-screen-settings-password src="assets/en/desktop/settings-password.webp" alt="Settings Password page with Current password, New password and Confirm new password inputs and Update password button" caption="Settings Password form"}
:::

::: table {#tbl-recruiter-screen-settings-password caption="Settings Password fields and errors"}

| Field                | Rules and notes                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------- |
| Current password     | Required; verified by the auth server; incorrect value shows Your password is incorrect.  |
| New password         | Required; 8–128 characters; `validation.passwordLength`                                   |
| Confirm new password | Required; must match New password; mismatch shows Passwords do not match.                 |
| Update password      | Success revokes other sessions and shows toast Password updated. / Kata sandi diperbarui. |

:::

## Settings: Appearance {#recruiter-screen-settings-appearance}

`/settings/appearance` is available to every signed-in user.

::: table {#tbl-recruiter-screen-settings-appearance caption="Settings Appearance controls"}

| Control        | Options and behaviour                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| Theme          | Light (Terang), Dark (Gelap), System (Sistem) toggle group; stored client-side theme preference                    |
| Language       | Select of English and Bahasa Indonesia; calls `setLocale`, stores `locale` cookie and refreshes the layout         |
| Color theme    | Grid of generated palette cards with name and id, default Stripe (`default`); selecting changes the active palette |
| Description    | Choose a palette for light and dark mode. The default is the Stripe-inspired palette.                              |
| Saved feedback | Appearance changes apply immediately; there is no separate save button                                             |

:::

## Settings: Security {#recruiter-screen-settings-security}

`/settings/security` is available to every signed-in user.

::: figure {#fig-recruiter-screen-settings-security src="assets/en/desktop/settings-security.webp" alt="Settings Security page showing Two-factor authentication Disabled badge and Enable 2FA button" caption="Settings Security page with two-factor disabled in the seeded baseline"}
:::

::: table {#tbl-recruiter-screen-settings-security caption="Settings Security controls and dialogs"}

| Control               | Behaviour                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Status card           | Two-factor authentication label with Enabled (Aktif) or Disabled (Nonaktif) badge and shield icon                 |
| Enable 2FA            | Opens enable dialog: confirm password, then scan QR code, save backup codes and enter 6-digit code; success toast |
| Disable 2FA           | Shown when enabled; dialog asks to confirm password; success toast                                                |
| Password confirmation | Dialog field label Confirm your password.; wrong password shows Your password is incorrect.                       |
| Code verification     | 6-digit code input; invalid code shows That code is invalid. or auth error message                                |

:::

## Public career portal pages {#recruiter-screen-careers}

The public portal is reachable without a recruiter permission token. The
seeded baseline has zero published vacancies, and a recruiter session is not a
candidate account.

::: table {#tbl-recruiter-screen-careers caption="Public career portal pages, fields and recruiter-session states"}

| Page                           | Fields and seeded state                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careers/{TENANT}`            | Title Open positions (Posisi terbuka); description Explore current job openings and apply as a candidate.; **Candidate area** action; empty card No open positions with helper text; tenant codes are `STC`, `TCN`, `TCL` exact case                                                                                                                        |
| `/careers/{TENANT}/jobs/{id}`  | Title vacancy title; description company name; **Back to jobs** action; Job description card with description and requirements; footer Company, Openings and Employment type; apply card title Apply for this role with sign-in description **Sign in to apply** and **Candidate area** when session is not candidate; 404 for non-OPEN or unknown id       |
| `/careers/{TENANT}/me/profile` | Requires session; redirects to `/login?next=...` without session; for recruiter shows title Candidate profile and card Candidate account required / This area is only available to candidate accounts of this career portal.; candidate sees profile fields, Update profile form (Full name, Phone, Save), My applications list and Browse open jobs action |

:::

Direct access rules: tenant codes are matched exactly and case-sensitively;
`/careers/stc` and `/careers/tcn` render not found. Paths outside the proxy
public patterns redirect to `/login?next=...` when unauthenticated.

## Dialog quick reference {#recruiter-screen-dialogs}

::: table {#tbl-recruiter-dialog-summary caption="Recruiter dialogs, triggers and success toasts"}

| Dialog               | Trigger                             | Key fields                                                                                            | Success toast (EN / ID)                                                                     |
| -------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Create vacancy       | **New vacancy**                     | Title, Company, Headcount, references, description, requirements, pipeline stages, scorecard criteria | Vacancy created. / Lowongan dibuat.                                                         |
| Edit vacancy         | **Edit** on list or detail          | Same without Company                                                                                  | Vacancy updated. / Lowongan diperbarui.                                                     |
| Publish vacancy      | **Publish** on detail               | Confirmation only                                                                                     | Vacancy published. / Lowongan diterbitkan.                                                  |
| Hold vacancy         | **Hold** on detail                  | Confirmation only                                                                                     | Vacancy placed on hold. / Lowongan ditahan.                                                 |
| Close vacancy        | **Close** on detail                 | Close reason, Active applications mode                                                                | Vacancy closed. / Lowongan ditutup.                                                         |
| Archive vacancy      | **Archive** on detail               | Confirmation only                                                                                     | Vacancy archived. / Lowongan diarsipkan.                                                    |
| Move application     | **Move** on pipeline or candidate   | Target stage, reason                                                                                  | Application stage updated. / Tahap lamaran diperbarui.                                      |
| Convert to employee  | **Convert** on hired candidate card | Start date, Employment type, Organization unit, Position                                              | Candidate converted to employee `{code}`. / Kandidat dikonversi menjadi karyawan `{code}`.  |
| Schedule interview   | **Schedule interview**              | Application, Scheduled at, Duration, Mode, Location, Interviewers                                     | Interview scheduled. or Interview scheduled with `{count}` interviewer conflict warning(s). |
| Update interview     | **Edit** on scheduled row           | Scheduled at, Duration, Mode, Location, Interviewers                                                  | Interview updated. / Wawancara diperbarui.                                                  |
| Cancel interview     | **Cancel** on scheduled row         | Optional reason                                                                                       | Interview cancelled. / Wawancara dibatalkan.                                                |
| Submit scorecard     | **Scorecard** on interview row      | Per-criterion score and comment, Recommendation, Notes                                                | Scorecard submitted. / Kartu penilaian dikirim.                                             |
| Create offer         | **New offer** on offers page        | Application, Template, Offered salary, Status, Start date, Expiry date                                | Offer created. / Penawaran dibuat.                                                          |
| Send offer           | **Send offer** on ready-to-send row | Delivery channel                                                                                      | Offer sent. / Penawaran dikirim.                                                            |
| Create/Edit template | **New template** / **Edit**         | Name, Body template, Active                                                                           | Offer template created. / Offer template updated.                                           |
| Save/Edit saved view | **Save view** / **Edit** on report  | View name, Visibility                                                                                 | Saved view created. / Saved view updated.                                                   |
| Delete saved view    | **Delete** on own saved view        | Confirmation only                                                                                     | Saved view deleted. / Tampilan tersimpan dihapus.                                           |
| Enable/Disable 2FA   | **Enable 2FA** / **Disable 2FA**    | Password, 6-digit code                                                                                | Two-factor authentication enabled. / disabled.                                              |

:::
