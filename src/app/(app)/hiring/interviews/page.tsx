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
import { listApplications } from "@/lib/hiring/application-queries";
import { listInterviews } from "@/lib/hiring/interview-queries";
import { redirectHiringPageError } from "@/lib/hiring/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUS_VALUES = [
  "SCHEDULED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;

function statusVariant(status: string) {
  if (status === "SCHEDULED") return "default" as const;
  if (status === "COMPLETED") return "outline" as const;
  return "secondary" as const;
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
  const statusFilter = parseInterviewStatusFilter(
    firstSearchParam(params.status),
  );
  const upcoming = parseBooleanFilter(firstSearchParam(params.upcoming));
  const [tRaw, locale, result] = await Promise.all([
    getTranslations("hiring"),
    getLocale(),
    listInterviews(actor, {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(upcoming ? { upcoming: true } : {}),
      limit: 50,
    }).catch(redirectHiringPageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const canScorecard = can(actor, "hris.hiring.scorecard.submit");
  const canSchedule =
    canManageInterviews && can(actor, "hris.hiring.candidate.read");
  const interviewerIds = result.data.flatMap(
    (interview) => interview.interviewerEmployeeIds,
  );
  const vacancyIds = result.data.map((interview) => interview.vacancyId);
  const [employeeLabels, employees, scheduleApplications, scorecardCriteria] =
    await Promise.all([
      listHiringEmployeeLabels(actor, interviewerIds),
      canManageInterviews ? listHiringEmployees(actor) : Promise.resolve([]),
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
  const scheduleOptions = scheduleApplications.map((application) => ({
    id: application.applicationId,
    label: `${application.candidateName} — ${application.vacancyTitle}`,
  }));
  const labelFor = (employeeId: string) =>
    employeeLabels[employeeId] ?? employeeId;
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
        <Button
          variant={!statusFilter && !upcoming ? "outline" : "ghost"}
          size="sm"
          asChild
        >
          <Link
            href={"/hiring/interviews" as Route}
            aria-current={!statusFilter && !upcoming ? "page" : undefined}
          >
            {t("interviews.allInterviews")}
          </Link>
        </Button>
        <Button variant={upcoming ? "outline" : "ghost"} size="sm" asChild>
          <Link
            href={
              buildHiringHref("/hiring/interviews", {
                upcoming: "true",
                status: statusFilter,
              }) as Route
            }
            aria-current={upcoming ? "page" : undefined}
          >
            {t("interviews.upcomingOnly")}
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
                buildHiringHref("/hiring/interviews", {
                  status,
                }) as Route
              }
              aria-current={statusFilter === status ? "page" : undefined}
            >
              {t(`enums.interviewStatus.${status}`)}
            </Link>
          </Button>
        ))}
      </div>
      {result.data.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("interviews.empty")}</EmptyTitle>
            <EmptyDescription>{t("interviews.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("interviews.columns.candidate")}</TableHead>
                <TableHead>{t("interviews.columns.vacancy")}</TableHead>
                <TableHead>{t("interviews.columns.scheduledAt")}</TableHead>
                <TableHead>{t("interviews.columns.duration")}</TableHead>
                <TableHead>{t("interviews.columns.mode")}</TableHead>
                <TableHead>{t("interviews.columns.interviewers")}</TableHead>
                <TableHead>{t("interviews.columns.status")}</TableHead>
                <TableHead className="text-right">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.map((interview) => {
                const criteria = scorecardCriteria[interview.vacancyId] ?? [];
                const showScorecard =
                  canScorecard &&
                  interview.status !== "CANCELLED" &&
                  interview.status !== "NO_SHOW";
                const showManage =
                  canManageInterviews && interview.status === "SCHEDULED";
                return (
                  <ClickableTableRow
                    key={interview.interviewId}
                    href={
                      canReadCandidates
                        ? `/hiring/candidates/${interview.candidateId}`
                        : null
                    }
                  >
                    <TableCell className="font-medium">
                      {canReadCandidates ? (
                        <Link
                          href={
                            `/hiring/candidates/${interview.candidateId}` as Route
                          }
                          className="underline-offset-4 hover:underline"
                        >
                          {interview.candidateName}
                        </Link>
                      ) : (
                        <span>{interview.candidateName}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {interview.vacancyTitle}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDateTime(interview.scheduledAt, locale)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {t("interviews.durationValue", {
                        minutes: interview.durationMinutes,
                      })}
                    </TableCell>
                    <TableCell className="text-sm">
                      {t(`enums.interviewMode.${interview.mode}`)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {interview.interviewerEmployeeIds
                        .map(labelFor)
                        .join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(interview.status)}>
                        {t(`enums.interviewStatus.${interview.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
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
                          <ScorecardDialog
                            interview={interview}
                            criteria={criteria}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                  </ClickableTableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
