# Hiring Manager glossary {#hiring-manager-glossary}

Terms specific to the Hiring Manager role and the hiring module. The shared
[Glossary](#glossary) defines vocabulary common to every role (access scope,
permission token, tenant, audit event and similar).
::: glossary
Assigned requisition :: A vacancy whose `Hiring manager` field points to the employee record linked to the signed-in user. Only assigned requisitions appear in the Hiring Manager's hiring scope.
Hiring Manager (role) :: The STC HRIS system role `HRIS-ROLE-006` with default scope `ASSIGNED`, holding `hris.hiring.vacancy.read`, `hris.hiring.candidate.read`, `hris.hiring.scorecard.submit` and `hris.report.view`.
Hiring manager assignment :: The link between a vacancy (`hiringManagerEmployeeId`) and an employee. In the seeded demo the account links to employee `STC-00006` through `persons.personal_email`.
Assigned-only hiring scope :: The resolver rule used when an actor has no hiring management token: `visibleVacancyWhere` restricts vacancies to `hiringManagerEmployeeId = actor employee id`.
Vacancy :: A job requisition with title, company, headcount, description, requirements, pipeline configuration, scorecard configuration and a status (`DRAFT`, `OPEN`, `ON_HOLD`, `CLOSED`, `ARCHIVED`).
Pipeline configuration :: The ordered list of stages (`key`, `label`, `allowSkip`, `terminal`) stored on a vacancy. Moving applications validates the target against this list.
Stage :: A step in the vacancy pipeline, for example `APPLIED`, `SCREENING`, `INTERVIEW`, `OFFER` or `HIRED`. The default pipeline has seven stages.
Stage move :: A validated change of an application's `currentStage` and `status` performed by `moveApplicationStage`; requires `hris.hiring.application.manage` or the assigned hiring manager.
Terminal stage :: A stage flagged `terminal` (and always `HIRED`). Reaching it requires a reason, an `ACCEPTED` offer and sets the application status to `HIRED`.
Allow skip :: A pipeline stage flag that allows jumping over intermediate stages to reach that stage. Without it only the next stage is reachable.
Adverse status :: The terminal application statuses `REJECTED` and `WITHDRAWN`, which keep the current stage and require a reason.
Application status :: `IN_PROGRESS`, `HIRED`, `REJECTED` or `WITHDRAWN`. A terminal application cannot be moved again.
Scorecard :: One interviewer's structured evaluation for one interview, stored per interview and interviewer with a version, recommendation (`HIRE`, `NO_HIRE`, `HOLD`), criterion scores, optional comments and notes.
Scorecard criterion :: A vacancy-configured row with `key`, `label`, `weight` and `maxScore`; every criterion must be scored for a complete scorecard.
Interviewer conflict :: A soft warning returned when an assigned interviewer already has another interview overlapping the scheduled time. The schedule still succeeds and the warning count is shown to the person scheduling.
Raw score :: A numeric criterion score entered in the scorecard dialog. Raw scores and internal notes are never shown to candidates.
Offer :: An offer letter for an application in the `OFFER` stage, with status `DRAFT`, `READY_TO_SEND`, `SENT`, `ACCEPTED`, `DECLINED` or `EXPIRED`. The status is created and sent by users with `hris.hiring.offer.manage` (Recruiter `HRIS-ROLE-005` and Platform Admin `HRIS-ROLE-001`) and answered by the candidate in the portal; the Hiring Manager can only read masked offers/templates and has no approval action.
Masked field :: A value the actor's permissions forbid reading. Offer salary fields are masked (`••••`) without `hris.salary.view`; the report column `rating` is masked without `hris.performance.cycle.read`.
Offer template :: A reusable offer letter body with placeholders, stored per tenant. The Hiring Manager can read templates because of `hris.hiring.vacancy.read` but cannot create or edit them.
Saved view :: A named set of report filters stored per user and report. The Hiring Manager may create only `Private` views; sharing requires `hris.report.catalog.manage`.
Public stage label :: The candidate-facing label for a stage or status from `HIRING.public_stage_labels`. Internal notes and scores are never included in candidate notifications.
Candidate portal :: The public career portal (`/careers/[tenant]`) and candidate session APIs where candidates apply, update their profile and respond to offers. Internal HRIS sessions cannot use candidate-area endpoints.
Conversion :: The `hris.hiring.convert` command that turns a `HIRED` application into a `Person` and `Employee` record with a new employee code. The Hiring Manager cannot run it.
Employee link :: The matching of the signed-in user's email to `persons.personal_email` that resolves `resolveActorEmployeeId`; without it the assigned scope cannot resolve and scorecards require an employee record.
Own attendance self-service :: Session-only pages `/me/attendance` (punch card) and `/me/attendance/corrections` (correction request form) that resolve the signed-in user's own employee record (`STC-00006`) without an attendance permission token; history and leave quota need `hris.attendance.read` and `hris.leave.read`.
Punch card :: The `Today` card on `/me/attendance` showing today's date, timezone, day status, Check-in/Check-out/Worked/Late values, work mode, photo, optional coordinates and the Check-in/Check-out buttons.
Check-in / Check-out :: Own attendance punch actions calling `POST /api/v1/attendance/check-in` or `check-out`; both require a signed-in session, an active linked employee and an idempotency key, and enforce photo, geofence, WFH quota and shift rules.
Attendance correction :: A PENDING request to fix a missing or wrong punch for the employee's own attendance, created by `createCorrectionAction` or `POST /api/v1/attendance/corrections`; it starts the `ATTENDANCE_CORRECTION` workflow and awaits an approver who is not the requester.
Correction window :: The number of days after a work date during which a correction request is accepted, read from `ATTENDANCE.correction_window_days` (seeded value 7); older dates fail with `CORRECTION_WINDOW_EXPIRED`.
Geofence :: The site boundary checked during a WFO punch; missing configuration fails with `GEOFENCE_NOT_CONFIGURED` and a punch outside the radius fails with `OUTSIDE_GEOFENCE`.
WFH quota :: The monthly work-from-home allowance; selecting WFH when ineligible or over quota fails with `WFH_NOT_ELIGIBLE` or `WFH_QUOTA_EXCEEDED`.
:::
