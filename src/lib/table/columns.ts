import type { ReactNode } from "react";

export const DATA_TABLE_COLUMN_TYPES = [
  "text",
  "code",
  "enum",
  "reference",
  "date",
  "datetime",
  "number",
  "currency",
  "boolean",
  "longText",
  "computed",
  "masked",
  "actions",
] as const;

export type DataTableColumnType = (typeof DATA_TABLE_COLUMN_TYPES)[number];

export type DataTableColumnAlign = "left" | "right";

export type DataTableFilterOption = {
  value: string;
  label: string;
  count?: number;
};

export type TableFilterKind =
  "text" | "enum" | "reference" | "date" | "datetime" | "number" | "boolean";

export type DataTableFilter =
  | { kind: "text"; maxLength?: number; placeholder?: string }
  | { kind: "enum"; options: readonly DataTableFilterOption[] }
  | {
      kind: "reference";
      options: readonly DataTableFilterOption[];
      searchable?: boolean;
    }
  | { kind: "date" }
  | { kind: "datetime" }
  | { kind: "number"; min?: number; max?: number; step?: number }
  | { kind: "boolean" };

/**
 * Query-relevant part of a column definition. Both the full renderable column
 * and the serializable metadata passed to client controls satisfy it.
 */
export type TableColumnContract = {
  key: string;
  type: DataTableColumnType;
  sortKey: string | null;
  filter?: DataTableFilter | false | null;
  masked?: boolean;
};

export type DataTableColumn<T> = TableColumnContract & {
  header: string;
  align?: DataTableColumnAlign;
  className?: string;
  render: (row: T) => ReactNode;
};

/**
 * Serializable column metadata handed to client components. Renderers stay on
 * the server; masked columns have their filter and sort key removed here so
 * the client cannot offer a control that leaks masked values.
 */
export type DataTableColumnMeta = {
  key: string;
  header: string;
  type: DataTableColumnType;
  sortKey: string | null;
  filter: DataTableFilter | null;
  align?: DataTableColumnAlign;
  className?: string;
};

/**
 * Resolves the filter control for a column. Most types derive their control
 * from the declared type; enum/reference columns must supply options and
 * computed columns must opt in explicitly. Masked and action columns never
 * expose a filter.
 */
export function resolveColumnFilter(
  column: Pick<TableColumnContract, "type" | "filter" | "masked">,
): DataTableFilter | null {
  if (column.masked || column.type === "masked" || column.type === "actions") {
    return null;
  }
  if (column.filter === false || column.filter === null) return null;
  if (column.filter) return column.filter;
  switch (column.type) {
    case "text":
    case "code":
    case "longText":
      return { kind: "text" };
    case "date":
      return { kind: "date" };
    case "datetime":
      return { kind: "datetime" };
    case "number":
    case "currency":
      return { kind: "number" };
    case "boolean":
      return { kind: "boolean" };
    default:
      return null;
  }
}

/**
 * Resolves the server sort key for a column. Masked and action columns never
 * sort, even if a sort key was supplied.
 */
export function resolveColumnSortKey(
  column: Pick<TableColumnContract, "type" | "sortKey" | "masked">,
): string | null {
  if (column.masked || column.type === "masked" || column.type === "actions") {
    return null;
  }
  const key = column.sortKey?.trim() ?? "";
  return key.length > 0 ? key : null;
}

export function resolveColumnMeta<T>(
  column: DataTableColumn<T>,
): DataTableColumnMeta {
  return {
    key: column.key,
    header: column.header,
    type: column.type,
    sortKey: resolveColumnSortKey(column),
    filter: resolveColumnFilter(column),
    ...(column.align ? { align: column.align } : {}),
    ...(column.className ? { className: column.className } : {}),
  };
}

export function resolveTableColumns<T>(
  columns: readonly DataTableColumn<T>[],
): DataTableColumnMeta[] {
  return columns.map((column) => resolveColumnMeta(column));
}
