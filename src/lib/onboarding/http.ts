import { domainError } from "@/lib/platform/errors";
import { assertSafeJsonObjectKeys } from "@/lib/platform/request-body";

export function stripClientRequestId(
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(body, "client_request_id")) {
    return body;
  }
  const rest = { ...body };
  delete rest.client_request_id;
  return rest;
}

/** Reads a JSON object body when present; an empty body yields {}. */
export async function readOptionalJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  const record = parsed as Record<string, unknown>;
  assertSafeJsonObjectKeys(record);
  return record;
}
