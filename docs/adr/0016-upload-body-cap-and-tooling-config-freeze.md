# 0016 — Upload boundary, proxy body-cap exception and frozen tooling configs

- Status: accepted
- Date: 2026-12-25

## Context

The delivered HRIS exposes document and leave-attachment uploads capped by
`DOCUMENTS.max_upload_mb` (seeded 10 MB). Next.js 16 limits proxied request
bodies to 10 MB by default, including multipart overhead, so a file at the
documented 10 MB limit could not reach the route handler. Parallel slice
branches also drifted tooling configuration (`package.json`, TypeScript,
ESLint, Vitest/Playwright, `next.config.ts`) while hardening slices ran.

## Decision

- Keep `DOCUMENTS.max_upload_mb` at 10 MB (configurable per tenant/company)
  and enforce the decoded file size in the upload helpers.
- Add exactly one tooling-config exception: `next.config.ts` sets
  `experimental.proxyClientMaxBodySize: "11mb"` (10 MB file + 1 MB multipart
  headroom). The leave attachment route additionally pre-checks
  `content-length` against `10 MB + 64 KB` and returns `VALIDATION_FAILED` with
  `fields.file = "file_too_large"`; document/import helpers enforce the exact
  configured limit.
- Keep all other tooling configurations identical to main for the W7.1/W8.E
  hardening slices (no hidden build suppressions or test weakening); CSP and
  security headers remain enforced in `next.config.ts`.

## Consequences

- A 10 MB attachment works end to end through the Next proxy while oversized
  requests fail closed with a typed validation error instead of a proxy error.
- If the proxy cap is lowered or `max_upload_mb` is raised, update both values
  together (see `docs/hris/37-w2-6-preflight-evidence.md` and
  `docs/hris/40-ops-runbook.md`).
- The exception is deliberate and recorded for review; tooling diffs outside
  documentation/code changes remain a review flag.
