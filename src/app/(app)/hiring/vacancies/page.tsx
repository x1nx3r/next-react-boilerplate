import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import {
  firstSearchParam,
  formatDateTime,
  parseHistoryParam,
  serializeHistoryParam,
  type TranslateFn,
} from "@/components/hiring/helpers";
import { listHiringCompanies } from "@/components/hiring/queries";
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
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import {
  listVacancies,
  type ListVacanciesFilter,
} from "@/lib/hiring/vacancy-queries";
import type { VacancyView } from "@/lib/hiring/vacancies";
import { DomainError } from "@/lib/platform/errors";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  getTableTextFilter,
  parseTableQuery,
  tableQueryParams,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 20;

const STATUS_VALUES = [
  "DRAFT",
  "OPEN",
  "ON_HOLD",
  "CLOSED",
  "ARCHIVED",
] as const;

function statusVariant(status: string) {
  if (status === "OPEN") return "default" as const;
  if (status === "DRAFT") return "outline" as const;
  return "secondary" as const;
}

function legacyVacanciesRedirect(params: SearchParams): string | null {
  const status = firstSearchParam(params.status);
  if (!status) return null;
  const search = toSearchParams(params);
  search.delete("status");
  if (!search.has("f.status")) search.set("f.status", status);
  const query = search.toString();
  return query ? `/hiring/vacancies?${query}` : "/hiring/vacancies";
}

