# W2.6 Attendance and leave UI — QA pre-flight evidence

This document records how Slice W2.6 (`w2-6-attendance-leave-ui`, rebased onto
base `02ba2dae725d65417b31b4d4b420892575d96fef`) satisfies the eleven items in
`docs/hris/32-qa-preflight-checklist.md`. `docs/hris/32` itself is untouched.

Verified slice changes are the W2.6 commits on branch
`w2-6-attendance-leave-ui`, rebased onto main base
`02ba2dae725d65417b31b4d4b420892575d96fef`. The final delivered branch tip SHA
is reported in the delivery handoff (a Git commit cannot embed the SHA of the
commit that contains it without a SHA-1 fixed point), matching the W6.A/W6.B
evidence convention.

## Scope delivered

- `/me/attendance` and `/me/attendance/corrections` — own check-in/out,
  today card, event fallback, history (permission-gated), own corrections.
- `/me/leave`, `/me/leave/new` — own quota/requests, request form with quota
  preview and attachment upload, cancel flow.
- `/attendance/exceptions` (plus link from `/attendance`), timezone-aware
  formatting on existing days/exceptions views.
- `/approvals` and `/approvals/[id]` — leave/attendance queue, linked entity
  detail for approve-only/delegated approvers, translated statuses/actions/
  step labels, decision forms and workflow timeline.
- Minimal UI actions in `src/lib/attendance/me-actions.ts` and
  `src/lib/attendance/leave-attachments.ts`; idempotent multipart route
  `POST /api/v1/leave/attachments`.
- Navigation entries, en/id i18n, loading/error boundaries, `/403` guards,
  accessible shadcn + `@x1nx3r/altics-react-icons` UI, semantic tokens, one
  `PageHeader` h1 per page.

## Checklist evidence

1. **Reachability & bypass paths**
   - `/me/attendance` and `/me/attendance/corrections` are reachable for own
     punch/correction without `hris.attendance.read`; history is only fetched
     and rendered with `hris.attendance.read` (`listOwnAttendanceDays` throws
     `FORBIDDEN_SCOPE` without it), and the leave quota summary is only fetched
     and rendered with `hris.leave.read` (sections omitted entirely otherwise).
   - `/me/leave` and its nav item require `hris.leave.read`; `/me/leave/new`
     requires `hris.leave.request`. Admin `/attendance` pages keep their
     permission gates.
   - `/approvals` requires an approve token; `/approvals/[id]` uses
     `getWorkflowInstance` visibility (requester, task assignee, active
     delegate, workflow config/audit) and `loadApprovalEntityDetail` allows
     entity detail only for workflow participants or matching read/approve
     tokens, so approve-only approvers work without exposing unrelated data.
   - UI actions call the same domain commands as the W2.2/W2.5 route handlers
     (`createCorrection`, `submitLeave`, `cancelLeave`, `decideLeave`,
     `decideCorrection`); the attachment route enforces
     `hris.leave.request` + own employee scope and is idempotent.

2. **Actor matrix**
   - Browser probes on the built app:
     - Seeded Finance (no Me tokens): direct `/me/attendance` 200 with today
       card/check-in UI; history and quota sections omitted; no `Saya` nav
       group.
     - `hris.self.read`-only actor: `Saya` shows Profile/Attendance/Payslips
       but not `Cuti saya`; `/me/leave` and `/me/leave/new` → `/403`;
       `/me/attendance` omits history/quota sections.
     - Employee: sees leave balances/requests and attendance history/quota.
     - Approve-only `LEAVE_HR_HEAD` actor (`hris.leave.approve` only, no
       leave/attendance read tokens): loads and decides leave approval details;
       correction approvals require `hris.attendance.correction.approve`
       (verified with that token granted to the probe approver), matching the
       seeded role presets in `docs/hris/02-identity-rbac.md` §4.
     - Delegated manager tasks (`hrd` delegate): listed and actionable in
       detail; decisions complete the workflow.
   - Existing unit/route suites cover cross-company, cross-tenant, OWN,
     DIRECT_REPORTS, HRD, auditor, read-only impersonation and service actors.

3. **Input & error contract**
   - Zod schemas validate forms/actions; route filters validate enums/dates
     before querying; domain errors map through `errors.*` /
     `attendance.errors.*` translations (no raw error codes in UI).
   - Attachment route returns the standard `{ error: { code, message,
requestId, fields } }` envelope: missing file/missing key/invalid form
     → `VALIDATION_FAILED` 422; over-limit → `VALIDATION_FAILED` 422 with
     `fields.file = "file_too_large"`; missing attachment on submit →
     `ATTACHMENT_REQUIRED` 422 surfaced via `FormAlert`.

4. **Idempotency**
   - Existing W2 routes accept `Idempotency-Key` header or body
     `client_request_id` (including DELETE); covered by
     `tests/unit/attendance-http.test.ts`,
     `tests/unit/leave-delete-idempotency.test.ts`,
     `tests/unit/leave-request-routes.test.ts`.
   - Punch UI sends both header and body key; leave actions pass
     `clientRequestId`; correction actions wrap `withIdempotency`.
   - `POST /api/v1/leave/attachments` requires header or body key, hashes
     file metadata/bytes (sha256), and uses `withIdempotency`; identical
     retries replay the same `documentId`, changed payloads return
     `IDEMPOTENCY_CONFLICT` 409.

