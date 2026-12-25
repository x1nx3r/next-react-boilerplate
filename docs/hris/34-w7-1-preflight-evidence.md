# 34 — Slice W7.1 hardening pre-flight evidence

- **Slice:** W7.1 Hardening (security & consistency)
- **Branch:** `w7-1-hardening-security-consistency`
- **Base commit:** `c3c59a3ed3abcc794c7c45197ed98e0188bf67cb` (origin/main,
  including W1.8, W5.C, W2.5 and W4.B; rebased onto main)
- **Scope:** audit redaction unification, error/status registry and mapping,
  redacted error logging, CSP/Permissions-Policy hardening, employee export
  masking alignment.
- **Protected file:** `docs/hris/32-qa-preflight-checklist.md` is untouched
  (`git diff --name-only c3c59a3ed3abcc794c7c45197ed98e0188bf67cb -- 'docs/hris/32*'` is empty).

This document records the pre-flight evidence for the W7.1 hardening slice.
The QA checklist in `docs/hris/32-qa-preflight-checklist.md` was used as the
acceptance baseline without editing it.

## 1. Unified audit redaction

- One shared source: `src/lib/platform/redaction.ts` exports
  `REDACTED_VALUE`, `SENSITIVE_AUDIT_KEYS`, `isSensitiveAuditKey`,
  `normalizeRedactionKey`, `redactSensitiveFields` and `redactForAudit`.
- `src/lib/identity/mask.ts` re-exports `AUDIT_REDACTED_KEYS` (alias of
  `SENSITIVE_AUDIT_KEYS`) and `redactForAudit` from the shared module.
- `src/lib/audit/write.ts` re-exports `SENSITIVE_AUDIT_KEYS` and uses the same
  recursive redaction implementation before persisting `before`/`after`.
- The unified list covers identity names (`legalName`, `preferredName`,
  `fullName`, `candidateName`, `firstName`, `lastName`, ...), contact/email/
  phone/address, statutory (`nik`, `npwp`, BPJS), bank, payroll amounts,
  assessment values (scores/comments/ratings/calibration notes), and offer
  values (`offeredSalary`, `offerAmount`, `totalCompensation`, `offerFields`,
  ...), plus development/assessment notes such as `evaluationNote` (and its
  variants, competency levels, gaps). Key normalization ignores case, spaces,
  underscores and hyphens so snake_case payloads such as `candidate_name` and
  `bank_account_number` are redacted too. `closeDevelopmentPlan` also stores
  its `evaluationNote` audit `reason` as `[REDACTED]`.
- Evidence tests:
  - `tests/unit/redaction-shared.test.ts` — identity of exported lists,
    identical results from mask/audit/shared functions, nested and
    snake_case redaction, no secret values in serialized output, input not
    mutated.
  - `tests/unit/audit-redaction.test.ts` and
    `tests/unit/identity-mask.test.ts` — existing suites updated to the
    unified list.
  - `tests/unit/w7-1-hardening-db.test.ts` — DB-level `writeAudit` snapshot
    test inside `withRollback`: before/after snapshots for identity names,
    emails, statutory, bank, payroll, assessment and offer keys are stored as
    `"[REDACTED]"`, safe fields remain, and no secret value appears in the
    stored JSON. No audit rows remain after rollback.

## 2. Consistent PermissionError / DomainError mapping

- `toErrorResponse` in `src/lib/platform/errors.ts` now normalizes both
  `DomainError` and `PermissionError` (via `toDomainError`) instead of only
  `DomainError`, so neither `FORBIDDEN_SCOPE` nor `TENANT_SCOPE_VIOLATION`
  can fall through to a 500.
- Route error mappers in `src/lib/documents/http.ts`,
  `src/lib/attendance/leave-http.ts`, `src/lib/hiring/http.ts`,
  `src/lib/payroll/http.ts`, `src/lib/people/employee-http.ts`,
  `src/lib/performance/http.ts` and `src/lib/workflow/http.ts` delegate to the
  shared response mapper; they preserve `DomainError.fields` (including
  `CONFLICT_STATE` `{ expectedVersion: "stale_version" }`).
