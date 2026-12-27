# 00 — Build spec

## 1. Product

One HRIS for the STC group (STC, TCN, TCL) that is also multi-tenant ready:
one identity, one employee master, effective-dated history, immutable audit,
configurable policy per tenant, and reusable workflows for approvals.

Eight capability modules are in scope for the whole programme and built in
waves (see `30-delivery-plan.md`):

| Module   | Name                                                                     | Pack IDs         | Build wave |
| -------- | ------------------------------------------------------------------------ | ---------------- | ---------- |
| Platform | tenancy, config, workflow, audit, outbox, jobs, documents, notifications | CAP-*            | 0          |
| MOD-006  | Identity, roles & access                                                 | FR-126..145      | 0          |
| MOD-001  | HRIS core (people, org, employment, onboarding)                          | FR-001..030, 181 | 1          |
| MOD-005  | Attendance & leave                                                       | FR-101..125      | 2          |
| MOD-002  | Payroll                                                                  | FR-031..055      | 3          |
| MOD-003  | Hiring                                                                   | FR-056..075      | 4          |
| MOD-004  | Performance, competency & career                                         | FR-076..100      | 5          |
| MOD-008  | Reporting & analytics                                                    | FR-166..180      | 6          |

Deferred beyond the current programme: native mobile apps, offline attendance
queue, WhatsApp/push providers, mandatory MFA enforcement (2FA enrollment is
available), certified e-signature, AI recommendations (models/tables stay,
endpoints are stubs), 9-box/succession UI,
scheduled reports, SaaS billing, external payroll service integration (built as
a local engine behind an interface), SAML IdP configuration UI.

## 2. Architecture

### 2.1 Modular monolith

One Next.js 16 application, one PostgreSQL database. Module boundaries are
directories, exported functions and owned tables, not network hops.

```text
src/lib/
  platform/      tenancy, config, numbering, idempotency, outbox, jobs, errors
  identity/      users, roles, permissions, scopes, masking, impersonation
  audit/         AuditEvent writer + queries + immutability guard
  workflow/      definitions, instances, tasks, actions, delegation, SLA
  documents/     registry, versions, storage adapter, signed download tokens
  notifications/ templates, messages, in-app + email adapters
  people/        MOD-001: org, positions, masters, person, employee, events, onboarding
  onboarding/    employee.created consumer that generates onboarding tasks
  attendance/    MOD-005: sites, shifts, schedules, events, days, corrections, leave
  payroll/       MOD-002: components, compensation, periods, runs, calc, payslips
  hiring/        MOD-003: vacancies, candidates, applications, interviews, offers
  performance/   MOD-004: cycles, goals, reviews, competency, development plans
  reporting/     MOD-008: catalog, reports, exports, saved views
```

Rules:

- **Ownership.** A module reads and writes only its own Prisma models. Another
  module calls exported query/command functions (`src/lib/<module>/queries.ts`,
  `commands.ts`, `service.ts`) or consumes its domain events. Never import
  another module's Prisma model directly in a write path.
- **Commands** are functions of the shape `(ctx: ActorContext, input: T) =>
Promise<Result>`, where `ctx` carries `userId`, `tenantId`, role/scope
  snapshot, `requestId`, and an optional transaction client. Commands check
  authorization (`requirePermission`), validate with Zod, write, append audit,
  enqueue outbox events, and never depend on HTTP.
- **Queries** take `ctx` and apply tenant + organization scope and field
  masking before returning data. Query filters are built with the shared
  scope helpers in `src/lib/identity/scope.ts`.
- **Server Actions** (`"use server"`) are thin wrappers: validate FormData via
  Zod, call the command/query, `revalidatePath`, return an `ActionError` code.
