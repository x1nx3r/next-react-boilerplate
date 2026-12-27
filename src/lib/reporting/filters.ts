import type { FilterInput, ReportDefinition } from "@/lib/reporting/types";
import { domainError } from "@/lib/platform/errors";
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const NUMERIC_FILTER_KEYS = new Set([
  "year",
  "periodYear",
  "expiringWithinDays",
  "withinDays",
  "limit",
]);
const MAX_RANGE_DAYS = 366;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_RANGE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["from", "to"],
  ["startDate", "endDate"],
  ["dateFrom", "dateTo"],
];
function parseDateValue(value: string, field: string): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === trimmed
    ) {
      return parsed;
    }
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}
/**
 * Validates and normalizes report filters against a definition: rejects
 * prototype keys and non-scalar values (VALIDATION_FAILED), unknown filters
 * (FILTER_NOT_ALLOWED 422), bad numeric/date values and reversed or oversized
 * date ranges (RANGE_TOO_LARGE 422). Empty strings are dropped.
 */
export function normalizeReportFilters(
  definition: Pick<ReportDefinition, "filters">,
  raw: unknown,
): FilterInput {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw domainError("VALIDATION_FAILED", { filters: "must_be_an_object" });
  }
  const source = raw as Record<string, unknown>;
  const allowed = new Set(definition.filters);
  const normalized: FilterInput = {};
  for (const key of Object.keys(source)) {
    if (PROTOTYPE_KEYS.has(key)) {
      throw domainError("VALIDATION_FAILED", { [key]: "invalid_key" });
    }
    const value = source[key];
    if (value === undefined || value === null) continue;
    if (
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      throw domainError("VALIDATION_FAILED", {
        [key]: "must_be_scalar",
      });
    }
    if (!allowed.has(key)) {
      throw domainError("FILTER_NOT_ALLOWED", { [key]: "filter_not_allowed" });
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length === 0) continue;
      normalized[key] = trimmed;
    } else {
      normalized[key] = value;
    }
  }
  for (const key of NUMERIC_FILTER_KEYS) {
    if (!(key in normalized)) continue;
    const value = normalized[key];
    const text = String(value).trim();
    if (!/^-?\d+$/.test(text)) {
      throw domainError("VALIDATION_FAILED", { [key]: "invalid_integer" });
    }
    const parsed = Number(text);
    if (!Number.isSafeInteger(parsed)) {
      throw domainError("VALIDATION_FAILED", { [key]: "invalid_integer" });
    }
    normalized[key] = parsed;
  }
  for (const [fromKey, toKey] of DATE_RANGE_PAIRS) {
    const fromRaw = normalized[fromKey];
    const toRaw = normalized[toKey];
    if (fromRaw === undefined && toRaw === undefined) continue;
    const from =
      fromRaw !== undefined
        ? parseDateValue(String(fromRaw), fromKey)
        : undefined;
    const to =
      toRaw !== undefined ? parseDateValue(String(toRaw), toKey) : undefined;
    if (from && to) {
      if (from.getTime() > to.getTime()) {
        throw domainError("VALIDATION_FAILED", {
          [toKey]: "must_be_on_or_after_from",
        });
      }
      const span = Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY);
      if (span > MAX_RANGE_DAYS) {
        throw domainError("RANGE_TOO_LARGE", {
          [toKey]: "range_exceeds_366_days",
        });
      }
    }
  }
  return normalized;
}
export function parseReportFormat(raw: unknown): "XLSX" | "HTML" {
  const value =
    typeof raw === "string" && raw.trim().length > 0
      ? raw.trim().toUpperCase()
      : "XLSX";
  if (value !== "XLSX" && value !== "HTML") {
    throw domainError(
      "EXPORT_FORMAT_UNSUPPORTED",
      { format: "format_unsupported" },
      "Only XLSX and HTML exports are supported.",
    );
  }
  return value;
}
