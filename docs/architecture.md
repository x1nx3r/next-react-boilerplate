# Architecture

Delivered HRIS architecture on main `c009d878ab99cbcf4d38b17021ef19fcda343dc0` (W8.A merged).
The product and module specifications live in [`docs/hris/`](hris/README.md);
operational procedures live in [`docs/hris/40-ops-runbook.md`](hris/40-ops-runbook.md).

## Shape

One Next.js 16 modular monolith and one PostgreSQL database. Domain modules
live under `src/lib/<module>/` and own their Prisma models; cross-module work
goes through exported command/query functions, workflow completion handlers or
the transactional outbox (no message broker). See
[`docs/adr/0011-modular-monolith-module-boundaries.md`](adr/0011-modular-monolith-module-boundaries.md).

| Module        | Directory                | Scope                                                                                                                 |
| ------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Platform      | `src/lib/platform/`      | tenancy/config, numbering, idempotency, outbox, jobs, errors, redaction, security headers                             |
| Identity      | `src/lib/identity/`      | users, roles, 100 permission tokens, scopes, masking, impersonation, actor/session, provisioning/revocation consumers |
| Audit         | `src/lib/audit/`         | append-only `AuditEvent` writer/queries/redaction                                                                     |
| Workflow      | `src/lib/workflow/`      | definitions, instances, tasks, actions, delegation, SLA, completion retry                                             |
| Documents     | `src/lib/documents/`     | registry, versions, local storage adapter, HMAC signed downloads                                                      |
| Notifications | `src/lib/notifications/` | templates, messages, in-app + email adapters                                                                          |
| People        | `src/lib/people/`        | MOD-001: org, positions, masters, person, employee, employment events, onboarding, import/export                      |
| Onboarding    | `src/lib/onboarding/`    | `employee.created` consumer generating onboarding tasks                                                               |
| Attendance    | `src/lib/attendance/`    | MOD-005: sites, shifts, schedules, punches, days, corrections, leave                                                  |
| Payroll       | `src/lib/payroll/`       | MOD-002: components, compensation, periods, runs, calc, payslips, adjustments                                         |
| Hiring        | `src/lib/hiring/`        | MOD-003: vacancies, career portal, candidates, applications, interviews, offers, conversion                           |
| Performance   | `src/lib/performance/`   | MOD-004: cycles, goals, reviews, competency, development plans, career                                                |
| Reporting     | `src/lib/reporting/`     | MOD-008: 13-key catalog, report queries, saved views, exports                                                         |

## Request lifecycle

1. `/` is the public landing page. `src/proxy.ts` is an optimistic cookie
   redirect layer: it redirects guests to `/login?next=...` except public auth
   pages, `/403`, the exact internal job runner path, the documented career
   portal pages/API routes and `/api/v1/files/[token]` (all verify themselves).
2. The authenticated `(app)` layout calls `requireSession()` and
   `requireActor()`; inactive/pending/suspended users cannot hold a session and
   the actor carries tenant, roles, permissions and scopes.
3. Pages are Server Components; they call module queries (which apply tenant,
   data scope and masking) and pass narrow serializable props to Client
   Components.
4. Mutations use Server Actions in `src/lib/<domain>/ui-actions.ts` or the
   `/api/v1` route handlers. Both call the same module commands, validate with
   Zod, enforce `requirePermission`, write audit/outbox in the transaction and
   call `revalidatePath` where server-rendered lists change.
5. Client forms use React Hook Form, `next-safe-action` and Sonner. Server
   errors are translation keys/error codes; the client translates them.
6. W8.A hardening adds same-origin checks for mutating API/Server Action
   requests, session-row verification on every request, client/actor/token
   rate limits on auth/sensitive/download routes, exact proxy path matching,
   and signed-token scope re-validation. `X-Request-Id` is propagated on API
   responses and stored on audit events. Errors use
   `{ error: { code, message, requestId, fields? } }`.

## Delivered surface

- 64 pages (`src/app`): 52 authenticated `(app)` pages, 6 auth pages, landing,
  3 career portal pages, `/403` and standalone `/payslips/[id]`.
- 184 API route handlers: 181 under `/api/v1`, 1 internal job runner, 1 health
  check and `/api/auth/[...all]`. See
  [`docs/routes-reference.md`](routes-reference.md) for tables and counts.
- 3008 i18n keys in each of `src/messages/en.json` and `id.json` (3,005 baseline keys plus 3 authorized landmark/page keys).
- 13 report keys, 14 registered jobs, 8 migrations and 12 seeded roles
  (11 system + `LEAVE_HR_HEAD`). Current verified inventory:
  [`docs/hris/39-evidence-and-completion-index.md`](hris/39-evidence-and-completion-index.md).

## Project structure