- **Route handlers** live under `src/app/api/v1/**` (public API contract),
  `src/app/api/internal/**` (job runner), `src/app/api/health` (health check)
  and `src/app/api/auth/**` (Better Auth). The delivered tree has 184 route
  handlers: 181 under `/api/v1`, 1 internal job runner, 1 health check and 1
  Better Auth catch-all. Handlers parse the request, build `ctx`, call the
  same command/query and map domain errors to the error envelope. See
  `docs/routes-reference.md` for the route table and counts, and
  `docs/hris/39-evidence-and-completion-index.md` for the verified inventory.
- **Domain events** are written to the outbox inside the same transaction as
  the state change. In-process consumers run after commit through the
  dispatcher (see `03-platform.md`). There is no message broker.

### 2.2 HTTP API

- Base path `/api/v1`. JSON request/response. Session cookie from Better Auth
  in browsers; optional `Authorization: Bearer <session token>` for tests and
  integrations (resolved to the same session).
- Commands accept `Idempotency-Key` header or `client_request_id` body field
  (at least one is required for mutating commands); replays return the stored
  response.
- Every response carries `X-Request-Id`; the server generates one if absent and
  stores it on audit events.
- Lists use `cursor`/`limit` (opaque cursor) and return `{ data, nextCursor }`.
  Page-style lists return `{ data, pageInfo }`.
