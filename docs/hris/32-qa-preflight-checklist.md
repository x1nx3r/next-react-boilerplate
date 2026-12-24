# 32 — QA pre-flight checklist (master-injected)

Every slice goal contract and developer prompt must include this checklist as
acceptance pre-flight evidence. Internal QA probes it before a developer may
declare done; external QA independently re-probes it. Items are phrased as
demonstrable behaviour ("show X fails closed"), not forbidden patterns, to
avoid over-literal enforcement.

1. **Reachability & bypass paths** — every new command is exercised through
   its API route and through any secondary callers (other commands, workflow
   completion handlers, scheduled jobs). Show direct routes cannot bypass
   gates/permissions enforced by wrapper commands, and vice versa.
2. **Actor matrix** — probe with cross-company, cross-tenant, OWN scope,
   DIRECT_REPORTS manager, HRD, auditor/read-only and service actors, not only
   the seeded happy-path roles. Show denied actors fail closed with the
   documented error code (403/404 as specified), and allowed actors still work.
3. **Input & error contract** — invalid enums, `__proto__`/prototype keys,
   malformed JSON, wrong types, negative/oversized/3-decimal money values,
   missing required fields, whitespace identifiers and bad dates never reach
   Prisma/Decimal as 500s; they return `VALIDATION_FAILED` 422 (or the
   documented code) with field details.
4. **Idempotency** — every mutating route accepts `Idempotency-Key` header OR
   body `client_request_id` (including PATCH/DELETE), replays the stored
   response for identical payloads, and returns `IDEMPOTENCY_CONFLICT` 409 for
   a changed payload under the same key. Probe concurrent same-key requests.
5. **Masking & output scope** — list/detail/export endpoints are probed as
   auditor, manager, self and HRD: no statutory/bank/salary/position/identity
   values leak where masked; masked fields appear in `maskedFields`; own-record
   shortcuts only apply to personal scopes, not company-wide read-only roles.
6. **Concurrency & uniqueness** — duplicate submissions, concurrent creates,
   open-run guards and unique-constraint races map to documented 409/422
   domain errors (never raw P2002/500); lock or constraint strategy documented.
7. **Time & state boundaries** — timezone-aware day boundaries (site/company/
   tenant fallback), effective-date "today"/due checks, state-machine
   transitions (invalid → `CONFLICT_STATE`), and workflow reject/cancel
   projections onto linked domain rows (no stuck PENDING_APPROVAL/SCHEDULED).
8. **Audit & PII** — audit snapshots are redacted (no salary, bank, statutory,
   identity/contact or assessment values); failure/no-op paths audit as
   specified; audit rows are append-only and do not duplicate on retries.
9. **Calculation & invariants** — persisted traces/formulas explain every
   amount; totals reconcile (gross − deductions = net); invariants (weights sum
   to 100, raw scores immutable, aggregates null for waived/scoreless, SoD
   distinct actors) are covered by unit tests and a quick mutation probe to
   prove tests are non-vacuous.
10. **Hygiene** — no dead exports (every runtime export referenced from `src/`
    or documented as external), no `tests/e2e` edits by developers, DB tests use
    throwaway tenant + `withRollback`, `make test` twice leaves dev DB row
    counts identical and seeded STC/TCN rows untouched, full verification
    command exits 0, and work is committed on the slice branch.

Additions specific to UI slices:
11. **UI runtime state** — dialogs open without throwing for new and edit
    defaults; form state/errors reset when filter/target props change;
    out-of-scope pages redirect to `/403` (not the error boundary); one `h1`;
    en/id parity; loading/error boundaries present; nav item ordering and
    permission gating verified in E2E.
