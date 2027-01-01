export const TABLE_PAGE_SIZE_PARAM = "pageSize";
export const TABLE_PAGE_SIZE_PRESETS = [10, 50, 100] as const;
export const TABLE_PAGE_SIZE_MIN = 1;
export const TABLE_PAGE_SIZE_MAX = 200;
export const TABLE_PAGE_SIZE_STEP = 10;
export const TABLE_PAGE_SIZE_DEFAULT = 20;
export const TABLE_PAGE_SIZE_DEFAULT_WIDE = 50;

export const CURSOR_HISTORY_ROOT = "_";
const MAX_CURSOR_HISTORY = 50;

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

/** Cursor stack encoding; an empty string marks the first page (no cursor). */
export function parseCursorHistory(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => (entry === CURSOR_HISTORY_ROOT ? "" : entry))
    .slice(-MAX_CURSOR_HISTORY);
}

export function encodeCursorHistory(history: readonly string[]): string {
  return history
    .map((entry) => (entry === "" ? CURSOR_HISTORY_ROOT : entry))
    .join(",");
}

export function pushCursorHistory(
  history: readonly string[],
  currentCursor: string | null,
): string[] {
  return [...history, currentCursor ?? ""];
}

export function popCursorHistory(history: readonly string[]): {
  history: string[];
  cursor: string | null;
} {
  if (history.length === 0) return { history: [], cursor: null };
  const last = history[history.length - 1];
  return {
    history: history.slice(0, -1),
    cursor: last === "" ? null : last,
  };
}

export type TableHrefInput = {
  basePath: string;
  baseSearch?: string | URLSearchParams;
  pageSize?: number;
  defaultPageSize?: number;
  cursor?: string | null;
  history?: readonly string[];
  page?: number;
};

/**
 * Builds a table URL while keeping filters, sorts and route-specific params.
 * Pagination-owned params are replaced; page size is only written when it
 * differs from the page default.
 */
export function buildTableHref({
  basePath,
  baseSearch = "",
  pageSize,
  defaultPageSize,
  cursor,
  history,
  page,
}: TableHrefInput): string {
  const params = new URLSearchParams(
    baseSearch instanceof URLSearchParams ? baseSearch.toString() : baseSearch,
  );
  params.delete("cursor");
  params.delete("history");
  params.delete("page");
  if (pageSize !== undefined) {
    params.delete(TABLE_PAGE_SIZE_PARAM);
    if (defaultPageSize === undefined || pageSize !== defaultPageSize) {
      params.set(TABLE_PAGE_SIZE_PARAM, String(pageSize));
    }
  }
  if (cursor) params.set("cursor", cursor);
  const encodedHistory =
    history && history.length > 0 ? encodeCursorHistory(history) : "";
  if (encodedHistory) params.set("history", encodedHistory);
  if (page !== undefined && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export type CursorPaginationOptions = Omit<
  TableHrefInput,
  "cursor" | "history" | "page"
> & {
  cursor?: string | null;
  history?: readonly string[];
  nextCursor?: string | null;
  /** `history` counts stack entries; `cursor` treats a direct cursor as page 2. */
  pageMode?: "history" | "cursor";
  /** Omit the root marker when there is no current cursor (exports). */
  includeRootInNextHistory?: boolean;
  /** Link back to the base URL from a direct cursor on page 2 (exports). */
  rootPrevious?: boolean;
};

export type CursorPaginationResult = {
  currentPage: number;
  currentHref: string;
  previousHref: string | null;
  nextHref: string | null;
};

/** Resolves previous/next/current links for a cursor-paginated table. */
export function buildCursorPagination({
  cursor = null,
  history = [],
  nextCursor = null,
  pageMode = "history",
  includeRootInNextHistory = true,
  rootPrevious = false,
  ...hrefInput
}: CursorPaginationOptions): CursorPaginationResult {
  const hrefFor = (
    targetCursor: string | null,
    targetHistory: readonly string[],
  ) =>
    buildTableHref({
      ...hrefInput,
      cursor: targetCursor,
      history: targetHistory,
    });
  const currentPage =
    pageMode === "cursor"
      ? cursor
        ? history.length + 2
        : 1
      : history.length + 1;
  const currentHref = hrefFor(cursor, history);
  const previous = popCursorHistory(history);
  const previousHref =
    history.length > 0
      ? hrefFor(previous.cursor, previous.history)
      : rootPrevious && cursor
        ? hrefFor(null, [])
        : null;
  const nextHistory = nextCursor
    ? includeRootInNextHistory || cursor
      ? pushCursorHistory(history, cursor)
      : [...history]
    : [...history];
  const nextHref = nextCursor ? hrefFor(nextCursor, nextHistory) : null;
  return { currentPage, currentHref, previousHref, nextHref };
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
  return buildTableHref({
    basePath: input.basePath,
    baseSearch: input.baseSearch,
    pageSize: input.pageSize,
    defaultPageSize: input.defaultPageSize,
  });
}
