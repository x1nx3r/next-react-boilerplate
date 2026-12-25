import { ulid } from "ulid";

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

/** Returns a bounded safe request id or null when the value is unsafe. */
function sanitizeRequestId(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!SAFE_REQUEST_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function getRequestId(request?: Request): string {
  const header = sanitizeRequestId(request?.headers.get("x-request-id"));
  if (header) return header;
  return `req_${ulid()}`;
}
