# 13 — MOD-003 Hiring

Source requirements: FR-056..075 (pack). Module directory: `src/lib/hiring/`.

## 1. Portal and identity

- Public career portal per tenant: `/careers/[tenantCode]` (job list),
  `/careers/[tenantCode]/jobs/[vacancyId]` (detail), candidate area
  `/careers/[tenantCode]/me/*`. Public endpoints under
  `/api/v1/public/{tenantCode}/vacancies` are unauthenticated and expose only
  published fields.
- Candidate accounts are Better Auth users with `accountType = CANDIDATE`
  (added to the `AccountType` enum for portal users; they hold no HRIS
  permission). `Candidate.externalSubject = User.id` links the portal user
  (there is no `Candidate.userId` column); email/password works in all
  environments, Google OIDC is used when configured. Portal sessions can never
  call internal `/api/v1` endpoints (`FORBIDDEN_SCOPE`).
- Candidate profile is reusable across applications and stays separate from
  the employee master after conversion.

## 2. State machines

- `Vacancy`: `DRAFT -> OPEN -> ON_HOLD -> OPEN | CLOSED -> ARCHIVED`.
  Publishing requires `pipelineConfig` with at least `APPLIED` and `HIRED`
  stages and a `scorecardConfig` (`PIPELINE_CONFIG_INVALID` otherwise).
- `Application`: stages come from the vacancy `pipelineConfig` (default
  `APPLIED -> SCREENING -> INTERVIEW -> ASSESSMENT -> USER_REVIEW -> OFFER ->
HIRED`); `status` is `IN_PROGRESS | HIRED | REJECTED | WITHDRAWN`
  (terminal). Stage moves are validated against the config; moving forward or
  skipping is allowed when the stage permits skip, moving to a terminal stage
  requires a reason; invalid -> `STAGE_TRANSITION_INVALID`.
- `Interview`: `SCHEDULED -> COMPLETED | NO_SHOW | CANCELLED`.
- `Offer`: `DRAFT -> READY_TO_SEND -> SENT -> ACCEPTED | DECLINED | EXPIRED`.

## 3. Commands

