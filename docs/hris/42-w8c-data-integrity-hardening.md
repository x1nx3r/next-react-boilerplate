# W8.C Data integrity, concurrency & job idempotency hardening — evidence

- **Slice:** W8.C Data integrity, concurrency & job idempotency hardening
- **Branch:** `w8-c-data-integrity-hardening`
- **Base:** `main` `de87d4021fd34d19c9e6cdbf5ac84bc0675c47f8`
- **Scope:** audit and close concrete integrity/concurrency/idempotency gaps in
  workflow completion/retry, payroll lifecycle commands, leave balance ledger
  and cancellation, attendance recompute/corrections, document versioning,
  offer/hiring conversion, reporting/people export processing, outbox dispatch
  and the job runner.
- **Schema:** `prisma/schema.prisma` and migrations are unchanged. Every fix
  uses existing columns, unique constraints, transactions, row locks or
  transaction-scoped advisory locks.
- **Protected files:** `docs/hris/32-qa-preflight-checklist.md` is untouched;
  `tests/e2e/**`, `next.config.ts`, `package.json`, `package-lock.json`,
  `eslint.config.mjs`, `.prettierrc`, `.prettierignore`, `vitest.config.ts`,
  `playwright.config.ts` and `tsconfig.json` are identical to `main`.

## 1. Methodology — reproducible DB races

All probes run against the real Postgres dev database (no mocked Prisma
transactions for races). The suite lives in
`tests/unit/w8c-data-integrity-db.test.ts` and uses four techniques to make
each race deterministic instead of timing-dependent:

1. **Two real connections** (`Promise.all` over separate `$transaction`
   calls) so row/advisory locks and read-committed visibility behave like
   concurrent requests.
2. **Interleaving gates** — thin `Proxy` wrappers around a transaction or
   delegate pause one caller after a specific read (`domainEvent.findMany`,
   `leaveBalance.findUnique`, `attendanceEvent.findFirst`,
   `reportExportJob.findMany`) until the second caller has reached the race
   window. This reproduces the duplicate-claim and lost-update windows without
   sleeps being the primary synchronisation.
3. **Injected latency** — a 150 ms delay in `storage.put` and in the
   registered workflow completion handler widens the in-flight window so the
   pre-fix path would overlap (concurrent writes / double side effects).
4. **Lease/state probes** — rows are seeded directly in `PROCESSING`/`RUNNING`
   with expired or active lease timestamps to verify retry/reclaim and
   terminal-state behaviour.

The test tenant is deleted row-by-row after each test (append-only audit is
not written because the test file stubs `writeAudit`; existing audit suites
still perform their own real append-only checks). No schema or migration is
added.

## 2. Findings and fixes

### 2.1 Workflow completion, retry and cancellation

- **Finding:** `finalizeApprovedInstanceInNewTransaction` (used by the
  approval flow and by `workflow.retryCompletions`) ran the completion handler
  and unconditionally rewrote the instance to `COMPLETED`. Two concurrent retry
  jobs, or a retry racing a cancellation, could execute the handler twice and
  insert duplicate `COMPLETE` actions/audits; a cancelled instance could be
  overwritten back to `COMPLETED`.
- **Fix:** `src/lib/workflow/completion.ts` now takes the same per-instance
  transaction advisory lock used by `act`, re-reads the instance, returns
  unchanged when its status is not `APPROVED`, and moves only
  `APPROVED → COMPLETED` with a conditional `updateMany` guard. Savepoint
  rollback semantics for handler failures are preserved.
- **Fix:** `src/lib/workflow/engine.ts` `cancelWorkflow` now takes the same
  instance lock before reading/updating, serialising cancel vs approve vs
  completion. `startWorkflow`'s caller-transaction idempotency branch now takes
  the same `pg_advisory_xact_lock(hashtext('idempotency:<tenant>:<scope>:<key>'))`
  lock as `withIdempotency`, closing the concurrent same-key gap on that
  branch.
- **Probes:** concurrent `finalizeApprovedInstanceInNewTransaction` calls run
  the handler once and write one `COMPLETE` action; a stale `APPROVED` object
  for a `CANCELLED` row does not invoke the handler or change status;
  concurrent same-key `startWorkflow` transactions produce one instance and one
  idempotency row.

### 2.2 Outbox dispatch — duplicate execution and crash recovery

