import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  APPLICATION_STAGE_FILTER_VALUES,
  firstSearchParam,
  formatDateTime,
  humanizeStageKey,
  parseHistoryParam,
  serializeHistoryParam,
} from "@/components/hiring/helpers";
import { listHiringSourcesForActor } from "@/components/hiring/queries";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { popCursorHistory, pushCursorHistory } from "@/lib/identity/schemas";
import {
  listCandidates,
  type CandidateListRow,
  type ListCandidatesFilter,
} from "@/lib/hiring/candidate-queries";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableTextFilter,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 20;

function applicationStatusVariant(status: string) {
  if (status === "HIRED") return "default" as const;
  if (status === "IN_PROGRESS") return "outline" as const;
  return "secondary" as const;
}

function legacyCandidatesRedirect(params: SearchParams): string | null {
  const vacancyId = firstSearchParam(params.vacancyId);
  const stage = firstSearchParam(params.stage);
  const source = firstSearchParam(params.source);
  const from = firstSearchParam(params.from);
  const to = firstSearchParam(params.to);
  if (!vacancyId && !stage && !source && !from && !to) return null;
  const search = toSearchParams(params);
  search.delete("vacancyId");
  search.delete("stage");
  search.delete("source");
  search.delete("from");
  search.delete("to");
  if (vacancyId && !search.has("f.applications")) {
    search.set("f.applications", vacancyId);
  }
  if (stage && !search.has("f.stage")) {
    search.set("f.stage", stage.toUpperCase());
  }
  if (source && !search.has("f.source")) {
    search.set("f.source", source.toUpperCase());
  }
  if (from && !search.has("f.appliedAt.from")) {
    search.set("f.appliedAt.from", from);
  }
  if (to && !search.has("f.appliedAt.to")) {
    search.set("f.appliedAt.to", to);
  }
  const query = search.toString();
  return query ? `/hiring/candidates?${query}` : "/hiring/candidates";
}

