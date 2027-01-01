import {
  resolveColumnFilter,
  resolveColumnSortKey,
  type DataTableFilter,
  type TableColumnContract,
} from "@/lib/table/columns";
import {
  compareTemporalValues,
  isValidTemporalValue,
} from "@/lib/table/temporal";

export const TABLE_FILTER_PREFIX = "f.";
export const TABLE_SORT_PARAM = "sort";
export const TABLE_PAGINATION_PARAMS = ["cursor", "history", "page"] as const;
export const TABLE_TEXT_FILTER_MAX_LENGTH = 120;

const TABLE_TEXT_FILTER_HARD_MAX_LENGTH = 500;
const LIST_FILTER_MAX_VALUES = 50;
const FILTER_PARAM_SUFFIXES = ["", ".from", ".to", ".min", ".max"] as const;
const NUMBER_PATTERN = /^-?(?:\d+|\d*\.\d+)$/;

export type TableRawSearchParams = Record<
  string,
  string | string[] | undefined
>;

export type TableQueryInput = TableRawSearchParams | URLSearchParams;

export type TableSortDirection = "asc" | "desc";

export type TableSort = {
  key: string;
  direction: TableSortDirection;
};

export type TableFilterValue =
  | { kind: "text"; value: string }
  | { kind: "enum"; values: string[] }
  | { kind: "reference"; values: string[] }
  | { kind: "date"; from?: string; to?: string }
  | { kind: "datetime"; from?: string; to?: string }
  | { kind: "number"; min?: number; max?: number }
  | { kind: "boolean"; value: boolean };

export type TableQueryState = {
  sort: TableSort | null;
  filters: Record<string, TableFilterValue>;
};

const EMPTY_LIST: readonly string[] = [];

function normalizeRawParams(input: TableQueryInput): TableRawSearchParams {
  if (!(input instanceof URLSearchParams)) return input;
  const result: Record<string, string[]> = {};
  for (const [key, value] of input.entries()) {
    const existing = result[key];
    if (existing) existing.push(value);
    else result[key] = [value];
  }
  return result;
}

function readScalar(raw: TableRawSearchParams, key: string): string {
  const value = raw[key];
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

function readList(raw: TableRawSearchParams, key: string): string[] {
  const value = raw[key];
  const items = Array.isArray(value)
    ? value
    : value === undefined
      ? []
      : [value];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= LIST_FILTER_MAX_VALUES) break;
  }
  return out;
}

