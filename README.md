# HRIS

Multi-tenant HRIS for the STC group (STC, TCN, TCL) built as one Next.js 16
modular monolith with PostgreSQL, Prisma 7 and Better Auth. The product spec
and delivered module documentation live in [`docs/hris/`](docs/hris/README.md).

## What's inside

- **Platform**: Group -> Tenant -> Company tenancy, effective-dated config,
  immutable audit with redaction, idempotency keys, transactional outbox,
  internal job runner, workflows/approvals, documents with signed downloads,
  notifications (in-app + email).
- **Identity & RBAC**: Better Auth authentication, 100 permission tokens, 11
  system roles plus tenant custom `LEAVE_HR_HEAD`, data scopes
  (`OWN`/`DIRECT_REPORTS`/`DEPARTMENT`/`COMPANY`/`TENANT`/`GROUP`), field
  masking, impersonation (read-only default) and identity admin screens.
- **HRIS core**: people, organization units, positions, masters, effective
  employment events, onboarding checklists and bulk import/export.
- **Attendance & leave**: sites/geofences, shifts/schedules, punches, day
  computation, corrections, leave types/balances/requests with tiered approval.
- **Payroll**: salary components, effective-dated compensation, periods, runs,
  calculation engine (proration, BPJS, PPh 21), verification/finance sign-off/
  finalize/payout, payslips, variance and post-final adjustments.
- **Hiring**: vacancies, public career portal, candidate accounts,
  applications/pipeline, interviews/scorecards, offers and conversion.
- **Performance**: cycles, goals, self/manager/peer assessments, calibration,
  competency frameworks/gaps, development plans, career paths and readiness.
- **Reporting**: 13 code-defined report keys, scoped queries with masking,
  saved views, XLSX/HTML exports and export job center.
- **i18n**: Indonesian default + English, 3008 keys in each catalogue,
  cookie-based with no URL prefix.
- **UI**: App Router, React Server Components, Server Actions, Tailwind CSS 4,
  shadcn/ui primitives, `@x1nx3r/altics-react-icons`, Recharts, Sonner.
- **Ops**: Dockerfile, Compose stack (Postgres, Mailpit, migrate/seed),
  Makefile, local Postgres script and runbook
  ([`docs/hris/40-ops-runbook.md`](docs/hris/40-ops-runbook.md)).

## Stack

| Layer         | Choice                                                                            |
| ------------- | --------------------------------------------------------------------------------- |
| Framework     | Next.js 16 (App Router, RSC, Server Actions, Turbopack)                           |
| UI            | React 19, Tailwind CSS 4, shadcn/ui (Radix), Altics React Icons, Sonner, Recharts |
| Data          | Prisma 7, PostgreSQL 18, `@prisma/adapter-pg`                                     |
| Auth          | Better Auth 1.x (email/password, reset, 2FA, sessions)                            |
| Authorization | App-owned HRIS RBAC (`src/lib/identity/`)                                         |
| Forms         | Zod 4, React Hook Form, next-safe-action                                          |
| i18n          | next-intl, cookie locale                                                          |
| Tests         | Vitest, Testing Library, Playwright                                               |
| Runtime       | Node 24, Docker, Compose                                                          |

## Demo accounts

All demo accounts use the password `password` and belong to tenant/company
`STC`.

| Account          | Email                        | Role / purpose                         |
| ---------------- | ---------------------------- | -------------------------------------- |
| Platform Admin   | `platform@example.com`       | `HRIS-ROLE-001` Platform / Super Admin |
| Tenant Admin     | `tenant.admin@example.com`   | `HRIS-ROLE-002`                        |
| HR Admin         | `hrd@example.com`            | `HRIS-ROLE-003`                        |
| Payroll Officer  | `payroll@example.com`        | `HRIS-ROLE-004`                        |
| Recruiter        | `recruiter@example.com`      | `HRIS-ROLE-005`                        |
| Hiring Manager   | `hiring.manager@example.com` | `HRIS-ROLE-006`                        |
| Manager          | `manager@example.com`        | `HRIS-ROLE-007` (direct reports)       |
| Employee         | `employee@example.com`       | `HRIS-ROLE-008` (own scope)            |
| Finance          | `finance@example.com`        | `HRIS-ROLE-009`                        |
| Attendance Admin | `attendance@example.com`     | `HRIS-ROLE-010`                        |
| Auditor          | `auditor@example.com`        | `HRIS-ROLE-011`                        |
| HR Head          | `hr.head@example.com`        | HRD + tenant `LEAVE_HR_HEAD`           |

