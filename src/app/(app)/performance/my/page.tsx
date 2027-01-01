import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { AssessmentDialog } from "@/components/performance/assessment-dialog";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  buildPerformanceHref,
  firstSearchParam,
  formatPeriod,
  formatRating,
  isFieldMasked,
  latestGoalVersion,
  parseMyTab,
  parseScoreRecords,
  selectDefaultCycle,
  visiblePeerReviews,
} from "@/components/performance/helpers";
import { PerformanceMaskedValue } from "@/components/performance/masked-value";
import {
  getPerformanceSelfEmployee,
  listPeerAssignments,
  listPerformanceCycles,
  listPerformanceEmployeeLabels,
} from "@/components/performance/queries";
import { PerformanceTabs } from "@/components/performance/tabs";
import type { MyTab } from "@/components/performance/helpers";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { ratingBand, resolveFinalRating } from "@/lib/performance/calc";
import { listGoals, listReviews } from "@/lib/performance/queries";
import {
  isAssessmentWindowOpen,
  type CycleState,
} from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceMyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.performance.cycle.read")) {
    redirect("/403");
  }
  const canSelf = can(actor, "hris.performance.assessment.self");
  const canPeer = can(actor, "hris.performance.assessment.peer");
  const tab = parseMyTab(params.tab);
  if ((tab === "self" && !canSelf) || (tab === "peers" && !canPeer)) {
    redirect("/403");
  }
  const [tRaw, tAllRaw, cycles, self] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    listPerformanceCycles(actor, { includeDraft: false }).catch(
      redirectPerformancePageError,
    ),
    getPerformanceSelfEmployee(actor),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const requestedCycleId = firstSearchParam(params.cycleId);
  const selectedCycle = requestedCycleId
    ? cycles.find((cycle) => cycle.id === requestedCycleId)
    : selectDefaultCycle(cycles);
  if (requestedCycleId && !selectedCycle) {
    redirect("/403");
  }
  const assessmentWindowOpen = selectedCycle
    ? isAssessmentWindowOpen(selectedCycle.status as CycleState)
    : false;
  const goals =
    selectedCycle && self
      ? (
          await listGoals(actor, {
            cycleId: selectedCycle.id,
            employeeId: self.id,
            limit: 100,
          }).catch(redirectPerformancePageError)
        ).data
      : [];
  const reviews =
    selectedCycle && self
      ? (
          await listReviews(actor, {
            cycleId: selectedCycle.id,
            employeeId: self.id,
            limit: 100,
          }).catch(redirectPerformancePageError)
        ).data
      : [];
  const peerAssignments = canPeer
    ? (await listPeerAssignments(actor)).filter(
        (assignment) => assignment.cycleId === selectedCycle?.id,
      )
    : [];
  const selfReview = reviews.find((review) => review.reviewType === "SELF");
  const managerReview = reviews.find(
    (review) => review.reviewType === "MANAGER",
  );
  const peerReviews = visiblePeerReviews(reviews);
  const reviewerIds = peerReviews
    .map((review) => review.reviewerEmployeeId)
    .filter((id): id is string => Boolean(id));
  const reviewerLabels = await listPerformanceEmployeeLabels(
    actor,
    reviewerIds,
  );
  const goalTitleById = new Map(goals.map((goal) => [goal.id, goal.title]));
  const availableTabs: MyTab[] = [
    "goals",
    ...(canSelf ? (["self"] as const) : []),
    ...(canPeer ? (["peers"] as const) : []),
    "result",
  ];
  const tabLabels: Record<MyTab, string> = {
    goals: t("my.tabs.goals"),
    self: t("my.tabs.self"),
    peers: t("my.tabs.peers"),
    result: t("my.tabs.result"),
  };
  const resultSourceReview = managerReview ?? selfReview;
  const resolved = resolveFinalRating({
    calibratedRating: resultSourceReview?.calibratedRating ?? null,
    overallRating: resultSourceReview?.overallRating ?? null,
    weightedScore: resultSourceReview?.weightedScore ?? null,
  });
  const resultBand =
    resolved.rating !== null && selectedCycle
      ? ratingBand(resolved.rating, selectedCycle.ratingScale)
      : null;
  const criteria = goals.map((goal) => ({
    id: goal.id,
    title: goal.title,
    weight: goal.weight,
    unit: goal.unit,
  }));
  const goalColumns: DataTableColumn<(typeof goals)[number]>[] = [
    {
      key: "title",
      header: t("goals.title"),
      type: "text",
      sortKey: "title",
      className: "font-medium",
      render: (goal) => goal.title,
    },
    {
      key: "weight",
      header: t("goals.weight"),
      type: "number",
      sortKey: "weight",
      render: (goal) => goal.weight ?? "—",
    },
    {
      key: "targetValue",
      header: t("goals.targetValue"),
      type: "number",
      sortKey: "targetValue",
      render: (goal) => {
        const latest = latestGoalVersion(goal);
        return `${latest?.targetValue ?? "—"}${goal.unit ? ` ${goal.unit}` : ""}`;
      },
    },
    {
      key: "status",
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
      render: (goal) => t(`enums.goalStatus.${goal.status}`),
    },
    {
      key: "goalVersions",
      header: t("cycleDetail.goalVersions"),
      type: "number",
      sortKey: "versionCount",
      render: (goal) => (
        <ul className="flex flex-col gap-1">
          {goal.versions.map((version) => (
            <li key={version.id}>
              {version.effectiveFrom}: {version.targetValue} ({version.reason})
            </li>
          ))}
        </ul>
      ),
    },
  ];
  const goalQuery = parseTableQuery(params, goalColumns);
  const filteredGoals = filterAndSortTableRows(goals, {
    query: goalQuery,
    columns: goalColumns,
    getValue: (goal, key) => {
      switch (key) {
        case "title":
          return goal.title;
        case "weight":
          return goal.weight;
        case "targetValue":
          return latestGoalVersion(goal)?.targetValue ?? null;
        case "status":
          return goal.status;
        case "goalVersions":
        case "versionCount":
          return goal.versions.length;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("my.title")}
        description={t("my.description")}
        actions={
          can(actor, "hris.performance.goal.manage") && selectedCycle ? (
            <Button variant="outline" size="sm" asChild>
              <Link
                href={
                  `/performance/team?cycleId=${encodeURIComponent(selectedCycle.id)}` as Route
                }
              >
                {t("my.openTeam")}
              </Link>
            </Button>
          ) : null
        }
      />
      {cycles.length === 0 || !selectedCycle ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("my.noCycles")}</EmptyTitle>
            <EmptyDescription>{t("my.noCyclesHelper")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/dashboard">{tAll("common.backToDashboard")}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div
            role="group"
            className="flex flex-wrap gap-2"
            aria-label={t("my.cycleSelector")}
          >
            {cycles.map((cycle) => (
              <Button
                key={cycle.id}
                variant={cycle.id === selectedCycle.id ? "outline" : "ghost"}
                size="sm"
                asChild
              >
                <Link
                  href={
                    buildPerformanceHref("/performance/my", {
                      cycleId: cycle.id,
                      tab,
                    }) as Route
                  }
                  aria-current={
                    cycle.id === selectedCycle.id ? "page" : undefined
                  }
                >
                  {cycle.name} ·{" "}
                  {formatPeriod(cycle.periodStart, cycle.periodEnd)}
                </Link>
              </Button>
            ))}
          </div>
          <PerformanceTabs
            tab={tab}
            tabs={availableTabs.map((value) => ({
              value,
              label: tabLabels[value],
              href: buildPerformanceHref("/performance/my", {
                cycleId: selectedCycle.id,
                tab: value,
              }),
            }))}
          />
          {!self ? (
            <Empty className="border border-border">
              <EmptyHeader>
                <EmptyTitle>{t("my.noEmployee")}</EmptyTitle>
                <EmptyDescription>{t("my.noEmployeeHelper")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {self && tab === "goals" ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("my.goalsTitle")}</CardTitle>
                <CardDescription>{t("my.goalsDescription")}</CardDescription>
              </CardHeader>
              <CardContent>
                {goals.length === 0 ? (
                  <Empty className="border border-border">
                    <EmptyHeader>
                      <EmptyTitle>{t("goals.empty")}</EmptyTitle>
                      <EmptyDescription>
                        {t("goals.emptyHelper")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <DataTable
                    columns={goalColumns}
                    rows={filteredGoals}
                    rowKey={(goal) => goal.id}
                    query={goalQuery}
                    label={t("my.goalsTitle")}
                    resultCount={filteredGoals.length}
                  />
                )}
              </CardContent>
            </Card>
          ) : null}
          {self && tab === "self" ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("my.selfTitle")}</CardTitle>
                <CardDescription>{t("my.selfDescription")}</CardDescription>
              </CardHeader>
              <CardContent>
                {goals.length === 0 ? (
                  <Empty className="border border-border">
                    <EmptyHeader>
                      <EmptyTitle>{t("my.noCriteria")}</EmptyTitle>
                      <EmptyDescription>
                        {t("goals.emptyHelper")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : selfReview && selfReview.status !== "DRAFT" ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {t(`enums.reviewStatus.${selfReview.status}`)}
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {t("my.lockedNote")}
                      </span>
                    </div>
                    <ul className="flex flex-col gap-2">
                      {parseScoreRecords(selfReview.scores).map((record) => (
                        <li
                          key={record.criterionId}
                          className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                        >
                          <span>
                            {goalTitleById.get(record.criterionId) ??
                              record.criterionId}
                          </span>
                          <span className="font-medium">
                            {formatRating(
                              record.score,
                              selectedCycle.ratingScale,
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {selfReview.comments ? (
                      <p className="text-sm text-muted-foreground">
                        {selfReview.comments}
                      </p>
                    ) : null}
                  </div>
                ) : !assessmentWindowOpen ? (
                  <Empty className="border border-border">
                    <EmptyHeader>
                      <EmptyTitle>{t("my.windowClosed")}</EmptyTitle>
                      <EmptyDescription>
                        {t("my.windowClosedHelper")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                      {t("my.selfOpenHint")}
                    </p>
                    <div>
                      <AssessmentDialog
                        reviewType="SELF"
                        cycleId={selectedCycle.id}
                        employeeId={self.id}
                        employeeLabel={self.label}
                        ratingScale={selectedCycle.ratingScale}
                        criteria={criteria}
                        existingScores={parseScoreRecords(selfReview?.scores)}
                        existingComments={selfReview?.comments}
                        triggerLabel={
                          selfReview?.status === "DRAFT"
                            ? t("my.continueSelf")
                            : t("my.submitSelf")
                        }
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
          {self && tab === "peers" ? (
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>{t("peers.assignmentsTitle")}</CardTitle>
                  <CardDescription>
                    {t("peers.assignmentsDescription")}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {peerAssignments.length === 0 ? (
                    <Empty className="border border-border">
                      <EmptyHeader>
                        <EmptyTitle>{t("peers.noAssignments")}</EmptyTitle>
                        <EmptyDescription>
                          {t("peers.noAssignmentsHelper")}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <ul className="flex flex-col gap-4">
                      {peerAssignments.map((assignment) => (
                        <li
                          key={assignment.reviewId}
                          className="flex flex-col gap-3 rounded-lg border p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-col gap-1">
                              <span className="font-medium">
                                {assignment.subjectLabel}
                              </span>
                              <span className="text-sm text-muted-foreground">
                                {assignment.cycleName}
                              </span>
                            </div>
                            <Badge variant="secondary">
                              {t(`enums.reviewStatus.${assignment.status}`)}
                            </Badge>
                          </div>
                          {assignment.goals.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              {t("peers.noCriteria")}
                            </p>
                          ) : assignment.status === "DRAFT" &&
                            isAssessmentWindowOpen(
                              assignment.cycleStatus as CycleState,
                            ) ? (
                            <div>
                              <AssessmentDialog
                                reviewType="PEER"
                                cycleId={assignment.cycleId}
                                employeeId={assignment.subjectId}
                                employeeLabel={assignment.subjectLabel}
                                ratingScale={assignment.ratingScale}
                                criteria={assignment.goals.map((goal) => ({
                                  id: goal.id,
                                  title: goal.title,
                                  weight: goal.weight,
                                  unit: goal.unit,
                                }))}
                                existingScores={assignment.scores}
                                existingComments={assignment.comments}
                                triggerLabel={t("peers.submit")}
                              />
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              {t("peers.windowClosed")}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>{t("peers.receivedTitle")}</CardTitle>
                  <CardDescription>
                    {t("peers.receivedDescription")}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {peerReviews.length === 0 ? (
                    <Empty className="border border-border">
                      <EmptyHeader>
                        <EmptyTitle>{t("peers.receivedEmpty")}</EmptyTitle>
                        <EmptyDescription>
                          {t("peers.receivedEmptyHelper")}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {peerReviews.map((review) => {
                        const identityMasked = isFieldMasked(
                          review.maskedFields,
                          "reviewerEmployeeId",
                        );
                        const scoresMasked = isFieldMasked(
                          review.maskedFields,
                          "scores",
                        );
                        return (
                          <li
                            key={review.id}
                            className="flex flex-col gap-2 rounded-lg border p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm">
                                {identityMasked ? (
                                  <PerformanceMaskedValue />
                                ) : review.reviewerEmployeeId ? (
                                  (reviewerLabels[review.reviewerEmployeeId] ??
                                  "—")
                                ) : (
                                  <PerformanceMaskedValue />
                                )}
                              </span>
                              <Badge variant="secondary">
                                {t(`enums.reviewStatus.${review.status}`)}
                              </Badge>
                            </div>
                            {review.comments ? (
                              <p className="text-sm">{review.comments}</p>
                            ) : null}
                            {scoresMasked ? (
                              <PerformanceMaskedValue />
                            ) : parseScoreRecords(review.scores).length > 0 ? (
                              <ul className="flex flex-col gap-1 text-sm">
                                {parseScoreRecords(review.scores).map(
                                  (record) => (
                                    <li key={record.criterionId}>
                                      {goalTitleById.get(record.criterionId) ??
                                        "—"}
                                      : {record.score}
                                    </li>
                                  ),
                                )}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}
          {self && tab === "result" ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("my.resultTitle")}</CardTitle>
                <CardDescription>{t("my.resultDescription")}</CardDescription>
              </CardHeader>
              <CardContent>
                {resolved.rating === null ? (
                  <Empty className="border border-border">
                    <EmptyHeader>
                      <EmptyTitle>{t("my.resultPending")}</EmptyTitle>
                      <EmptyDescription>
                        {t("my.resultPendingHelper")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-3xl font-light tracking-tight">
                        {formatRating(
                          resolved.rating,
                          selectedCycle.ratingScale,
                        )}
                      </span>
                      {resultBand ? (
                        <Badge>{t(`enums.ratingBand.${resultBand}`)}</Badge>
                      ) : null}
                      <Badge variant="secondary">
                        {t(`enums.ratingSource.${resolved.source}`)}
                      </Badge>
                    </div>
                    <dl className="grid gap-3 sm:grid-cols-3">
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs text-muted-foreground">
                          {t("my.selfStatus")}
                        </dt>
                        <dd className="text-sm">
                          {selfReview
                            ? t(`enums.reviewStatus.${selfReview.status}`)
                            : t("my.notSubmitted")}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs text-muted-foreground">
                          {t("my.managerStatus")}
                        </dt>
                        <dd className="text-sm">
                          {managerReview
                            ? t(`enums.reviewStatus.${managerReview.status}`)
                            : t("my.notSubmitted")}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs text-muted-foreground">
                          {t("my.peerCount")}
                        </dt>
                        <dd className="text-sm">{peerReviews.length}</dd>
                      </div>
                    </dl>
                    {managerReview &&
                    isFieldMasked(managerReview.maskedFields, "scores") ? (
                      <p className="text-sm text-muted-foreground">
                        {t("my.managerScoresMasked")}
                      </p>
                    ) : null}
                    {resultSourceReview &&
                    resultSourceReview.calibrationNotes ? (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-muted-foreground">
                          {t("cycleDetail.calibrationNotes")}
                        </span>
                        <span className="text-sm">
                          {isFieldMasked(
                            resultSourceReview.maskedFields,
                            "calibrationNotes",
                          ) ? (
                            <PerformanceMaskedValue />
                          ) : (
                            resultSourceReview.calibrationNotes
                          )}
                        </span>
                      </div>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
