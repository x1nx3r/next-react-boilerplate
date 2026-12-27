# Recruiter glossary {#recruiter-glossary}

Role-specific vocabulary used in the Recruiter manual. Shared terms are defined
in the [Glossary](#glossary) chapter.

::: glossary
Allow skip :: A pipeline stage flag (`allowSkip`) that permits moving an application to that stage from more than one stage earlier. Without it, skipped stages return `STAGE_TRANSITION_INVALID`.
Application :: A candidate's submission to one vacancy, tracked by `currentStage` from the vacancy pipeline and `status` one of `IN_PROGRESS`, `HIRED`, `REJECTED` or `WITHDRAWN`.
Audit event :: An immutable record of a sensitive action written by `writeAudit`, including vacancy, application, interview, scorecard, offer, conversion and saved-view changes.
Candidate :: A reusable profile (name, email, phone, profile JSON) that can hold multiple applications and links to a candidate portal user through `externalSubject`.
Candidate portal :: The public career area (`/careers/{tenant}`) and `/api/v1/public/{tenantCode}` endpoints used by `CANDIDATE` accounts to register, apply, edit profile and respond to offers.
Company scope :: The Recruiter's `COMPANY` scope limited to the STC company in the STC tenant; all lists and commands are filtered to that company.
Conversion :: Turning a `HIRED` application into an Employee and Employment record with a new employee code, linked Person and reused candidate documents; audited as `CANDIDATE_CONVERTED` and idempotent per application.
Delivery channel :: How an offer is sent: `EMAIL` (email plus in-app), `PORTAL` (in-app only) or `WHATSAPP` (deferred, returns `CHANNEL_DISABLED`).
Hiring manager :: An optional employee assigned to a vacancy. The assigned manager can move applications for that vacancy and submit its scorecards in addition to token holders.
Hiring scope :: The visibility rule for hiring queries: company-scoped for management token holders, assigned-vacancy only for hiring managers without management tokens.
Idempotency key :: A caller-supplied key (`idempotency-key` header or `client_request_id`) required on mutating commands; reuse with a different payload returns `IDEMPOTENCY_CONFLICT`.
Interview :: A scheduled meeting for an `IN_PROGRESS` application with future `scheduledAt`, duration 1–1440 minutes, mode `ONLINE` or `OFFLINE`, optional location or URL and at least one active interviewer.
Interview conflict warning :: A soft warning returned when an interviewer is double-booked; the interview still schedules and the toast reports the warning count.
Offer :: A generated offer letter for an application in the `OFFER` stage, with template rendering, optional salary, proposed start date, expiry date and status from `DRAFT` to `ACCEPTED`, `DECLINED` or `EXPIRED`.
Offer template :: A tenant-level reusable body template with placeholders `&#123;&#123;candidate_name&#125;&#125;`, `&#123;&#123;position&#125;&#125;`, `&#123;&#123;start_date&#125;&#125;` and `&#123;&#123;salary&#125;&#125;` plus scalar custom offer fields, created and edited with `hris.hiring.offer.manage`.
Pipeline board :: The kanban-style view at `/hiring/pipeline` grouping applications by the vacancy's configured stages and exposing the stage move dialog.
Pipeline stage :: One ordered entry in a vacancy's `pipelineConfig` with `key`, `label`, `allowSkip` and `terminal`; the default pipeline is `APPLIED`, `SCREENING`, `INTERVIEW`, `ASSESSMENT`, `USER_REVIEW`, `OFFER`, `HIRED`.
Public stage label :: Candidate-facing text from `HIRING.public_stage_labels` used in notifications and the candidate application list instead of internal stage keys.
Ready to send :: Offer status `READY_TO_SEND` between `DRAFT` and `SENT`; only offers in this status expose the **Send offer** dialog.
Recruiter :: The seeded hiring operations role `HRIS-ROLE-005` with account type `RECRUITER`, company scope STC, demo account `recruiter@example.com` and nine permission tokens.
Salary masking :: Returning `offeredSalary` and `fields.salary` as null with `maskedFields` when the actor lacks `hris.salary.view`, rendered as `••••` in the UI.
Saved view :: A named filter combination stored per user and report (`reports` saved views). Private views are personal; shared views need `hris.report.catalog.manage` to create and evaluate the viewer's own scope when applied.
Scorecard :: One interviewer's evaluation of an interview against the vacancy scorecard criteria, with scores, per-criterion comments, recommendation `HIRE`, `NO_HIRE` or `HOLD`, optional notes, status `SUBMITTED` and a version incremented on resubmission.
Terminal stage :: A pipeline stage with `terminal: true` (for example `HIRED`). Moving to it requires a reason, produces status `HIRED`, requires an `ACCEPTED` offer and enqueues `candidate.hired`.
Vacancy :: A job requisition in one company with title, references, headcount, description, requirements, pipeline configuration, scorecard configuration, hiring manager and lifecycle status `DRAFT`, `OPEN`, `ON_HOLD`, `CLOSED` or `ARCHIVED`.
Weighted score :: The scorecard summary `sum(score / maxScore * weight) / sum(weight)` rounded to four decimal places; raw scores are never sent to candidates.
:::

See also the shared [Glossary](#glossary) for access scope, approval
workflow, audit event, base version, company, demo account, export job, HRIS,
locale, organisation unit, permission token, role and tenant definitions.