- `src/lib/safe-action.ts` maps every `PermissionError` code to
  `errors.forbidden` in `authActionClient` and `permissionActionClient`, and
  `normalizeActionError`/`actionKeyForDomainCode` map `DomainError` codes
  consistently through `src/lib/platform/error-message-keys.ts`:
  `UNAUTHORIZED`/`SESSION_REVOKED` -> `errors.unauthorized`,
  `FORBIDDEN_SCOPE`/`TENANT_SCOPE_VIOLATION` -> `errors.forbidden`,
  `FIELD_RESTRICTED` -> `errors.FIELD_RESTRICTED`, `RATE_LIMITED`,
  `EXPORT_EXPIRED`, `AUDIT_UNAVAILABLE` -> their `errors.<CODE>` keys,
  `SELF_APPROVAL_FORBIDDEN` -> `errors.SELF_APPROVAL_FORBIDDEN`,
  `CONFLICT_STATE` with fields preserved, and other registered codes ->
  `errors.<CODE>`. Module UI action rethrow helpers use the same shared
  mapping for global codes and keep their namespace-specific translations for
  module codes instead of falling through to `errors.unexpected`.
- W2.5 leave behavior is preserved on rebase: `src/lib/attendance/leave-errors.ts`
  keeps the full W2.5 `LEAVE_MESSAGES` map while `leaveError` constructs via
  the cast-free `moduleError` helper; `leave-http.ts` delegates to the shared
  `toErrorResponse`. The seven W2.5 leave codes are registered in
  `ERROR_REGISTRY` and translated in both locales.
- W4.B audit/hiring behavior is preserved on rebase: `src/lib/audit/write.ts`
  delegates to the shared W7.1 redaction module (whose list includes W4.B's
  `candidateName`), while W4.B's free-text identity scrubbing in hiring audit
  reasons (`redactIdentityText` in access/vacancies/applications/interviews/
  offers) is untouched. `src/lib/hiring/errors.ts` maps through the shared
  registry, which now includes W4.B's `SCORECARD_INCOMPLETE` (422),
  `TEMPLATE_NOT_FOUND` (404), `CHANNEL_DISABLED` (422) and `IDENTITY_AMBIGUOUS`
  (409); `hiring/http.ts` keeps W4.B's portal rate-limit scope helpers and the
  W7.1 shared error response mapper.
- Evidence tests:
  - `tests/unit/error-mapping.test.ts` — `PermissionError` both codes and
    `DomainError` `SELF_APPROVAL_FORBIDDEN`, plus stale-version fields, are
    asserted through `toErrorResponse` and all seven module route mappers;
    statuses are 403/409, never 500.
  - `src/lib/platform/error-message-keys.ts` is the shared client-safe mapping
    for session/permission/global codes (`SESSION_REVOKED` -> `errors.unauthorized`,
    `FIELD_RESTRICTED` -> `errors.FIELD_RESTRICTED`, rate-limit/export/audit
    codes) used by safe-action and all UI resolvers.
  - `tests/unit/i18n-error-keys.test.ts` verifies every registry code exists in
    both `en.json` and `id.json`, organization error keys are translated in
    `id.json`, and every resolver maps global codes to existing keys in both
    locales.
  - `tests/unit/safe-action-mapping.test.ts` — all PermissionError codes,
    DomainError mappings, fields retention and unknown-error pass-through
    without leaking internals.
  - `tests/unit/hiring-errors.test.ts` and `tests/unit/errors.test.ts` remain
    green.

## 3. DomainError/status helper and registry

- `src/lib/platform/errors.ts` now owns `ERROR_REGISTRY` (80 global and
  module codes with status + default message), derives
  `ERROR_HTTP_STATUS`/`DEFAULT_ERROR_MESSAGES` from it, and provides
  `moduleError(code, httpStatus, fields?, message?)` plus the extended
  `DomainError`/`domainError` constructors accepting an explicit status.
- Module helpers (`attendanceError`, `leaveError`, `hiringError`,
  `onboardingError`, `payrollModuleError`, `employeeModuleError`,
  `peopleError`, `workflowError`, documents `moduleError`) delegate to the
  shared helper. No `(error as { httpStatus: number }).httpStatus = ...`
  casts remain (grep is empty).