| Command                                                                                                                                 | Permission                                                              | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createVacancy` / `updateVacancy` (`POST /api/v1/hiring/vacancies`)                                                                     | `hris.hiring.vacancy.edit`                                              | References position/org must be same tenant; hiring manager optional; audit `VACANCY_CREATED/UPDATED`.                                                                                                                                                                                                                                                                                                                                                   |
| `publishVacancy` / `holdVacancy` / `closeVacancy` / `archiveVacancy`                                                                    | `hris.hiring.vacancy.edit`                                              | Publish validates config; `VACANCY_PUBLISHED`; close moves active applications to REJECTED or HOLD per input with reason; notifications to candidates per visibility; never hard delete.                                                                                                                                                                                                                                                                 |
| `submitApplication` (`POST /api/v1/public/{tenantCode}/vacancies/{vacancyId}/apply`, candidate session)                                 | candidate own                                                           | Vacancy must be OPEN (`VACANCY_CLOSED`); one active application per candidate+vacancy (`DUPLICATE_APPLICATION`); stores profile snapshot, source from configured list (`VALIDATION_FAILED` when unknown); audit `APPLICATION_CREATED`.                                                                                                                                                                                                                   |
| `moveApplicationStage` (`POST /api/v1/hiring/applications/{applicationId}/stage`)                                                       | `hris.hiring.application.manage` or assigned Hiring Manager             | Validates transition; `reason` required for rejection; audit `APPLICATION_STAGE_CHANGED` with before/after; moving to `HIRED` requires an `ACCEPTED` offer; enqueues `candidate.hired` on reaching HIRED.                                                                                                                                                                                                                                                |
| `scheduleInterview` (`POST /api/v1/hiring/interviews`, alias `/api/v1/interviews`)                                                      | `hris.hiring.application.manage`                                        | `scheduledAt` in the future, interviewers are active employees; conflict with an interviewer's other interview returns a soft warning in the response (`warnings[]`), not an error; audit `INTERVIEW_SCHEDULED`; enqueues notification `interview.scheduled` (candidate email + interviewers in-app).                                                                                                                                                    |
| `updateInterview` / `cancelInterview`                                                                                                   | `hris.hiring.application.manage`                                        | Notifies on reschedule/cancel.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `submitScorecard` (`POST /api/v1/hiring/interviews/{interviewId}/scorecard`, alias `/api/v1/interviews/{interviewId}/scorecard`)        | `hris.hiring.scorecard.submit` (assigned interviewer or hiring manager) | Criteria from vacancy `scorecardConfig` (`[{ key, label, weight, maxScore }]`); all required criteria present (`SCORECARD_INCOMPLETE`); recommendation required; one scorecard per interview+interviewer; resubmit replaces as a new version with audit; raw scores never shown to candidates.                                                                                                                                                           |
| `createOffer` (`POST /api/v1/hiring/offers`, alias `/api/v1/offers`)                                                                    | `hris.hiring.offer.manage`                                              | Application in `OFFER` stage; renders document from `OfferTemplate` placeholders (`TEMPLATE_NOT_FOUND`); stores `Document` type `OFFER_LETTER`; status `DRAFT`/`READY_TO_SEND`; salary field masked without `hris.salary.view`.                                                                                                                                                                                                                          |
| `sendOffer` (`POST /api/v1/hiring/offers/{offerId}/send`, alias `/api/v1/offers/{offerId}/send`)                                        | `hris.hiring.offer.manage`                                              | Status `READY_TO_SEND`; `deliveryChannel` EMAIL or PORTAL; enqueues `offer.sent` notification (email when SMTP enabled, always in-app portal message); status `SENT`; audit `OFFER_SENT`. WhatsApp is deferred (`CHANNEL_DISABLED`).                                                                                                                                                                                                                     |
| `respondOffer` (`POST /api/v1/public/{tenantCode}/offers/{offerId}/respond`, candidate)                                                 | candidate own                                                           | `ACCEPTED` or `DECLINED` once; accepted enqueues `candidate.hired`; audit.                                                                                                                                                                                                                                                                                                                                                                               |
| `expireOffers` job                                                                                                                      | system                                                                  | Expired `SENT` offers -> `EXPIRED`; notify recruiter.                                                                                                                                                                                                                                                                                                                                                                                                    |
| `convertApplication` (`POST /api/v1/hiring/applications/{applicationId}/convert`, alias `/api/v1/applications/{applicationId}/convert`) | `hris.hiring.convert` (HRD)                                             | Application must be `HIRED` (offer accepted). Runs duplicate identity check by email / external subject / NIK; confident match links existing Person, ambiguous -> `IDENTITY_AMBIGUOUS` (409); creates `Person` (when new) + `Employee` + `Employment(PREBOARDING)` via the people module command with a new employee code; sets `Application.convertedEmployeeId`, `Candidate.linkedPersonId`; idempotent per application; audit `CANDIDATE_CONVERTED`. |
| `reuseCandidateDocument`                                                                                                                | internal                                                                | Candidate documents are linked to the new employee only for document types configured reusable; never copied twice.                                                                                                                                                                                                                                                                                                                                      |
| `listCandidates` (`GET /api/v1/hiring/candidates`)                                                                                      | `hris.hiring.candidate.read`                                            | Scope by company/organization of the vacancy; filters stage/source/vacancy/date; export via report `hiring.candidates`.                                                                                                                                                                                                                                                                                                                                  |
| `getPipeline` (`GET /api/v1/hiring/vacancies/{vacancyId}/pipeline`)                                                                     | `hris.hiring.vacancy.read`                                              | Kanban view data grouped by stage.                                                                                                                                                                                                                                                                                                                                                                                                                       |

Canonical internal routes are under `/api/v1/hiring/*`; alias compatibility
routes exist for `/api/v1/interviews/*`, `/api/v1/offers/*` and
`/api/v1/applications/{applicationId}/convert`. There is no root
`/api/v1/vacancies`, `/api/v1/candidates` or `/api/v1/applications` route.
Minimum hiring scope: recruiters see vacancies in their company; hiring
managers see vacancies where they are the hiring manager (assignment check
in the query helper).

## 4. Notifications

- `interview.scheduled` -> candidate email + interviewer in-app.
- `offer.sent` -> candidate email/portal.
- `application.stage_changed` -> candidate portal message when the public
  visibility config enables it (default: visible generic status only).
- `application.converted` -> HRD/recruiter in-app.

Public visibility mapping: stage name -> public label config
`HIRING.public_stage_labels`, default `{ applied: "Diterima", screening:
"Sedang ditinjau", interview: "Wawancara", offer: "Penawaran", hired:
"Diterima kerja", rejected: "Belum sesuai", withdrawn: "Dibatalkan" }`;
internal notes/scores never exposed.

## 5. Screens

- Career portal `/careers/[tenant]` and detail/apply flow.
- `/hiring/vacancies`, `/hiring/vacancies/[id]` (details, pipeline config,
  scorecard config, publish).
- `/hiring/pipeline` (board by vacancy, stage move dialog).
- `/hiring/candidates`, `/hiring/candidates/[id]` (applications, timeline).
- `/hiring/interviews`, `/hiring/offers`.

## 6. Acceptance checks

1. Creating a vacancy, publishing it, and opening the public portal lists it;
   unpublished vacancies return 404 from public endpoints.
2. A candidate account applies once; a duplicate application to the same
   vacancy returns `DUPLICATE_APPLICATION`; applying to a closed vacancy
   returns `VACANCY_CLOSED`.
3. Moving stages validates the vacancy pipeline; rejection requires reason;
   unauthorized roles -> `FORBIDDEN_SCOPE`.
4. Scorecard submission validates all criteria and is unique per interviewer;
   interviewer without assignment -> 403.
5. Offer flow: create -> send -> accept; accept enqueues `candidate.hired`;
   expiry job moves stale sent offers to `EXPIRED`.
6. Conversion links an existing Person by email, creates Employee +
   Employment PREBOARDING, is idempotent, and leaves candidate profile
   separate from the employee master.
7. Candidate portal users cannot call internal endpoints (403) and only see
   their own applications.
8. Interview scheduling conflict produces a warning but succeeds; reminders
   are queued as notifications.
9. Hiring actions write audit rows and candidate export respects masking and
   scope.
