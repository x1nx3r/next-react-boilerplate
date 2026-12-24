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
