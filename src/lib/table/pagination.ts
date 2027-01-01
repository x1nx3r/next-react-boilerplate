export const TABLE_PAGE_SIZE_PARAM = "pageSize";
export const TABLE_PAGE_SIZE_PRESETS = [10, 50, 100] as const;
export const TABLE_PAGE_SIZE_MIN = 1;
export const TABLE_PAGE_SIZE_MAX = 200;
export const TABLE_PAGE_SIZE_STEP = 10;

export type TablePageSizeInput = string | string[] | null | undefined;

/**
 * Reads the table page size from a URL search param. Invalid, out-of-range
 * and multi-valued params fall back to the caller's page default instead of
 * reaching a server query.
 */
export function parseTablePageSize(
  value: TablePageSizeInput,
  fallback: number,
): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = (raw ?? "").trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const parsed = Number(trimmed);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < TABLE_PAGE_SIZE_MIN ||
    parsed > TABLE_PAGE_SIZE_MAX
  ) {
    return fallback;
  }
  return parsed;
}

/** Clamps stepper/custom values to the shared safe page-size bounds. */
export function clampTablePageSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(
    Math.max(Math.trunc(value), TABLE_PAGE_SIZE_MIN),
    TABLE_PAGE_SIZE_MAX,
  );
}

/**
 * Builds a page-size URL that keeps filters, sorts and route-specific params
 * while resetting cursor/history/offset pagination to the first page.
 */
export function buildTablePageSizeHref(input: {
  basePath: string;
  baseSearch?: string;
  pageSize: number;
  defaultPageSize: number;
}): string {
  const params = new URLSearchParams(input.baseSearch ?? "");
  for (const key of ["cursor", "history", "page", TABLE_PAGE_SIZE_PARAM]) {
    params.delete(key);
  }
  if (input.pageSize !== input.defaultPageSize) {
    params.set(TABLE_PAGE_SIZE_PARAM, String(input.pageSize));
  }
  const query = params.toString();
  return query ? `${input.basePath}?${query}` : input.basePath;
}
