import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import type { TranslateFn } from "@/components/hiring/helpers";
import {
  formatDateTime,
  parseBooleanFilter,
  parseInterviewStatusFilter,
} from "@/components/hiring/helpers";
import {
  CancelInterviewDialog,
  ScheduleInterviewDialog,
  UpdateInterviewDialog,
} from "@/components/hiring/interview-dialogs";
import {
  getVacancyScorecardCriteria,
  listHiringEmployeeLabels,
  listHiringEmployees,
} from "@/components/hiring/queries";
import { ScorecardDialog } from "@/components/hiring/scorecard-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listApplications } from "@/lib/hiring/application-queries";
import {
  listInterviews,
  type ListInterviewsFilter,
} from "@/lib/hiring/interview-queries";
import type { InterviewView } from "@/lib/hiring/interviews";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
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

const STATUS_VALUES = [
  "SCHEDULED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;

function firstParam(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return typeof candidate === "string" ? candidate.trim() : "";
}

function statusVariant(status: string) {
  if (status === "SCHEDULED") return "default" as const;
  if (status === "COMPLETED") return "outline" as const;
  return "secondary" as const;
}

function legacyInterviewsRedirect(params: SearchParams): string | null {
  const status = parseInterviewStatusFilter(params.status);
  if (!status) return null;
  const search = toSearchParams(params);
  search.delete("status");
  if (!search.has("f.status")) search.set("f.status", status);
  const query = search.toString();
  return query ? `/hiring/interviews?${query}` : "/hiring/interviews";
}

function rawList(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))].slice(
    0,
    50,
  );
}

