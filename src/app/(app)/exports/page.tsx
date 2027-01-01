import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { ExportDownloadButton } from "@/components/reporting/export-download-button";
import {
  ExportRequestDialog,
  type ExportReportOption,
} from "@/components/reporting/export-request-dialog";
import {
  exportStatusBadgeVariant,
  exportStatusKey,
  formatDateTime,
  isExportExpired,
  resolveReportingActionError,
  stripReportsPrefix,
  type TranslateFn,
} from "@/components/reporting/helpers";
import { getReportingTimezone } from "@/components/reporting/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  encodeCursorHistory,
  parseCursorHistory,
  pushCursorHistory,
} from "@/lib/identity/schemas";
import {
  getReportDefinition,
  listReportDefinitions,
} from "@/lib/reporting/catalog";
import {
  listExports,
  type ExportJobSummary,
  type ExportListFilters,
  type ExportListSort,
} from "@/lib/reporting/export";
import { listReportCatalog } from "@/lib/reporting/queries";
import { redirectReportingPageError } from "@/lib/reporting/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  hasActiveTableFilters,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";
type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 50;
function firstSearchParam(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}
export default async function ExportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canView = can(actor, "hris.report.view");
  const canExport = can(actor, "hris.report.export");
  const canAudit = can(actor, "hris.audit.read");
  if (!canView || (!canExport && !canAudit)) {
    redirect("/403");
  }
  const cursor = firstSearchParam(params.cursor);
  const history = parseCursorHistory(firstSearchParam(params.history)).filter(
    Boolean,
  );
  const effectiveCursor = cursor ?? null;
  const [tRaw, tAllRaw, locale, timezone] = await Promise.all([
    getTranslations("reports"),
    getTranslations(),
    getLocale(),
    getReportingTimezone(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const reportDefinitions = listReportDefinitions();
  const reportTitleByKey = new Map(
    reportDefinitions.map((entry) => [
      entry.key,
      t(stripReportsPrefix(entry.title)),
    ]),
  );
  const reportFilterOptions = reportDefinitions.map((entry) => ({
    value: entry.key,
    label: t(stripReportsPrefix(entry.title)),
  }));
  const columns: DataTableColumn<ExportJobSummary>[] = [
    {
      key: "report",
      header: t("exports.columns.report"),
      type: "reference",
      sortKey: "reportKey",
      filter: {
        kind: "reference",
        options: reportFilterOptions,
        searchable: true,
      },
      render: (job) => {
        const definition = getReportDefinition(job.reportKey);
        const reportLabel =
          reportTitleByKey.get(job.reportKey) ??
          definition?.key ??
          job.reportKey;
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-medium">{reportLabel}</span>
            <span className="font-mono text-xs text-muted-foreground">
              {job.reportKey}
            </span>
          </div>
        );
      },
    },
    {
      key: "format",
      header: t("exports.columns.format"),
      type: "enum",
      sortKey: "format",
      filter: {
        kind: "enum",
        options: [
          { value: "XLSX", label: t("export.formatXlsx") },
          { value: "HTML", label: t("export.formatHtml") },
        ],
      },
      render: (job) => job.format,
    },
    {
      key: "status",
      header: t("exports.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          ["QUEUED", "RUNNING", "DONE", "FAILED", "EXPIRED"] as const
        ).map((status) => ({
          value: status,
          label: t(`exports.statuses.${status}`),
        })),
      },
      render: (job) => {
        const statusKey = exportStatusKey(job.status, job.artifactExpiresAt);
        return (
          <div className="flex flex-col gap-1">
            <div>
              <Badge variant={exportStatusBadgeVariant(statusKey)}>
                {t(`exports.statuses.${statusKey}`)}
              </Badge>
            </div>
            {job.error ? (
              <p className="text-xs text-destructive">
                {tAll(resolveReportingActionError(job.error))}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "rows",
      header: t("exports.columns.rows"),
      type: "number",
      sortKey: "rowCount",
      align: "right",
      render: (job) =>
        job.rowCount === null ? t("common.dash") : String(job.rowCount),
    },
    {
      key: "createdAt",
      header: t("exports.columns.createdAt"),
      type: "datetime",
      sortKey: "createdAt",
      render: (job) => formatDateTime(job.createdAt, locale, timezone),
    },
    {
      key: "expiresAt",
      header: t("exports.columns.expiresAt"),
      type: "datetime",
      sortKey: "expiresAt",
      render: (job) =>
        job.artifactExpiresAt
          ? formatDateTime(job.artifactExpiresAt, locale, timezone)
          : t("common.dash"),
    },
    {
      key: "actions",
      header: t("exports.columns.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (job) => {
        const expired = isExportExpired(job.artifactExpiresAt);
        const disabledReason = !job.artifactReady
          ? expired
            ? t("exports.expiredTitle")
            : t("exports.notReadyTitle")
          : null;
        return (
          <ExportDownloadButton
            exportJobId={job.id}
            ready={job.artifactReady}
            disabledReason={disabledReason}
          />
        );
      },
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const reportKeys = [...getTableListFilter(tableQuery, "report")];
  const formats = [...getTableListFilter(tableQuery, "format")];
  const statuses = [...getTableListFilter(tableQuery, "status")];
  const rowRange = getTableNumberRangeFilter(tableQuery, "rows");
  const createdRange = getTableDateRangeFilter(tableQuery, "createdAt");
  const expiresRange = getTableDateRangeFilter(tableQuery, "expiresAt");
  const exportFilters: ExportListFilters = {};
  if (reportKeys.length > 0) exportFilters.reportKeys = reportKeys;
  if (formats.length > 0) exportFilters.formats = formats;
  if (statuses.length > 0) exportFilters.statuses = statuses;
  if (rowRange?.min !== undefined) exportFilters.rowCountMin = rowRange.min;
  if (rowRange?.max !== undefined) exportFilters.rowCountMax = rowRange.max;
  if (createdRange?.from) exportFilters.createdAtFrom = createdRange.from;
  if (createdRange?.to) exportFilters.createdAtTo = createdRange.to;
  if (expiresRange?.from) exportFilters.expiresAtFrom = expiresRange.from;
  if (expiresRange?.to) exportFilters.expiresAtTo = expiresRange.to;
  const listOptions: {
    limit: number;
    cursor: string | undefined;
    filters?: ExportListFilters;
    sort?: ExportListSort;
  } = { limit: pageSize, cursor };
  if (Object.keys(exportFilters).length > 0) {
    listOptions.filters = exportFilters;
  }
  if (tableQuery.sort) {
    listOptions.sort = {
      key: tableQuery.sort.key as ExportListSort["key"],
      direction: tableQuery.sort.direction,
    };
  }
  const jobPage = await listExports(actor, listOptions).catch(
    redirectReportingPageError,
  );
  const filteredOrSorted =
    hasActiveTableFilters(tableQuery) || tableQuery.sort !== null;
  const baseQuery = toSearchParams(params);
  baseQuery.delete("cursor");
  baseQuery.delete("history");
  function exportsHref(
    targetCursor: string | null,
    targetHistory: string[],
  ): string {
    const search = new URLSearchParams(baseQuery);
    search.delete("cursor");
    search.delete("history");
    if (targetCursor) search.set("cursor", targetCursor);
    const encoded = encodeCursorHistory(targetHistory);
    if (encoded) search.set("history", encoded);
    const query = search.toString();
    return query ? `/exports?${query}` : "/exports";
  }
  const currentPage = effectiveCursor ? history.length + 2 : 1;
  const currentHref = exportsHref(effectiveCursor, history);
  const nextHistory = effectiveCursor
    ? pushCursorHistory(history, effectiveCursor)
    : history;
  const nextHref = jobPage.nextCursor
    ? exportsHref(jobPage.nextCursor, nextHistory)
    : null;
  const previousHref =
    history.length > 0
      ? exportsHref(history[history.length - 1] ?? null, history.slice(0, -1))
      : cursor
        ? "/exports"
        : null;
  const canSensitiveExport = can(actor, "hris.export");
  const exportOptions: ExportReportOption[] = canExport
    ? listReportCatalog(actor)
        .filter(
          (entry) =>
            !(entry.sensitive || entry.exportPermission === "hris.export") ||
            canSensitiveExport,
        )
        .map((entry) => ({
          value: entry.key,
          label: t(stripReportsPrefix(entry.title)),
        }))
    : [];
  const requestDisabled = !canExport || exportOptions.length === 0;
  const requestDisabledReason = !canExport
    ? t("export.requiresExportPermission")
    : exportOptions.length === 0
      ? t("export.noReportsAvailable")
      : null;
  const jobs = jobPage.data;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("exports.title")}
        description={t("exports.description")}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={"/reports" as Route}>
                {t("exports.backToReports")}
              </Link>
            </Button>
            <ExportRequestDialog
              reportOptions={exportOptions}
              filters={{}}
              disabled={requestDisabled}
              disabledReason={requestDisabledReason}
              triggerLabel={t("exports.requestExport")}
            />
          </>
        }
      />
      {!requestDisabled ? null : requestDisabledReason ? (
        <p className="text-xs text-muted-foreground">{requestDisabledReason}</p>
      ) : null}
      {jobs.length === 0 && !filteredOrSorted ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("exports.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("exports.emptyDescription")}</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" asChild>
            <Link href={"/reports" as Route}>{t("exports.emptyAction")}</Link>
          </Button>
        </Empty>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={jobs}
            rowKey={(job) => job.id}
            query={tableQuery}
            label={t("exports.tableCaption")}
            resultCount={jobs.length}
            emptyState={t("exports.emptyTitle")}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              <span>{t("exports.showing", { count: jobs.length })}</span>
              <PageSizeSelector
                pageSize={pageSize}
                defaultPageSize={DEFAULT_PAGE_SIZE}
                basePath="/exports"
                baseSearch={baseQuery.toString()}
              />
            </div>
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                {previousHref ? (
                  <PaginationItem>
                    <PaginationPrevious
                      href={previousHref}
                      text={t("exports.pagePrevious")}
                      variant="ghost"
                      size="sm"
                    />
                  </PaginationItem>
                ) : null}
                <PaginationItem>
                  <PaginationLink
                    href={currentHref}
                    isActive
                    aria-label={tAll("common.pageNumber", {
                      page: currentPage,
                    })}
                  >
                    {currentPage}
                  </PaginationLink>
                </PaginationItem>
                {nextHref ? (
                  <PaginationItem>
                    <PaginationNext
                      href={nextHref}
                      text={t("exports.pageNext")}
                      variant="ghost"
                      size="sm"
                    />
                  </PaginationItem>
                ) : null}
              </PaginationContent>
            </Pagination>
          </div>
        </>
      )}
    </div>
  );
}
