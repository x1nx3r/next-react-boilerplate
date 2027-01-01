import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/common/page-header";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { ExportRequestDialog } from "@/components/reporting/export-request-dialog";
import {
  coerceFilterRecord,
  collectMaskedFieldLabels,
  formatDateTime,
  parseReportFiltersFromSearchParams,
  parseReportPageFromSearchParams,
  parseReportPageSizeFromSearchParams,
  reportHref,
  reportPageHref,
  reportViewHref,
  resolveReportingActionError,
  sanitizeFiltersForClient,
  stripReportsPrefix,
  type SearchParamValue,
  type TranslateFn,
} from "@/components/reporting/helpers";
import { getReportingTimezone } from "@/components/reporting/queries";
import { ReportFiltersForm } from "@/components/reporting/report-filters-form";
import { ReportTable } from "@/components/reporting/report-table";
import {
  DeleteSavedViewButton,
  SavedViewDialog,
} from "@/components/reporting/saved-view-dialogs";
import { PermissionError, can } from "@/lib/identity/authorize";
import { requireActor } from "@/lib/identity/actor";
import { DomainError } from "@/lib/platform/errors";
import { getReportDefinition } from "@/lib/reporting/catalog";
import { REPORT_DEFAULT_PAGE_SIZE } from "@/lib/reporting/pagination";
import {
  canViewReport,
  reportQueryMaskedFields,
  runReport,
} from "@/lib/reporting/queries";
import {
  hasReportTableQuery,
  parseReportTableQuery,
  reportColumnContracts,
} from "@/lib/reporting/table";
import { hasActiveTableFilters, tableQueryParams } from "@/lib/table/query";
import { listSavedViews } from "@/lib/reporting/saved-views";
import type { ReportResult } from "@/lib/reporting/types";
import { redirectReportingPageError } from "@/lib/reporting/ui-page";
export default async function ReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, SearchParamValue>>;
}) {
  const [actor, routeParams, rawSearch] = await Promise.all([
    requireActor(),
    params,
    searchParams,
  ]);
  if (!can(actor, "hris.report.view")) {
    redirect("/403");
  }
  const definition = getReportDefinition(routeParams.key);
  if (!definition) notFound();
  if (!canViewReport(actor, definition)) {
    redirect("/403");
  }
  const parsed = parseReportFiltersFromSearchParams(rawSearch);
  const pageParsed = parseReportPageFromSearchParams(rawSearch);
  const pageSizeParsed = parseReportPageSizeFromSearchParams(rawSearch);
  const requestedPage = pageParsed.page;
  const requestedPageSize = pageSizeParsed.pageSize;
  const requestedOffset = (requestedPage - 1) * requestedPageSize;
  const [tRaw, tAllRaw, locale, timezone, views] = await Promise.all([
    getTranslations("reports"),
    getTranslations(),
    getLocale(),
    getReportingTimezone(actor),
    listSavedViews(actor, { reportKey: definition.key }).catch(
      redirectReportingPageError,
    ),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const appliedView = parsed.viewId
    ? (views.find((view) => view.id === parsed.viewId) ?? null)
    : null;
  const mergedFilters: Record<string, string> = appliedView
    ? { ...coerceFilterRecord(appliedView.filters), ...parsed.filters }
    : parsed.filters;
  let result: ReportResult | null = null;
  let errorCode: string | null =
    parsed.error ?? pageParsed.error ?? pageSizeParsed.error;
  const hasTableQuery = hasReportTableQuery(rawSearch);
  if (!errorCode) {
    try {
      const runOptions: {
        pagination?: { limit: number; offset: number };
        tableQuery?: typeof rawSearch;
      } = {};
      if (
        requestedOffset > 0 ||
        requestedPageSize !== REPORT_DEFAULT_PAGE_SIZE
      ) {
        runOptions.pagination = {
          limit: requestedPageSize,
          offset: requestedOffset,
        };
      }
      if (hasTableQuery) {
        runOptions.tableQuery = rawSearch;
      }
      result =
        Object.keys(runOptions).length > 0
          ? await runReport(actor, definition.key, mergedFilters, runOptions)
          : await runReport(actor, definition.key, mergedFilters);
    } catch (error) {
      const code =
        error instanceof DomainError
          ? error.code
          : error instanceof PermissionError
            ? error.code
            : null;
      if (
        code === "VALIDATION_FAILED" ||
        code === "FILTER_NOT_ALLOWED" ||
        code === "RANGE_TOO_LARGE"
      ) {
        errorCode = code;
      } else {
        redirectReportingPageError(error);
      }
    }
  }
  const reportTitle = t(stripReportsPrefix(definition.title));
  const columnLabels: Record<string, string> = {};
  for (const column of definition.columns) {
    columnLabels[column.key] = t(stripReportsPrefix(column.label));
  }
  const displayMaskedFields = result
    ? result.maskedFields.filter((field) =>
        result.columns.some((column) => column.key === field),
      )
    : [];
  const maskedFieldLabels = result
    ? collectMaskedFieldLabels(result.columns, displayMaskedFields, t)
    : [];
  const queryMaskedFields = result
    ? reportQueryMaskedFields(actor, result.columns)
    : [];
  const controlMaskedFields = [
    ...new Set([...displayMaskedFields, ...queryMaskedFields]),
  ];
  const tableContracts = result
    ? reportColumnContracts(definition.key, result.columns, controlMaskedFields)
    : [];
  const tableQueryState = hasTableQuery
    ? parseReportTableQuery(rawSearch, tableContracts)
    : { filters: {}, sort: null };
  const tableParams = tableQueryParams(tableQueryState);
  const canShare = can(actor, "hris.report.catalog.manage");
  const hasExport = can(actor, "hris.report.export");
  const needsSensitiveExport =
    definition.sensitive === true ||
    definition.exportPermission === "hris.export";
  const canExport =
    hasExport &&
    canViewReport(actor, definition) &&
    (!needsSensitiveExport || can(actor, "hris.export"));
  const exportDisabledReason = !result
    ? t("export.unavailable")
    : !hasExport
      ? t("export.requiresExportPermission")
      : needsSensitiveExport && !can(actor, "hris.export")
        ? t("export.requiresSensitivePermission")
        : null;
  const clientFilters = sanitizeFiltersForClient(
    result ? result.filters : mergedFilters,
  );
  const hasActiveFilters =
    Object.keys(mergedFilters).length > 0 ||
    hasActiveTableFilters(tableQueryState);
  const pageSize = result?.limit ?? requestedPageSize;
  const pageOffset = result?.offset ?? requestedOffset;
  const currentPage = Math.floor(pageOffset / pageSize) + 1;
  const nextOffset =
    result?.nextOffset !== undefined
      ? result.nextOffset
      : result && pageOffset + result.rows.length < result.total
        ? pageOffset + result.rows.length
        : null;
  const hasNextPage = nextOffset !== null;
  const showingFrom = result && result.rows.length > 0 ? pageOffset + 1 : 0;
  const showingTo = result ? pageOffset + result.rows.length : 0;
  const previousHref =
    currentPage > 1
      ? (reportPageHref(
          definition.key,
          mergedFilters,
          parsed.viewId,
          currentPage - 1,
          tableParams,
          pageSize,
        ) as Route)
      : null;
  const nextHref = hasNextPage
    ? (reportPageHref(
        definition.key,
        mergedFilters,
        parsed.viewId,
        currentPage + 1,
        tableParams,
        pageSize,
      ) as Route)
    : null;
  const currentHref = reportPageHref(
    definition.key,
    mergedFilters,
    parsed.viewId,
    currentPage,
    tableParams,
    pageSize,
  ) as Route;
  const pageSizeBaseSearch = currentHref.includes("?")
    ? currentHref.slice(currentHref.indexOf("?") + 1)
    : "";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={reportTitle}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={"/reports" as Route}>
                {t("detail.backToReports")}
              </Link>
            </Button>
            {result ? (
              <SavedViewDialog
                mode="create"
                reportKey={definition.key}
                filters={clientFilters}
                canShare={canShare}
              />
            ) : null}
            <ExportRequestDialog
              reportKey={definition.key}
              reportTitle={reportTitle}
              filters={clientFilters}
              disabled={!canExport || !result}
              disabledReason={exportDisabledReason}
            />
          </>
        }
      />
      {!canExport && exportDisabledReason ? (
        <p className="text-xs text-muted-foreground">{exportDisabledReason}</p>
      ) : null}
      {errorCode ? (
        <Alert variant="destructive">
          <AlertTitle>{t("detail.errorTitle")}</AlertTitle>
          <AlertDescription>
            {tAll(resolveReportingActionError(errorCode))}
          </AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("detail.filtersTitle")}</CardTitle>
          <CardDescription>{t("detail.filtersDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ReportFiltersForm
            reportKey={definition.key}
            filterKeys={definition.filters}
            defaultValues={mergedFilters}
          />
        </CardContent>
      </Card>
      {result ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{t("detail.totalRows", { count: result.total })}</span>
          {result.rows.length > 0 ? (
            <span>
              {tAll("common.showing", {
                from: showingFrom,
                to: showingTo,
                total: result.total,
              })}
            </span>
          ) : null}
          <span>
            {t("detail.asOf", {
              time: formatDateTime(result.asOf, locale, timezone),
            })}
          </span>
          {appliedView ? (
            <Badge variant="secondary">
              {t("views.applied")}: {appliedView.name}
            </Badge>
          ) : null}
          {appliedView ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href={reportHref(definition.key) as Route}>
                {t("detail.clearView")}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      {result && displayMaskedFields.length > 0 ? (
        <Alert>
          <AlertTitle>{t("detail.maskedTitle")}</AlertTitle>
          <AlertDescription>
            {t("detail.maskedDescription", {
              fields: maskedFieldLabels.join(", "),
            })}
          </AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("views.sectionTitle")}</CardTitle>
          <CardDescription>{t("views.sectionDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          {views.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("views.emptyTitle")}</EmptyTitle>
                <EmptyDescription>
                  {t("views.emptyDescription")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {views.map((view) => {
                const isOwner = view.userId === actor.userId;
                const isApplied = appliedView?.id === view.id;
                return (
                  <li
                    key={view.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                  >
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium">
                          {view.name}
                        </span>
                        <Badge
                          variant={
                            view.visibility === "SHARED" ? "default" : "outline"
                          }
                        >
                          {view.visibility === "SHARED"
                            ? isOwner
                              ? t("views.shared")
                              : t("views.sharedByOther")
                            : t("views.private")}
                        </Badge>
                        {isApplied ? (
                          <Badge variant="secondary">
                            {t("views.applied")}
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {t("views.updatedAt", {
                          time: formatDateTime(
                            view.updatedAt,
                            locale,
                            timezone,
                          ),
                        })}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          href={
                            reportViewHref(definition.key, view.id) as Route
                          }
                        >
                          {t("views.apply")}
                        </Link>
                      </Button>
                      {isOwner ? (
                        <>
                          <SavedViewDialog
                            mode="edit"
                            reportKey={definition.key}
                            target={{
                              id: view.id,
                              name: view.name,
                              visibility: view.visibility,
                              updatedAt: view.updatedAt,
                            }}
                            canShare={canShare}
                          />
                          <DeleteSavedViewButton
                            reportKey={definition.key}
                            viewId={view.id}
                            viewName={view.name}
                          />
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      {result && result.rows.length > 0 ? (
        <>
          <ReportTable
            reportKey={definition.key}
            columns={result.columns}
            rows={result.rows}
            maskedFields={displayMaskedFields}
            controlMaskedFields={controlMaskedFields}
            columnLabels={columnLabels}
            caption={t("detail.tableCaption", { report: reportTitle })}
            emptyValue={t("common.dash")}
            query={tableQueryState}
            resultCount={result.total}
            translate={tAll}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PageSizeSelector
              pageSize={pageSize}
              defaultPageSize={REPORT_DEFAULT_PAGE_SIZE}
              basePath={reportHref(definition.key)}
              baseSearch={pageSizeBaseSearch}
            />
            {currentPage > 1 || hasNextPage ? (
              <Pagination
                className="mx-0 w-auto justify-start sm:justify-end"
                aria-label={tAll("common.pagination")}
              >
                <PaginationContent>
                  {previousHref ? (
                    <PaginationItem>
                      <PaginationPrevious
                        href={previousHref}
                        text={tAll("common.previous")}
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
                        text={tAll("common.next")}
                        variant="ghost"
                        size="sm"
                      />
                    </PaginationItem>
                  ) : null}
                </PaginationContent>
              </Pagination>
            ) : null}
          </div>
        </>
      ) : null}
      {result && result.rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("detail.emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("detail.emptyDescription")}</EmptyDescription>
          </EmptyHeader>
          {hasActiveFilters ? (
            <Button variant="outline" asChild>
              <Link href={reportHref(definition.key) as Route}>
                {t("detail.clearFilters")}
              </Link>
            </Button>
          ) : null}
        </Empty>
      ) : null}
    </div>
  );
}
