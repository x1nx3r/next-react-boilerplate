# HRIS build spec

This directory is the engineering specification the development swarms and QA
build against. It is derived from the HRIS spec pack (People Superapp, pack
version 0.2, held in dicimint) and reconciled for this repository: one Next.js
16 modular monolith, Prisma 7, PostgreSQL, Better Auth.

The dicimint pack is the requirements source. Where the pack and this spec
differ, this spec wins; every deliberate difference is recorded in
[`90-pack-deviations.md`](90-pack-deviations.md). `AGENTS.md` still governs
code style, UI rules, i18n, testing and quality gates.

## Reading order

| Doc                                                                  | Use it for                                                                                     |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`00-build-spec.md`](00-build-spec.md)                               | Architecture, module map, cross-cutting conventions                                            |
| [`01-domain-model.md`](01-domain-model.md)                           | Canonical entities, enums, relations, invariants, seed                                         |
| [`02-identity-rbac.md`](02-identity-rbac.md)                         | Roles, permission tokens, scopes, masking, sessions                                            |
| [`03-platform.md`](03-platform.md)                                   | Audit, idempotency, outbox/events, jobs, workflow, config, documents, notifications, numbering |
| [`10-module-hris-core.md`](10-module-hris-core.md)                   | MOD-001 People (person, employee, employment, org, events, onboarding)                         |
| [`11-module-attendance-leave.md`](11-module-attendance-leave.md)     | MOD-005 Attendance and leave                                                                   |
| [`12-module-payroll.md`](12-module-payroll.md)                       | MOD-002 Payroll                                                                                |
| [`13-module-hiring.md`](13-module-hiring.md)                         | MOD-003 Hiring                                                                                 |
| [`14-module-performance-career.md`](14-module-performance-career.md) | MOD-004 Performance, competency and career                                                     |
| [`15-module-reporting.md`](15-module-reporting.md)                   | MOD-008 Reporting, exports                                                                     |
| [`20-ui-and-navigation.md`](20-ui-and-navigation.md)                 | Screens, navigation, i18n and UI states                                                        |
| [`30-delivery-plan.md`](30-delivery-plan.md)                         | Waves, slices, ownership, acceptance                                                           |
| [`31-timeline-and-allocation.md`](31-timeline-and-allocation.md)     | Relative effort allocation and wave sequence                                                   |
| [`90-pack-deviations.md`](90-pack-deviations.md)                     | Pack defects closed here                                                                       |

## Rules for implementers

- Slice prompts name the exact docs, models, tokens and acceptance checks for
  the slice. Do not implement a later wave's module because it is in this spec.
- Product behaviour comes from this spec; visual and coding conventions come
  from `AGENTS.md`, `DESIGN.md` and `docs/architecture.md`.
- Requirement IDs from the pack (`HRIS-FR-*`, `HRIS-BR-*`, `HRIS-AC-*`) are
  quoted for traceability only. Acceptance is defined by the slice.
- When this spec is silent or contradictory, follow the closest widely used
  SaaS pattern, keep the change minimal, and report the ambiguity in your
  final message. Do not silently invent a new convention.
- The master owns these docs. Developers do not edit `docs/hris/` unless the
  slice is specifically a documentation slice.
