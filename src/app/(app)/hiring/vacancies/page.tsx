import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  buildHiringHref,
  firstSearchParam,
  formatDateTime,
  parseHistoryParam,
  parseVacancyStatusFilter,
  serializeHistoryParam,
} from "@/components/hiring/helpers";
import {
  listHiringCompanies,
  listHiringDefaultPipeline,
  listHiringEmployees,
  listHiringEmploymentTypes,
  listHiringOrgUnits,
  listHiringPositions,
} from "@/components/hiring/queries";
import { VacancyDialog } from "@/components/hiring/vacancy-dialog";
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
  EmptyContent,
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
import { popCursorHistory, pushCursorHistory } from "@/lib/identity/schemas";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { listVacancies } from "@/lib/hiring/vacancy-queries";
import { DomainError } from "@/lib/platform/errors";

type SearchParams = Record<string, string | string[] | undefined>;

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

export default async function HiringVacanciesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.hiring.vacancy.read")) {
    redirect("/403");
  }
  const canEdit = can(actor, "hris.hiring.vacancy.edit");
  const statusFilter = parseVacancyStatusFilter(
    firstSearchParam(params.status),
  );
  const q = firstSearchParam(params.q);
  const cursor = firstSearchParam(params.cursor);
  const history = parseHistoryParam(params.history);
  const filters = {
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(q ? { q } : {}),
    ...(cursor ? { cursor } : {}),
    limit: 20,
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
  const [tRaw, tAllRaw, locale, companies] = await Promise.all([
    getTranslations("hiring"),
    getTranslations(),
    getLocale(),
    listHiringCompanies(actor),
  ]);
  const [positions, orgUnits, employmentTypes, employees, defaultPipeline] =
    canEdit
      ? await Promise.all([
          listHiringPositions(actor),
          listHiringOrgUnits(actor),
          listHiringEmploymentTypes(actor),
          listHiringEmployees(actor),
          listHiringDefaultPipeline(actor),
        ])
      : [[], [], [], [], []];
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const formOptions = {
    companies,
    positions,
    orgUnits,
    employmentTypes,
    employees,
  };
  const companyLabels = new Map(
    companies.map((company) => [
      company.id,
      `${company.code} — ${company.name}`,
    ]),
  );
  const companyTimezones = new Map(
    companies.map((company) => [company.id, company.timezone]),
  );
  const effectiveHistory = invalidCursor ? [] : history;
  const effectiveCursor = invalidCursor ? null : (cursor ?? null);
  const extraParams = {
    status: statusFilter,
    q,
  };
  const nextHref = result.nextCursor
    ? buildHiringHref("/hiring/vacancies", {
        ...extraParams,
        cursor: result.nextCursor,
        history: serializeHistoryParam(
          pushCursorHistory(effectiveHistory, effectiveCursor),
        ),
      })
    : null;
  const previous = popCursorHistory(effectiveHistory);
  const previousHref =
    effectiveHistory.length > 0
      ? buildHiringHref("/hiring/vacancies", {
          ...extraParams,
          cursor: previous.cursor ?? undefined,
          history: serializeHistoryParam(previous.history),
        })
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = buildHiringHref("/hiring/vacancies", {
    ...extraParams,
    cursor: effectiveCursor ?? undefined,
    history: serializeHistoryParam(effectiveHistory),
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("vacancies.title")}
        description={t("vacancies.description")}
        actions={
          canEdit ? (
            <VacancyDialog
              mode="create"
              options={formOptions}
              defaultPipeline={defaultPipeline}
            />
          ) : null
        }
      />
      <div className="flex flex-col gap-3">
        <div
          role="group"
          className="flex flex-wrap gap-2"
          aria-label={t("vacancies.statusFilter")}
        >
          <Button
            variant={statusFilter ? "ghost" : "outline"}
            size="sm"
            asChild
          >
            <Link
              href={"/hiring/vacancies" as Route}
              aria-current={!statusFilter ? "page" : undefined}
            >
              {t("vacancies.allStatuses")}
            </Link>
          </Button>
          {STATUS_VALUES.map((status) => (
            <Button
              key={status}
              variant={statusFilter === status ? "outline" : "ghost"}
              size="sm"
              asChild
            >
              <Link
                href={
                  buildHiringHref("/hiring/vacancies", {
                    status,
                    q,
                  }) as Route
                }
                aria-current={statusFilter === status ? "page" : undefined}
              >
                {t(`enums.vacancyStatus.${status}`)}
              </Link>
            </Button>
          ))}
        </div>
        <form
          action="/hiring/vacancies"
          method="get"
          className="flex flex-wrap items-end gap-2"
        >
          <label htmlFor="vacancy-search" className="sr-only">
            {t("vacancies.searchLabel")}
          </label>
          <input
            id="vacancy-search"
            name="q"
            defaultValue={q ?? ""}
            placeholder={t("vacancies.searchPlaceholder")}
            className="h-9 w-full max-w-sm rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
          {statusFilter ? (
            <input type="hidden" name="status" value={statusFilter} />
          ) : null}
          <Button type="submit" variant="outline" size="sm">
            {tAll("common.search")}
          </Button>
        </form>
      </div>
      {invalidCursor ? (
        <p className="text-sm text-muted-foreground">
          {t("vacancies.invalidCursor")}
        </p>
      ) : null}
      {result.data.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("vacancies.empty")}</EmptyTitle>
            <EmptyDescription>{t("vacancies.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canEdit ? (
            <EmptyContent>
              <VacancyDialog
                mode="create"
                options={formOptions}
                defaultPipeline={defaultPipeline}
              />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("vacancies.columns.title")}</TableHead>
                <TableHead>{t("vacancies.columns.company")}</TableHead>
                <TableHead>{t("vacancies.columns.headcount")}</TableHead>
                <TableHead>{t("vacancies.columns.status")}</TableHead>
                <TableHead>{t("vacancies.columns.publishedAt")}</TableHead>
                <TableHead className="text-right">
                  {tAll("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.map((vacancy) => (
                <ClickableTableRow
                  key={vacancy.vacancyId}
                  href={`/hiring/vacancies/${vacancy.vacancyId}`}
                >
                  <TableCell className="font-medium">
                    <Link
                      href={`/hiring/vacancies/${vacancy.vacancyId}` as Route}
                      className="underline-offset-4 hover:underline"
                    >
                      {vacancy.title}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">
                    {companyLabels.get(vacancy.companyId) ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm">{vacancy.headcount}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(vacancy.status)}>
                      {t(`enums.vacancyStatus.${vacancy.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatDateTime(
                      vacancy.publishedAt,
                      locale,
                      companyTimezones.get(vacancy.companyId),
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="ghost" size="sm" asChild>
                        <Link
                          href={
                            `/hiring/vacancies/${vacancy.vacancyId}` as Route
                          }
                        >
                          {t("vacancies.viewDetail")}
                        </Link>
                      </Button>
                      {canEdit &&
                      vacancy.status !== "CLOSED" &&
                      vacancy.status !== "ARCHIVED" ? (
                        <VacancyDialog
                          mode="edit"
                          vacancy={vacancy}
                          options={formOptions}
                          defaultPipeline={defaultPipeline}
                        />
                      ) : null}
                    </div>
                  </TableCell>
                </ClickableTableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {nextHref || previousHref ? (
        <Pagination className="mx-0 w-full justify-between">
          <PaginationContent className="w-full justify-between">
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
                aria-label={tAll("common.pageNumber", { page: currentPage })}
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
  );
}
