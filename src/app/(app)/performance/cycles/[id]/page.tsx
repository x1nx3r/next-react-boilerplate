import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { DataTable } from "@/components/data-table/data-table";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getCycle, listGoals, listReviews } from "@/lib/performance/queries";
import { isOutstandingReviewStatus } from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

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
  const labelFor = (employeeId: string) => employeeLabels[employeeId] ?? "—";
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
    companies.find((company) => company.id === cycle.companyId)?.name ?? "—";
  const weights = cycle.weights as { kpi?: number; competency?: number } | null;
  const canClose =
    canManage &&
    (cycle.status === "IN_PROGRESS" || cycle.status === "CALIBRATION");

  type ParticipantRow = (typeof participants)[number];
  const participantColumns: DataTableColumn<ParticipantRow>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (row) => row.label,
    },
    {
      key: "position",
      header: t("cycleDetail.position"),
      type: "text",
      sortKey: "position",
      render: (row) => row.positionTitle ?? "—",
    },
    {
      key: "employmentStatus",
      header: t("cycleDetail.employmentStatus"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          [
            "PREBOARDING",
            "PROBATION",
            "ACTIVE",
            "NOTICE_PERIOD",
            "TERMINATED",
            "ARCHIVED",
          ] as const
        ).map((value) => ({
          value,
          label: tPeople(`statuses.${value}`),
        })),
      },
      render: (row) => tPeople(`statuses.${row.status}`),
    },
  ];
  const participantQuery = parseTableQuery(query, participantColumns);
  const filteredParticipants = filterAndSortTableRows(participants, {
    query: participantQuery,
    columns: participantColumns,
    getValue: (row, key) =>
      key === "employee"
        ? row.label
        : key === "position"
          ? row.positionTitle
          : key === "status"
            ? row.status
            : null,
  });

  const scoresMaskedAny = reviews.some((review) =>
    isFieldMasked(review.maskedFields, "scores"),
  );
  const notesMaskedAny = reviews.some((review) =>
    isFieldMasked(review.maskedFields, "calibrationNotes"),
  );
  const reviewColumns: DataTableColumn<(typeof reviews)[number]>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (row) => labelFor(row.employeeId),
    },
    {
      key: "reviewType",
      header: t("cycleDetail.reviewType"),
      type: "enum",
      sortKey: "reviewType",
      filter: {
        kind: "enum",
        options: (["SELF", "MANAGER", "PEER"] as const).map((value) => ({
          value,
          label: t(`enums.reviewType.${value}`),
        })),
      },
      render: (row) => t(`enums.reviewType.${row.reviewType}`),
    },
    {
      key: "reviewStatus",
      header: t("cycleDetail.reviewStatus"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          ["DRAFT", "SUBMITTED", "IN_REVIEW", "CALIBRATED", "FINAL"] as const
        ).map((value) => ({
          value,
          label: t(`enums.reviewStatus.${value}`),
        })),
      },
      render: (row) => (
        <Badge variant="secondary">
          {t(`enums.reviewStatus.${row.status}`)}
        </Badge>
      ),
    },
    {
      key: "scores",
      header: t("cycleDetail.scores"),
      type: "number",
      sortKey: "scoreCount",
      masked: scoresMaskedAny,
      render: (row) => {
        if (isFieldMasked(row.maskedFields, "scores")) {
          return <PerformanceMaskedValue />;
        }
        const scoreCount = parseScoreRecords(row.scores).length;
        return scoreCount > 0
          ? t("cycleDetail.scoreCount", { count: scoreCount })
          : "—";
      },
    },
    {
      key: "weightedScore",
      header: t("cycleDetail.weightedScore"),
      type: "number",
      sortKey: "weightedScore",
      render: (row) => formatRating(row.weightedScore),
    },
    {
      key: "overallRating",
      header: t("cycleDetail.overallRating"),
      type: "number",
      sortKey: "overallRating",
      render: (row) => formatRating(row.overallRating, cycle.ratingScale),
    },
    {
      key: "calibratedRating",
      header: t("cycleDetail.calibratedRating"),
      type: "number",
      sortKey: "calibratedRating",
      render: (row) => formatRating(row.calibratedRating, cycle.ratingScale),
    },
    {
      key: "calibrationNotes",
      header: t("cycleDetail.calibrationNotes"),
      type: "longText",
      sortKey: null,
      masked: notesMaskedAny,
      className: "max-w-xs",
      render: (row) =>
        isFieldMasked(row.maskedFields, "calibrationNotes") ? (
          <PerformanceMaskedValue />
        ) : (
          <span className="line-clamp-2">{row.calibrationNotes ?? "—"}</span>
        ),
    },
    {
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (row) => {
        const canAggregate =
          canManage &&
          (row.status === "SUBMITTED" || row.status === "IN_REVIEW");
        const canCalibrateRow =
          canCalibrate &&
          cycle.enableCalibration &&
          (row.status === "SUBMITTED" ||
            row.status === "IN_REVIEW" ||
            row.status === "CALIBRATED");
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {canAggregate ? <AggregateReviewButton review={row} /> : null}
            {canCalibrateRow ? (
              <CalibrateReviewDialog
                review={row}
                ratingScale={cycle.ratingScale}
              />
            ) : null}
          </div>
        );
      },
    },
  ];
  const reviewQuery = parseTableQuery(query, reviewColumns);
  const filteredReviews = filterAndSortTableRows(reviews, {
    query: reviewQuery,
    columns: reviewColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return labelFor(row.employeeId);
        case "reviewType":
          return row.reviewType;
        case "reviewStatus":
        case "status":
          return row.status;
        case "scores":
        case "scoreCount":
          return scoresMaskedAny ? null : parseScoreRecords(row.scores).length;
        case "weightedScore":
          return row.weightedScore;
        case "overallRating":
          return row.overallRating;
        case "calibratedRating":
          return row.calibratedRating;
        case "calibrationNotes":
          return notesMaskedAny ? null : (row.calibrationNotes ?? "");
        default:
          return null;
      }
    },
  });

  const goalColumns: DataTableColumn<(typeof goals)[number]>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (row) => labelFor(row.employeeId),
    },
    {
      key: "title",
      header: t("goals.title"),
      type: "text",
      sortKey: "title",
      render: (row) => row.title,
    },
    {
      key: "weight",
      header: t("goals.weight"),
      type: "number",
      sortKey: "weight",
      render: (row) => row.weight ?? "—",
    },
    {
      key: "targetValue",
      header: t("goals.targetValue"),
      type: "number",
      sortKey: "targetValue",
      render: (row) => latestGoalVersion(row)?.targetValue ?? "—",
    },
    {
      key: "goalStatus",
      header: t("cycleDetail.goalStatus"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["DRAFT", "ACTIVE", "CHANGED", "CLOSED"] as const).map(
          (value) => ({
            value,
            label: t(`enums.goalStatus.${value}`),
          }),
        ),
      },
      render: (row) => t(`enums.goalStatus.${row.status}`),
    },
    {
      key: "goalVersions",
      header: t("cycleDetail.goalVersions"),
      type: "number",
      sortKey: "versionCount",
      render: (row) => row.versions.length,
    },
  ];
  const goalQuery = parseTableQuery(query, goalColumns);
  const filteredGoals = filterAndSortTableRows(goals, {
    query: goalQuery,
    columns: goalColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return labelFor(row.employeeId);
        case "title":
          return row.title;
        case "weight":
          return row.weight;
        case "targetValue":
          return latestGoalVersion(row)?.targetValue ?? null;
        case "goalStatus":
        case "status":
          return row.status;
        case "goalVersions":
        case "versionCount":
          return row.versions.length;
        default:
          return null;
      }
    },
  });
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
              <DataTable
                columns={participantColumns}
                rows={filteredParticipants}
                rowKey={(row) => row.id}
                query={participantQuery}
                label={t("cycleDetail.participantsTitle")}
                resultCount={filteredParticipants.length}
              />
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
              <DataTable
                columns={reviewColumns}
                rows={filteredReviews}
                rowKey={(row) => row.id}
                query={reviewQuery}
                label={t("cycleDetail.reviewsTitle")}
                resultCount={filteredReviews.length}
              />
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
              <DataTable
                columns={goalColumns}
                rows={filteredGoals}
                rowKey={(row) => row.id}
                query={goalQuery}
                label={t("cycleDetail.goalsTitle")}
                resultCount={filteredGoals.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
