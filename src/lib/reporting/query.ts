import type {
  DataTableColumnAlign,
  DataTableColumnType,
  DataTableFilter,
  TableColumnContract,
} from "@/lib/table/columns";
import {
  getTableBooleanFilter,
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  getTableTextFilter,
  type TableFilterValue,
  type TableQueryState,
  type TableSort,
} from "@/lib/table/query";
import { applyReportTableQuery, inferReportColumnType } from "./table";

export const EMPTY_REPORT_QUERY: TableQueryState = {
  filters: {},
  sort: null,
};

export function hasReportRowQuery(
  tableQuery: TableQueryState | undefined,
): tableQuery is TableQueryState {
  return Boolean(
    tableQuery &&
    (Object.keys(tableQuery.filters).length > 0 || tableQuery.sort !== null),
  );
}

export function reportText(
  tableQuery: TableQueryState | undefined,
  key: string,
): string | undefined {
  if (!tableQuery) return undefined;
  const value = getTableTextFilter(tableQuery, key);
  return value?.trim() ? value.trim() : undefined;
}

export function reportList(
  tableQuery: TableQueryState | undefined,
  key: string,
): string[] {
  if (!tableQuery) return [];
  return [...getTableListFilter(tableQuery, key)];
}

/**
 * String values from either an enum/reference facet or a text fallback
 * filter. Enum-like report columns without a bounded option list use text
 * filters in the UI.
 */
export function reportStringValues(
  tableQuery: TableQueryState | undefined,
  key: string,
): string[] {
  const filter = tableQuery?.filters[key];
  if (!filter) return [];
  if (filter.kind === "enum" || filter.kind === "reference") {
    return [...filter.values];
  }
  if (filter.kind === "text") {
    const trimmed = filter.value.trim();
    return trimmed ? [trimmed] : [];
  }
  return [];
}

export function reportFilterText(
  tableQuery: TableQueryState | undefined,
  key: string,
): string | undefined {
  const values = reportStringValues(tableQuery, key);
  return values.length === 1 ? values[0] : undefined;
}

export function matchesStringFilter(
  filter: TableFilterValue | undefined,
  value: string,
): boolean {
  if (!filter) return true;
  if (filter.kind === "enum" || filter.kind === "reference") {
    return filter.values.includes(value);
  }
  if (filter.kind === "text") {
    const needle = filter.value.trim().toLowerCase();
    return needle.length === 0 || value.toLowerCase().includes(needle);
  }
  return true;
}

export function reportNumberRange(
  tableQuery: TableQueryState | undefined,
  key: string,
): { min?: number; max?: number } | undefined {
  if (!tableQuery) return undefined;
  return getTableNumberRangeFilter(tableQuery, key);
}

export function reportBoolean(
  tableQuery: TableQueryState | undefined,
  key: string,
): boolean | undefined {
  if (!tableQuery) return undefined;
  return getTableBooleanFilter(tableQuery, key);
}

function parseDateValue(value: string, endOfDay: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  }
  return new Date(value);
}

export function reportDateRange(
  tableQuery: TableQueryState | undefined,
  key: string,
): { from?: Date; to?: Date } | undefined {
  if (!tableQuery) return undefined;
  const value = getTableDateRangeFilter(tableQuery, key);
  if (!value) return undefined;
  const filter = tableQuery.filters[key];
  const isDate = filter?.kind === "date";
  return {
    ...(value.from ? { from: parseDateValue(value.from, false) } : {}),
    ...(value.to ? { to: parseDateValue(value.to, isDate) } : {}),
  };
}

export function reportDateTimeRange(
  tableQuery: TableQueryState | undefined,
  key: string,
): { from?: Date; to?: Date } | undefined {
  if (!tableQuery) return undefined;
  const value = getTableDateRangeFilter(tableQuery, key);
  if (!value) return undefined;
  return {
    ...(value.from ? { from: new Date(value.from) } : {}),
    ...(value.to ? { to: new Date(value.to) } : {}),
  };
}

export function reportSort(
  tableQuery: TableQueryState | undefined,
): TableSort | null {
  return tableQuery?.sort ?? null;
}

export function reportRangeFilter(
  range: { min?: number; max?: number } | undefined,
): { gte?: number; lte?: number } | undefined {
  if (!range) return undefined;
  if (range.min === undefined && range.max === undefined) return undefined;
  return {
    ...(range.min !== undefined ? { gte: range.min } : {}),
    ...(range.max !== undefined ? { lte: range.max } : {}),
  };
}

export function reportDateFilter(
  range: { from?: Date; to?: Date } | undefined,
): { gte?: Date; lte?: Date } | undefined {
  if (!range) return undefined;
  if (!range.from && !range.to) return undefined;
  return {
    ...(range.from ? { gte: range.from } : {}),
    ...(range.to ? { lte: range.to } : {}),
  };
}

export type ReportRowColumnSpec = {
  key: string;
  type?: DataTableColumnType;
  sortKey?: string | null;
  filter?: DataTableFilter | false | null;
};

/**
 * Applies an already-parsed typed table query to scoped report rows. This is
 * used only by reports whose output is an aggregate that cannot be filtered
 * or ordered directly in the source table query.
 */
export function applyReportRowQuery<T extends Record<string, unknown>>(
  rows: readonly T[],
  tableQuery: TableQueryState | undefined,
  columns: readonly ReportRowColumnSpec[],
): T[] {
  if (!hasReportRowQuery(tableQuery)) return [...rows];
  const contracts: TableColumnContract[] = columns.map((column) => {
    const type = column.type ?? inferReportColumnType(column.key);
    const sortKey =
      column.sortKey !== undefined
        ? column.sortKey
        : type === "longText" ||
            type === "computed" ||
            type === "actions" ||
            type === "masked"
          ? null
          : column.key;
    let filter = column.filter;
    if (filter === undefined && (type === "enum" || type === "reference")) {
      filter = { kind: "enum", options: [] };
    }
    return { key: column.key, type, sortKey, filter };
  });
  return applyReportTableQuery(rows, tableQuery, contracts) as T[];
}

export function reportFilterValue(
  tableQuery: TableQueryState | undefined,
  key: string,
): TableFilterValue | undefined {
  return tableQuery?.filters[key];
}

export type ReportColumnSpec = {
  key: string;
  type?: DataTableColumnType;
  align?: DataTableColumnAlign;
};
