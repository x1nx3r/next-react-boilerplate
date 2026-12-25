# 0014 — Idempotency, outbox, jobs and the HTTP API surface

- Status: accepted
- Date: 2026-12-22

## Context

The pack requires idempotent commands, domain events between modules,
asynchronous exports and background schedules (contract alerts, missing
punches, accrual, SLA), plus an `/api/v1` contract. The repository has no
broker, no worker process and no REST layer today.

## Decision

- **Idempotency**: an `IdempotencyKey` table keyed by
  `(tenantId, scopeKey, key)` stores the request hash and response for 24
  hours. Commands and mutating routes require `Idempotency-Key` or
  `client_request_id`; replays return the stored response, a different body
  for the same key returns `IDEMPOTENCY_CONFLICT`.
- **Outbox**: `DomainEvent` is written in the same transaction as the state
  change and drained by `dispatchEvents()` with per-consumer `EventDelivery`
  deduplication and bounded retries. Consumers are registered in code.
- **Jobs**: a `runDueJobs(now)` registry invoked by
  `POST /api/internal/jobs/run` (token-protected) in production and directly
  by tests. The internal runner route is idempotent (`Idempotency-Key` header
  or body `client_request_id`, scope `POST /api/internal/jobs/run`): a retry
  with the same key and payload replays the stored run summary without
  re-running jobs, while a changed payload returns `IDEMPOTENCY_CONFLICT`.
  `JobRun` rows record outcomes. No separate worker process.
- **API surface**: Server Actions for the web UI and `/api/v1` route handlers
  for the public contract both call the same module command/query functions.
  Responses follow the documented envelope and cursor/pagination shapes.
  Tenant context always comes from the session, never the request body.

## Consequences

- Local development and Playwright need no extra infrastructure.
- Event handlers must be idempotent; the dispatcher is at-least-once.
- Moving to a broker or worker later replaces the drain loop only.
