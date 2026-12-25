# W4.B hiring — QA pre-flight evidence (interviews, scorecards, offers, conversion)

This document records how Slice W4.B (`w4-b-hiring-interviews-offers`) satisfies
the ten pre-flight checklist items in `docs/hris/32-qa-preflight-checklist.md`.
Evidence is executable Vitest coverage (unit + throwaway-tenant `withRollback`
DB tests) plus one platform-level concurrency probe.

## Scope delivered

- `src/lib/hiring/interviews.ts`, `interview-queries.ts` — schedule/update/cancel
  interview, conflict warnings, scorecard submit/versioning, interview reminders.
- `src/lib/hiring/offers.ts`, `offer-queries.ts`, `offer-templates.ts` — offer
  template CRUD, offer creation with `OFFER_LETTER` document rendering, send,
  public respond, masking, `expireOffers` job.
- `src/lib/hiring/convert.ts` — `convertApplication` via the existing people
  `createEmployee` path, existing-Person match, `IDENTITY_AMBIGUOUS`, document
  reuse, idempotency per application.
- `src/lib/hiring/workflow-completion.ts` — `VACANCY_PUBLISH` completion
  projection onto `Vacancy`.
- Routes under `/api/v1/hiring/{interviews,offers,offer-templates,applications/...}`,
  docs-path aliases under `/api/v1/{interviews,offers,applications}` and public
  `/api/v1/public/[tenantCode]/offers/[offerId]/respond`.
- Jobs: `hiring.expireOffers`, `hiring.interviewReminders` registered in
  `src/lib/platform/jobs/builtins.ts`.
- W4.A residual: public portal rate-limit scope keys canonicalize tenant codes
  (`canonicalizePortalTenantCode` / `publicPortalRateLimitScope`) so
  whitespace-padded tenant codes share one bucket.

## Checklist evidence

1. **Reachability & bypass paths**
   - Mutating routes exercised end-to-end in `tests/unit/hiring-w4b-interviews.test.ts`
     (schedule, scorecard, alias route `/api/v1/interviews`) and
     `tests/unit/hiring-w4b-offers.test.ts` (offer-template POST/PATCH, offer
     POST, send POST, convert alias route `/api/v1/applications/{id}/convert`,
     public respond POST).
   - Secondary callers covered: `runDueJobs`-registered handlers call
     `expireOffers` / `runInterviewReminders` (direct job functions tested with
     the expiry timezone boundary and reminder idempotency); workflow completion
     handler runs through `startWorkflow` on `VACANCY_PUBLISH` and publishes the
     draft vacancy.
   - Direct commands enforce the same token/scope gates as routes; tests show
     route and command reject the same unauthorized actors.

2. **Actor matrix**
   - `hiring-w4b-interviews.test.ts` and `hiring-w4b-offers.test.ts` probe:
     recruiter (allowed), cross-company recruiter (`FORBIDDEN_SCOPE`), cross-tenant
     actor (`TENANT_SCOPE_VIOLATION`), assigned hired manager without
     `application.manage` (`FORBIDDEN_SCOPE` for scheduling; allowed for
     scorecards), unassigned interviewer (`FORBIDDEN_SCOPE`), auditor
     (`TENANT` read-only scope can list/read but mutations are `FORBIDDEN_SCOPE`),
     `READ_ONLY` impersonation (`FORBIDDEN_SCOPE`), and conversion without
     `hris.hiring.convert` / without `hris.employee.create` (`FORBIDDEN_SCOPE`).
   - Candidate portal ownership: candidate two responding to candidate one's
     offer returns `NOT_FOUND`; candidate application list hides scores.

3. **Input & error contract**
   - Malformed JSON, missing idempotency key, unknown keys, `__proto__` payload
     keys (including nested score keys), invalid enums, past interview dates,
     bad dates, missing/out-of-range scorecard criteria, negative/3-decimal/
     oversized/non-finite money, bad offer stage/state and missing/inactive
     templates all return `VALIDATION_FAILED` 422 / `SCORECARD_INCOMPLETE` 422 /
     `TEMPLATE_NOT_FOUND` 404 / `CHANNEL_DISABLED` 422 / `CONFLICT_STATE` 409,
     never a Prisma/Decimal 500. Units in `tests/unit/hiring-w4b-unit.test.ts`.

4. **Idempotency**
   - All mutating route handlers use `requireHiringIdempotencyKey` (header or
     body `client_request_id`) and `runHiringMutation`. Route tests verify key,
     scope key and request hash capture, replay without duplicate audit rows,
     and `IDEMPOTENCY_CONFLICT` 409 for a changed payload under the same key.
   - `tests/unit/hiring-w4b-idempotency.test.ts` probes concurrent same-key calls
     against Postgres: unique `(tenantId, scopeKey, key)` serializes the side
     effect to one row and both callers receive the stored response.

5. **Masking & output scope**
   - Offer create/detail/list return `offeredSalary: null` plus
     `maskedFields: ["offeredSalary"]` (and `fields.salary` when present) without
     `hris.salary.view`; actors with `hris.salary.view` and candidate-own
     responses see unmasked values. Auditor read access is masked; cross-company
     detail returns `FORBIDDEN_SCOPE`.
   - Candidate-facing `listMyApplications` output contains no scores,
     recommendation or reviewer notes.

6. **Concurrency & uniqueness**

