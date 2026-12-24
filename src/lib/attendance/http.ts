import { domainError } from "@/lib/platform/errors";

export function parseActiveParam(url: URL): boolean | undefined {
  const value = url.searchParams.get("active");
  if (value === null || value.trim() === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw domainError("VALIDATION_FAILED", { active: "invalid_value" });
}

export function parseOptionalQueryId(
  url: URL,
  name: string,
): string | undefined {
  const value = url.searchParams.get(name)?.trim();
  return value && value.length > 0 ? value : undefined;
}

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
  return parsed as Record<string, unknown>;
}
