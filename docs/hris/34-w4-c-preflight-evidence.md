# W4.C hiring UI — QA pre-flight evidence (screens, portal, navigation)

This document records how Slice W4.C (`w4-c-hiring-ui`) satisfies the eleven
pre-flight checklist items in `docs/hris/32-qa-preflight-checklist.md` for the
Hiring UI slice built on merged main `cbfabdd1` (W4.A + W4.B + W2.5 + W7.1 +
earlier waves; rebased from the original `c3c59a3e` base). The slice adds UI only: it reuses the W4.A/W4.B domain commands, queries
and API routes and adds minimal, permission-gated server actions in
`src/lib/hiring/ui-actions.ts`.

## Scope delivered

- Routes under `src/app/(app)/hiring/`: `vacancies`, `vacancies/[id]`,
  `pipeline`, `candidates`, `candidates/[id]`, `interviews`, `offers`; loading
  and error boundaries at the segment root and for the vacancy/candidate detail
  routes.
- Public career portal: existing `/careers/[tenant]`,
  `/careers/[tenant]/jobs/[id]`, `/careers/[tenant]/me/profile` plus loading and
  error boundaries and a candidate profile edit form (`CandidateProfileForm`)
  that calls the existing public profile PATCH endpoint with an idempotency key.
- Server-rendered pages with `PageHeader` (one `h1`), permission checks that
  redirect out-of-scope actors to `/403`, and `redirectHiringPageError` mapping
  scope/tenant errors to `/403` and missing records to `notFound()`.
- Permission-gated dialogs via `next-safe-action` + React Hook Form + Zod:
  vacancy create/edit (pipeline + scorecard configuration), publish/hold/close/
  archive, stage move, interview schedule/update/cancel, scorecard submit, offer
  create/send, offer template create/edit, candidate-to-employee conversion.
- Navigation: `hiringNavItems` in `src/config/navigation.ts` (Vacancies,
  Pipeline, Candidates, Interviews, Offers) with documented `hris.hiring.*`
  tokens; i18n keys added in both `en.json` and `id.json`; Altics icons only,
  semantic tokens, shadcn primitives.

## Checklist evidence

1. **Reachability & bypass paths**
   - Every UI page asserts `requireActor()` and a documented permission token
     before querying; missing permissions redirect to `/403`
     (`tests/unit/hiring-ui-contract.test.ts`, "guards every hiring page").
   - UI server actions call the same domain commands as the API routes with the
     same permission wrapper and the same API `scopeKey`, so a UI dialog cannot
     bypass domain gates or diverge from route idempotency
     (`tests/unit/hiring-ui-actions.test.ts`: permissions, scope keys, forwards
     arguments; `hiring-ui-contract.test.ts`: shared scope keys).
   - Stage moves intentionally use `authActionClient` (authenticated only)
     because the domain command enforces `hris.hiring.application.manage` or
     assigned hiring-manager scope, matching the route handler instead of
     inventing a second gate.
   - Domain route reachability, secondary callers (workflow completion, jobs)
     and alias routes remain covered by the W4.A/W4.B suites
     (`tests/unit/hiring-vacancies.test.ts`, `hiring-applications.test.ts`,
     `hiring-w4b-*.test.ts`).

2. **Actor matrix**
   - Navigation visibility is token-driven and tested for recruiter,
     vacancy-reader, application-manage-only, scorecard-only and no-permission
     users (`tests/unit/navigation.test.ts`).
   - Page guards and dialog visibility are permission-gated per page:
     recruiter (`vacancy.edit`, `application.manage`, `offer.manage`,
     `convert`), hiring manager/assigned manager (read-only vacancy/candidate
     surfaces plus scorecard submit and assigned stage moves when the domain
     command allows it), auditor (tenant-wide read: lists/details render,
     mutation dialogs are not rendered, offered salary is masked), and
     permission-less/employee users (redirect `/403`, no hiring nav).
   - Out-of-scope or cross-tenant reads through the domain queries map to
     `/403` via `redirectHiringPageError`, never the error boundary.
   - The full actor matrix for the underlying commands (cross-company,
     cross-tenant, OWN, DIRECT_REPORTS, HRD, auditor read-only, read-only
     impersonation, candidate ownership) remains covered by the W4.A/W4.B
     suites referenced in `docs/hris/33-w4-b-preflight-evidence.md`.

