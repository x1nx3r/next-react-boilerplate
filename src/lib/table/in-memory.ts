import {
  resolveColumnFilter,
  resolveColumnSortKey,
  type TableColumnContract,
} from "@/lib/table/columns";
import type { TableFilterValue, TableQueryState } from "@/lib/table/query";

export type InMemoryCellValue =
  string | number | boolean | Date | null | undefined | readonly string[];

function cellText(value: InMemoryCellValue): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(String).join(" ");
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }
  return String(value);
}

function toDate(value: InMemoryCellValue): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function toDatePart(value: InMemoryCellValue): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (match) return match[1];
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? null
      : parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function matchesInMemoryFilter(
  cell: InMemoryCellValue,
  filter: TableFilterValue,
): boolean {
  switch (filter.kind) {
    case "text": {
      const needle = filter.value.trim().toLocaleLowerCase();
      if (!needle) return true;
      return cellText(cell).toLocaleLowerCase().includes(needle);
    }
    case "enum":
    case "reference": {
      const selected = new Set(filter.values);
      if (selected.size === 0) return true;
      if (Array.isArray(cell)) {
        return cell.some((item) => selected.has(String(item)));
      }
      if (cell === null || cell === undefined) return false;
      return selected.has(String(cell));
    }
    case "boolean": {
      if (cell === null || cell === undefined) return false;
      if (typeof cell === "boolean") return cell === filter.value;
      if (typeof cell === "string") {
        const normalized = cell.trim().toLowerCase();
        if (normalized === "true") return filter.value;
        if (normalized === "false") return !filter.value;
      }
      return false;
    }
    case "number": {
      const numeric =
        typeof cell === "number"
          ? cell
          : typeof cell === "string" && cell.trim() !== ""
            ? Number(cell)
            : Number.NaN;
      if (!Number.isFinite(numeric)) return false;
      if (filter.min !== undefined && numeric < filter.min) return false;
      if (filter.max !== undefined && numeric > filter.max) return false;
      return true;
    }
    case "date": {
      const datePart = toDatePart(cell);
      if (!datePart) return false;
      if (filter.from && datePart < filter.from) return false;
      if (filter.to && datePart > filter.to) return false;
      return true;
    }
    case "datetime": {
      const date = toDate(cell);
      if (!date) return false;
      if (filter.from) {
        const from = toDate(filter.from);
        if (!from || date.getTime() < from.getTime()) return false;
      }
      if (filter.to) {
        const to = toDate(filter.to);
        if (!to || date.getTime() > to.getTime()) return false;
      }
      return true;
    }
  }
}

function isNullish(value: InMemoryCellValue): boolean {
  return value === null || value === undefined || value === "";
}

function compareNonNull(
  left: Exclude<InMemoryCellValue, null | undefined>,
  right: Exclude<InMemoryCellValue, null | undefined>,
): number {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() - right.getTime();
  }
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }
  return cellText(left).localeCompare(cellText(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

/**
 * Filters and sorts a small, already-scoped server list using the same typed
 * query contract as `parseTableQuery`. Intended for small reference-style
 * lists; large or paginated tables must filter/sort in their domain query.
 */
export function filterAndSortTableRows<T>(
  rows: readonly T[],
  options: {
    query: TableQueryState;
    columns: readonly TableColumnContract[];
    getValue: (row: T, key: string) => InMemoryCellValue;
  },
): T[] {
  const { query, columns, getValue } = options;
  const filterableKeys = new Set(
    columns
      .filter((column) => resolveColumnFilter(column) !== null)
      .map((column) => column.key),
  );
  const sortableKeys = new Set(
    columns
      .map((column) => resolveColumnSortKey(column))
      .filter((key): key is string => key !== null),
  );
  const activeFilters = Object.entries(query.filters).filter(([key]) =>
    filterableKeys.has(key),
  );
  const filtered =
    activeFilters.length === 0
      ? [...rows]
      : rows.filter((row) =>
          activeFilters.every(([key, filter]) =>
            matchesInMemoryFilter(getValue(row, key), filter),
          ),
        );

  const sort =
    query.sort && sortableKeys.has(query.sort.key) ? query.sort : null;
  if (!sort) return filtered;

  const direction = sort.direction === "asc" ? 1 : -1;
  const indexed = filtered.map((row, index) => ({
    row,
    index,
    value: getValue(row, sort.key),
  }));
  indexed.sort((left, right) => {
    const leftNull = isNullish(left.value);
    const rightNull = isNullish(right.value);
    if (leftNull || rightNull) {
      if (leftNull && rightNull) return left.index - right.index;
      return leftNull ? 1 : -1;
    }
    const compared = compareNonNull(
      left.value as Exclude<InMemoryCellValue, null | undefined>,
      right.value as Exclude<InMemoryCellValue, null | undefined>,
    );
    if (compared !== 0) return compared * direction;
    return left.index - right.index;
  });
  return indexed.map((entry) => entry.row);
}
