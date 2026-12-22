# 0013 — Effective-dated history and immutable audit

- Status: accepted
- Date: 2026-12-22

## Context

HR data is a system of record: changes to employment, organisation,
compensation and status are business facts that must remain inspectable, and
sensitive actions need a tamper-evident trail.

## Decision

- Material changes are written as `EmploymentEvent` rows with
  `effectiveDate`, `reason`, optional supporting document, and an explicit
  status (`PENDING_APPROVAL`, `SCHEDULED`, `APPLIED`, `REJECTED`,
  `CANCELLED`). Current fields on `Employment` are a transactional projection
  updated when the event applies.
- Future-dated approved events stay `SCHEDULED` and are applied by the
  `employment.applyScheduledEvents` job on their effective date.
- People, employment, document and audit facts are never hard-deleted;
  reads that are not date-scoped use the current projection, history reads
  use the event tables.
- `AuditEvent` is append-only. A database trigger created in the migration
  rejects `UPDATE` and `DELETE` on `audit_events`. Sensitive actions write
  audit in the same transaction as the state change and roll back if audit
  cannot be written.
- Audit snapshots store masked sensitive fields; unmasked values are never
  persisted in audit rows.

## Consequences

- Timeline, history and audit are derived from append-only sources.
- Some queries need two steps (event apply + projection read); tests cover
  scheduled application and transition validation.
