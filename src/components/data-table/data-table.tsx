import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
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
import { TableToolbar } from "./table-toolbar";

function alignClass(meta: DataTableColumnMeta): string | undefined {
  return meta.align === "right" ? "text-right" : undefined;
}

function cellClass(meta: DataTableColumnMeta): string | undefined {
  return cn(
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
export async function DataTable<T>({
  columns,
  rows,
  rowKey,
  query,
  label,
  rowHref,
  emptyState,
  resultCount,
  className,
}: {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  query: TableQueryState;
  label: string;
  rowHref?: (row: T) => string | null | undefined;
  emptyState?: ReactNode;
  resultCount?: number;
  className?: string;
}) {
  const t = await getTranslations("table");
  const metas = resolveTableColumns(columns);
  const total = resultCount ?? rows.length;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <TableToolbar columns={metas} query={query} resultCount={total} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table aria-label={label}>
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
                    className={cn("px-2", alignClass(meta), meta.className)}
                  >
                    {meta.header}
                  </TableHead>
                ),
              )}
            </TableRow>
            <ColumnFilterRow columns={metas} query={query} />
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={Math.max(metas.length, 1)}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  {emptyState ?? t("empty")}
                </TableCell>
              </TableRow>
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
