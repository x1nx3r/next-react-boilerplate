# 30 — Delivery plan

The programme is delivered in waves. Each wave is a set of independently
mergeable slices; each slice is one developer session (target <= 8 points, see
`31-timeline-and-allocation.md`) and one QA audit. The master creates slices,
summons developers and prompts them with the slice and its acceptance checks.
All waves are delivered and merged on main; the final delivered inventory and
slice/evidence mapping are in `39-evidence-and-completion-index.md`.

## 1. Slice rules

- **One slice = one developer session = one branch.** Prompts list the docs to
  read, the files the slice may touch, the commands/queries/routes/screens to
  deliver, and the acceptance checks that QA will run.
- **Schema is fixed up front.** `W0.1` lands the complete Prisma schema for all
  modules in `docs/hris/01-domain-model.md` plus the migration and seed. Later
  slices do not edit `prisma/schema.prisma`; if a column is genuinely missing,
  raise it to the master instead of changing the schema inside a feature slice.
- **File ownership.** Each slice owns its `src/lib/<module>/` files and its
  route handlers/pages. Shared files (`src/config/navigation.ts`,
  `src/messages/en.json`, `src/messages/id.json`, `src/config/navigation.ts`)
  are appended to by many slices; expect rebase fix-ups, keep additions small
  and grouped under a comment with the slice ID.
- **Quality gates for every slice:** `make lint`, `make test`, `make build`
  green; new unit tests for rules/calculations/authorization; E2E-relevant
  behaviour reachable through the UI or API described in the slice.
- **Parallelism.** Slices in the same column of the wave table have no file
  overlap and can run concurrently. "Depends on" means summon only after the
  dependency is merged to main (child workspaces seed from main).

## 2. Wave 0 — Platform and identity (32 pts)

| Slice | Title                                           | Scope                                                                                                                                                                                                                    | Owns                                                                                                                                            | Depends          | Pts |
| ----- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --- |
| W0.1  | Foundation schema, tenancy, identity core, seed | Full Prisma schema + migration per 01; rework Better Auth users (`tenantId`, `accountType`, `UserStatus`, drop `roleId`); `getActor()`; seed from 01 §12; remove old boilerplate RBAC pages/tests that no longer compile | `prisma/**`, `src/lib/db/**`, `src/lib/auth/**`, `src/lib/identity/{session,actor}.ts`, old `src/lib/rbac/**` removal, seed                     | —                | 9   |
| W0.2  | Authorization engine, scopes, masking           | Permission catalog constants; `can`/`requirePermission`; scope helpers (`OWN`/`DIRECT_REPORTS`/`DEPARTMENT`/`COMPANY`/`TENANT`/`GROUP`); field masking helpers; unit tests for role presets and masking                  | `src/lib/identity/**` (except W0.1 files), `tests/unit/identity-*`                                                                              | W0.1             | 4   |
| W0.3  | Audit, idempotency, outbox, jobs                | `writeAudit` + immutability trigger; `withIdempotency`; `enqueueEvent` + dispatcher + consumer registry; job runner (`runDueJobs`) + internal route; job skeleton registry; unit tests                                   | `src/lib/audit/**`, `src/lib/platform/{idempotency,outbox,jobs,errors}/**`, `src/app/api/internal/jobs/**`, tests                               | W0.1             | 5   |
| W0.4  | Workflow engine                                 | Definitions, instances, tasks, actions, delegation, SLA job, no-self-approval, completion handler registry; `/api/v1/workflows`, `/api/v1/approvals` queries; unit tests                                                 | `src/lib/workflow/**`, `src/app/api/v1/{workflows,approvals}/**`, tests                                                                         | W0.1, W0.3       | 5   |
| W0.5  | Config, documents, notifications                | Config entries get/set + cache; document registry/versions + local storage adapter + signed download token route; notification templates/messages + in-app + email adapter; unit tests                                   | `src/lib/platform/config*`, `src/lib/documents/**`, `src/lib/notifications/**`, `src/app/api/v1/files/**`, `src/app/api/v1/documents/**`, tests | W0.1, W0.3       | 4   |
| W0.6  | Identity administration UI and shell            | `/admin/users`, `/admin/roles`, `/admin/access`, `/admin/audit`; impersonation start/stop + banner; notification bell and `/notifications`; navigation config per 20-ui; i18n keys                                       | `src/app/(app)/admin/**`, `src/components/identity/**`, `src/components/app-shell/**`, nav/messages                                             | W0.1, W0.2, W0.3 | 5   |