- Errors always use one envelope:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Human readable, English",
    "requestId": "req_...",
    "fields": { "nik": "identity_already_registered" }
  }
}
```

- `fields` is optional. `message` is a developer-facing English string; the
  UI translates `code` through `errors.<CODE>` message keys and never renders
  raw server messages.
- Route names follow the resource style in the pack (`/employees`,
  `/organization/units`, `/attendance/check-in`, `/leaves`, `/payroll/runs`,
  `/vacancies`, `/applications`, `/performance/cycles`, `/reports/...`). The
  per-module docs list the implemented routes.

### 2.3 Conventions

| Topic              | Convention                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| IDs                | ULID strings (`@default(ulid())`), never sequential integers                                                                                      |
| Time               | `DateTime` in UTC (Postgres `timestamptz`); business boundaries use the tenant/company/site timezone from config                                  |
| Dates              | Calendar dates stored as UTC midnight of the calendar date (`@db.Date` where available)                                                           |
| Money              | `Decimal @db.Decimal(18, 2)`, IDR currency, half-up rounding; never JS floats                                                                     |
| Percent/weights    | `Decimal @db.Decimal(9, 4)`                                                                                                                       |
| Enums              | Prisma enums, UPPER_SNAKE values (the Better Auth `UserStatus` rework follows this)                                                               |
| Soft deletion      | No hard delete for people/employment/document/audit facts; use status `ARCHIVED` or `REVOKED`                                                     |
| Effective dating   | Material changes are `EmploymentEvent` rows with `effectiveDate`; current fields on `Employment` are a transactional projection of applied events |
| Optimistic locking | `version Int` on `Employment`, `PayrollRun`, `LeaveBalance`; commands take `expectedVersion` where a race matters                                 |
| Validation         | Zod 4 schemas in `src/lib/<module>/schemas.ts`, shared by forms and commands; messages are i18n keys                                              |
| Transactions       | State change + audit + outbox enqueue happen in one `prisma.$transaction`                                                                         |
| Files              | `StorageAdapter` interface; default local adapter under `UPLOAD_DIR` (git-ignored); downloads use HMAC-signed short-lived tokens                  |
| i18n               | next-intl; every user-facing string in both `src/messages/en.json` and `id.json`; default locale from `APP_LOCALE`                                |
| Tests              | Vitest unit tests for rules/calculations/authorization in `tests/unit`; Playwright E2E in `tests/e2e` is owned by QA                              |
| Icons / UI         | `@x1nx3r/altics-react-icons`, shadcn primitives in `src/components/ui`, tokens from `DESIGN.md`                                                   |

### 2.4 Error codes

Global codes (used across all modules):

| Code                     | HTTP | Meaning                                        |
| ------------------------ | ---- | ---------------------------------------------- |
| `UNAUTHORIZED`           | 401  | No or expired session                          |
| `SESSION_REVOKED`        | 401  | Session was revoked                            |
| `FORBIDDEN_SCOPE`        | 403  | Role or data scope does not cover the resource |
| `TENANT_SCOPE_VIOLATION` | 403  | Resource belongs to another tenant             |
| `FIELD_RESTRICTED`       | 403  | Field is outside the caller's field scope      |
| `VALIDATION_FAILED`      | 422  | Input invalid; `fields` carries per-field keys |
| `NOT_FOUND`              | 404  | Resource absent or not visible in scope        |
| `CONFLICT_STATE`         | 409  | State machine transition not allowed           |
| `IDEMPOTENCY_CONFLICT`   | 409  | Same idempotency key, different payload        |
| `RATE_LIMITED`           | 429  | Too many requests                              |
| `AUDIT_UNAVAILABLE`      | 503  | Audit write failed; sensitive action refused   |
| `INTERNAL_ERROR`         | 500  | Unexpected failure                             |

Module-specific codes live in the module docs. Codes are uppercase
`SNAKE_CASE`. The pack uses `TENANT_MISMATCH` in a few places; the canonical
code here is `TENANT_SCOPE_VIOLATION` everywhere.

### 2.5 Actor context and authorization

```ts
type ActorContext = {
  userId: string;
  tenantId: string;
  companyIds: string[]; // companies the actor belongs to (narrow scopes included)
  permissions: Set<string>; // effective permission tokens
  scopes: AccessScope[]; // OWN / DIRECT_REPORTS / DEPARTMENT / COMPANY / TENANT / GROUP
  impersonating?: { actorUserId: string; mode: "READ_ONLY" | "READ_WRITE" };
  requestId: string;
};
```

- Resolved once per request by `src/lib/identity/session.ts` from the Better
  Auth session + UserRole + AccessScope, with a short-lived cache invalidated
  by permission mutations.
- Every command/query calls `can(ctx, token, resource?)` or
  `requirePermission(ctx, token)`. Deny is fail-closed and audited for
  sensitive resources.
- Tenant is taken from the session, never from request input. Any lookup by
  id filters `tenantId` in the same query.
- Data scope: `OWN`, `DIRECT_REPORTS` (via `ReportingAssignment` PRIMARY),
  `DEPARTMENT` (org unit subtree), `COMPANY`, `TENANT`, `GROUP`. Company-wide
  queries and guards use `resolveCompanyWideIds()` (COMPANY/TENANT/GROUP only);
  narrow scopes remain employee-scoped through `employeeScopeWhere()`.
- User→Employee identity is `IdentityLink.personId`/`employeeId`
  (HRIS-ENT-005); email is never used to resolve an employee (HRIS-AC-144).
- Field scope: token `hris.statutory.view` unmask statutory fields,
  `hris.salary.view` unmask salary fields, `hris.payroll.payslip.read` with
  scope gives payslips. Unmasked field reads are audited for statutory/bank.
- Impersonation sessions are separate rows; the banner is rendered by the app
  shell; mutating actions are refused in `READ_ONLY` mode.

## 3. Module acceptance

A slice is done when:

1. `make lint` and `make test` pass and the app builds (`make build`).
2. Every command enforces permissions and tenant scope; an unauthorized or
   cross-tenant call is covered by a Vitest or E2E test.
3. Material mutations write an `AuditEvent` and enqueue their domain events.
4. Translation keys exist in both catalogues.
5. The slice's stated acceptance flow works end-to-end in the browser.
6. No unrelated module's files were modified.

Operational setup, migrations, jobs, storage and backup steps live in
`docs/hris/40-ops-runbook.md`. The final delivered inventory and evidence
index live in `docs/hris/39-evidence-and-completion-index.md`; the W8.E
reconciliation record is `docs/hris/41-w8e-docs-reconciliation.md`.