export default async function HiringCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.hiring.candidate.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyCandidatesRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const [tRaw, tCommonRaw, locale, rawSources] = await Promise.all([
    getTranslations("hiring"),
    getTranslations("common"),
    getLocale(),
    listHiringSourcesForActor(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tCommon = tCommonRaw as unknown as TranslateFn;
  const sourceOptions: { value: string; label: string }[] = [];
  const seenSources = new Set<string>();
  for (const raw of rawSources) {
    const value = raw.trim().toUpperCase();
    if (!value || seenSources.has(value)) continue;
    seenSources.add(value);
    sourceOptions.push({ value, label: raw.trim() || value });
  }
  const rawSourceFilters = (
    Array.isArray(params["f.source"])
      ? params["f.source"]
      : params["f.source"]
        ? [params["f.source"]]
        : []
  )
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  for (const value of rawSourceFilters) {
    if (!seenSources.has(value)) {
      seenSources.add(value);
      sourceOptions.push({ value, label: value });
    }
  }
  const stageOptions = APPLICATION_STAGE_FILTER_VALUES.map((value) => ({
    value,
    label: humanizeStageKey(value),
  }));
  const columns: DataTableColumn<CandidateListRow>[] = [
    {
      key: "name",
      header: t("candidates.columns.name"),
      type: "text",
      sortKey: "name",
      render: (candidate) => (
        <Link
          href={`/hiring/candidates/${candidate.candidateId}` as Route}
          className="font-medium underline-offset-4 hover:underline"
        >
          {candidate.fullName}
        </Link>
      ),
    },
    {
      key: "email",
      header: t("candidates.columns.email"),
      type: "text",
      sortKey: "email",
      render: (candidate) => <span className="text-sm">{candidate.email}</span>,
    },
    {
      key: "phone",
      header: t("candidates.columns.phone"),
      type: "text",
      sortKey: "phone",
      render: (candidate) => (
        <span className="text-sm">{candidate.phone ?? "—"}</span>
      ),
    },
    {
      key: "stage",
      header: t("candidates.columns.stage"),
      type: "enum",
      sortKey: null,
      filter: { kind: "enum", options: stageOptions },
      render: (candidate) => {
        const latest = candidate.applications[0];
        return latest ? (
          <Badge variant="outline">
            {humanizeStageKey(latest.currentStage)}
          </Badge>
        ) : (
          "—"
        );
      },
    },
    {
      key: "applications",
      header: t("candidates.columns.applications"),
      type: "text",
      sortKey: "applications",
      render: (candidate) => (
        <div className="flex flex-col gap-1">
          {candidate.applications.map((application) => (
            <div
              key={application.applicationId}
              className="flex flex-wrap items-center gap-1 text-xs"
            >
              <span>{application.vacancyTitle}</span>
              <Badge variant="outline">
                {humanizeStageKey(application.currentStage)}
              </Badge>
              <Badge variant={applicationStatusVariant(application.status)}>
                {t(`enums.applicationStatus.${application.status}`)}
              </Badge>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: "source",
      header: t("candidates.columns.source"),
      type: "enum",
      sortKey: null,
      filter:
        sourceOptions.length > 0
          ? { kind: "enum", options: sourceOptions }
          : false,
      render: (candidate) => (
        <span className="text-sm">
          {candidate.applications[0]?.source ?? "—"}
        </span>
      ),
    },
    {
      key: "appliedAt",
      header: t("candidates.columns.appliedAt"),
      type: "datetime",
      sortKey: "appliedAt",
      filter: { kind: "date" },
      render: (candidate) => {
        const latest = candidate.applications[0];
        return (
          <span className="text-sm whitespace-nowrap">
            {latest ? formatDateTime(latest.appliedAt, locale) : "—"}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: t("common.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (candidate) => (
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/hiring/candidates/${candidate.candidateId}` as Route}>
            {t("candidates.viewDetail")}
          </Link>
        </Button>
      ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const cursor = firstSearchParam(params.cursor);
  const history = parseHistoryParam(params.history);
  const name = getTableTextFilter(tableQuery, "name");
  const email = getTableTextFilter(tableQuery, "email");
  const phone = getTableTextFilter(tableQuery, "phone");
  const stages = getTableListFilter(tableQuery, "stage");
  const applicationQuery = getTableTextFilter(tableQuery, "applications");
  const sources = getTableListFilter(tableQuery, "source");
  const appliedAt = getTableDateRangeFilter(tableQuery, "appliedAt");
  const filters: ListCandidatesFilter = {
    ...(name ? { name } : {}),
    ...(email ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(stages.length > 0 ? { stages } : {}),
    ...(applicationQuery ? { applicationQuery } : {}),
    ...(sources.length > 0 ? { sources } : {}),
    ...(appliedAt?.from
      ? { from: new Date(`${appliedAt.from}T00:00:00.000Z`) }
      : {}),
    ...(appliedAt?.to ? { to: new Date(`${appliedAt.to}T23:59:59.999Z`) } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    ...(cursor ? { cursor } : {}),
    limit: pageSize,
  };
  let result: Awaited<ReturnType<typeof listCandidates>>;
  let invalidCursor = false;
  try {
    result = await listCandidates(actor, filters);
  } catch (error) {
    if (
      error instanceof DomainError &&
      error.code === "VALIDATION_FAILED" &&
      cursor &&
      error.fields?.cursor === "invalid_cursor"
    ) {
      invalidCursor = true;
      result = await listCandidates(actor, {
        ...filters,
        cursor: undefined,
      }).catch(redirectHiringPageError);
    } else {
      redirectHiringPageError(error);
    }
  }
  const effectiveHistory = invalidCursor ? [] : history;
  const effectiveCursor = invalidCursor ? null : (cursor ?? null);
  const searchBase = tableQueryParams(tableQuery);
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    searchBase.set("pageSize", String(pageSize));
  }
  function hrefFor(cursorValue: string | null, historyValue: string[]) {
    const search = new URLSearchParams(searchBase);
    if (cursorValue) search.set("cursor", cursorValue);
    const encoded = serializeHistoryParam(historyValue);
    if (encoded) search.set("history", encoded);
    const query = search.toString();
    return query ? `/hiring/candidates?${query}` : "/hiring/candidates";
  }
  const nextHref = result.nextCursor
    ? hrefFor(
        result.nextCursor,
        pushCursorHistory(effectiveHistory, effectiveCursor),
      )
    : null;
  const previous = popCursorHistory(effectiveHistory);
  const previousHref =
    effectiveHistory.length > 0
      ? hrefFor(previous.cursor, previous.history)
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = hrefFor(effectiveCursor, effectiveHistory);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("candidates.title")}
        description={t("candidates.description")}
      />
      {invalidCursor ? (
        <p className="text-sm text-muted-foreground">
          {t("candidates.invalidCursor")}
        </p>
      ) : null}
      <DataTable
        columns={columns}
        rows={result.data}
        rowKey={(candidate) => candidate.candidateId}
        rowHref={(candidate) => `/hiring/candidates/${candidate.candidateId}`}
        query={tableQuery}
        label={t("candidates.title")}
        resultCount={result.data.length}
        emptyState={t("candidates.empty")}
      />
      {result.data.length > 0 || nextHref || previousHref ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSizeSelector
            pageSize={pageSize}
            defaultPageSize={DEFAULT_PAGE_SIZE}
            basePath="/hiring/candidates"
            baseSearch={searchBase.toString()}
          />
          {nextHref || previousHref ? (
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                <PaginationItem>
                  {previousHref ? (
                    <PaginationPrevious
                      href={previousHref}
                      text={tCommon("previous")}
                      variant="ghost"
                      size="sm"
                    />
                  ) : null}
                </PaginationItem>
                <PaginationItem>
                  <PaginationLink
                    href={currentHref}
                    isActive
                    aria-label={tCommon("pageNumber", { page: currentPage })}
                  >
                    {currentPage}
                  </PaginationLink>
                </PaginationItem>
                <PaginationItem>
                  {nextHref ? (
                    <PaginationNext
                      href={nextHref}
                      text={tCommon("next")}
                      variant="ghost"
                      size="sm"
                    />
                  ) : null}
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