```text
src/
  app/
    (marketing)/             # public landing page
    (auth)/                  # login, forgot/reset password, verify, 2FA, confirm password
    careers/                 # public career portal (list, detail/apply, candidate profile)
    (app)/                   # authenticated shell
      admin/                 # users, roles, roles/[id], access, audit
      people/ organization/  # people directory/detail/new, org tree/positions/masters
      me/                    # profile, attendance(+corrections), leave(+new), payslips
      attendance/            # admin attendance, corrections, days, exceptions
      corrections/           # decision and bulk correction forms
      approvals/             # shared approval center
      payroll/               # periods/runs, review, adjustments, payslips
      hiring/                # vacancies, pipeline, candidates, interviews, offers
      performance/           # cycles, my/team, competency, development, career
      reports/ exports/      # reporting catalog/detail and export center
      dashboard/ notifications/ settings/
    payslips/[id]/           # standalone printable payslip
    api/auth/[...all]/       # Better Auth handler
    api/health/              # health check
    api/internal/jobs/run/   # token-protected job runner
    api/v1/                  # module APIs (181 route handlers)
  components/                # app shell, common, domain components, ui primitives
  config/                    # app name and navigation
  emails/                    # React Email templates
  i18n/                      # locale config and request config
  lib/                       # domain modules (see table above)
  messages/                  # en.json, id.json
  proxy.ts                   # optimistic cookie redirects
prisma/
  migrations/                # 8 migrations
  schema.prisma
  seed.ts
tests/
  unit/                      # 128 Vitest test files
  e2e/                       # 3 Playwright specs
docs/
  hris/                      # spec, module docs, evidence, runbook
  adr/                       # architecture decisions
```

## Icons, UI and motion

- Icons come from `@x1nx3r/altics-react-icons` with named imports; ESLint blocks
  `lucide-react`. The shadcn CLI config still says `iconLibrary: "lucide"`
  because there is no Altics adapter; replace any Lucide imports after adding a
  primitive.
- Build on `src/components/ui` (shadcn) and semantic tokens from `DESIGN.md`;
  product screens use Inter and marketing/auth editorial headings use
  Instrument Serif via `font-display`.
- Motion is CSS-only: animate `transform`/`opacity`, gate with `motion-safe`,
  and keep the reduced-motion path fully usable.
- Operational list tables use the typed `DataTable` contract
  (`src/components/data-table`, `src/lib/table`) with URL-backed per-column
  filters and header sorting; see ADR 0026 and
  [`docs/hris/48-data-table-p0.md`](hris/48-data-table-p0.md). Masked columns
  must never expose filter or sort controls.

## Authorization

Better Auth authenticates; the app owns HRIS RBAC (`src/lib/identity/`).

- Pages check permissions with `requireActor()`/`requirePermission` and redirect
  out-of-scope actors to `/403`.
- Commands/queries call `requirePermission` / `can`; tenant is taken from the
  session, never request input. Scopes are `OWN`, `DIRECT_REPORTS`,
  `DEPARTMENT`, `COMPANY`, `TENANT`, `GROUP`; narrow scopes stay employee-scoped
  and never widen to company-wide queries (which require COMPANY/TENANT/GROUP).
  Employee identity resolves from `IdentityLink.personId`/`employeeId`, not
  email. Field masking follows `hris.statutory.view` / `hris.salary.view` /
  own-payslip rules.
- Server Actions use the permission/auth action clients; sidebar filtering is
  UX only. See [`docs/auth-and-rbac.md`](auth-and-rbac.md) and
  [`docs/hris/02-identity-rbac.md`](hris/02-identity-rbac.md).

## Validation, data and jobs

- Zod 4 schemas are shared by forms and commands; validation messages are i18n
  keys (`validation.*`). Application errors map to the documented error codes
  and `errors.*` translations.
- Prisma 7 uses the `prisma-client` generator, generated client under
  `src/generated/prisma` (never edit) and `@prisma/adapter-pg`. IDs are ULIDs,
  timestamps `timestamptz`, money `Decimal(18,2)`, calendar dates UTC midnight.
- Effective-dated employment history + immutable audit and idempotency/outbox
  decisions are recorded in ADRs 0012–0014.
- `POST /api/internal/jobs/run` (header `x-internal-job-token` vs
  `INTERNAL_JOB_TOKEN` plus a required `Idempotency-Key`/`client_request_id`
  under the W8.A hardening) runs all 14 registered jobs once and writes
  `JobRun` rows; schedule it from cron with a unique key per run. Jobs include
  outbox dispatch, idempotency cleanup, notification retry, import/export
  processing, export expiry, workflow SLA/retry, leave accrual, scheduled
  employment events, attendance missing-punch and hiring offer
  expiry/interview reminders.
- Documents use `StorageAdapter` under `UPLOAD_DIR` with 5-minute HMAC-signed
  download tokens; exports use the same adapter and token mechanism. The
  10 MB upload limit and the `next.config.ts`
  `experimental.proxyClientMaxBodySize: "11mb"` exception are recorded in
  [ADR 0016](adr/0016-upload-body-cap-and-tooling-config-freeze.md).

## Quality gates

`make lint` runs ESLint, i18n parity (3008 keys), Prettier and `tsc --noEmit`.
`make test` runs Vitest unit/throwaway-tenant DB tests; `make test-e2e` runs
Playwright against `next_boilerplate_test` on port 3100. The delivery gate is
`make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`.