- `PermissionError` moved to `src/lib/platform/errors.ts` and is re-exported
  by `src/lib/identity/authorize.ts` for existing imports.
- Evidence tests: `tests/unit/error-mapping.test.ts` (registry statuses,
  moduleError construction/status/fields, PermissionError re-export) and
  `tests/unit/errors.test.ts` (status map and unknown-code fallback).

## 4. Redacted unexpected-error logging

- `src/lib/platform/logging.ts` exports `describeUnexpectedError` and
  `logUnexpectedError`. Logged details contain only the error class name, a
  safe domain code (`^[A-Z][A-Z0-9_]{1,63}$`) and redacted context keys
  (`redactSensitiveFields`). Raw error objects, messages, stacks, causes,
  Prisma meta and arbitrary properties are never logged.
- All server `console.error` calls were routed through the logger: platform
  response handler, safe-action handler, health route, mail sender (recipient
  email removed from log context), notifications notify/retry, onboarding,
  people/performance outbox dispatch, settings email, the W2.5 leave request
  outbox dispatch, W4.B hiring notification and the app error boundary. The only remaining
  `console.error` is inside the logger itself, guarded by a unit test.
- Evidence test: `tests/unit/logging.test.ts` — asserts the log arguments do
  not include the raw error object, message text, emails, NIK, bank account,
  token or cause; `tests/unit/error-mapping.test.ts` asserts the platform
  500 response body and log output contain no injected PII.

## 5. Content-Security-Policy for Next 16