5. **Masking & output scope**
   - Own attendance/leave helpers scope by `tenantId + own employeeId`;
     history/balances/requests enforce read tokens; approvals load entities
     only through workflow visibility + type token/participant checks;
     exceptions/days use scoped queries. No salary, bank, statutory or
     identity-only values are exposed by W2.6 views.

6. **Concurrency & uniqueness**
   - No schema changes; W2.6 reuses domain advisory locks/optimistic locks
     and unique constraints. Attachment upload idempotency uses the existing
     unique `(tenantId, scopeKey, key)` row; concurrent same-key calls replay
     one stored response.

7. **Time & state boundaries**
   - Attendance today card uses site timezone fallback company; approvals
     list/detail, exceptions and days format instants with company timezone
     and locale via `Intl.DateTimeFormat`; leave dates are calendar dates.
   - Workflow decisions call the existing engine; detail shows current step,
     tasks and actions; cancel/approval projections and day recomputation are
     covered by existing attendance/leave DB tests.

8. **Audit & PII**
   - Mutations audit through domain commands; attachment upload writes a
     `DOCUMENT_UPLOADED` audit snapshot through the shared
     `documentUploadAuditSnapshot` shape (`documentTypeCode`, `entityType`,
     `entityId`, `hasTitle`, `versionNumber`, `mimeType`, `sizeBytes`,
     `checksumSha256`) and omits `title`, `fileName` and `storageKey` so
     filenames cannot carry identity; covered by
     `tests/unit/attendance-attachment-audit.test.ts`. No secrets are logged;
     existing audit-redaction tests pass.

9. **Calculation & invariants**
   - Leave quota preview uses `computeLeaveDateCalculation` with per-year
     balances and balance enforcement only for types with `annualQuota`;
     quota cards use `computeAvailable`/`computeExpiring`; leave-calc tests
     cover available formula, rounding, accrual, carry-forward and expiry.

10. **Hygiene**
    - `tests/e2e` untouched; `docs/hris/32` untouched; no schema/migration
      edits; new unit tests live under `tests/unit`; the authorized extension
      of `tests/unit/navigation.test.ts` preserves main assertions (empty
      permissions → no Me group) and adds gate cases.
    - `next.config.ts` retains existing CSP/security headers, named
      `nextConfig` export, typed build and no `ignoreBuildErrors`; the only
      change is the authorized minimal `experimental.proxyClientMaxBodySize`
      addition (see below), and all other tooling configs match main.
    - Repeated `make test` leaves dev DB row counts identical; seeded
      STC/TCN rows remain untouched.

11. **UI runtime state**
    - Loading/error boundaries exist for every new route; every page uses one
      `PageHeader` h1; en/id catalogs are parity-checked; dialogs/form state
      reset on target changes; out-of-scope pages redirect `/403`; nav
      ordering/gating is covered by behavioral tests
      (`tests/unit/navigation.test.ts`,
      `tests/unit/attendance-navigation-w2-6.test.ts`).

## Attachment boundary (10 MB)

`DOCUMENTS.max_upload_mb` is seeded as 10 MB. Next 16's proxy default body
cap is 10 MB including multipart overhead, so a file at the documented limit
could not reach the route handler. `next.config.ts` adds only
`experimental.proxyClientMaxBodySize: "11mb"` (10 MB file limit + 1 MB
multipart/headroom). The route pre-checks `content-length` against
`10 MB + 64 KB` and returns `VALIDATION_FAILED` with
`fields.file = "file_too_large"`; the helper enforces the exact configured
`DOCUMENTS.max_upload_mb` limit on the decoded file bytes.

Probe-verified boundary evidence on the built app (including idempotent replay
and conflict):

- 10 MB file (exactly `10240 KB`, `10485760` bytes): **201** with `documentId`.
- 10 MB + 1 byte: **422** `VALIDATION_FAILED`, `fields.file = "file_too_large"`.
- `10500 KB`: **422** `VALIDATION_FAILED`, `fields.file = "file_too_large"`.
- 12 MB beyond proxy cap: **422** `VALIDATION_FAILED`,
  `fields.file = "file_too_large"`.
- Same upload idempotency key replays the same `documentId`; changed payload
  under the same key returns **409** `IDEMPOTENCY_CONFLICT`.
- No `413`, no `fields.body = "invalid_form_data"` at these boundaries.

## Gate evidence

- Exact command `make db-start && make db-migrate && make db-seed && make lint
&& make test && npm run build`: exit 0, 82s (lint, i18n parity 3005 keys,
  Prettier, typecheck, 113 test files / 1024 tests, production build green).
- Second `make test`: exit 0, 33s (113 files / 1024 tests); dev DB row counts
  identical before/after and seeded STC/TCN rows untouched.
- `make test-e2e`: exit 0, 28s (10 passed).
- Base commit: `02ba2dae725d65417b31b4d4b420892575d96fef`.
- Attachment boundary probes: exact 10MB file → 201 with `documentId`;
  10MB+1 → 422 `VALIDATION_FAILED` `fields.file=file_too_large`; 10500KB →
  422 `file_too_large`; 12MB beyond proxy cap → 422 `file_too_large` (no raw
  413 / `invalid_form_data`).