- **Finding:** `dispatchEvents` selected `PENDING` candidates, ran one
  `updateMany` claim, then re-queried _all_ candidate ids with status
  `PROCESSING`. If a peer dispatcher claimed one candidate between selection and
  claim, the first dispatcher still picked that peer's `PROCESSING` row into its
  work list and delivered it twice. A crash after `PROCESSING` also stranded the
  event forever (candidates only looked for `PENDING`).
- **Fix:** `src/lib/platform/outbox.ts` claims each candidate with its own
  conditional `updateMany` (`id` + `availableAt <= now` +
  `PENDING|PROCESSING`) and records a lease deadline in `availableAt`
  (`now + 5 min`). It then loads only the exact ids it claimed, matches its
  lease on completion/retry updates, and selects expired `PROCESSING` rows for
  reclaim while skipping active leases. Per-consumer `EventDelivery` dedupe,
  exponential backoff and the `FAILED` terminal state are unchanged.
- **Probes:** an interleaved dispatcher that sees a peer flip one candidate to
  `PROCESSING` processes only its own claim; an expired `PROCESSING` lease is
  reclaimed and delivered while an active lease is left alone.

### 2.3 Job runner overlap

- **Finding:** two concurrent `runDueJobs` invocations (different callers or
  retries with different idempotency keys) executed the same registered job at
  the same time; `JobRun` has no unique in-flight marker.
- **Fix:** `src/lib/platform/jobs/runner.ts` runs each handler inside an
  interactive transaction holding
  `pg_advisory_xact_lock(hashtext('job:<name>'))`, serialising overlapping
  runs of the same job (lock released on commit/rollback, including process
  death). Per-job failure isolation and `JobRun` recording remain unchanged.
- **Probe:** overlapping `runDueJobs` calls on a 120 ms job observe max
  concurrency 1 across two invocations.

### 2.4 Leave balances, ledger and cancellation

- **Finding 1:** `getOrCreateLeaveBalance` caught a `P2002` inside the caller
  transaction and then queried again; in Postgres a unique violation aborts the
  transaction, so the recovery query fails. Concurrent balance/ledger
  mutations also relied only on a stale-version `updateMany`, causing one
  valid concurrent reserve/grant/adjustment to fail `CONFLICT_STATE`.
- **Fix 1:** `src/lib/attendance/leave-balances.ts` takes a transaction-scoped
  advisory lock keyed by `employee:leaveType:periodYear` before reading/creating
  the unique balance row, wraps creation in a savepoint fallback, and
  `loadBalance` locks and re-reads under the same key before every ledger
  mutation. CAS `version` guards remain as a second line of defence.
- **Finding 2:** `projectLeaveCancellation` trusted the caller's stale
  `LeaveRequest` snapshot and had no lock; two concurrent cancellations could
  both pass the status check and attempt a second pending/used release and
  duplicate cancellation side effects. `applyLeaveApproval` had the same stale
  status window when invoked outside the completion lock.
- **Fix 2:** `src/lib/attendance/leave-request-completion.ts` takes a
  transaction advisory lock keyed by leave-request id and re-reads the request
  before the terminal-state check in both `projectLeaveCancellation` and
  `applyLeaveApproval`.
- **Probe:** two concurrent 3-day reserves on a 10-day balance both succeed
  (pending 6, version 2, two ledger rows); two concurrent cancellations of a
  5-day pending request both resolve idempotently with one `RELEASE` ledger row
  and pending 0.

### 2.5 Attendance day recompute and corrections

- **Finding 1:** `recomputeAttendanceDayForEmployee` was already serialized by
  a per-employee/work-date advisory lock, but leave approval/cancellation wrote
  `AttendanceDay` directly without that lock, so a concurrent punch recompute
  and leave projection could interleave.
- **Fix 1:** `src/lib/attendance/day.ts` exports `lockAttendanceDay` (same key
  as recompute); `leave-request-completion.ts` takes it before leave day
  upserts and before cancellation day reversal/delete.
- **Finding 2:** `applyApprovedCorrection` was idempotent only via an
  `idempotencyKey` lookup with no lock; two concurrent completions could both
  pass the lookup, collide on the attendance-event unique key, then both
  continue to update/audit/enqueue, producing duplicate
  `attendance.exception.approved` outbox events.
- **Fix 2:** `src/lib/attendance/correction-event.ts` takes a correction-id
  advisory lock before re-reading the correction and checking the existing
  event, so the second completion takes the early idempotent return.
