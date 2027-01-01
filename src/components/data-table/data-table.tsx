import { Fragment, type ReactNode } from "react";
import { cn } from "cn";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  resolveTableColumns,
  type DataTableColumn,
  type DataTableColumnMeta,
} from "@/lib/table/columns";
import type { TableQueryState } from "@/lib/table/query";
import { ColumnFilterRow } from "./column-filter-row";
import { SortableHeader } from "./sortable-header";
import { TableEmptyLabel } from "./table-empty-label";
import { TableToolbar } from "./table-toolbar";
import type { DataTableQuickSearch } from "./table-quick-search";

function alignClass(meta: DataTableColumnMeta): string | undefined {
  return meta.align === "right" ? "text-right" : undefined;
}

function cellClass(meta: DataTableColumnMeta): string | undefined {
  return cn(
    "break-words whitespace-normal",
    alignClass(meta),
    meta.type === "number" || meta.type === "currency"
      ? "tabular-nums"
      : undefined,
    meta.className,
  );
}

/**
 * Shared typed data table. Column definitions own cell rendering on the server;
 * only serializable metadata reaches the sort/filter client islands. Masked
 * columns lose their filter and sort controls in `resolveTableColumns` and the
 * page's server query parser rejects them again from the URL.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  query,
  label,
  rowHref,
  renderRow,
  emptyState,
  resultCount,
  quickSearch,
  className,
  mobileList,
  filterRow = true,
  tableClassName,
}: {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  query: TableQueryState;
  label: string;
  rowHref?: (row: T) => string | null | undefined;
  /** Custom body rows for tables that need expandable/full-width subrows. */
  renderRow?: (row: T) => ReactNode;
  emptyState?: ReactNode;
  resultCount?: number;
  quickSearch?: DataTableQuickSearch;
  className?: string;
  /** Mobile card/list presentation; the table remains on md+ screens. */
  mobileList?: (rows: readonly T[]) => ReactNode;
  /** Render inline desktop filter controls; hide them for wide fixed tables. */
  filterRow?: boolean;
  tableClassName?: string;
}) {
  const metas = resolveTableColumns(columns);
  const total = resultCount ?? rows.length;

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-3", className)}>
      <TableToolbar
        columns={metas}
        query={query}
        resultCount={total}
        quickSearch={quickSearch}
        inlineFilterRow={filterRow}
      />
      {mobileList && rows.length > 0 ? (
        <div className="md:hidden">{mobileList(rows)}</div>
      ) : null}
      <div
        className={cn(
          "w-full min-w-0 overflow-x-auto rounded-lg border border-border",
          mobileList && rows.length > 0 ? "hidden md:block" : undefined,
        )}
      >
        <Table aria-label={label} className={tableClassName}>
          <TableHeader>
            <TableRow>
              {metas.map((meta) =>
                meta.sortKey ? (
                  <SortableHeader
                    key={meta.key}
                    label={meta.header}
                    sortKey={meta.sortKey}
                    direction={
                      query.sort?.key === meta.sortKey
                        ? query.sort.direction
                        : null
                    }
                    align={meta.align}
                    className={meta.className}
                  />
                ) : (
                  <TableHead
                    key={meta.key}
                    scope="col"
                    className={cn(
                      "px-2 break-words whitespace-normal",
                      alignClass(meta),
                      meta.className,
                    )}
                  >
                    {meta.header}
                  </TableHead>
                ),
              )}
            </TableRow>
            {filterRow ? (
              <ColumnFilterRow columns={metas} query={query} />
            ) : null}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={Math.max(metas.length, 1)}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  {emptyState ?? <TableEmptyLabel />}
                </TableCell>
              </TableRow>
            ) : renderRow ? (
              rows.map((row) => (
                <Fragment key={rowKey(row)}>{renderRow(row)}</Fragment>
              ))
            ) : (
              rows.map((row) => (
                <ClickableTableRow
                  key={rowKey(row)}
                  href={rowHref ? rowHref(row) : null}
                >
                  {metas.map((meta, index) => (
                    <TableCell key={meta.key} className={cellClass(meta)}>
                      {columns[index].render(row)}
                    </TableCell>
                  ))}
                </ClickableTableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
