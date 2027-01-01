import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { sharedActionErrorKey } from "@/lib/platform/error-message-keys";
import {
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_MAX_PAGE_SIZE,
} from "@/lib/reporting/pagination";
import type { ReportCatalogEntry, ReportColumn } from "@/lib/reporting/types";
import { buildTableHref } from "@/lib/table/pagination";
export type TranslateFn = (
  key: string,
  values?: Record<string, string | number>,
) => string;
export type SearchParamValue = string | string[] | undefined;
export type ReportFilterValues = Record<string, string | number | boolean>;
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const DATE_FILTER_KEYS = new Set([
  "from",
  "to",
  "startDate",
  "endDate",
  "dateFrom",
  "dateTo",
  "date",
  "asOfDate",
]);
const NUMBER_FILTER_KEYS = new Set([
  "year",
  "periodYear",
  "expiringWithinDays",
  "withinDays",
  "limit",
]);
const REPORTING_ERROR_CODES = new Set([
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "CONFLICT_STATE",
  "IDEMPOTENCY_CONFLICT",
  "REPORT_NOT_FOUND",
  "FILTER_NOT_ALLOWED",
  "RANGE_TOO_LARGE",
  "REPORT_VIEW_CONFLICT",
  "EXPORT_FORMAT_UNSUPPORTED",
  "EXPORT_NOT_READY",
  "URL_EXPIRED",
]);
export function stripReportsPrefix(key: string): string {
  return key.startsWith("reports.") ? key.slice("reports.".length) : key;
}
function isPrototypeKey(key: string): boolean {
  return PROTOTYPE_KEYS.has(key);
}
export function filterInputType(key: string): "date" | "number" | "text" {
  if (DATE_FILTER_KEYS.has(key)) return "date";
  if (NUMBER_FILTER_KEYS.has(key)) return "number";
  return "text";
}
function readFirst(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
/**
 * Parses report filters from page search params: supports the `view` param,
 * a JSON `filters` param (parity with the API) and scalar query keys. Bad JSON
 * and prototype keys never reach the reporting command; they surface as
 * VALIDATION_FAILED for an inline alert.
 */
export function parseReportFiltersFromSearchParams(
  params: Record<string, SearchParamValue>,
): {
  filters: Record<string, string>;
  viewId: string | null;
  error: string | null;
} {
  const filters: Record<string, string> = {};
  let viewId: string | null = null;
  let error: string | null = null;
  for (const key of Object.keys(params)) {
    const raw = readFirst(params[key]);
    if (raw === undefined) continue;
    if (key === "view") {
      const trimmed = raw.trim();
      viewId = trimmed.length > 0 ? trimmed : null;
      continue;
    }
    if (key === "page" || key === "pageSize") continue;
    if (key === "sort" || key.startsWith("f.")) continue;
    if (isPrototypeKey(key)) {
      error = "VALIDATION_FAILED";
      continue;
    }
    if (key === "filters") {
      if (raw.trim().length === 0) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        error = "VALIDATION_FAILED";
        continue;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        error = "VALIDATION_FAILED";
        continue;
      }
      for (const [nestedKey, nestedValue] of Object.entries(
        parsed as Record<string, unknown>,
      )) {
        if (isPrototypeKey(nestedKey)) {
          error = "VALIDATION_FAILED";
          continue;
        }
        if (
          typeof nestedValue === "string" ||
          typeof nestedValue === "number" ||
          typeof nestedValue === "boolean"
        ) {
          const text = String(nestedValue).trim();
          if (text.length > 0) filters[nestedKey] = text;
        } else if (nestedValue !== null && nestedValue !== undefined) {
          error = "VALIDATION_FAILED";
        }
      }
      continue;
    }
    const value = raw.trim();
    if (value.length > 0) filters[key] = value;
  }
  return { filters, viewId, error };
}
/** Coerces stored saved-view filters into scalar form values for the page. */
export function coerceFilterRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isPrototypeKey(key)) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      const text = String(value).trim();
      if (text.length > 0) result[key] = text;
    }
  }
  return result;
}
/** Filters safe to hand from a Server Component to a Client Component. */
export function sanitizeFiltersForClient(raw: unknown): ReportFilterValues {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: ReportFilterValues = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isPrototypeKey(key)) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      if (typeof value === "string" && value.trim().length === 0) continue;
      result[key] = value;
    }
  }
  return result;
}
export function reportHref(reportKey: string): string {
  return `/reports/${encodeURIComponent(reportKey)}`;
}
export function reportViewHref(reportKey: string, viewId: string): string {
  return `${reportHref(reportKey)}?view=${encodeURIComponent(viewId)}`;
}
export function parseReportPageFromSearchParams(
  params: Record<string, SearchParamValue>,
): { page: number; error: string | null } {
  const raw = readFirst(params.page);
  if (raw === undefined || raw.trim().length === 0) {
    return { page: 1, error: null };
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { page: 1, error: "VALIDATION_FAILED" };
  }
  const page = Number(trimmed);
  if (!Number.isSafeInteger(page) || page < 1) {
    return { page: 1, error: "VALIDATION_FAILED" };
  }
  return { page, error: null };
}
export function parseReportPageSizeFromSearchParams(
  params: Record<string, SearchParamValue>,
): { pageSize: number; error: string | null } {
  const raw = readFirst(params.pageSize);
  if (raw === undefined || raw.trim().length === 0) {
    return { pageSize: REPORT_DEFAULT_PAGE_SIZE, error: null };
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { pageSize: REPORT_DEFAULT_PAGE_SIZE, error: "VALIDATION_FAILED" };
  }
  const pageSize = Number(trimmed);
  if (
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > REPORT_MAX_PAGE_SIZE
  ) {
    return { pageSize: REPORT_DEFAULT_PAGE_SIZE, error: "VALIDATION_FAILED" };
  }
  return { pageSize, error: null };
}
export function reportPageHref(
  reportKey: string,
  filters: Record<string, string | number | boolean>,
  viewId?: string | null,
  page = 1,
  tableParams?: URLSearchParams,
  pageSize?: number,
): string {
  const search = new URLSearchParams();
  if (viewId) search.set("view", viewId);
  for (const key of Object.keys(filters).sort()) {
    if (
      isPrototypeKey(key) ||
      key === "view" ||
      key === "page" ||
      key === "pageSize"
    ) {
      continue;
    }
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim().length === 0) continue;
    search.set(key, String(value));
  }
  if (tableParams) {
    for (const [key, value] of tableParams.entries()) {
      if (key === "view" || key === "page" || key === "pageSize") continue;
      search.append(key, value);
    }
  }
  const validPageSize =
    pageSize !== undefined && pageSize >= 1 && pageSize <= REPORT_MAX_PAGE_SIZE
      ? pageSize
      : undefined;
  return buildTableHref({
    basePath: reportHref(reportKey),
    baseSearch: search,
    pageSize: validPageSize,
    defaultPageSize: REPORT_DEFAULT_PAGE_SIZE,
    page,
  });
}
export function groupCatalogByModule(
  entries: readonly ReportCatalogEntry[],
): Array<{ module: string; entries: ReportCatalogEntry[] }> {
  const groups = new Map<string, ReportCatalogEntry[]>();
  for (const entry of entries) {
    const existing = groups.get(entry.ownerModule);
    if (existing) existing.push(entry);
    else groups.set(entry.ownerModule, [entry]);
  }
  return [...groups.entries()].map(([module, moduleEntries]) => ({
    module,
    entries: moduleEntries,
  }));
}
function columnLabelKey(column: Pick<ReportColumn, "label">): string {
  return stripReportsPrefix(column.label);
}
export function isMaskedField(
  maskedFields: readonly string[],
  key: string,
): boolean {
  return maskedFields.includes(key);
}
/**
 * A cell is masked only when the backend returned no value for a field listed
 * in `maskedFields`; rows where the same field is visible (for example the
 * viewer's own record) keep their value.
 */