3. **Input & error contract**
   - Client forms and action envelopes are Zod validated
     (`tests/unit/hiring-ui.test.ts`): enums (vacancy/interview/offer status,
     mode, recommendation, delivery channel, close mode), integer/positive
     numeric fields, date-only and datetime values, stage key pattern and
     duplicate stages, terminal `HIRED` invariant, scorecard criterion keys and
     score ranges (0..maxScore, NaN rejected), 2-decimal non-negative money
     (`8500000.125` and negatives rejected), profile name/phone limits and
     required fields.
   - Every UI action schema requires `client_request_id`
     (`hiring-ui-contract.test.ts` and `hiring-ui.test.ts`).
   - Dialog errors map server codes through `resolveHiringActionError` to
     `errors.<CODE>` (`hiring-ui.test.ts`, `hiring-ui-actions.test.ts`:
     `PIPELINE_CONFIG_INVALID`, `CONFLICT_STATE`, `FORBIDDEN_SCOPE`,
     `TENANT_SCOPE_VIOLATION`, `UNAUTHORIZED`, unknown → `errors.unexpected`);
     both locale catalogues define the hiring error keys.
   - Server-side malformed JSON/enums/prototype keys/Decimal guards remain
     covered by the W4.A/W4.B unit suites.

4. **Idempotency**
   - All UI mutations send `client_request_id` (schema-required and generated
     per payload signature by `useClientRequestId`, so retrying the same form
     replays the same key while editing rotates it) and the UI actions pass it
     as `idempotencyKey` with the exact API route `scopeKey`
     (`hiring-ui-actions.test.ts`).
   - `requireHiringIdempotencyKey` accepts the `Idempotency-Key` header or body
     `client_request_id` (header wins) on any HTTP method, including PATCH and
     DELETE-shaped requests, and returns `VALIDATION_FAILED` when both are
     missing (`hiring-ui-contract.test.ts`).
   - The contract test enumerates every mutating route under
     `src/app/api/v1/hiring` and `src/app/api/v1/public` and asserts
     `requireHiringIdempotencyKey` is called; the hiring/public surface has no
     DELETE endpoints today, and any future DELETE is asserted to use the same
     helper.
   - Replay/conflict behaviour and the concurrent same-key probe are covered by
     `tests/unit/hiring-w4b-idempotency.test.ts` and the W4.B route tests.
   - The candidate profile form sends both the idempotency header and body
     `client_request_id` to the existing public PATCH endpoint.

5. **Masking & output scope**
   - The offers page reads `offer.maskedFields`; when `offeredSalary` is masked
     it renders `HiringMaskedValue` (`••••` with accessible tooltip) instead of
     the salary and shows a masking hint (`hiring-ui-contract.test.ts`,
     `hiring-ui.test.ts`).
   - Domain-level masking (`offeredSalary`/`fields.salary` null + `maskedFields`
     without `hris.salary.view`, auditor masked, candidate-facing outputs with
     no scores/notes) remains covered by the W4.B tests; UI pages read only
     through the scoped query helpers (`listVacancies`, `listCandidates`,
     `listInterviews`, `listOffers`, `getPipeline`, etc.), which enforce tenant,
     company and assigned-manager scope.

6. **Concurrency & uniqueness**
   - UI dialogs disable submission while pending and reuse the domain guarded
     transitions; no client-side create/update shortcuts exist.
   - Domain uniqueness/races (one scorecard per interview+interviewer with
     savepoint recovery and versioning, conversion row lock + idempotency,
     guarded offer send/respond, idempotency `P2002` race) remain covered by the
     W4.B suites.