- `src/lib/platform/security-headers.ts` builds CSP for production and
  development:
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline'` (`'unsafe-eval'` added in dev for
    React refresh/HMR) — Next 16 inline bootstrap/hydration scripts work.
  - `style-src 'self' 'unsafe-inline'` — Next 16 inline styles/style
    attributes work.
  - `img-src 'self' data: blob:`, `font-src 'self' data:`,
    `connect-src 'self'` (`ws: wss:` in dev), `media-src 'self' blob:`,
    `worker-src 'self' blob:`, `manifest-src 'self'`, `frame-src 'self'`,
    `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
    `frame-ancestors 'self'`.
- `next.config.ts` applies the headers to `/(.*)` so pages and API routes
  both receive them.
- Evidence tests: `tests/unit/security-headers.test.ts` (directives in
  prod/dev, header emission for every path, `next.config.ts` wiring).
- Runtime check after `npm run build` (`npx next start -p 3210`):
  - `GET /login` -> `200`, HTML title present, response includes
    `Content-Security-Policy` and `Permissions-Policy` headers.
  - `GET /api/health` -> `200` `{"status":"ok"}` with the same security
    headers.
  - `GET /api/v1/employees` without a session -> `307` redirect (auth gate
    still works).

## 6. Permissions-Policy revisit

- `PERMISSIONS_POLICY` is now
  `camera=(self), geolocation=(self), microphone=()`.
- Attendance camera capture and site geofence geolocation work on the app's
  own origin; microphone stays disabled.
- Evidence test: `tests/unit/security-headers.test.ts` asserts `camera=(self)`
  and `geolocation=(self)` are allowed and microphone remains denied, plus
  the runtime header check above.

## 7. Employee export masking alignment

- `src/lib/people/export.ts` no longer forces `isHr: true`. It resolves the
  actor's real field visibility: `isHr = can(actor, "hris.employee.update")`,
  `isSelf` from `resolveActorEmployeeId`, `isManager` from
  `getDirectReportEmployeeIds`, and uses shared `canViewGroup` for
  statutory/salary columns plus `maskPersonFields` for every exported cell
  (including `baseSalary` now flowing through the masker).
- Statutory/bank columns require `hris.statutory.view`; salary requires
  `hris.salary.view`; contact/identity/administrative fields follow the same
  `FIELD_GROUPS` rules as the rest of the app. The relation-derived employment
  cells (`orgUnitCode`, `orgUnitName`, `positionTitle`, `employmentTypeCode`,
  `startDate`) are gated by the ADMINISTRATIVE decision reported in
  `maskPersonFields.maskedFields`, so no exported cell bypasses masking.
- Evidence tests (DB, `withRollback`):
  - `tests/unit/people-export.test.ts` existing masking/ownership/tenant/
    expiry tests updated for real HR context, plus new test
    "does not force HR field visibility for a non-HR export requester"
    asserting no identity, contact, statutory, bank, salary, org-unit,
    position, employment-type or start-date values leak for a
    `hris.bulk.export` + `hris.employee.read` requester without
    `hris.employee.update` or statutory/salary tokens.

## Pre-flight checklist mapping (docs/hris/32)

1. **Reachability & bypass paths** — route mappers and action clients share
   one error normalization path; export masking runs through the same
   `maskPersonFields`/`canViewGroup` used by directory/detail reads.
2. **Actor matrix** — tests cover PermissionError (both codes), DomainError
   `SELF_APPROVAL_FORBIDDEN`, HR vs non-HR export actor, tenant isolation and
   ownership checks; denied callers map to 403/404/409 as documented.
3. **Input & error contract** — registry-backed `DomainError` statuses and
   fields preserve `VALIDATION_FAILED` 422 / `CONFLICT_STATE` 409
   `expectedVersion: "stale_version"`; unknown errors return redacted
   `INTERNAL_ERROR` 500.
4. **Idempotency** — existing idempotency suites remain green; error mapping
   changes do not bypass idempotency handling.
5. **Masking & output scope** — shared redaction keys and export masking tests
   assert no statutory/bank/payroll/identity/assessment/offer values leak;
   masked export cells are blank and sensitive columns are omitted without
   tokens.
6. **Concurrency & uniqueness** — registry maps uniqueness/conflict codes to
   documented 409/422; existing concurrency DB tests pass. `workflow.retryCompletions`
   now retries only instances carrying a `WORKFLOW_COMPLETION_FAILED` audit
   marker, so in-flight APPROVED completions are not double-completed.
7. **Time & state boundaries** — existing attendance/payroll/workflow state
   suites pass; stale version fields preserved.
8. **Audit & PII** — DB audit test confirms before/after snapshots redact all
   sensitive groups and no secret appears in stored JSON; logs are redacted.
9. **Calculation & invariants** — no calculation logic changed; existing
   calculation tests pass unchanged.
10. **Hygiene** — `tests/e2e` untouched by W7.1; DB tests use throwaway tenants
    and `withRollback`; full verification commands below exit 0 and `make test`
    is run twice; work committed on the slice branch. Tooling configs
    (`Makefile`, `package.json`, `vitest.config.ts`, `.gitignore`,
    `tests/unit/setup.ts`, `playwright.config.ts`) are identical to origin/main
    `c3c59a3ed3abcc794c7c45197ed98e0188bf67cb` (Vitest's main setup file,
    `maxWorkers: 6`, and extended hook timeout are preserved). The only W7.1
    test-enabling config addition is a named `nextConfig` export alongside the
    default export in `next.config.ts`, used by
    `tests/unit/security-headers.test.ts` to assert CSP/Permissions-Policy
    wiring and that build-time TypeScript checking remains enabled; it weakens
    nothing and no checks are skipped.

## Verification commands run

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
make test       # separate second stability run
make test-e2e   # Playwright against the test database and fresh production build
```

Results:

- `make db-start && make db-migrate && make db-seed && make lint && make test && npm run build`
  — exit 0; migrations/seed complete (100 permissions, 12 roles, 12 demo
  users), ESLint/i18n parity/Prettier/TypeScript clean (i18n parity: 2121 keys
  across en/id with no duplicate JSON keys, preserving all 2064 main keys plus
  W7.1 error keys), 99 test files / 912 tests passed on the rebased tree,
  production build completed with build-time TypeScript checking enabled.
- `make test` (second, separate stability run) — exit 0; 99 test files, 912
  tests passed on the rebased tree.
- `make test-e2e` — exit 0; 10 Playwright tests passed against the test
  database using the fresh production build.
- Runtime CSP/API check — `GET /login` 200, `GET /api/health` 200
  `{"status":"ok"}`, both with `Content-Security-Policy` and
  `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.
- `docs/hris/32-qa-preflight-checklist.md` — unchanged versus
  `c3c59a3ed3abcc794c7c45197ed98e0188bf67cb`.
- Final head SHA is reported in the delivery report after committing the
  slice branch.
