"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FilterFunnel01Icon, XIcon } from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DataTableColumnMeta } from "@/lib/table/columns";
import {
  clearAllTableFilterParams,
  clearTableFilterParam,
  type TableQueryState,
} from "@/lib/table/query";
import { getActiveTableFilters } from "@/lib/table/summary";
import { ColumnFilterControl } from "./filter-controls";
import {
  TableQuickSearch,
  type DataTableQuickSearch,
} from "./table-quick-search";
import { useTableUrlUpdater } from "./use-table-url";

export function TableToolbar({
  columns,
  query,
  resultCount,
  quickSearch,
  resultContextActive = false,
  inlineFilterRow = true,
}: {
  columns: readonly DataTableColumnMeta[];
  query: TableQueryState;
  resultCount: number;
  quickSearch?: DataTableQuickSearch;
  /** True when a page-level filter outside the table toolbar is active. */
  resultContextActive?: boolean;
  inlineFilterRow?: boolean;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const [sheetOpen, setSheetOpen] = useState(false);
  const filterable = columns.filter((column) => column.filter !== null);
  const activeFilters = getActiveTableFilters(columns, query, {
    yes: t("yes"),
    no: t("no"),
  });
  const hasQuickSearch = Boolean(quickSearch?.value.trim());
  const hasActiveControls = activeFilters.length > 0 || hasQuickSearch;
  const showResultCount = hasActiveControls || resultContextActive;

  function clearAll() {
    if (!hasActiveControls) return;
    update((params) => {
      clearAllTableFilterParams(params);
      if (quickSearch) params.delete(quickSearch.param);
    });
  }

  function removeFilter(columnKey: string) {
    update((params) => clearTableFilterParam(params, columnKey));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          {quickSearch ? <TableQuickSearch search={quickSearch} /> : null}
          {showResultCount ? (
            <p
              aria-live="polite"
              className="text-sm text-muted-foreground tabular-nums"
            >
              {t("resultCount", { count: resultCount })}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasActiveControls ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
              {t("clearFilters")}
            </Button>
          ) : null}
          {filterable.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={inlineFilterRow ? "lg:hidden" : undefined}
              onClick={() => setSheetOpen(true)}
            >
              <FilterFunnel01Icon aria-hidden="true" />
              {t("filters")}
              {activeFilters.length > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none font-semibold text-primary-foreground tabular-nums">
                  {activeFilters.length}
                </span>
              ) : null}
            </Button>
          ) : null}
        </div>
      </div>
      {activeFilters.length > 0 ? (
        <ul
          aria-label={t("activeFilters")}
          className="flex flex-wrap items-center gap-1.5"
        >
          {activeFilters.map((filter) => {
            const label = `${filter.header}: ${filter.summary}`;
            return (
              <li
                key={filter.key}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pr-0.5 pl-2 text-xs text-foreground"
              >
                <span className="max-w-64 truncate">{label}</span>
                <button
                  type="button"
                  onClick={() => removeFilter(filter.key)}
                  aria-label={t("removeFilter", { filter: label })}
                  className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <XIcon aria-hidden="true" className="size-3" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {filterable.length > 0 ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom" className="max-h-[85vh] gap-0 p-0">
            <SheetHeader className="border-b border-border pr-12 text-left">
              <SheetTitle>{t("filters")}</SheetTitle>
              <SheetDescription>{t("filtersDescription")}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-4 overflow-y-auto p-4">
              {filterable.map((column) => (
                <ColumnFilterControl
                  key={column.key}
                  column={column}
                  value={query.filters[column.key]}
                  variant="panel"
                />
              ))}
            </div>
            <SheetFooter className="border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearAll}
                  disabled={!hasActiveControls}
                  className={cn(!hasActiveControls && "invisible")}
                >
                  {t("clearFilters")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setSheetOpen(false)}
                >
                  {t("done")}
                </Button>
              </div>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
