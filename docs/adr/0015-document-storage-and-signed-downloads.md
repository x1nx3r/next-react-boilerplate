# 0015 — Document storage adapter and signed downloads

- Status: accepted
- Date: 2026-12-22

## Context

Documents (employee files, contracts, attendance photos, payslips, exports,
offer letters) must never be served from a public URL and access must be
re-authorized at request time. The pack assumes object storage with signed
URLs; this environment has no object store.

## Decision

- A `StorageAdapter` interface (`put`, `get`, `delete`) with a local
  filesystem default under `UPLOAD_DIR` (git-ignored). An S3-compatible
  adapter can be added without touching callers.
- Files are downloaded through `/api/v1/files/<token>` where the token is an
  HMAC-signed payload (`documentVersionId`, `expiresAt`, `userId`, `tenantId`)
  valid for 5 minutes. Download re-checks tenant and permission, then writes
  a `DOCUMENT_ACCESSED` audit row for sensitive document types.
- `Document` metadata lives in the database; `DocumentVersion` rows hold
  checksum, mime, size and `storageKey`; versions are immutable and old
  versions are superseded, never deleted.
- Uploads are capped by `DOCUMENTS.max_upload_mb` and a MIME allowlist.
- Export artifacts use the same adapter and token mechanism with expiry from
  `DOCUMENTS.export_retention_hours`.

## Consequences

- Local development works with no cloud configuration.
- The signed-token mechanism preserves the pack's security requirements
  (short TTL, re-authorization, audited access) without URL signing from a
  storage provider.