Wave 0 exit gate: login as each seeded role, role-based navigation visible,
permission denial and tenant isolation covered by tests, audit rows written
for admin mutations, workflow instance can be started and approved through
the engine API, a document can be uploaded and downloaded through a signed
token, notifications appear in-app.

## 3. Wave 1 — HRIS core (35 pts)

| Slice | Title                                       | Scope (see `10-module-hris-core.md`)                                                                                                                          | Depends          | Pts |
| ----- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --- |
| W1.1  | People core                                 | `createEmployee`, `rehireEmployee`, `updateEmployeeProfile`/self, `listEmployees`, `getEmployee`, `nextEmployeeCode`; routes `/api/v1/employees*`; unit tests | W0               | 6   |
| W1.2  | Organization and masters                    | Org unit CRUD + cycle check + tree query; positions; master values; reporting assignments; routes; unit tests                                                 | W0               | 4   |
| W1.3  | Employment events and timeline              | Event commands + approval hook + apply rules for all event types; `SCHEDULED` apply job; timeline query; `COMPANY_CHANGE`; tests                              | W1.1, W1.2, W0.4 | 6   |
| W1.4  | Onboarding checklist                        | Templates, tasks, generation on `employee.created`, completion/waiver, activation gate; routes `/api/v1/employees/{id}/onboarding-tasks`; tests               | W1.1, W0.4       | 3   |
| W1.5  | Bulk import and bulk export                 | `ImportJob` CSV/XLSX parse, per-row validation, job execution; employee export job; tests                                                                     | W1.1, W0.3       | 3   |
| W1.6  | People UI: directory, profile, self-service | `/people`, `/people/new`, `/people/[id]` profile + edit; `/me/profile`; navigation + i18n                                                                     | W1.1, W1.2       | 6   |
| W1.7  | Organization UI                             | `/organization` tabs tree/positions/masters with edit dialogs                                                                                                 | W1.2             | 3   |
| W1.8  | Timeline, events and onboarding UI          | Timeline tab, event dialogs (promotion/transfer/manager/contract/status), onboarding checklist tab                                                            | W1.3, W1.4, W1.6 | 4   |

Wave 1 exit gate (E2E-001): create employee -> code assigned -> onboarding
tasks -> event promotion applied -> timeline shows entries -> documents
uploaded -> self-service edit -> directory scoped and masked.

## 4. Wave 2 — Attendance and leave (35 pts)

| Slice | Title                                                                                        | Depends          | Pts |
| ----- | -------------------------------------------------------------------------------------------- | ---------------- | --- |
| W2.1  | Sites, shifts, schedules (commands, routes, admin UI tabs, tests)                            | W0, W1.2         | 4   |
| W2.2  | Punch events: check-in/out, ingestion, day computation, missing-punch job (mobile-first API) | W2.1             | 8   |
| W2.3  | Corrections: submit, decision workflow, admin/bulk, non-destructive correction event         | W2.2, W0.4       | 5   |
| W2.4  | Leave types, balances, accrual/carry-forward/expiry jobs, ledger, adjustments                | W0               | 6   |
| W2.5  | Leave requests, tiered workflow, side effects, cancel, quota API                             | W2.4, W0.4       | 6   |
| W2.6  | Attendance and leave UI: `/me/attendance`, `/me/leave`, `/attendance`, approval center views | W2.2..W2.5, W0.6 | 6   |

Wave 2 exit gate (E2E-002/003): check-in/out inside geofence -> day PRESENT;
late punch; missing punch -> correction -> approval -> recomputed day; leave
submit -> manager -> HRD approval -> balance and day updated; cancel restores.