export default async function HiringVacanciesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.hiring.vacancy.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyVacanciesRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const canEdit = can(actor, "hris.hiring.vacancy.edit");
  const [tRaw, tAllRaw, locale, companies] = await Promise.all([
    getTranslations("hiring"),
    getTranslations(),
    getLocale(),
    listHiringCompanies(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const companyLabels = new Map(
    companies.map((company) => [
      company.id,
      `${company.code} — ${company.name}`,
    ]),
  );
  const companyTimezones = new Map(
    companies.map((company) => [company.id, company.timezone]),
  );
  const companyOptions = companies.map((company) => ({
    value: company.id,
    label: `${company.code} — ${company.name}`,
  }));
  const columns: DataTableColumn<VacancyView>[] = [
    {
      key: "title",
      header: t("vacancies.columns.title"),
      type: "text",
      sortKey: "title",
      render: (vacancy) => (
        <Link
          href={`/hiring/vacancies/${vacancy.vacancyId}` as Route}
          className="font-medium underline-offset-4 hover:underline"
        >
          {vacancy.title}
        </Link>
      ),
    },
    {
      key: "company",
      header: t("vacancies.columns.company"),
      type: "reference",
      sortKey: "company",
      filter:
        companyOptions.length > 0
          ? { kind: "reference", options: companyOptions }
          : false,
      render: (vacancy) => (
        <span className="text-sm">
          {companyLabels.get(vacancy.companyId) ?? "—"}
        </span>
      ),
    },
    {
      key: "headcount",
      header: t("vacancies.columns.headcount"),
      type: "number",
      sortKey: "headcount",
      align: "right",
      render: (vacancy) => vacancy.headcount,
    },
    {
      key: "status",
      header: t("vacancies.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: STATUS_VALUES.map((status) => ({
          value: status,
          label: t(`enums.vacancyStatus.${status}`),
        })),
      },
      render: (vacancy) => (
        <Badge variant={statusVariant(vacancy.status)}>
          {t(`enums.vacancyStatus.${vacancy.status}`)}
        </Badge>
      ),
    },
    {
      key: "publishedAt",
      header: t("vacancies.columns.publishedAt"),
      type: "datetime",
      sortKey: "publishedAt",
      filter: { kind: "date" },
      render: (vacancy) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateTime(
            vacancy.publishedAt,
            locale,
            companyTimezones.get(vacancy.companyId),
          )}
        </span>
      ),
    },
    {
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (vacancy) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/hiring/vacancies/${vacancy.vacancyId}` as Route}>
              {t("vacancies.viewDetail")}
            </Link>
          </Button>
          {canEdit &&
          vacancy.status !== "CLOSED" &&
          vacancy.status !== "ARCHIVED" ? (
            <Button variant="outline" size="sm" asChild>
              <Link
                href={`/hiring/vacancies/${vacancy.vacancyId}/edit` as Route}
              >
                {tAll("common.edit")}
              </Link>
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const pageSize = parseTablePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const q = firstSearchParam(params.q)?.slice(0, 100);
  const cursor = firstSearchParam(params.cursor);
  const history = parseHistoryParam(params.history);
  const title = getTableTextFilter(tableQuery, "title");
  const companyIds = getTableListFilter(tableQuery, "company");
  const headcount = getTableNumberRangeFilter(tableQuery, "headcount");
  const statuses = getTableListFilter(tableQuery, "status");
  const publishedAt = getTableDateRangeFilter(tableQuery, "publishedAt");
  const filters: ListVacanciesFilter = {
    ...(companyIds.length > 0 ? { companyIds } : {}),
    ...(statuses.length > 0
      ? { statuses: statuses as ListVacanciesFilter["statuses"] }
      : {}),
    ...(title ? { title } : {}),
    ...(headcount?.min !== undefined ? { headcountMin: headcount.min } : {}),
    ...(headcount?.max !== undefined ? { headcountMax: headcount.max } : {}),
    ...(publishedAt?.from
      ? { publishedFrom: new Date(`${publishedAt.from}T00:00:00.000Z`) }
      : {}),
    ...(publishedAt?.to
      ? { publishedTo: new Date(`${publishedAt.to}T23:59:59.999Z`) }
      : {}),
    ...(q ? { q } : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    ...(cursor ? { cursor } : {}),
    limit: pageSize,
  };
  let result: Awaited<ReturnType<typeof listVacancies>>;
  let invalidCursor = false;
  try {
    result = await listVacancies(actor, filters);
  } catch (error) {
    if (
      error instanceof DomainError &&
      error.code === "VALIDATION_FAILED" &&
      cursor &&
      error.fields?.cursor === "invalid_cursor"
    ) {
      invalidCursor = true;
      result = await listVacancies(actor, {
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
  if (q) searchBase.set("q", q);
  if (pageSize !== DEFAULT_PAGE_SIZE) {
    searchBase.set("pageSize", String(pageSize));
  }
  function hrefFor(cursorValue: string | null, historyValue: string[]) {
    const search = new URLSearchParams(searchBase);
    if (cursorValue) search.set("cursor", cursorValue);
    const encoded = serializeHistoryParam(historyValue);
    if (encoded) search.set("history", encoded);
    const query = search.toString();
    return query ? `/hiring/vacancies?${query}` : "/hiring/vacancies";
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
        title={t("vacancies.title")}
        description={t("vacancies.description")}
        actions={
          canEdit ? (
            <Button asChild size="sm">
              <Link href={"/hiring/vacancies/new" as Route}>
                <PlusIcon />
                {t("vacancies.create")}
              </Link>
            </Button>
          ) : null
        }
      />
      {invalidCursor ? (
        <p className="text-sm text-muted-foreground">
          {t("vacancies.invalidCursor")}
        </p>
      ) : null}
      <DataTable
        columns={columns}
        rows={result.data}
        rowKey={(vacancy) => vacancy.vacancyId}
        rowHref={(vacancy) => `/hiring/vacancies/${vacancy.vacancyId}`}
        query={tableQuery}
        label={t("vacancies.title")}
        resultCount={result.data.length}
        emptyState={t("vacancies.empty")}
        quickSearch={{
          param: "q",
          value: q ?? "",
          label: t("vacancies.searchLabel"),
          placeholder: t("vacancies.searchPlaceholder"),
        }}
      />
      {result.data.length > 0 || nextHref || previousHref ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSizeSelector
            pageSize={pageSize}
            defaultPageSize={DEFAULT_PAGE_SIZE}
            basePath="/hiring/vacancies"
            baseSearch={searchBase.toString()}
          />
          {nextHref || previousHref ? (
            <Pagination className="mx-0 w-auto justify-start sm:justify-end">
              <PaginationContent>
                <PaginationItem>
                  {previousHref ? (
                    <PaginationPrevious
                      href={previousHref}
                      text={tAll("common.previous")}
                      variant="ghost"
                      size="sm"
                    />
                  ) : null}
                </PaginationItem>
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
                <PaginationItem>
                  {nextHref ? (
                    <PaginationNext
                      href={nextHref}
                      text={tAll("common.next")}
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