- One scorecard per interview+interviewer enforced by the existing unique
  constraint; resubmission updates the row and increments `version` with a
  `SCORECARD_RESUBMITTED` audit row (no duplicate row). A concurrent create
  that hits `P2002` rolls back to a savepoint so the aborted transaction can
  recover, then falls back to the versioned update (or `CONFLICT_STATE` 409
  if the row vanished), never a raw Prisma error.
- Conversion locks the application row (`SELECT ... FOR UPDATE`), is
  idempotent per application, and translates active-employment/identity
  conflicts to `IDENTITY_AMBIGUOUS` 409.
- Offer send/respond and interview cancel/update state races use guarded
  transitions (`updateMany where status = SENT` for respond) and return
  `CONFLICT_STATE` 409 rather than raw constraint errors.
- Idempotency concurrent test above covers the `P2002` unique-key race.

7. **Time & state boundaries**
   - Interview scheduling rejects past timestamps and returns soft overlap
     warnings without failing; update/cancel reject non-`SCHEDULED` states.
   - Offer create requires the application in `OFFER` stage; send requires
     `READY_TO_SEND`; respond requires `SENT` and responds once.
   - Expiry uses company/tenant timezone day boundaries: test sets company
     timezone `Asia/Jakarta` and shows `2026-06-01T18:00Z` (June 2 local)
     expires a June 1 offer while `10:00Z` (June 1 local) does not.
   - Workflow completion (`VACANCY_PUBLISH`) publishes only the linked
     `instance.entityId` vacancy (payload ids are ignored), enforcing the same
     `hris.hiring.vacancy.edit`, writable-actor and company/tenant scope checks
     as `publishVacancy`; unauthorized, cross-company and cross-tenant links
     fail closed with the linked vacancy left `DRAFT`. Workflow instances must
     carry a `companyId` matching the linked vacancy; `startWorkflow` rejects a
     supplied `companyId` outside the initiating actor's company scope. The
     trusted internal `workflow.retryCompletions` path marks its system context
     so the handler completes without a human permission token while still
     enforcing tenant/company scope; probes show a once-failed APPROVED
     instance completes on retry and publishes the linked vacancy, while
     omitted or cross-company workflow company fails closed on both direct
     completion and retry.

8. **Audit & PII**
   - Actions written inside the command transaction: `INTERVIEW_SCHEDULED/UPDATED/
CANCELLED`, `SCORECARD_SUBMITTED/RESUBMITTED`, `OFFER_TEMPLATE_CREATED/UPDATED`,
     `OFFER_CREATED/SENT/RESPONDED/EXPIRED`, `CANDIDATE_CONVERTED`,
     `VACANCY_PUBLISHED` (workflow).
   - Audit snapshots redact `scores`, `offeredSalary` and `candidateName`;
     interview audit snapshots omit candidate names/vacancy titles entirely.
     Offer documents use the neutral title `Offer letter`, and document
     generation/upload/reuse audit snapshots omit title, fileName and
     storageKey so candidate or original filename identity cannot leak.
     Free-text audit reasons are scrubbed of the candidate's name, email and
     phone (interview cancel, offer respond, application stage move, all
     vacancy transitions including VACANCY_CLOSED and per-application
     rejection rows). Tests scan every audit row produced by offer creation,
     interview flow, conversion/document reuse and vacancy close rejection and
     assert candidate name, email, phone and filename never appear (including
     the reason column). Replay/no-op paths produce no duplicate audit rows;
     the append-only trigger remains unchanged.

9. **Calculation & invariants**
   - `hiring-w4b-unit.test.ts` covers money validation/normalization (Decimal(18,2)
     bounds), date parsing, prototype-key rejection, weighted scorecard summary
     (`(4/5*70 + 8/10*30)/100 = 0.8`) and null aggregate when no criteria exist.
   - DB tests assert persisted summary/version, single active scorecard row,
     employee/employment `PREBOARDING`, document reuse once only, and offer expiry
     invariants. Invalid cases prove assertions are non-vacuous.

10. **Hygiene**
    - DB tests create throwaway tenants inside `withRollback`; suite snapshots
      seeded `STC`/`TCN` row counts before/after and fails if changed. The
      idempotency concurrency test uses a throwaway tenant and deletes its rows
      in `afterAll`.
    - No `tests/e2e` edits. No new dead runtime exports: new types/helpers are
      consumed by routes, commands, jobs or workflow registration.
    - Docs/hris/32 was not modified.

11. **UI runtime state (not applicable to W4.B backend slice)**
    - W4.B adds no UI routes or components; W4.5 owns the hiring screens. The
      API route/error envelope and i18n parity (`npm run check:i18n`) checks
      remain green.

## Deliberate business-decision deviations (docs 13 ambiguity resolved)

- **Interview reminder cadence**: `docs/hris/13-module-hiring.md` requires
  reminders to be queued as notifications but specifies no cadence. W4.B uses
  the master-authorized documented default of **one reminder 24 hours before
  interview start**, queued once per interview (idempotent via existing
  reminder messages) and skipped when the interview is already in the past.
  See `runInterviewReminders` in `src/lib/hiring/interviews.ts`.

## Verification

Command: `make db-start && make db-migrate && make db-seed && make lint && make test && make test && npm run build`

Head SHA and final run results are recorded in the delivery report.
