import type { ReactNode } from "react";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { cn } from "cn";

export type TablePaginationProps = {
  pageSize: number;
  defaultPageSize: number;
  basePath: string;
  baseSearch?: string;
  currentPage?: number;
  currentHref?: string;
  previousHref?: string | null;
  nextHref?: string | null;
  previousLabel?: string;
  nextLabel?: string;
  pageNumberLabel?: string;
  ariaLabel?: string;
  summary?: ReactNode;
  /** Hide the navigation controls while keeping the rows-per-page selector. */
  showNavigation?: boolean;
  /** Hide the active page number (for first/next-only cursor tables). */
  showPageNumber?: boolean;
  /** Larger mobile touch targets used by the notification feed. */
  touchTarget?: boolean;
  className?: string;
};

/**
 * Shared footer for paginated tables. Owns the rows-per-page selector and
 * accessible previous/page/next links so pages only resolve their own URLs.
 */
export function TablePagination({
  pageSize,
  defaultPageSize,
  basePath,
  baseSearch,
  currentPage,
  currentHref,
  previousHref,
  nextHref,
  previousLabel,
  nextLabel,
  pageNumberLabel,
  ariaLabel,
  summary,
  showNavigation = true,
  showPageNumber = true,
  touchTarget = false,
  className,
}: TablePaginationProps) {
  const hasNavigation =
    showNavigation &&
    (Boolean(previousHref) ||
      Boolean(nextHref) ||
      (showPageNumber && Boolean(currentPage) && Boolean(currentHref)));
  const touchClass = touchTarget
    ? "h-11 min-w-11 sm:h-8 sm:min-w-0"
    : undefined;
  return (
    <div
      data-slot="table-pagination"
      data-testid="table-pagination"
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        {summary ? (
          <span className="text-sm text-muted-foreground">{summary}</span>
        ) : null}
        <PageSizeSelector
          pageSize={pageSize}
          defaultPageSize={defaultPageSize}
          basePath={basePath}
          baseSearch={baseSearch}
        />
      </div>
      {hasNavigation ? (
        <Pagination
          className="mx-0 w-auto justify-start sm:justify-end"
          aria-label={ariaLabel}
        >
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href={previousHref ?? undefined}
                text={previousLabel}
                variant="outline"
                size="sm"
                className={touchClass}
              />
            </PaginationItem>
            {showPageNumber && currentPage !== undefined && currentHref ? (
              <PaginationItem>
                <PaginationLink
                  href={currentHref}
                  isActive
                  aria-label={pageNumberLabel}
                  className={touchTarget ? "size-11 sm:size-9" : undefined}
                >
                  {currentPage}
                </PaginationLink>
              </PaginationItem>
            ) : null}
            <PaginationItem>
              <PaginationNext
                href={nextHref ?? undefined}
                text={nextLabel}
                variant="outline"
                size="sm"
                className={touchClass}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
