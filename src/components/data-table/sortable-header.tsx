"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  SortIcon,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { TableHead } from "@/components/ui/table";
import type { DataTableColumnAlign } from "@/lib/table/columns";
import {
  setTableSortParam,
  type TableSort,
  type TableSortDirection,
} from "@/lib/table/query";
import { useTableUrlUpdater } from "./use-table-url";

export function SortableHeader({
  label,
  sortKey,
  direction,
  align,
  className,
}: {
  label: string;
  sortKey: string;
  direction: TableSortDirection | null;
  align?: DataTableColumnAlign;
  className?: string;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();

  function handleSort() {
    const next: TableSort | null =
      direction === null
        ? { key: sortKey, direction: "asc" }
        : direction === "asc"
          ? { key: sortKey, direction: "desc" }
          : null;
    update((params) => setTableSortParam(params, next));
  }

  const Icon =
    direction === "asc"
      ? ArrowUpIcon
      : direction === "desc"
        ? ArrowDownIcon
        : SortIcon;

  return (
    <TableHead
      scope="col"
      aria-sort={
        direction === "asc"
          ? "ascending"
          : direction === "desc"
            ? "descending"
            : "none"
      }
      className={cn(
        "px-2 break-words whitespace-normal",
        align === "right" && "text-right",
        className,
      )}
    >
      <button
        type="button"
        onClick={handleSort}
        aria-label={t("sortBy", { column: label })}
        className="-mx-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-left font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="break-words">{label}</span>
        <Icon
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0",
            direction ? "text-foreground" : "text-muted-foreground/60",
          )}
        />
      </button>
    </TableHead>
  );
}
