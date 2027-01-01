"use client";

import { useId, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ChevronDownIcon, ChevronRightIcon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { AssessmentDialog } from "./assessment-dialog";
import { AssignPeerReviewersDialog } from "./peer-assignments-dialog";
import { ChangeGoalTargetDialog } from "./goals-dialog";
import {
  latestGoalVersion,
  parseScoreRecords,
  sumWeights,
  type TranslateFn,
} from "./helpers";
import type { EmployeeOption, GoalView, ReviewView } from "./types";

export function TeamRosterRow({
  cycleId,
  ratingScale,
  rowNumber,
  employee,
  employees,
  goals,
  reviews,
  canManageGoals,
  canAssessManager,
  canAssignPeers,
  goalsEditable,
  windowOpen,
  peerAssignable,
}: {
  cycleId: string;
  ratingScale: number;
  rowNumber: number;
  employee: EmployeeOption;
  employees: readonly EmployeeOption[];
  goals: readonly GoalView[];
  reviews: readonly ReviewView[];
  canManageGoals: boolean;
  canAssessManager: boolean;
  canAssignPeers: boolean;
  goalsEditable: boolean;
  windowOpen: boolean;
  peerAssignable: boolean;
}) {
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const detailId = useId();
  const [open, setOpen] = useState(false);
  const selfReview = reviews.find((review) => review.reviewType === "SELF");
  const managerReview = reviews.find(
    (review) => review.reviewType === "MANAGER",
  );
  const peerReviews = reviews.filter((review) => review.reviewType === "PEER");
  const weightTotal = sumWeights(goals.map((goal) => goal.weight));
  const canSetGoals = canManageGoals && goalsEditable && goals.length === 0;
  const canAssess =
    canAssessManager &&
    windowOpen &&
    goals.length > 0 &&
    (!managerReview || managerReview.status === "DRAFT");

  return (
    <>
      <TableRow>
        <TableCell className="w-12 min-w-12 px-2 text-right text-sm text-muted-foreground tabular-nums">
          {rowNumber}
        </TableCell>
        <TableCell className="font-medium">{employee.label}</TableCell>
        <TableCell className="text-sm">
          {goals.length === 0 ? (
            "—"
          ) : (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? detailId : undefined}
              onClick={() => setOpen((value) => !value)}
              className="inline-flex items-center gap-1 rounded-sm text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t("team.goalsSummary", {
                count: goals.length,
                total: weightTotal,
              })}
              {open ? (
                <ChevronDownIcon aria-hidden="true" className="size-3.5" />
              ) : (
                <ChevronRightIcon aria-hidden="true" className="size-3.5" />
              )}
            </button>
          )}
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
              {t(`enums.reviewStatus.${managerReview.status}`)}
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
              <Button asChild size="sm">
                <Link
                  href={
                    `/performance/team/goals?cycleId=${encodeURIComponent(cycleId)}&employeeId=${encodeURIComponent(employee.id)}` as Route
                  }
                >
                  {t("goals.set")}
                </Link>
              </Button>
            ) : null}
            {canAssess ? (
              <AssessmentDialog
                reviewType="MANAGER"
                cycleId={cycleId}
                employeeId={employee.id}
                employeeLabel={employee.label}
                ratingScale={ratingScale}
                criteria={goals.map((goal) => ({
                  id: goal.id,
                  title: goal.title,
                  weight: goal.weight,
                  unit: goal.unit,
                }))}
                existingScores={parseScoreRecords(managerReview?.scores)}
                existingComments={managerReview?.comments}
                triggerLabel={t("team.assess")}
              />
            ) : null}
            {canAssignPeers && peerAssignable ? (
              <AssignPeerReviewersDialog
                cycleId={cycleId}
                subjectId={employee.id}
                subjectLabel={employee.label}
                employees={[...employees]}
              />
            ) : null}
          </div>
        </TableCell>
      </TableRow>
      {open && goals.length > 0 ? (
        <TableRow id={detailId} className="hover:bg-transparent">
          <TableCell colSpan={7} className="bg-muted/20 p-3 sm:p-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{t("team.goalsTitle")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("team.goalsSummary", {
                    count: goals.length,
                    total: weightTotal,
                  })}
                </p>
              </div>
              <ul className="flex flex-col gap-2">
                {goals.map((goal) => {
                  const latest = latestGoalVersion(goal);
                  const canChange =
                    canManageGoals &&
                    (goal.status === "ACTIVE" || goal.status === "CHANGED");
                  return (
                    <li
                      key={goal.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="text-sm font-medium">{goal.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {t("goals.weight")}: {goal.weight ?? "—"} ·{" "}
                          {t("goals.targetValue")}: {latest?.targetValue ?? "—"}{" "}
                          · {t("cycleDetail.goalStatus")}:{" "}
                          {t(`enums.goalStatus.${goal.status}`)}
                          {goal.versions.length > 1
                            ? ` · ${t("cycleDetail.goalVersions")}: ${goal.versions.length}`
                            : ""}
                        </p>
                      </div>
                      {canChange ? (
                        <ChangeGoalTargetDialog goal={goal} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOpen(false)}
                >
                  {tAll("common.close")}
                </Button>
              </div>
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
