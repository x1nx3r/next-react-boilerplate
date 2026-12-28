import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { CycleDialog } from "@/components/performance/cycle-dialog";
import {
  CloseCycleDialog,
  PublishCycleDialog,
} from "@/components/performance/cycle-lifecycle-actions";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  buildPerformanceHref,
  formatPeriod,
  formatRating,
  isFieldMasked,
  latestGoalVersion,
  parseCycleDetailTab,
  parseScoreRecords,
  summarizeCycleReviews,
} from "@/components/performance/helpers";
import { PerformanceMaskedValue } from "@/components/performance/masked-value";
import {
  listPerformanceCompanies,
  listCycleParticipants,
  listPerformanceEmployeeLabels,
} from "@/components/performance/queries";
import {
  AggregateReviewButton,
  CalibrateReviewDialog,
} from "@/components/performance/review-actions";
import type { OutstandingReview } from "@/components/performance/types";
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
import { getCycle, listGoals, listReviews } from "@/lib/performance/queries";
import { isOutstandingReviewStatus } from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceCycleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<SearchParams>;
}) {
  const [actor, { id }, query] = await Promise.all([
    requireActor(),
    params,
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const tab = parseCycleDetailTab(query.tab);
  const canManage = can(actor, "hris.performance.cycle.manage");
  const canCalibrate = can(actor, "hris.performance.calibrate");
  const canRead = can(actor, "hris.performance.cycle.read");
  if (!canRead || (!canManage && !canCalibrate)) {
    redirect("/403");
  }
  const [tRaw, tAllRaw, tPeopleRaw, cycle] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    getTranslations("people"),
    getCycle(actor, id).catch(redirectPerformancePageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const tPeople = tPeopleRaw as unknown as TranslateFn;
  const [reviewsPage, goalsPage, participants, companies] = await Promise.all([
    listReviews(actor, { cycleId: id, limit: 100 }).catch(
      redirectPerformancePageError,
    ),
    listGoals(actor, { cycleId: id, limit: 100 }).catch(
      redirectPerformancePageError,
    ),
    listCycleParticipants(actor, cycle).catch(redirectPerformancePageError),
    listPerformanceCompanies(actor),
  ]);
  const reviews = reviewsPage.data;
  const goals = goalsPage.data;
  const employeeIds = new Set<string>();
  participants.forEach((participant) => employeeIds.add(participant.id));
  goals.forEach((goal) => employeeIds.add(goal.employeeId));
  reviews.forEach((review) => {
    employeeIds.add(review.employeeId);
    if (review.reviewerEmployeeId) employeeIds.add(review.reviewerEmployeeId);
  });
  const employeeLabels = await listPerformanceEmployeeLabels(actor, [
    ...employeeIds,
  ]);
  const labelFor = (employeeId: string) =>
    employeeLabels[employeeId] ?? employeeId;
  const summary = summarizeCycleReviews(reviews, cycle.ratingScale);
  const maxDistribution = Math.max(
    1,
    ...summary.distribution.map((row) => row.count),
  );
  const outstanding: OutstandingReview[] = reviews
    .filter((review) => isOutstandingReviewStatus(review.status as never))
    .map((review) => ({
      id: review.id,
      employeeId: review.employeeId,
      employeeLabel: labelFor(review.employeeId),
      reviewType: review.reviewType,
      status: review.status,
    }));
  const companyLabel =
    companies.find((company) => company.id === cycle.companyId)?.name ??
    cycle.companyId;
  const weights = cycle.weights as { kpi?: number; competency?: number } | null;
  const canClose =
    canManage &&
    (cycle.status === "IN_PROGRESS" || cycle.status === "CALIBRATION");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={cycle.name}
        description={t("cycleDetail.description", {
          period: formatPeriod(cycle.periodStart, cycle.periodEnd),
        })}
        actions={
          <>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/performance">
                <ArrowLeftIcon />
                {t("cycleDetail.back")}
              </Link>
            </Button>
            {canManage && cycle.status === "DRAFT" ? (
              <>
                <CycleDialog mode="edit" cycle={cycle} companies={companies} />
                <PublishCycleDialog cycle={cycle} />
              </>
            ) : null}
            {canClose ? (
              <CloseCycleDialog cycle={cycle} outstanding={outstanding} />
            ) : null}
          </>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("cycleDetail.summaryTitle")}</CardTitle>
          <CardDescription>
            {t("cycleDetail.summaryDescription", { company: companyLabel })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.columns.status")}
              </dt>
              <dd>
                <Badge
                  variant={
                    cycle.status === "IN_PROGRESS" ||
                    cycle.status === "CALIBRATION"
                      ? "default"
                      : "secondary"
                  }
                >
                  {t(`enums.cycleStatus.${cycle.status}`)}
                </Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.columns.frequency")}
              </dt>
              <dd className="text-sm">
                {t(`enums.frequency.${cycle.frequency}`)}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.ratingScale")}
              </dt>
              <dd className="text-sm">{cycle.ratingScale}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycleDetail.participantsCount")}
              </dt>
              <dd className="text-sm">{participants.length}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.kpiWeight")}
              </dt>
              <dd className="text-sm">
                {weights && typeof weights.kpi === "number"
                  ? `${weights.kpi}%`
                  : "—"}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.competencyWeight")}
              </dt>
              <dd className="text-sm">
                {weights && typeof weights.competency === "number"
                  ? `${weights.competency}%`
                  : "—"}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.enable360")}
              </dt>
              <dd className="text-sm">
                {cycle.enable360 ? t("cycles.enabled") : t("cycles.disabled")}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("cycles.enableCalibration")}
              </dt>
              <dd className="text-sm">
                {cycle.enableCalibration
                  ? t("cycles.enabled")
                  : t("cycles.disabled")}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("cycleDetail.progressTitle")}</CardTitle>
            <CardDescription>
              {t("cycleDetail.progressDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  "total",
                  "draft",
                  "submitted",
                  "inReview",
                  "calibrated",
                  "final",
                ] as const
              ).map((key) => (
                <div key={key} className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">
                    {t(`cycleDetail.progress.${key}`)}
                  </dt>
                  <dd className="text-lg font-medium">
                    {summary.progress[key]}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("cycleDetail.distributionTitle")}</CardTitle>
            <CardDescription>
              {t("cycleDetail.distributionDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {summary.distribution.map((row) => (
                <li key={row.band} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-sm">
                    <span>{t(`enums.ratingBand.${row.band}`)}</span>
                    <span className="text-muted-foreground">{row.count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.round((row.count / maxDistribution) * 100)}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <RouteTabs
        tab={tab}
        tabs={[
          {
            value: "reviews",
            label: t("cycleDetail.tabs.reviews"),
            href: buildPerformanceHref(`/performance/cycles/${cycle.id}`, {
              tab: "reviews",
            }),
          },
          {
            value: "participants",
            label: t("cycleDetail.tabs.participants"),
            href: buildPerformanceHref(`/performance/cycles/${cycle.id}`, {
              tab: "participants",
            }),
          },
          {
            value: "goals",
            label: t("cycleDetail.tabs.goals"),
            href: buildPerformanceHref(`/performance/cycles/${cycle.id}`, {
              tab: "goals",
            }),
          },
        ]}
      />
      {tab === "participants" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("cycleDetail.participantsTitle")}</CardTitle>
            <CardDescription>
              {t("cycleDetail.participantsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {participants.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("cycleDetail.participantsEmpty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("cycleDetail.participantsEmptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("cycles.employee")}</TableHead>
                      <TableHead>{t("cycleDetail.position")}</TableHead>
                      <TableHead>{t("cycleDetail.employmentStatus")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {participants.map((participant) => (
                      <TableRow key={participant.id}>
                        <TableCell className="font-medium">
                          {participant.label}
                        </TableCell>
                        <TableCell className="text-sm">
                          {participant.positionTitle ?? "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {tPeople(`statuses.${participant.status}`)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "reviews" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("cycleDetail.reviewsTitle")}</CardTitle>
            <CardDescription>
              {t("cycleDetail.reviewsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reviews.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("cycleDetail.reviewsEmpty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("cycleDetail.reviewsEmptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("cycles.employee")}</TableHead>
                      <TableHead>{t("cycleDetail.reviewType")}</TableHead>
                      <TableHead>{t("cycleDetail.reviewStatus")}</TableHead>
                      <TableHead>{t("cycleDetail.scores")}</TableHead>
                      <TableHead>{t("cycleDetail.weightedScore")}</TableHead>
                      <TableHead>{t("cycleDetail.overallRating")}</TableHead>
                      <TableHead>{t("cycleDetail.calibratedRating")}</TableHead>
                      <TableHead>{t("cycleDetail.calibrationNotes")}</TableHead>
                      <TableHead className="text-right">
                        {tAll("common.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reviews.map((review) => {
                      const scoresMasked = isFieldMasked(
                        review.maskedFields,
                        "scores",
                      );
                      const notesMasked = isFieldMasked(
                        review.maskedFields,
                        "calibrationNotes",
                      );
                      const scoreCount = parseScoreRecords(
                        review.scores,
                      ).length;
                      const canAggregate =
                        canManage &&
                        (review.status === "SUBMITTED" ||
                          review.status === "IN_REVIEW");
                      const canCalibrateRow =
                        canCalibrate &&
                        cycle.enableCalibration &&
                        (review.status === "SUBMITTED" ||
                          review.status === "IN_REVIEW" ||
                          review.status === "CALIBRATED");
                      return (
                        <TableRow key={review.id}>
                          <TableCell className="font-medium">
                            {labelFor(review.employeeId)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {t(`enums.reviewType.${review.reviewType}`)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              {t(`enums.reviewStatus.${review.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {scoresMasked ? (
                              <PerformanceMaskedValue />
                            ) : scoreCount > 0 ? (
                              t("cycleDetail.scoreCount", { count: scoreCount })
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatRating(review.weightedScore)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatRating(
                              review.overallRating,
                              cycle.ratingScale,
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatRating(
                              review.calibratedRating,
                              cycle.ratingScale,
                            )}
                          </TableCell>
                          <TableCell className="max-w-xs text-sm">
                            {notesMasked ? (
                              <PerformanceMaskedValue />
                            ) : (
                              <span className="line-clamp-2">
                                {review.calibrationNotes ?? "—"}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {canAggregate ? (
                                <AggregateReviewButton review={review} />
                              ) : null}
                              {canCalibrateRow ? (
                                <CalibrateReviewDialog
                                  review={review}
                                  ratingScale={cycle.ratingScale}
                                />
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "goals" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("cycleDetail.goalsTitle")}</CardTitle>
            <CardDescription>
              {t("cycleDetail.goalsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {goals.length === 0 ? (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{t("cycleDetail.goalsEmpty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("cycleDetail.goalsEmptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("cycles.employee")}</TableHead>
                      <TableHead>{t("goals.title")}</TableHead>
                      <TableHead>{t("goals.weight")}</TableHead>
                      <TableHead>{t("goals.targetValue")}</TableHead>
                      <TableHead>{t("cycleDetail.goalStatus")}</TableHead>
                      <TableHead>{t("cycleDetail.goalVersions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {goals.map((goal) => {
                      const latest = latestGoalVersion(goal);
                      return (
                        <TableRow key={goal.id}>
                          <TableCell className="font-medium">
                            {labelFor(goal.employeeId)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {goal.title}
                          </TableCell>
                          <TableCell className="text-sm">
                            {goal.weight ?? "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {latest?.targetValue ?? "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {t(`enums.goalStatus.${goal.status}`)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {goal.versions.length}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
