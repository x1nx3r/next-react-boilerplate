import { domainError } from "@/lib/platform/errors";

const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function assertSafeJsonObjectKeys(
  record: Record<string, unknown>,
): void {
  for (const key of Object.keys(record)) {
    if (PROTOTYPE_KEYS.has(key)) {
      throw domainError("VALIDATION_FAILED", { [key]: "invalid_key" });
    }
  }
}

function parseJsonObject(text: string): Record<string, unknown> {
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

/** Reads a required JSON object body and rejects prototype keys. */
export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { body: "required" });
  }
  return parseJsonObject(text);
}

/**
 * Reads an optional JSON object body: an empty body yields {}, any non-empty
 * invalid JSON or prototype key is VALIDATION_FAILED.
 */
export async function readOptionalJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) return {};
  return parseJsonObject(text);
}
