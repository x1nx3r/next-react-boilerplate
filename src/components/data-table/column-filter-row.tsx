"use client";

import { cn } from "cn";
import { TableHead, TableRow } from "@/components/ui/table";
import type { DataTableColumnMeta } from "@/lib/table/columns";
import type { TableQueryState } from "@/lib/table/query";
import { ColumnFilterControl } from "./filter-controls";

/**
 * Desktop filter row rendered under the sortable header row. Hidden below the
 * large breakpoint where the mobile filter sheet takes over.
 */
export function ColumnFilterRow({
  columns,
  query,
  showRowNumbers = true,
}: {
  columns: readonly DataTableColumnMeta[];
  query: TableQueryState;
  showRowNumbers?: boolean;
}) {
  if (!columns.some((column) => column.filter !== null)) return null;
  return (
    <TableRow className="hidden hover:bg-transparent lg:table-row">
      {showRowNumbers ? (
        <TableHead aria-hidden="true" className="w-12 min-w-12 px-2" />
      ) : null}
      {columns.map((column) => (
        <TableHead
          key={column.key}
          scope="col"
          className={cn(
            "h-auto px-2 py-1.5 align-middle font-normal",
            column.align === "right" && "text-right",
            column.className,
          )}
        >
          {column.filter ? (
            <ColumnFilterControl
              column={column}
              value={query.filters[column.key]}
              variant="cell"
            />
          ) : null}
        </TableHead>
      ))}
    </TableRow>
  );
}
