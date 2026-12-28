import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { AssessmentDialog } from "@/components/performance/assessment-dialog";
import {
  ChangeGoalTargetDialog,
  SetGoalsDialog,
} from "@/components/performance/goals-dialog";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  buildPerformanceHref,
  firstSearchParam,
  formatPeriod,
  latestGoalVersion,
  parseScoreRecords,
  selectDefaultCycle,
  sumWeights,
} from "@/components/performance/helpers";
import { AssignPeerReviewersDialog } from "@/components/performance/peer-assignments-dialog";
import {
  listPerformanceCycles,
  listPerformanceEmployeeLabels,
  listPerformanceEmployeeOptions,
} from "@/components/performance/queries";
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
import { can, hasAny } from "@/lib/identity/authorize";
import { listGoals, listReviews } from "@/lib/performance/queries";
import {
  isAssessmentWindowOpen,
  type CycleState,
} from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceTeamPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (
    !can(actor, "hris.performance.cycle.read") ||
    !hasAny(actor, [
      "hris.performance.assessment.manager",
      "hris.performance.goal.manage",
    ])
  ) {
    redirect("/403");
  }
  const canManageGoals = can(actor, "hris.performance.goal.manage");
  const canAssessManager = can(actor, "hris.performance.assessment.manager");
  const canAssignPeers =
    can(actor, "hris.performance.cycle.manage") || canAssessManager;
  const [tRaw, tAllRaw, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    listPerformanceCycles(actor, { includeDraft: false }).catch(
      redirectPerformancePageError,
    ),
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
  let employees: Array<{ id: string; label: string }> = [];
  const labelById = new Map<string, string>();
  let goals: Awaited<ReturnType<typeof listGoals>>["data"] = [];
  let reviews: Awaited<ReturnType<typeof listReviews>>["data"] = [];
  if (selectedCycle) {
    const [employeeOptions, goalsPage, reviewsPage] = await Promise.all([
      listPerformanceEmployeeOptions(actor, {
        companyId: selectedCycle.companyId,
        limit: 1000,
      }),
      listGoals(actor, { cycleId: selectedCycle.id, limit: 100 }).catch(
        redirectPerformancePageError,
      ),
      listReviews(actor, { cycleId: selectedCycle.id, limit: 100 }).catch(
        redirectPerformancePageError,
      ),
    ]);
    goals = goalsPage.data;
    reviews = reviewsPage.data;
    const labelIds = new Set<string>(
      employeeOptions.map((option) => option.id),
    );
    goals.forEach((goal) => labelIds.add(goal.employeeId));
    reviews.forEach((review) => labelIds.add(review.employeeId));
    const labels = await listPerformanceEmployeeLabels(actor, [...labelIds]);
    for (const [id, label] of Object.entries(labels)) labelById.set(id, label);
    for (const option of employeeOptions) {
      labelById.set(option.id, option.label);
    }
    // Rows come from the actor's scoped employee options; reviewers never add rows.
    employees = employeeOptions
      .map((option) => ({
        id: option.id,
        label: labelById.get(option.id) ?? option.label,
      }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }
  const windowOpen = selectedCycle
    ? isAssessmentWindowOpen(selectedCycle.status as CycleState)
    : false;
  const goalsEditable =
    selectedCycle?.status === "PUBLISHED" ||
    selectedCycle?.status === "IN_PROGRESS";
  const peerAssignable = Boolean(
    selectedCycle &&
    selectedCycle.enable360 &&
    (selectedCycle.status === "PUBLISHED" ||
      selectedCycle.status === "IN_PROGRESS"),
  );
  const goalLabel = (employeeId: string) =>
    labelById.get(employeeId) ?? employeeId;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("team.title")}
        description={t("team.description")}
        actions={
          selectedCycle &&
          canManageGoals &&
          goalsEditable &&
          employees.length > 0 ? (
            <SetGoalsDialog
              cycleId={selectedCycle.id}
              ratingScale={selectedCycle.ratingScale}
              employees={employees}
            />
          ) : null
        }
      />
      {cycles.length === 0 || !selectedCycle ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("my.noCycles")}</EmptyTitle>
            <EmptyDescription>{t("my.noCyclesHelper")}</EmptyDescription>
          </EmptyHeader>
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
                    buildPerformanceHref("/performance/team", {
                      cycleId: cycle.id,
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
          <Card>
            <CardHeader>
              <CardTitle>{t("team.reportsTitle")}</CardTitle>
              <CardDescription>{t("team.reportsDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              {employees.length === 0 ? (
                <Empty className="border border-border">
                  <EmptyHeader>
                    <EmptyTitle>{t("team.empty")}</EmptyTitle>
                    <EmptyDescription>{t("team.emptyHelper")}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("cycles.employee")}</TableHead>
                        <TableHead>{t("team.goals")}</TableHead>
                        <TableHead>{t("team.selfAssessment")}</TableHead>
                        <TableHead>{t("team.managerAssessment")}</TableHead>
                        <TableHead>{t("team.peers")}</TableHead>
                        <TableHead className="text-right">
                          {tAll("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {employees.map((employee) => {
                        const rowGoals = goals.filter(
                          (goal) => goal.employeeId === employee.id,
                        );
                        const rowReviews = reviews.filter(
                          (review) => review.employeeId === employee.id,
                        );
                        const selfReview = rowReviews.find(
                          (review) => review.reviewType === "SELF",
                        );
                        const managerReview = rowReviews.find(
                          (review) => review.reviewType === "MANAGER",
                        );
                        const peerReviews = rowReviews.filter(
                          (review) => review.reviewType === "PEER",
                        );
                        const weightTotal = sumWeights(
                          rowGoals.map((goal) => goal.weight),
                        );
                        const canSetGoals =
                          canManageGoals &&
                          goalsEditable &&
                          rowGoals.length === 0;
                        const canAssess =
                          canAssessManager &&
                          windowOpen &&
                          rowGoals.length > 0 &&
                          (!managerReview || managerReview.status === "DRAFT");
                        return (
                          <TableRow key={employee.id}>
                            <TableCell className="font-medium">
                              {employee.label}
                            </TableCell>
                            <TableCell className="text-sm">
                              {rowGoals.length === 0
                                ? "—"
                                : t("team.goalsSummary", {
                                    count: rowGoals.length,
                                    total: weightTotal,
                                  })}
                            </TableCell>
                            <TableCell className="text-sm">
                              {selfReview ? (
                                <Badge variant="secondary">
                                  {t(`enums.reviewStatus.${selfReview.status}`)}
                                </Badge>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell className="text-sm">
                              {managerReview ? (
                                <Badge variant="secondary">
                                  {t(
                                    `enums.reviewStatus.${managerReview.status}`,
                                  )}
                                </Badge>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell className="text-sm">
                              {peerReviews.length === 0 ? (
                                "—"
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {peerReviews.map((peer) => (
                                    <Badge key={peer.id} variant="outline">
                                      {t(`enums.reviewStatus.${peer.status}`)}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex flex-wrap justify-end gap-2">
                                {canSetGoals ? (
                                  <SetGoalsDialog
                                    cycleId={selectedCycle.id}
                                    ratingScale={selectedCycle.ratingScale}
                                    employees={employees}
                                    fixedEmployee={employee}
                                    triggerLabel={t("goals.set")}
                                  />
                                ) : null}
                                {canAssess ? (
                                  <AssessmentDialog
                                    reviewType="MANAGER"
                                    cycleId={selectedCycle.id}
                                    employeeId={employee.id}
                                    employeeLabel={employee.label}
                                    ratingScale={selectedCycle.ratingScale}
                                    criteria={rowGoals.map((goal) => ({
                                      id: goal.id,
                                      title: goal.title,
                                      weight: goal.weight,
                                      unit: goal.unit,
                                    }))}
                                    existingScores={parseScoreRecords(
                                      managerReview?.scores,
                                    )}
                                    existingComments={managerReview?.comments}
                                    triggerLabel={t("team.assess")}
                                  />
                                ) : null}
                                {canAssignPeers && peerAssignable ? (
                                  <AssignPeerReviewersDialog
                                    cycleId={selectedCycle.id}
                                    subjectId={employee.id}
                                    subjectLabel={employee.label}
                                    employees={employees}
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
          <Card>
            <CardHeader>
              <CardTitle>{t("team.goalsTitle")}</CardTitle>
              <CardDescription>{t("team.goalsDescription")}</CardDescription>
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
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("cycles.employee")}</TableHead>
                        <TableHead>{t("goals.title")}</TableHead>
                        <TableHead>{t("goals.weight")}</TableHead>
                        <TableHead>{t("goals.targetValue")}</TableHead>
                        <TableHead>{t("cycleDetail.goalStatus")}</TableHead>
                        <TableHead className="text-right">
                          {tAll("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {goals.map((goal) => {
                        const latest = latestGoalVersion(goal);
                        const canChange =
                          canManageGoals &&
                          (goal.status === "ACTIVE" ||
                            goal.status === "CHANGED");
                        return (
                          <TableRow key={goal.id}>
                            <TableCell className="font-medium">
                              {goalLabel(goal.employeeId)}
                            </TableCell>
                            <TableCell className="text-sm">
                              {goal.title}
                              {goal.versions.length > 1 ? (
                                <span className="block text-xs text-muted-foreground">
                                  {t("cycleDetail.goalVersions")}:{" "}
                                  {goal.versions.length}
                                </span>
                              ) : null}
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
                            <TableCell className="text-right">
                              {canChange ? (
                                <ChangeGoalTargetDialog goal={goal} />
                              ) : null}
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
        </>
      )}
    </div>
  );
}
