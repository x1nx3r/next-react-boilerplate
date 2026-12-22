# 0011 — Modular monolith with owned module boundaries

- Status: accepted
- Date: 2026-12-22

## Context

The HRIS pack targets domain-based microservices with shared platform
services, async events and a separate mobile client. This workspace is a
single Next.js 16 application with one PostgreSQL database, and the programme
will be built by parallel agent sessions that merge into one repository.

## Decision

Build the HRIS as a modular monolith with explicit boundaries.

- Modules live under `src/lib/<module>/` (`platform`, `identity`, `audit`,
  `workflow`, `documents`, `notifications`, `people`, `attendance`, `payroll`,
  `hiring`, `performance`, `reporting`) and mirror the pack's MOD-* split.
- A module owns its Prisma models. Cross-module access goes through exported
  command/query functions or domain events, never another module's tables.
- Cross-module propagation uses a transactional outbox table drained by an
  in-process dispatcher. No message broker is introduced.
- API handlers (`/api/v1`) and Server Actions are thin adapters over the same
  commands/queries.

## Consequences

- One deployable, one database, simple local and test setup.
- Module boundaries are enforced by review and file ownership, not by network
  isolation. A future extraction to services is possible because modules
  already communicate through functions and events.
- Schema changes are centralized in foundation slices to avoid parallel
  migration conflicts; see `docs/hris/30-delivery-plan.md`.
