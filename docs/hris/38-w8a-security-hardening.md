# W8.A Security & RBAC boundary hardening — evidence

- **Slice:** W8.A Security & RBAC boundary hardening
- **Branch:** `w8-a-security-boundary-hardening`
- **Base:** `main` `70e697ffe50dab65e0540c3ebc75940e88bb1f73`
- **Scope:** concrete exploit-oriented hardening across session/auth, CSRF/origin
  checks, CSP/security headers, exact-path proxy exemptions, route-level
  session/permission/tenant/company re-checks, client-supplied ID/role trust,
  rate limiting on auth/sensitive endpoints, signed download tokens/private
  storage access, mutating-route idempotency (including DELETE), and error
  envelope/internal-leak hygiene.
- **Protected files:** `docs/hris/32-qa-preflight-checklist.md` is untouched;
  `next.config.ts`, tooling configs and `tests/e2e/**` are identical to main.
  `src/messages/en.json` and `src/messages/id.json` are unchanged (3005 keys
  each, parity check green, no duplicates).
- This document records the W8.A pre-flight evidence. The delivered branch tip
  SHA is reported in the handoff (a commit cannot contain its own SHA).

## 1. Reachability & bypass paths

### Origin / CSRF gate

- `src/lib/platform/request-origin.ts` validates `Origin` against the request
  URL origin, `Host`/`X-Forwarded-Host`, and configured app origins
  (`BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `MANUS_PREVIEW_URL`). Malformed or
  `null` origins fail closed; `Sec-Fetch-Site` cross-site/same-site metadata is
  rejected for mutating requests.
- Enforced in three places so a path cannot route around it:
  1. `src/proxy.ts` rejects mutating `/api/*` requests (except Better Auth's
     own `/api/auth/*` which performs its own trusted-origin/CSRF checks) with
     the standard 403 `FORBIDDEN_SCOPE` envelope and `X-Request-Id`. The proxy
     uses the same `getRequestId`/`SAFE_REQUEST_ID_PATTERN` validation as route
     handlers (`src/lib/platform/request-id.ts`), so an unsafe incoming
     `x-request-id` (for example HTML/script payloads) is never reflected; a
     fresh `req_<ulid>` is generated instead.
  2. `src/lib/identity/session.ts` (`getSession`) rejects cross-origin
     `Origin` headers centrally for route handlers, Server Actions and
     candidate portal sessions.
  3. Every shared route idempotency helper calls
     `assertSameOriginRequest(request)`: hiring, leave, attendance, payroll,
     performance, people/org, employee, reporting and workflow helpers, plus
     the inline multipart key readers in `leave/attachments` and
     `employees/import`. This catches direct handler calls that bypass the
     proxy and rejects cross-origin requests before missing-key validation.
- Server-to-server/API callers without an `Origin` header keep working; same
  origin browser traffic and E2E flows (including preview origins through
  host/env match) keep working.

### Proxy exact-path exemptions

- `src/proxy.ts` now uses exact set membership for `PUBLIC_ROUTES` instead of
  prefix matching, so `/login/extra`, `/403/extra` and `//admin` are no longer
  exempt.
- Public portal pages/API patterns and `/api/v1/files/<token>` are anchored
  with restricted segments (`[A-Za-z0-9][A-Za-z0-9_-]{0,31}` tenant codes,
  bounded ULID/id segments and a bounded token segment), rejecting
  dot-segment/whitespace/wildcard tricks; `/api/internal/jobs/run` remains an
  exact-path exemption and enforces `x-internal-job-token` itself.
- Verified by `tests/unit/security-origin.test.ts` and the existing
  `tests/unit/proxy-internal.test.ts`.

### Session revocation, redirect safety and password-confirmation boundary

- `src/lib/identity/session.ts` now verifies the Better Auth session row in
  Postgres (`Session.id`, `userId`, `expiresAt`) in addition to the cookie
  cache through `isLiveSessionRecord` (`src/lib/identity/actor-core.ts`). A
  revoked/deleted session row fails closed immediately instead of remaining
  valid for the 5-minute cookie cache, while still requiring `UserStatus ACTIVE`.
- The pre-existing `hasRecentPasswordConfirmation()` helper has no sensitive
  caller in this slice (there is no account-deletion action in this
  boilerplate rework); a provisional signed-cookie variant was removed rather
  than left unreachable/inert. `confirmPasswordAction` keeps its reachable
  per-user rate limit (5/minute, `errors.RATE_LIMITED`).
- `safeNextPath` moved to `src/lib/auth/safe-next-path.ts` and rejects
  scheme-relative, backslash, control-character, traversal and repeated
  percent-encoded redirect tricks by decoding iteratively (bounded) until
  stable — covering `/%252f%252fevil.example`, `/%252e%252e//evil.example`,
  `/%2F%5Cevil.example`, `https:`, `javascript:` and `//` forms. Both the
  confirm-password action and the post-login redirect in
  `src/components/auth/login-form.tsx` now use the shared helper (login keeps
  its `/dashboard` fallback); the login form's old two-line local check that
  allowed `/\evil.example` was removed.

## 2. Actor matrix

Existing suites continue to cover the seeded/cross-company/cross-tenant/OWN/
DIRECT_REPORTS/HRD/auditor/service actor matrix for every module; W8.A probes
add the following boundary actors and fail-closed outcomes:

| Actor/probe                                                                                                 | Expected                                                                                                                          | Evidence                                                                              |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Cross-origin browser client (evil `Origin`) on mutating API route                                           | 403 `FORBIDDEN_SCOPE` envelope before any handler/idempotency work                                                                | `tests/unit/security-origin.test.ts` (helper, proxy, route-key helper, config route)  |
| Anonymous/non-browser API client (no `Origin`)                                                              | unchanged (401/422/redirect as before)                                                                                            | existing route suites, `tests/e2e`                                                    |
| Candidate account resolved through token-only principal paths                                               | denied (`resolveRequesterActor` returns null; document token actor throws `FORBIDDEN_SCOPE` via `assertInternalAccountType`)      | `tests/unit/w8a-token-boundary.test.ts`, `tests/unit/candidate-session-gate.test.ts`  |
| Suspended/inactive user with previously issued export token                                                 | denied (token principal inactive)                                                                                                 | `tests/unit/w8a-token-boundary.test.ts`                                               |
| Requester whose export/report permission was revoked after queueing                                         | denied `FORBIDDEN_SCOPE` on metadata, download token and token download                                                           | `tests/unit/w8a-token-boundary.test.ts`, existing `tests/unit/reporting-db.test.ts`   |
| Exported signed token for job A used against `/exports/B/download?token=A`                                  | 404 `NOT_FOUND` (token/job id mismatch)                                                                                           | `tests/unit/w8a-token-boundary.test.ts`                                               |
| Export job creator scope narrowed from company-1 to company-2 (reporting, legacy, signed token, processing) | denied `FORBIDDEN_SCOPE`; legacy null-scope snapshots denied to company-scoped actors                                             | `tests/unit/w8a-token-boundary.test.ts`, `tests/unit/reporting-db.test.ts`            |
| Revoked DB session (cookie cache still present)                                                             | `getSession` returns null -> 401/redirect                                                                                         | `isLiveSessionRecord` unit tests; `getSession` loads row on every request             |
| Repeated wrong password confirmation                                                                        | 6th attempt `errors.RATE_LIMITED`                                                                                                 | `tests/unit/w8a-auth-rate-limit.test.ts`                                              |
| Cross-tenant/cross-company/OWN/manager/HRD/auditor/read-only impersonation on routes                        | unchanged fail-closed behavior exercised by existing module suites; W8.A route idempotency tests preserve actor/self-scope checks | existing `tests/unit/*` route/DB suites + `tests/unit/w8a-idempotency-routes.test.ts` |

## 3. Tenant / company scope isolation

- Every existing in-scope lookup continues to filter by `tenantId` or call
  `assertTenant` immediately after loading by id (audited across `src/lib`
  `findUnique({ where: { id ... } })` sites; no unscoped detail lookup).
- Export job access is re-validated at download/token-download time. A
  requester no longer bypasses permission checks simply because
  `requestedBy === actor.userId`: `REPORTING` jobs require current
  `hris.report.export` + the report's view permission (+ `hris.export` for
  sensitive reports); legacy `PEOPLE_EXPORT` jobs require current
  `hris.bulk.export`. Every export job (reporting and legacy people) stores
  the requesting actor's company scope snapshot in the existing `filters` JSON
  under the reserved metadata key `__requestedCompanyIds` (no schema or
  database changes); filter validation/query/render/summary paths strip or ignore the
  key. Download, metadata, token issuance, signed-token download and export
  processing call `assertExportJobCompanyScope`
  (`src/lib/reporting/export-scope.ts`), which re-checks both the job's
  `filters.companyId` and the creator-scope snapshot against the actor's
  **current** `companyIds`. Narrowing scope from company-1 to company-2 denies
  reporting downloads/tokens/processing, legacy people downloads/processing
  and legacy snapshot-less jobs for company-scoped actors with
  `FORBIDDEN_SCOPE`; tenant/group-wide actors remain provably in scope.
- Document download tokens re-check the current DB user (`ACTIVE`, same tenant),
  account type, `hris.document.read` and employee/company scope before reading
  storage; signed export tokens now also reject candidate accounts
  (`src/lib/documents/download.ts`, `src/lib/people/import-actor.ts`).
- Storage remains confined to the private `UPLOAD_DIR` adapter with existing
  traversal/symlink-prefix guards (`src/lib/documents/storage.ts`).
- Client-supplied `companyId`/`roleId`/`accountType` inputs remain validated
  against tenant/scope (existing tests), and no route consumes a client
  `tenantId`; actor tenant is derived from the session.

## 4. Idempotency coverage

The mutating-route scan now finds zero POST/PATCH/PUT/DELETE handlers without
`Idempotency-Key` header or body `client_request_id` handling (including the
internal job runner). W8.A closes the previously uncovered routes and fixes
DELETE body-key handling:

| Route                                        | Change                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/config`                        | requires key, strips `client_request_id`, wraps `setConfig(actor, input, tx)` in `withIdempotency` (scope `POST /api/v1/config`)                                                                                                                                                                                         |
| `POST /api/v1/documents`                     | multipart/JSON `client_request_id` parsed; key required; request hash includes SHA-256 file digest; wraps `createDocument(..., tx)`                                                                                                                                                                                      |
| `POST /api/v1/documents/[id]/archive`        | optional body key; wraps `archiveDocument(..., tx)`                                                                                                                                                                                                                                                                      |
| `POST /api/v1/documents/[id]/versions`       | upload `client_request_id` supported; digest in hash; wraps `addDocumentVersion(..., tx)`                                                                                                                                                                                                                                |
| `POST /api/v1/documents/[id]/download-token` | body/header key required; wraps `createDownloadToken(..., tx)`                                                                                                                                                                                                                                                           |
| `POST /api/v1/notification-templates`        | key required; wraps `upsertTemplate(..., tx)`                                                                                                                                                                                                                                                                            |
| `POST /api/v1/notifications`                 | key required after manage permission; wraps `notify(..., tx)`                                                                                                                                                                                                                                                            |
| `POST /api/v1/notifications/[id]/read`       | optional body key; wraps `markNotificationRead(..., tx)`                                                                                                                                                                                                                                                                 |
| `POST /api/v1/notifications/read-all`        | optional body key; wraps `markAllNotificationsRead(actor, tx)`                                                                                                                                                                                                                                                           |
| `PATCH /api/v1/employees/[employeeId]`       | header/body key required; HR and self-service branches both wrapped with tx                                                                                                                                                                                                                                              |
| `DELETE /api/v1/delegations/[id]`            | now reads optional JSON body so body `client_request_id` works for DELETE as well as header                                                                                                                                                                                                                              |
| `POST /api/internal/jobs/run`                | token-validated runner now requires `Idempotency-Key` or body `client_request_id`, hashes the non-key payload and wraps `runDueJobs()` in `withIdempotency` (scope `POST /api/internal/jobs/run`); replay returns the stored run summary without re-invoking jobs and changed payload returns 409 `IDEMPOTENCY_CONFLICT` |

- All other DELETE routes (`attendance/geofences`, `attendance/schedules`,
  `attendance/shifts`, `leave/types`, `onboarding-templates`,
  `report-views/[viewId]`, `reports/[key]/views/[viewId]`) already read their
  optional body and pass header-or-body key to the shared idempotency wrapper.
- `tests/unit/w8a-idempotency-routes.test.ts` exercises every changed route
  for: missing key -> 422 `VALIDATION_FAILED` with
  `{ idempotencyKey: "required", client_request_id: "required" }`; header key
  accepted with the route's scope key and 64-hex request hash; body
  `client_request_id` accepted; identical replay returns the stored response
  and executes the command once; changed payload (config value change or file
  byte change) returns 409 `IDEMPOTENCY_CONFLICT`; cross-origin returns 403
  before idempotency; self-service employee scope denial still 403; DELETE
  body key accepted.
- File upload UI callers (`src/components/people/document-dialogs.tsx`,
  `src/components/payroll/download-payslip-document-button.tsx`) send an
  `Idempotency-Key` header so the new requirements do not break interactive
  downloads/uploads.
- Existing W2/W4/W5/W6/W7.1 idempotency suites remain green.

## 5. Error envelope & no internal leaks

- All route responses continue to use `{ error: { code, message, requestId,
fields? } }` with `X-Request-Id`; the proxy cross-origin rejection uses the
  same envelope. `GET /api/health` now returns `X-Request-Id` on success and
  the standard `{ error: { code: "INTERNAL_ERROR", message, requestId } }`
  503 envelope on database failure (logged only through redacted
  `logUnexpectedError`; no raw error/path details).
- Untrusted `x-request-id` values are only echoed if they match a safe bounded
  charset (`^[A-Za-z0-9._:-]{1,128}$`), otherwise a fresh `req_<ulid>` is
  generated (`src/lib/platform/errors.ts`).
- Import job row errors no longer persist raw driver/Prisma/storage messages
  (SQL, paths, parameters) into API-visible job records:
  `toRowError` maps unknown errors to `INTERNAL_ERROR` / `Internal server
error.`, and storage read failures use the fixed `Import file is unavailable.`
  message (`src/lib/people/import.ts`).
- Notification delivery failures only persist short machine codes matching
  `^[a-z][a-z0-9_]{0,63}$` (e.g. `smtp_not_configured`,
  `recipient_unavailable`) and map anything else to `delivery_failed`, so SMTP
  errors/recipient addresses are not stored and returned by the notifications
  API (`src/lib/notifications/notify.ts`). Existing notification tests for
  known codes remain green.
- Unexpected errors still log only redacted context via `logUnexpectedError`
  and return generic `INTERNAL_ERROR` 500.
- Prototype keys (`__proto__`, `constructor`, `prototype`) are rejected with
  422 `VALIDATION_FAILED` (`{ <key>: "invalid_key" }`) in all shared JSON body
  readers (documents, leave, hiring, payroll, performance, employee, reporting,
  workflow, onboarding, attendance optional body). `readJsonObject` from
  `src/lib/platform/request-body.ts` is wired into `POST /api/v1/config` (the
  optional variant is used by body-less mutation routes), so the shared body
  helpers have live callers. Attendance event ingestion
  intentionally retains its existing W2.2 idempotency behavior for an own
  `__proto__` key (the payload difference hashes to `IDEMPOTENCY_CONFLICT`
  409 and the command never merges the body object), preserving the existing
  test contract.

## 6. Security headers & CSP

- `src/lib/platform/security-headers.ts` adds:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
    (production only),
  - `Cross-Origin-Opener-Policy: same-origin`,
  - `Cross-Origin-Resource-Policy: same-origin`,
  - `X-DNS-Prefetch-Control: off`,
  - CSP directive `upgrade-insecure-requests` (production only).
- Existing CSP directives (`object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`, `frame-ancestors 'self'`, dev-only `unsafe-eval`/ws)
  and `Permissions-Policy` (`camera=(self), geolocation=(self), microphone=()`)
  are preserved; `next.config.ts` still wires `securityHeaders` for `/(.*)`
  and remains byte-identical to main. Build-time TypeScript checking remains
  enabled (`ignoreBuildErrors` not set).
- Covered by `tests/unit/security-headers.test.ts`.

## 7. Rate limiting on auth & sensitive endpoints

- Better Auth rate limiting remains enabled in non-test/non-E2E environments
  with its default special rules for sign-in/sign-up/change-password/
  change-email (3/10s) and password-reset/verification (3/60s) plus the global
  20/60s window.
- Shared limiter moved to `src/lib/platform/rate-limit.ts` (re-exported by
  `src/lib/hiring/rate-limit.ts` so existing imports/tests keep working) with
  the existing trusted-proxy client key logic and `RATE_LIMITED` 429 envelope
  (`fields.retryAfterSeconds`).
- New actor-scoped limits (60/min unless noted) on sensitive mutating routes:
  document upload/archive/version/download-token, notification send/read/
  read-all, employee profile patch, employee import/export, leave attachment
  upload, report/export request + export download-token, notifications;
  verified-token limits (120/min) on signed file downloads and export token
  downloads, keyed by token fingerprint, plus actor-scoped limits for
  authenticated export downloads. `authorizeExportDownloadToken` performs the
  complete signed-token validation and authorization (HMAC/shape/expiry, job
  binding, tenant match, active principal, current permissions and current
  company filter/snapshot scope) before the limiter; only after authorization
  does `enforceTokenRateLimit` run, followed by
  `completeAuthorizedExportDownload` (storage read + audit). Invalid-signature,
  invalid-job-binding, invalid-tenant and out-of-scope tokens therefore cannot
  exhaust the valid token bucket; only repeated use of the same authorized
  token is limited. The internal job runner validates `x-internal-job-token` before
  applying its 120/min limiter, so wrong-token sprays return 401 without
  consuming the bucket and a legitimate token still succeeds after 120
  bad-token probes. Public portal rates stay scoped by canonical tenant code
  and route.
- `confirmPasswordAction` is limited to 5 attempts/minute per session user.
- Covered by `tests/unit/w8a-auth-rate-limit.test.ts` and existing
  `tests/unit/hiring-rate-limit.test.ts`.

## 8. Audit & PII

- No new audit snapshots add sensitive fields; audit redaction from W7.1 is
  unchanged. Existing audit paths for document access/download, export
  request/completion/download and role/user changes remain tenant/company
  scoped and append-only.
- Export/download permission re-checks do not expose job data before the check
  (token signature/expiry -> job lookup/tenant match -> current permission ->
  scope -> storage read -> audit write).
- Internal error text sanitization prevents PII/SQL/paths from entering
  API-visible import/notification records.
- No new console error paths were added.

## 9. Tests & probes

New/updated unit coverage in `tests/unit` (E2E is QA-owned and untouched):

- `security-origin.test.ts` — trusted-origin helper matrix, `assertSameOriginRequest`
  throw/allow, proxy 403 envelope, unsafe `x-request-id` non-reflection,
  same-origin pass-through, exact public route redirects, malformed portal
  segment rejection.
- `safe-next-path.test.ts` — `safeNextPath` open-redirect cases covering
  `/\evil.example`, `/%2F%5Cevil.example`, `https:`, `javascript:`, `//`,
  `/%252f%252f...`, `/%252e%252e//...`, traversal and fallback behavior.
- `w8a-idempotency-routes.test.ts` — all 10 newly covered mutating routes:
  missing header/body key 422, header key accepted with scope/hash, body
  `client_request_id` accepted, replay without re-executing command, 409
  `IDEMPOTENCY_CONFLICT` on changed payload, cross-origin 403, self-scope
  enforcement, DELETE body key, prototype-key rejection.
- `w8a-token-boundary.test.ts` — signed export token permission re-check
  (allowed/revoked), expected job id mismatch, candidate/inactive requester
  denial, live session row validation, matching company-filter download
  allowed, and narrowed requester company scope denying both signed-token
  download and token issuance with `FORBIDDEN_SCOPE`.
- `reporting-db.test.ts` — DB rollback tests for the
  `__requestedCompanyIds` filters snapshot: narrowed scope denies report
  download, token issuance and processing; legacy people export
  download/processing denied after narrowing; legacy snapshot-less job denied
  to company-scoped actors; unchanged authorized report/legacy flows still
  succeed.
- `w8a-health.test.ts` — `/api/health` database failure returns the standard
  503 `INTERNAL_ERROR` envelope with no raw error/path details.
- `w8a-auth-rate-limit.test.ts` — password confirmation attempt limit.
- `w8a-internal-jobs.test.ts` — 120 wrong-token probes all return 401 and a
  subsequent valid internal token still returns 200 (shared bucket not
  exhaustible by attackers); missing key returns 422; body `client_request_id`
  accepted; replay returns the stored summary without invoking `runDueJobs`
  again; changed payload under the same key returns 409 `IDEMPOTENCY_CONFLICT`.
  Operator contract: send `Idempotency-Key` header or body
  `client_request_id`; the payload signature is the SHA-256 of the JSON body
  with `client_request_id` removed; the IdempotencyKey row is stored under
  scope `POST /api/internal/jobs/run` for 24 hours; missing key -> 422
  `VALIDATION_FAILED`; identical same-key retry replays the stored run summary
  without invoking `runDueJobs`; changed payload under the same key -> 409
  `IDEMPOTENCY_CONFLICT`. Cron callers should reuse the same key when retrying
  one scheduled trigger and use a fresh key for the next tick.
- `w8a-download-rate-limit.test.ts` — 120 invalid token requests to
  `/api/v1/files/[token]` and `/api/v1/exports/[id]/download?token=...` all
  return 401 and a valid signed token still downloads 200; 120 invalid-tenant/
  out-of-scope export tokens all return 403 without consuming the valid token
  bucket on either route; repeated valid downloads remain per-token
  rate-limited (121st -> 429 `RATE_LIMITED` with `retryAfterSeconds`).
- `attendance-navigation-w2-6.test.ts` — live-clock self-service probe now
  freezes `Date` at a fixed Asia/Jakarta instant so the hardcoded
  `2026-12-25` expectations stay clock-stable across day rollovers (audited the
  W2.6 date tests; other `2026-12-25` fixtures pass explicit `now` values).
- `security-headers.test.ts` — added HSTS/COOP/CORP/DNS-prefetch/CSP
  upgrade-insecure-requests prod/dev assertions.

Exact verification command (run from repository root):

```sh
make db-start && make db-migrate && make db-seed && make lint && make test && npm run build
```

Results:

- Exit code `0`. `make lint` (ESLint, i18n 3005 keys en/id, Prettier,
  `tsc --noEmit`), `make test` (121 files / 1065 tests) and `npm run build`
  (compile + TypeScript + static generation) all green. The first full gate
  run measured 265s; a final confirmation run after the last edits also exited
  `0` (the shared host had load average >20 during that run, so wall time was
  longer while the same checks passed).
- `make test` second run: exit `0`, identical test counts; dev DB snapshot
  across all 87 public tables identical before/after (including seeded rows:
  tenants `STC`/`TCN` present, 5 companies, 12 users).
- `make test-e2e`: exit `0`; 10/10 Playwright tests passed.

Protected-file checks:

- `git diff --name-only 70e697ffe50dab65e0540c3ebc75940e88bb1f73 -- docs/hris/32-qa-preflight-checklist.md next.config.ts package.json package-lock.json eslint.config.mjs .prettierrc .prettierignore vitest.config.ts playwright.config.ts tsconfig.json tests/e2e` -> empty.
- `npm run check:i18n` -> `i18n OK: 3005 keys across en, id.` with no duplicate keys.
