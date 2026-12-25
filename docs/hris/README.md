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

| Doc                                                                          | Use it for                                                                        |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`00-build-spec.md`](00-build-spec.md)                                       | Architecture, module map, API/HTTP conventions, route inventory pointers          |
| [`01-domain-model.md`](01-domain-model.md)                                   | Canonical entities, enums, relations, invariants, seed                            |
| [`02-identity-rbac.md`](02-identity-rbac.md)                                 | Roles (11 system + `LEAVE_HR_HEAD`), 100 permission tokens, scopes, masking, auth |
| [`03-platform.md`](03-platform.md)                                           | Audit, idempotency, outbox, 13 registered jobs, config, documents, notifications  |
| [`10-module-hris-core.md`](10-module-hris-core.md)                           | MOD-001 People (person, employee, employment, org, events, onboarding)            |
| [`11-module-attendance-leave.md`](11-module-attendance-leave.md)             | MOD-005 Attendance and leave                                                      |
| [`12-module-payroll.md`](12-module-payroll.md)                               | MOD-002 Payroll                                                                   |
| [`13-module-hiring.md`](13-module-hiring.md)                                 | MOD-003 Hiring                                                                    |
| [`14-module-performance-career.md`](14-module-performance-career.md)         | MOD-004 Performance, competency and career                                        |
| [`15-module-reporting.md`](15-module-reporting.md)                           | MOD-008 Reporting, 13 v1 report keys, exports                                     |
| [`20-ui-and-navigation.md`](20-ui-and-navigation.md)                         | 64 delivered screens, navigation, i18n and UI states                              |
| [`30-delivery-plan.md`](30-delivery-plan.md)                                 | Waves, slices, ownership, acceptance                                              |
| [`31-timeline-and-allocation.md`](31-timeline-and-allocation.md)             | Relative effort allocation and wave sequence                                      |
| [`32-qa-preflight-checklist.md`](32-qa-preflight-checklist.md)               | Master-owned QA pre-flight checklist (do not modify)                              |
| [`33-w4-b-preflight-evidence.md`](33-w4-b-preflight-evidence.md)             | W4.B hiring interviews/scorecards/offers/conversion evidence                      |
| [`34-w4-c-preflight-evidence.md`](34-w4-c-preflight-evidence.md)             | W4.C hiring UI and career portal evidence                                         |
| [`34-w7-1-preflight-evidence.md`](34-w7-1-preflight-evidence.md)             | W7.1 security/consistency hardening evidence                                      |
| [`35-w6-a-preflight-evidence.md`](35-w6-a-preflight-evidence.md)             | W6.A reporting catalog and export pipeline evidence                               |
| [`36-w6-b-preflight-evidence.md`](36-w6-b-preflight-evidence.md)             | W6.B reports UI, saved views and export center evidence                           |
| [`37-w2-6-preflight-evidence.md`](37-w2-6-preflight-evidence.md)             | W2.6 attendance/leave UI evidence and 10 MB attachment boundary                   |
| [`38-w8a-security-hardening.md`](38-w8a-security-hardening.md)               | W8.A security & RBAC boundary hardening evidence                                  |
| [`39-evidence-and-completion-index.md`](39-evidence-and-completion-index.md) | Final delivered inventory, slice status and evidence index                        |
| [`40-ops-runbook.md`](40-ops-runbook.md)                                     | Setup, Postgres/test DB, migrations, jobs/cron, storage, backup, troubleshooting  |
| [`41-w8e-docs-reconciliation.md`](41-w8e-docs-reconciliation.md)             | W8.E documentation reconciliation summary and verification record                 |
| [`90-pack-deviations.md`](90-pack-deviations.md)                             | Pack defects closed here and explicit programme deviations                        |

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