function parseNumberParam(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed || !NUMBER_PATTERN.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseSort(
  rawSort: string,
  allowedSortKeys: ReadonlySet<string>,
): TableSort | null {
  const separator = rawSort.lastIndexOf(":");
  if (separator <= 0) return null;
  const key = rawSort.slice(0, separator).trim();
  const direction = rawSort.slice(separator + 1).trim();
  if (!key || !allowedSortKeys.has(key)) return null;
  if (direction !== "asc" && direction !== "desc") return null;
  return { key, direction };
}

function parseTemporalFilter(
  raw: TableRawSearchParams,
  paramKey: string,
  kind: "date" | "datetime",
): TableFilterValue | undefined {
  const rawFrom = readScalar(raw, `${paramKey}.from`);
  const rawTo = readScalar(raw, `${paramKey}.to`);
  const from =
    rawFrom && isValidTemporalValue(rawFrom, kind) ? rawFrom : undefined;
  const to = rawTo && isValidTemporalValue(rawTo, kind) ? rawTo : undefined;
  if (from && to && compareTemporalValues(from, to) > 0) return undefined;
  if (!from && !to) return undefined;
  return {
    kind,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

function parseNumberFilter(
  raw: TableRawSearchParams,
  paramKey: string,
  filter: Extract<DataTableFilter, { kind: "number" }>,
): TableFilterValue | undefined {
  const rawMin = parseNumberParam(readScalar(raw, `${paramKey}.min`));
  const rawMax = parseNumberParam(readScalar(raw, `${paramKey}.max`));
  const inBounds = (value: number | undefined) => {
    if (value === undefined) return undefined;
    if (filter.min !== undefined && value < filter.min) return undefined;
    if (filter.max !== undefined && value > filter.max) return undefined;
    return value;
  };
  const min = inBounds(rawMin);
  const max = inBounds(rawMax);
  if (min === undefined && max === undefined) return undefined;
  if (min !== undefined && max !== undefined && min > max) return undefined;
  return {
    kind: "number",
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
  };
}

function parseColumnFilter(
  raw: TableRawSearchParams,
  columnKey: string,
  filter: DataTableFilter,
): TableFilterValue | undefined {
  const paramKey = tableFilterParamKey(columnKey);
  switch (filter.kind) {
    case "text": {
      const maxLength = Math.min(
        Math.max(filter.maxLength ?? TABLE_TEXT_FILTER_MAX_LENGTH, 1),
        TABLE_TEXT_FILTER_HARD_MAX_LENGTH,
      );
      const value = readScalar(raw, paramKey).slice(0, maxLength);
      return value ? { kind: "text", value } : undefined;
    }
    case "enum": {
      const allowed = new Set(filter.options.map((option) => option.value));
      if (allowed.size === 0) return undefined;
      const values = readList(raw, paramKey).filter((value) =>
        allowed.has(value),
      );
      return values.length > 0 ? { kind: "enum", values } : undefined;
    }
    case "reference": {
      const allowed = new Set(filter.options.map((option) => option.value));
      if (allowed.size === 0) return undefined;
      const values = readList(raw, paramKey).filter((value) =>
        allowed.has(value),
      );
      return values.length > 0 ? { kind: "reference", values } : undefined;
    }
    case "date":
      return parseTemporalFilter(raw, paramKey, "date");
    case "datetime":
      return parseTemporalFilter(raw, paramKey, "datetime");
    case "number":
      return parseNumberFilter(raw, paramKey, filter);
    case "boolean": {
      const value = readScalar(raw, paramKey);
      if (value === "true") return { kind: "boolean", value: true };
      if (value === "false") return { kind: "boolean", value: false };
      return undefined;
    }
  }
}

/**
 * Parses whitelisted table controls from URL search params. Unknown columns,
 * unsupported filter values, out-of-range numbers, inverted ranges, masked
 * columns and unknown sort keys are dropped rather than forwarded to the
 * server query.
 */
export function parseTableQuery(
  input: TableQueryInput,
  columns: readonly TableColumnContract[],
): TableQueryState {
  const raw = normalizeRawParams(input);
  const filters: Record<string, TableFilterValue> = {};
  const sortKeys = new Set<string>();

  for (const column of columns) {
    const filter = resolveColumnFilter(column);
    if (filter) {
      const parsed = parseColumnFilter(raw, column.key, filter);
      if (parsed) filters[column.key] = parsed;
    }
    const sortKey = resolveColumnSortKey(column);
    if (sortKey) sortKeys.add(sortKey);
  }

  const rawSort = readScalar(raw, TABLE_SORT_PARAM);
  const sort = rawSort ? parseSort(rawSort, sortKeys) : null;
  return { filters, sort };
}

export function tableFilterParamKey(columnKey: string): string {
  return `${TABLE_FILTER_PREFIX}${columnKey}`;
}

export function clearTableFilterParam(
  params: URLSearchParams,
  columnKey: string,
): void {
  const base = tableFilterParamKey(columnKey);
  for (const suffix of FILTER_PARAM_SUFFIXES) {
    params.delete(`${base}${suffix}`);
  }
}

export function clearAllTableFilterParams(params: URLSearchParams): void {
  for (const key of Array.from(params.keys())) {
    if (key.startsWith(TABLE_FILTER_PREFIX)) params.delete(key);
  }
}

export function setTableFilterParam(
  params: URLSearchParams,
  columnKey: string,
  value: TableFilterValue | null,
): void {
  clearTableFilterParam(params, columnKey);
  if (!value) return;
  const base = tableFilterParamKey(columnKey);
  switch (value.kind) {
    case "text": {
      const text = value.value
        .trim()
        .slice(0, TABLE_TEXT_FILTER_HARD_MAX_LENGTH);
      if (text) params.set(base, text);
      return;
    }
    case "enum":
    case "reference": {
      const seen = new Set<string>();
      for (const rawValue of value.values) {
        const item = rawValue.trim();
        if (!item || seen.has(item)) continue;
        seen.add(item);
        params.append(base, item);
        if (seen.size >= LIST_FILTER_MAX_VALUES) break;
      }
      return;
    }
    case "date":
    case "datetime": {
      if (value.from) params.set(`${base}.from`, value.from);
      if (value.to) params.set(`${base}.to`, value.to);
      return;
    }
    case "number": {
      if (value.min !== undefined && Number.isFinite(value.min)) {
        params.set(`${base}.min`, String(value.min));
      }
      if (value.max !== undefined && Number.isFinite(value.max)) {
        params.set(`${base}.max`, String(value.max));
      }
      return;
    }
    case "boolean": {
      params.set(base, value.value ? "true" : "false");
      return;
    }
  }
}

export function setTableSortParam(
  params: URLSearchParams,
  sort: TableSort | null,
): void {
  if (!sort) {
    params.delete(TABLE_SORT_PARAM);
    return;
  }
  params.set(TABLE_SORT_PARAM, `${sort.key}:${sort.direction}`);
}

export function resetTablePaginationParams(params: URLSearchParams): void {
  for (const key of TABLE_PAGINATION_PARAMS) params.delete(key);
}

/**
 * Replaces table-owned query params on top of an existing search string while
 * leaving route-specific params (tab, companyId, cycleId, global q, ...) alone.
 */
export function applyTableQuery(
  base: URLSearchParams,
  query: TableQueryState,
  options: { resetPagination?: boolean } = {},
): URLSearchParams {
  const params = new URLSearchParams(base);
  clearAllTableFilterParams(params);
  setTableSortParam(params, null);
  for (const [key, value] of Object.entries(query.filters)) {
    setTableFilterParam(params, key, value);
  }
  setTableSortParam(params, query.sort);
  if (options.resetPagination) resetTablePaginationParams(params);
  return params;
}

export function tableQueryParams(query: TableQueryState): URLSearchParams {
  return applyTableQuery(new URLSearchParams(), query);
}

/** Flattens record-style page search params for redirects and link building. */
export function toSearchParams(input: TableQueryInput): URLSearchParams {
  const params = new URLSearchParams();
  const raw = normalizeRawParams(input);
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}

export function tableQueryString(query: TableQueryState): string {
  return tableQueryParams(query).toString();
}

export function getTableFilter(
  query: TableQueryState,
  columnKey: string,
): TableFilterValue | undefined {
  return query.filters[columnKey];
}

export function getTableTextFilter(
  query: TableQueryState,
  columnKey: string,
): string | undefined {
  const filter = query.filters[columnKey];
  return filter?.kind === "text" ? filter.value : undefined;
}

export function getTableListFilter(
  query: TableQueryState,
  columnKey: string,
): readonly string[] {
  const filter = query.filters[columnKey];
  return filter?.kind === "enum" || filter?.kind === "reference"
    ? filter.values
    : EMPTY_LIST;
}

export function getTableDateRangeFilter(
  query: TableQueryState,
  columnKey: string,
): { from?: string; to?: string } | undefined {
  const filter = query.filters[columnKey];
  if (filter?.kind !== "date" && filter?.kind !== "datetime") return undefined;
  return {
    ...(filter.from ? { from: filter.from } : {}),
    ...(filter.to ? { to: filter.to } : {}),
  };
}

export function getTableNumberRangeFilter(
  query: TableQueryState,
  columnKey: string,
): { min?: number; max?: number } | undefined {
  const filter = query.filters[columnKey];
  if (filter?.kind !== "number") return undefined;
  return {
    ...(filter.min !== undefined ? { min: filter.min } : {}),
    ...(filter.max !== undefined ? { max: filter.max } : {}),
  };
}

export function getTableBooleanFilter(
  query: TableQueryState,
  columnKey: string,
): boolean | undefined {
  const filter = query.filters[columnKey];
  return filter?.kind === "boolean" ? filter.value : undefined;
}

export function hasActiveTableFilters(query: TableQueryState): boolean {
  return Object.keys(query.filters).length > 0;
}

export function countActiveTableFilters(query: TableQueryState): number {
  return Object.keys(query.filters).length;
}
