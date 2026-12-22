import { Prisma } from "@/generated/prisma/client";

export type JsonInputValue = Prisma.InputJsonValue | typeof Prisma.JsonNull;

function sanitizeJson(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined ? null : sanitizeJson(item),
    );
  }
  if (typeof value === "object") {
    const maybeToJson = value as { toJSON?: () => unknown };
    if (typeof maybeToJson.toJSON === "function") {
      return sanitizeJson(maybeToJson.toJSON());
    }
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (item === undefined) continue;
      result[key] = sanitizeJson(item);
    }
    return result;
  }
  return String(value);
}

/** Converts an arbitrary value into a JSON-safe Prisma input (null -> JSON null). */
export function toJsonValue(value: unknown): JsonInputValue {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return sanitizeJson(value) as Prisma.InputJsonValue;
}
