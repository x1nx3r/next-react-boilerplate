import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { CandidateFilters } from "@/components/hiring/candidate-filters";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  APPLICATION_STAGE_FILTER_VALUES,
  buildHiringHref,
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
import { popCursorHistory, pushCursorHistory } from "@/lib/identity/schemas";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { listCandidates } from "@/lib/hiring/candidate-queries";
import { listVacancies } from "@/lib/hiring/vacancy-queries";
import { DomainError } from "@/lib/platform/errors";

type SearchParams = Record<string, string | string[] | undefined>;

function applicationStatusVariant(status: string) {
  if (status === "HIRED") return "default" as const;
  if (status === "IN_PROGRESS") return "outline" as const;
  return "secondary" as const;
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
  const vacancyId = firstSearchParam(params.vacancyId);
  const stage = firstSearchParam(params.stage)?.toUpperCase();
  const source = firstSearchParam(params.source)?.toUpperCase();
  const from = firstSearchParam(params.from);
  const to = firstSearchParam(params.to);
  const cursor = firstSearchParam(params.cursor);
  const history = parseHistoryParam(params.history);
  const filters = {
    ...(vacancyId ? { vacancyId } : {}),
    ...(stage ? { stage } : {}),
    ...(source ? { source } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(cursor ? { cursor } : {}),
    limit: 20,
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
  const [tRaw, tCommonRaw, locale, sources, vacancies] = await Promise.all([
    getTranslations("hiring"),
    getTranslations("common"),
    getLocale(),
    listHiringSourcesForActor(actor),
    can(actor, "hris.hiring.vacancy.read")
      ? listVacancies(actor, { limit: 100 })
          .then((page) => page.data)
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tCommon = tCommonRaw as unknown as TranslateFn;
  const effectiveHistory = invalidCursor ? [] : history;
  const effectiveCursor = invalidCursor ? null : (cursor ?? null);
  const extraParams = { vacancyId, stage, source, from, to };
  const nextHref = result.nextCursor
    ? buildHiringHref("/hiring/candidates", {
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
      ? buildHiringHref("/hiring/candidates", {
          ...extraParams,
          cursor: previous.cursor ?? undefined,
          history: serializeHistoryParam(previous.history),
        })
      : null;
  const currentPage = effectiveHistory.length + 1;
  const currentHref = buildHiringHref("/hiring/candidates", {
    ...extraParams,
    cursor: effectiveCursor ?? undefined,
    history: serializeHistoryParam(effectiveHistory),
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("candidates.title")}
        description={t("candidates.description")}
      />
      <CandidateFilters
        initial={{ vacancyId, stage, source, from, to }}
        vacancies={vacancies.map((vacancy) => ({
          id: vacancy.vacancyId,
          title: vacancy.title,
        }))}
        sources={sources}
        stages={[...APPLICATION_STAGE_FILTER_VALUES]}
      />
      {invalidCursor ? (
        <p className="text-sm text-muted-foreground">
          {t("candidates.invalidCursor")}
        </p>
      ) : null}
      {result.data.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("candidates.empty")}</EmptyTitle>
            <EmptyDescription>{t("candidates.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("candidates.columns.name")}</TableHead>
                <TableHead>{t("candidates.columns.email")}</TableHead>
                <TableHead>{t("candidates.columns.phone")}</TableHead>
                <TableHead>{t("candidates.columns.applications")}</TableHead>
                <TableHead>{t("candidates.columns.source")}</TableHead>
                <TableHead>{t("candidates.columns.appliedAt")}</TableHead>
                <TableHead className="text-right">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.map((candidate) => {
                const latest = candidate.applications[0] ?? null;
                return (
                  <ClickableTableRow
                    key={candidate.candidateId}
                    href={`/hiring/candidates/${candidate.candidateId}`}
                  >
                    <TableCell className="font-medium">
                      <Link
                        href={
                          `/hiring/candidates/${candidate.candidateId}` as Route
                        }
                        className="underline-offset-4 hover:underline"
                      >
                        {candidate.fullName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">{candidate.email}</TableCell>
                    <TableCell className="text-sm">
                      {candidate.phone ?? "—"}
                    </TableCell>
                    <TableCell>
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
                            <Badge
                              variant={applicationStatusVariant(
                                application.status,
                              )}
                            >
                              {t(
                                `enums.applicationStatus.${application.status}`,
                              )}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {latest?.source ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {latest ? formatDateTime(latest.appliedAt, locale) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link
                          href={
                            `/hiring/candidates/${candidate.candidateId}` as Route
                          }
                        >
                          {t("candidates.viewDetail")}
                        </Link>
                      </Button>
                    </TableCell>
                  </ClickableTableRow>
                );
              })}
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
  );
}