export function isMaskedCellValue(
  value: unknown,
  key: string,
  maskedFields: readonly string[],
): boolean {
  return (
    isMaskedField(maskedFields, key) && formatCellValue(value).length === 0
  );
}
export function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
export function formatDateTime(
  value: string | null | undefined,
  locale: string,
  timeZone?: string,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const resolvedTimeZone = timeZone?.trim() || APP_TIME_ZONE;
  try {
    return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: resolvedTimeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: APP_TIME_ZONE,
    }).format(date);
  }
}
export function resolveReportingActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.")) return code;
  const shared = sharedActionErrorKey(code);
  if (shared) return shared;
  if (REPORTING_ERROR_CODES.has(code)) return `errors.${code}`;
  return "errors.unexpected";
}
export function isExportExpired(
  artifactExpiresAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!artifactExpiresAt) return false;
  const expires = Date.parse(artifactExpiresAt);
  return !Number.isNaN(expires) && expires <= now;
}
export function exportStatusKey(
  status: string,
  artifactExpiresAt?: string | null,
  now: number = Date.now(),
): string {
  if (status === "DONE" && isExportExpired(artifactExpiresAt, now)) {
    return "EXPIRED";
  }
  return status;
}
export function exportStatusBadgeVariant(
  statusKey: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (statusKey === "DONE") return "default";
  if (statusKey === "FAILED" || statusKey === "EXPIRED") return "destructive";
  if (statusKey === "QUEUED") return "outline";
  return "secondary";
}
export function newClientRequestId(): string {
  const cryptoApi = globalThis.crypto as
    { randomUUID?: () => string } | undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
export function collectMaskedFieldLabels(
  columns: readonly ReportColumn[],
  maskedFields: readonly string[],
  translate: TranslateFn,
): string[] {
  const labels = new Map(
    columns.map((column) => [column.key, translate(columnLabelKey(column))]),
  );
  return maskedFields.map((field) => labels.get(field) ?? field);
}