The default seed profile is **extensive** (`SEED_PROFILE=extensive`): three
tenants/companies, ~460 employees across STC/TCN/TCL, org structures, masters,
attendance history/leave/payroll periods/runs/payslips, hiring pipeline,
performance cycles/reviews/competencies, documents, notifications, workflow
instances/delegations, audit events, saved report views and real XLSX/HTML
export artifacts. Profiles: `minimal` (12 demo accounts only), `standard`
(~135 employees), `extensive` (~460 employees, default). Set `SEED_ANCHOR`
for deterministic dates. The extensive seed also creates portal accounts
`candidate@example.com` / `candidate2@example.com`, and tenant admin/HRD
accounts `tcn.admin@example.com`, `tcn.hrd@example.com`,
`tcl.admin@example.com`, `tcl.hrd@example.com` (all password `password`).
See [`docs/hris/01-domain-model.md`](docs/hris/01-domain-model.md) §12.

## Quick start

```bash
make setup   # install, .env, local Postgres, migrate, generate, seed
make dev     # http://localhost:3000
```

`make setup` creates the dev (`next_boilerplate`) and test
(`next_boilerplate_test`) databases under `.manus/postgres`. Change
`DATABASE_URL`/`TEST_DATABASE_URL` in `.env` to use another Postgres. The
Compose alternative is `docker compose up --build` (app :3000, Mailpit :8025,
Postgres :5432 loopback).

## Commands

| Command                     | Purpose                                                   |
| --------------------------- | --------------------------------------------------------- |
| `make dev`                  | Start the development server                              |
| `make lint`                 | ESLint, i18n parity, Prettier and TypeScript checks       |
| `make test`                 | Vitest unit/DB tests                                      |
| `make test-e2e`             | Playwright against `next_boilerplate_test` on port 3100   |
| `make build`                | Production build                                          |
| `make db-start`             | Start local Postgres in `.manus/postgres`                 |
| `make db-migrate`           | Apply pending migrations                                  |
| `make db-seed`              | Idempotent seed (extensive; override with `SEED_PROFILE`) |
| `npm run db:seed:minimal`   | Fast 12-demo-account seed                                 |
| `npm run db:seed:extensive` | Full ~460-employee dataset (default)                      |
| `make db-reset`             | Drop and rebuild the dev database (destructive)           |
| `npm run check:i18n`        | Compare `en` and `id` message keys                        |
| `npm run db:generate`       | Generate the Prisma client                                |
| `npm run themes:generate`   | Regenerate theme CSS/options from `opencode-themes.json`  |

## Where things live

| What                   | Where                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Routes                 | `src/app/` (`(marketing)`, `(app)`, `(auth)`, `careers`, `api/v1`, `api/internal`, `api/health`)                |
| Auth config            | `src/lib/auth/auth.ts`                                                                                          |
| Identity / RBAC        | `src/lib/identity/` (`permission-registry.ts`, `actor.ts`, `authorize.ts`, `scope.ts`)                          |
| Modules                | `src/lib/{people,attendance,payroll,hiring,performance,reporting,workflow,documents,notifications,onboarding}/` |
| Database schema / seed | `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/migrations/`                                                  |
| Messages               | `src/messages/en.json`, `src/messages/id.json`                                                                  |
| Navigation             | `src/config/navigation.ts`                                                                                      |
| UI primitives          | `src/components/ui/` (shadcn, do not hand-roll)                                                                 |
| App shell              | `src/components/app-shell/`                                                                                     |
| Product docs           | `docs/hris/` (spec, module docs, evidence, runbook) and `docs/`                                                 |
| Architecture decisions | `docs/adr/`                                                                                                     |

## Testing and verification

```bash
make test          # Vitest: unit + throwaway-tenant DB tests
make test-e2e      # Playwright on next_boilerplate_test, port 3100
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

The W8.E delivery gate and current verified inventory are recorded in
[`docs/hris/39-evidence-and-completion-index.md`](docs/hris/39-evidence-and-completion-index.md)
and
[`docs/hris/41-w8e-docs-reconciliation.md`](docs/hris/41-w8e-docs-reconciliation.md).

## Docs

- [`docs/hris/README.md`](docs/hris/README.md) — HRIS spec index and reading order
- [`docs/hris/40-ops-runbook.md`](docs/hris/40-ops-runbook.md) — operations runbook
- [`docs/architecture.md`](docs/architecture.md) — delivered architecture
- [`docs/routes-reference.md`](docs/routes-reference.md) — route reference and counts
- [`docs/auth-and-rbac.md`](docs/auth-and-rbac.md) — authentication and HRIS RBAC
- [`docs/users-and-roles.md`](docs/users-and-roles.md) — identity admin screens
- [`docs/settings.md`](docs/settings.md) — settings area
- [`docs/internationalization.md`](docs/internationalization.md) — i18n
- [`docs/demo-guide.md`](docs/demo-guide.md) — demo walkthrough
- [`docs/adr/README.md`](docs/adr/README.md) — architecture decisions
- [`AGENTS.md`](AGENTS.md) — agent/coding conventions
- [`DESIGN.md`](DESIGN.md) — visual contract

## License

MIT.
