import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { listExports } from "@/lib/reporting/export";
import { listReportCatalog } from "@/lib/reporting/queries";
import { redirectReportingPageError } from "@/lib/reporting/ui-page";
type SearchParams = Record<string, string | string[] | undefined>;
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
  const [tRaw, tAllRaw, locale, timezone, jobPage] = await Promise.all([
    getTranslations("reports"),
    getTranslations(),
    getLocale(),
    getReportingTimezone(actor),
    listExports(actor, { limit: 50, cursor }).catch(redirectReportingPageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  function exportsHref(
    targetCursor: string | null,
    targetHistory: string[],
  ): string {
    const search = new URLSearchParams();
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
  const titleByKey = new Map(
    listReportDefinitions().map((definition) => [
      definition.key,
      t(stripReportsPrefix(definition.title)),
    ]),
  );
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
      {jobs.length === 0 ? (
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
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <caption className="sr-only">{t("exports.tableCaption")}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("exports.columns.report")}</TableHead>
                  <TableHead>{t("exports.columns.format")}</TableHead>
                  <TableHead>{t("exports.columns.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("exports.columns.rows")}
                  </TableHead>
                  <TableHead>{t("exports.columns.createdAt")}</TableHead>
                  <TableHead>{t("exports.columns.expiresAt")}</TableHead>
                  <TableHead className="text-right">
                    {t("exports.columns.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((job) => {
                  const statusKey = exportStatusKey(
                    job.status,
                    job.artifactExpiresAt,
                  );
                  const expired = isExportExpired(job.artifactExpiresAt);
                  const definition = getReportDefinition(job.reportKey);
                  const reportLabel =
                    titleByKey.get(job.reportKey) ??
                    definition?.key ??
                    job.reportKey;
                  const disabledReason = !job.artifactReady
                    ? expired
                      ? t("exports.expiredTitle")
                      : t("exports.notReadyTitle")
                    : null;
                  return (
                    <TableRow key={job.id}>
                      <TableCell>
                        <span className="font-medium">{reportLabel}</span>
                        <span className="block font-mono text-xs text-muted-foreground">
                          {job.reportKey}
                        </span>
                      </TableCell>
                      <TableCell>{job.format}</TableCell>
                      <TableCell>
                        <Badge variant={exportStatusBadgeVariant(statusKey)}>
                          {t(`exports.statuses.${statusKey}`)}
                        </Badge>
                        {job.error ? (
                          <p className="mt-1 text-xs text-destructive">
                            {tAll(resolveReportingActionError(job.error))}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {job.rowCount === null
                          ? t("common.dash")
                          : String(job.rowCount)}
                      </TableCell>
                      <TableCell>
                        {formatDateTime(job.createdAt, locale, timezone)}
                      </TableCell>
                      <TableCell>
                        {job.artifactExpiresAt
                          ? formatDateTime(
                              job.artifactExpiresAt,
                              locale,
                              timezone,
                            )
                          : t("common.dash")}
                      </TableCell>
                      <TableCell className="text-right">
                        <ExportDownloadButton
                          exportJobId={job.id}
                          ready={job.artifactReady}
                          disabledReason={disabledReason}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>{t("exports.showing", { count: jobs.length })}</span>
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