export default async function HiringInterviewsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canManageInterviews = can(actor, "hris.hiring.application.manage");
  const canReadCandidates = can(actor, "hris.hiring.candidate.read");
  if (!canReadCandidates && !canManageInterviews) {
    redirect("/403");
  }
  const legacyRedirect = legacyInterviewsRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);

  const [tRaw, locale, employees] = await Promise.all([
    getTranslations("hiring"),
    getLocale(),
    canManageInterviews ? listHiringEmployees(actor) : Promise.resolve([]),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const canScorecard = can(actor, "hris.hiring.scorecard.submit");
  const canSchedule =
    canManageInterviews && can(actor, "hris.hiring.candidate.read");
  const interviewerOptions = employees.map((employee) => ({
    value: employee.id,
    label: employee.label,
  }));
  const knownInterviewers = new Set(
    interviewerOptions.map((option) => option.value),
  );
  for (const value of rawList(params["f.interviewers"])) {
    if (!knownInterviewers.has(value)) {
      knownInterviewers.add(value);
      interviewerOptions.push({ value, label: value });
    }
  }
  let interviewerLabels: Record<string, string> = {};
  let scorecardCriteria: Record<
    string,
    Array<{
      key: string;
      label: string;
      weight: number;
      maxScore: number;
    }>
  > = {};
  const columns: DataTableColumn<InterviewView>[] = [
    {
      key: "candidate",
      header: t("interviews.columns.candidate"),
      type: "text",
      sortKey: null,
      render: (interview) =>
        canReadCandidates ? (
          <Link
            href={`/hiring/candidates/${interview.candidateId}` as Route}
            className="font-medium underline-offset-4 hover:underline"
          >
            {interview.candidateName}
          </Link>
        ) : (
          <span className="font-medium">{interview.candidateName}</span>
        ),
    },
    {
      key: "vacancy",
      header: t("interviews.columns.vacancy"),
      type: "text",
      sortKey: null,
      render: (interview) => (
        <span className="text-sm">{interview.vacancyTitle}</span>
      ),
    },
    {
      key: "scheduledAt",
      header: t("interviews.columns.scheduledAt"),
      type: "datetime",
      sortKey: "scheduledAt",
      filter: { kind: "date" },
      render: (interview) => (
        <span className="text-sm whitespace-nowrap">
          {formatDateTime(interview.scheduledAt, locale)}
        </span>
      ),
    },
    {
      key: "duration",
      header: t("interviews.columns.duration"),
      type: "number",
      sortKey: "duration",
      align: "right",
      render: (interview) => (
        <span className="text-sm">
          {t("interviews.durationValue", {
            minutes: interview.durationMinutes,
          })}
        </span>
      ),
    },
    {
      key: "mode",
      header: t("interviews.columns.mode"),
      type: "enum",
      sortKey: "mode",
      filter: {
        kind: "enum",
        options: (["ONLINE", "OFFLINE"] as const).map((value) => ({
          value,
          label: t(`enums.interviewMode.${value}`),
        })),
      },
      render: (interview) => (
        <span className="text-sm">
          {t(`enums.interviewMode.${interview.mode}`)}
        </span>
      ),
    },
    {
      key: "interviewers",
      header: t("interviews.columns.interviewers"),
      type: "reference",
      sortKey: null,
      filter:
        interviewerOptions.length > 0
          ? { kind: "reference", options: interviewerOptions }
          : false,
      render: (interview) => (
        <span className="text-sm">
          {interview.interviewerEmployeeIds
            .map((id) => interviewerLabels[id] ?? id)
            .join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: t("interviews.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: STATUS_VALUES.map((status) => ({
          value: status,
          label: t(`enums.interviewStatus.${status}`),
        })),
      },
      render: (interview) => (
        <Badge variant={statusVariant(interview.status)}>
          {t(`enums.interviewStatus.${interview.status}`)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: t("common.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (interview) => {
        const criteria = scorecardCriteria[interview.vacancyId] ?? [];
        const showScorecard =
          canScorecard &&
          interview.status !== "CANCELLED" &&
          interview.status !== "NO_SHOW";
        const showManage =
          canManageInterviews && interview.status === "SCHEDULED";
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {showManage ? (
              <>
                <UpdateInterviewDialog
                  interview={interview}
                  employees={employees}
                />
                <CancelInterviewDialog interview={interview} />
              </>
            ) : null}
            {showScorecard ? (
              <ScorecardDialog interview={interview} criteria={criteria} />
            ) : null}
          </div>
        );
      },
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const upcoming = parseBooleanFilter(params.upcoming);
  const statusFromQuery = firstParam(params.status);
  const statusFilter = parseInterviewStatusFilter(statusFromQuery);
  const candidateName = getTableTextFilter(tableQuery, "candidate");
  const vacancyTitle = getTableTextFilter(tableQuery, "vacancy");
  const scheduledAt = getTableDateRangeFilter(tableQuery, "scheduledAt");
  const duration = getTableNumberRangeFilter(tableQuery, "duration");
  const modes = getTableListFilter(tableQuery, "mode");
  const interviewerIds = getTableListFilter(tableQuery, "interviewers");
  const statuses = getTableListFilter(tableQuery, "status");
  const filters: ListInterviewsFilter = {
    ...(candidateName ? { candidateName } : {}),
    ...(vacancyTitle ? { vacancyTitle } : {}),
    ...(scheduledAt?.from
      ? { from: new Date(`${scheduledAt.from}T00:00:00.000Z`) }
      : {}),
    ...(scheduledAt?.to
      ? { to: new Date(`${scheduledAt.to}T23:59:59.999Z`) }
      : {}),
    ...(duration?.min !== undefined ? { durationMin: duration.min } : {}),
    ...(duration?.max !== undefined ? { durationMax: duration.max } : {}),
    ...(modes.length > 0 ? { modes } : {}),
    ...(interviewerIds.length > 0
      ? { interviewerEmployeeIds: interviewerIds }
      : {}),
    ...(statuses.length > 0
      ? { statuses }
      : statusFilter
        ? { status: statusFilter }
        : {}),
    ...(tableQuery.sort
      ? { sort: `${tableQuery.sort.key}:${tableQuery.sort.direction}` }
      : {}),
    ...(upcoming ? { upcoming: true } : {}),
    limit: 50,
  };
  const result = await listInterviews(actor, filters).catch(
    redirectHiringPageError,
  );
  const interviewerIdsFromRows = result.data.flatMap(
    (interview) => interview.interviewerEmployeeIds,
  );
  const vacancyIds = result.data.map((interview) => interview.vacancyId);
  const [labels, scheduleApplications, scorecardCriteriaResult] =
    await Promise.all([
      listHiringEmployeeLabels(actor, interviewerIdsFromRows),
      canSchedule
        ? listApplications(actor, { status: "IN_PROGRESS", limit: 100 })
            .then((page) => page.data)
            .catch(() => [])
        : Promise.resolve([]),
      canScorecard
        ? getVacancyScorecardCriteria(actor, vacancyIds)
        : Promise.resolve<
            Record<
              string,
              Array<{
                key: string;
                label: string;
                weight: number;
                maxScore: number;
              }>
            >
          >({}),
    ]);
  interviewerLabels = labels;
  scorecardCriteria = scorecardCriteriaResult;
  const scheduleOptions = scheduleApplications.map((application) => ({
    id: application.applicationId,
    label: `${application.candidateName} — ${application.vacancyTitle}`,
  }));
  const queryBase = tableQueryParams(tableQuery);
  function viewHref(onlyUpcoming: boolean) {
    const search = new URLSearchParams(queryBase);
    if (onlyUpcoming) search.set("upcoming", "true");
    const query = search.toString();
    return query ? `/hiring/interviews?${query}` : "/hiring/interviews";
  }
  const allHref = viewHref(false);
  const upcomingHref = viewHref(true);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("interviews.title")}
        description={t("interviews.description")}
        actions={
          canSchedule ? (
            <ScheduleInterviewDialog
              applications={scheduleOptions}
              employees={employees}
            />
          ) : null
        }
      />
      {canSchedule && scheduleOptions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("interviews.noApplicationsHint")}
        </p>
      ) : null}
      <div
        role="group"
        className="flex flex-wrap gap-2"
        aria-label={t("interviews.statusFilter")}
      >
        <Button variant={!upcoming ? "outline" : "ghost"} size="sm" asChild>
          <Link
            href={allHref as Route}
            aria-current={!upcoming ? "page" : undefined}
          >
            {t("interviews.allInterviews")}
          </Link>
        </Button>
        <Button variant={upcoming ? "outline" : "ghost"} size="sm" asChild>
          <Link
            href={upcomingHref as Route}
            aria-current={upcoming ? "page" : undefined}
          >
            {t("interviews.upcomingOnly")}
          </Link>
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={result.data}
        rowKey={(interview) => interview.interviewId}
        rowHref={
          canReadCandidates
            ? (interview) => `/hiring/candidates/${interview.candidateId}`
            : undefined
        }
        query={tableQuery}
        label={t("interviews.title")}
        resultCount={result.data.length}
        emptyState={t("interviews.empty")}
      />
    </div>
  );
}