## 5. Wave 3 — Payroll (34 pts)

| Slice | Title                                                                                                 | Depends    | Pts |
| ----- | ----------------------------------------------------------------------------------------------------- | ---------- | --- |
| W3.1  | Salary components and effective-dated compensation                                                    | W0         | 4   |
| W3.2  | Periods, runs, population snapshot, calculation engine (proration, BPJS, PPh 21, net) with unit tests | W0, W3.1   | 9   |
| W3.3  | Verification flow: verify, approve, finance sign-off, finalize, payslip generation, payout            | W3.2, W0.4 | 6   |
| W3.4  | Post-final adjustments, workflow completion, concurrency (optimistic version)                         | W3.3, W0.4 | 4   |
| W3.5  | Payroll UI: periods/runs list, run review with step controls, payslips, printable payslip             | W3.3       | 7   |
| W3.6  | Variance and monthly value endpoints + UI blocks                                                      | W3.2       | 4   |

Wave 3 exit gate (E2E-004): period open/close -> run -> calculate -> verify ->
approve -> finance sign-off -> finalize -> payslips -> paid; SoD violations
refused; adjustment after final preserved the original.

## 6. Wave 4 — Hiring (22 pts)

| Slice | Title                                                                              | Depends    | Pts |
| ----- | ---------------------------------------------------------------------------------- | ---------- | --- |
| W4.1  | Vacancies, publish/close, config, public career portal endpoints                   | W0         | 5   |
| W4.2  | Candidate accounts, profile, applications, pipeline stage moves                    | W4.1       | 6   |
| W4.3  | Interviews, scorecards, reminders                                                  | W4.2       | 4   |
| W4.4  | Offers, templates, send/respond, conversion to employee                            | W4.3, W1.1 | 5   |
| W4.5  | Hiring UI: vacancies, pipeline board, candidates, interviews, offers, portal pages | W4.1..W4.4 | 2   |

## 7. Wave 5 — Performance (24 pts)

| Slice | Title                                                                        | Depends    | Pts |
| ----- | ---------------------------------------------------------------------------- | ---------- | --- |
| W5.1  | Cycles, goals, versions, publication                                         | W0         | 5   |
| W5.2  | Assessments (self/manager/peer), aggregation, calibration, cycle close       | W5.1       | 6   |
| W5.3  | Competency frameworks, mappings, gaps, development plans + workflow          | W5.1, W0.4 | 5   |
| W5.4  | Career paths, readiness, talent review stub                                  | W5.1       | 3   |
| W5.5  | Performance UI: cycles, my/team assessments, competency, development, career | W5.1..W5.4 | 5   |

## 8. Wave 6 — Reporting (12 pts)

| Slice | Title                                                                             | Depends    | Pts |
| ----- | --------------------------------------------------------------------------------- | ---------- | --- |
| W6.1  | Report catalog and report queries for all v1 report keys                          | W0..W5     | 5   |
| W6.2  | Export pipeline: request, job, CSV/HTML artifacts, signed download, expiry, audit | W6.1       | 4   |
| W6.3  | Reports UI, saved views, export job center                                        | W6.1, W6.2 | 3   |

## 9. Cross-cutting reserve (6 pts)

i18n parity sweep, accessibility pass, demo seed polish, E2E stabilization,
docs updates. Allocated per wave as needed.

## 10. Slice prompt template

Each developer prompt contains:

1. Goal sentence, slice ID, wave, branch name.
2. Docs to read: `AGENTS.md`, `docs/hris/README.md`, the relevant build-spec
   files (exact paths), and `docs/hris/30-delivery-plan.md` §1.
3. Scope: commands/queries/routes/screens to implement (explicit list).
4. File ownership: directories to create/modify; "do not edit
   `prisma/schema.prisma`, `docs/hris/**`".
5. Acceptance checks: copied from the spec plus the slice's E2E flow.
6. Definition of done: `make lint`, `make test`, `make build`; report head SHA
   and a summary of files changed.
7. Instruction to ask via question tool if the spec is contradictory rather
   than inventing.