7. **Time & state boundaries**
   - Vacancy detail only renders lifecycle dialogs valid for the current state
     (DRAFT → publish/archive; OPEN → hold/close; ON_HOLD → publish/close;
     CLOSED → archive) and never for CLOSED/ARCHIVED edit.
   - Stage move dialog offers only forward pipeline stages plus REJECTED and
     WITHDRAWN, and requires a reason for adverse/terminal targets
     (`hiring-ui.test.ts` schema tests; `hiring-ui-dialog.test.ts` runtime).
   - Interviews validate future scheduling in the domain command; the dialog
     converts `datetime-local` to ISO before submit (`hiring-ui.test.ts`).
   - Date rendering uses the locale and the company timezone resolved from the
     visible company list (`formatDateTime` tests); scorecard/publish/offer
     state machine and workflow completion projections remain covered by the
     W4.A/W4.B suites and are invoked through the same commands from the UI
     actions (`VACANCY_PUBLISH` workflow completion unchanged).

8. **Audit & PII**
   - The slice adds no new audit paths; every UI mutation calls the audited
     W4.A/W4.B command with the same options as the API route
     (`hiring-ui-actions.test.ts`).
   - Redaction of stage-move reasons, interview/offer audit snapshots, offer
     document titles/file names and candidate identity text remains covered by
     the W4.A/W4.B tests.
   - Candidate profile fields are rendered only on the candidate detail page
     behind `hris.hiring.candidate.read`; the public portal shows only the
     candidate's own profile and masked public stage labels.

9. **Calculation & invariants**
   - No new calculations are introduced in W4.C; the scorecard dialog submits
     raw criterion scores and lets the domain compute weighted summaries
     (`calculateScorecardSummary` tests unchanged), validating ranges client
     side for UX only.
   - Pipeline totals and stage labels are read directly from the domain
     `getPipeline` projection; the UI does not fabricate or persist derived
     numbers.

10. **Hygiene**
    - New tests: `tests/unit/hiring-ui.test.ts`,
      `tests/unit/hiring-ui-actions.test.ts`,
      `tests/unit/hiring-ui-dialog.test.ts`,
      `tests/unit/hiring-ui-contract.test.ts`; `tests/unit/navigation.test.ts`
      updated for the hiring group. `tests/e2e` and `docs/hris/32` are
      untouched; `next.config.ts` and tooling configs are identical to main.
    - No dead exports: `npm run lint` (ESLint, i18n parity, Prettier, `tsc
--noEmit`) and `npm run build` pass; `npm run check:i18n` reports parity
      across en/id (2,438 keys; all 2,121 main/W7.1 keys preserved with no
      duplicate keys).
    - DB-touching unit tests use throwaway tenants with `withRollback`; running
      `make test` twice leaves dev DB row counts and seeded STC/TCN rows
      unchanged (verified in the slice report).
    - Icons: hiring UI files contain no `lucide-react` imports
      (`hiring-ui-contract.test.ts`); only `@x1nx3r/altics-react-icons` is
      used.
    - Verification command and the separate `make test` / `make test-e2e` runs
      exit 0; work is committed on branch `w4-c-hiring-ui` with a clean tree.

11. **UI runtime state**
    - JSDOM dialog tests (`tests/unit/hiring-ui-dialog.test.ts`) prove dialogs
      open without throwing for new and edit defaults
      (`vacancyFormDefaults`), submit the expected payloads with idempotency
      keys, block invalid submissions, and reset form state and clear errors
      when the target record/application/interview changes.
    - Out-of-scope pages redirect to `/403` and missing records to not-found
      (`redirectHiringPageError` source test + page guard assertions).
    - Each page renders one `h1` via `PageHeader` and never a raw `h1`
      (`hiring-ui-contract.test.ts`, including the public career pages).
    - en/id parity for the hiring subtree, nav keys, hiring error keys and the
      new career profile keys is asserted in `hiring-ui-contract.test.ts` and
      by `npm run check:i18n`.
    - Loading and error boundaries exist for hiring root, vacancy detail,
      candidate detail and careers segments (`hiring-ui-contract.test.ts`).
    - Navigation ordering and permission gating are asserted in
      `tests/unit/navigation.test.ts`; `make test-e2e` (existing E2E suite,
      unmodified) exits 0 on the test database.