- **Probe:** an interleaved first completion is paused after its event lookup;
  the second completion blocks on the lock, then returns idempotently. Final
  state: one ADMIN event, one day row, one approved outbox event.

### 2.6 Document versioning

- **Finding:** `addDocumentVersion` read the highest version number, then
  updated current versions and inserted `versionNumber + 1`. Two concurrent
  uploads computed the same version number and storage key; the unique
  `(documentId, versionNumber)` constraint rejected the loser and its catch
  block deleted the shared storage key, deleting the winner's uploaded file.
- **Fix:** `src/lib/documents/documents.ts` locks the `documents` row
  (`SELECT ... FOR UPDATE`) before reading the latest version and superseding
  the previous one, serialising version allocation per document.
- **Probe:** two concurrent version uploads (150 ms injected storage latency)
  both resolve with versions 2 and 3, max concurrent upload 1, current version
  points at v3, and both uploaded files remain readable.

### 2.7 Hiring offer/convert

- **Audit:** `sendOffer`, `respondOffer` and `expireOffers` already use
  conditional `updateMany` status guards (`READY_TO_SEND`, `SENT`) so a
  conflicting transition loses with `CONFLICT_STATE`; `convertApplication`
  already takes `SELECT ... FOR UPDATE` on the application row
  (`applications`), making same-application conversion idempotent via
  `convertedEmployeeId`.
- **Fix:** `convertApplication` now also locks the `candidates` row after the
  application lock, serialising conversions of two different applications for
  the same candidate so identity matching/linking cannot create duplicate
  Person+Employee pairs. `moveApplicationStage` now updates with a conditional
  `updateMany` on the previously read `currentStage/status` and returns
  `CONFLICT_STATE` on a lost race instead of silently overwriting a newer
  stage.

### 2.8 Reporting and legacy people export processing

- **Finding:** the reporting processor claimed with `updateMany({status:
QUEUED})`, but the legacy `people/export.ts` processor updated every selected
  job to `RUNNING` unconditionally, so two concurrent processors both generated
  and wrote the same artifact/audit. Neither processor could recover a job left
  `RUNNING` by a crashed worker.
- **Fix:** both `src/lib/reporting/export.ts` and
  `src/lib/people/export.ts` select `QUEUED` plus `RUNNING` rows whose
  `updatedAt` is older than a 10-minute claim lease, claim with a conditional
  `updateMany` (status/lease match, `updatedAt = now`), skip when the claim is
  lost, and pass the claim timestamp consistently.
- **Probes:** with an interleaved selection gate, two reporting processors and
  two legacy processors each process the job once with one storage write; a
  stale `RUNNING` job is reclaimed and completed.

### 2.9 Audited protections already in place (no change required)

- **Payroll lifecycle:** `verifyRun`, `approveRun`, `financeSignOff`,
  `finalizeRun` and `recordPayout` already combine state + `expectedVersion`
  guards in conditional `updateMany` statements; payslips have
  `@@unique([runId, employeeId])` and payslip numbers use an atomic
  `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` on `number_sequences`.
- **Same-key idempotency:** `withIdempotency` already serialises concurrent
  same-key callers with `pg_advisory_xact_lock(hashtext(...))` and replays the
  winner, with existing DB tests in `platform-db.test.ts` and
  `hiring-w4b-idempotency.test.ts`.
- **Unique constraints:** `EventDelivery(eventId, consumer)`,
  `IdempotencyKey(tenantId, scopeKey, key)`, `Payslip(runId, employeeId)`,
  `DocumentVersion(documentId, versionNumber)` and
  `LeaveBalance(employeeId, leaveTypeId, periodYear)` were kept as-is and used
  by the new guards rather than altered.

## 3. Verification

- `make test` — 122 files, 1078 tests passed (includes the 13 new W8.C DB race
  probes in `tests/unit/w8c-data-integrity-db.test.ts`); a second `make test`
  run leaves dev DB row counts identical.
- `make test-e2e` — passed (test database `next_boilerplate_test`, port 3100).
- Gate `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`
  — exits 0 under 300s.
- `git diff --name-only de87d4021fd34d19c9e6cdbf5ac84bc0675c47f8 -- docs/hris/32-qa-preflight-checklist.md tests/e2e next.config.ts package.json package-lock.json eslint.config.mjs .prettierrc .prettierignore vitest.config.ts playwright.config.ts tsconfig.json prisma/schema.prisma prisma/migrations`
  — empty.
