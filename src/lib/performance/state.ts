export type CycleState =
  | "DRAFT"
  | "PUBLISHED"
  | "IN_PROGRESS"
  | "CALIBRATION"
  | "FINALIZED"
  | "CLOSED";

export type ReviewState =
  "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "CALIBRATED" | "FINAL";

export type GoalState = "DRAFT" | "ACTIVE" | "CHANGED" | "CLOSED";
export type DevelopmentPlanState = "DRAFT" | "ACTIVE" | "COMPLETED" | "CLOSED";

export const CYCLE_TRANSITIONS: Readonly<
  Record<CycleState, readonly CycleState[]>
> = {
  DRAFT: ["PUBLISHED"],
  PUBLISHED: ["IN_PROGRESS"],
  IN_PROGRESS: ["CALIBRATION", "FINALIZED"],
  CALIBRATION: ["FINALIZED"],
  FINALIZED: ["CLOSED"],
  CLOSED: [],
};

export const REVIEW_TRANSITIONS: Readonly<
  Record<ReviewState, readonly ReviewState[]>
> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["IN_REVIEW", "CALIBRATED"],
  IN_REVIEW: ["CALIBRATED", "FINAL"],
  CALIBRATED: ["FINAL"],
  FINAL: [],
};

export const GOAL_TRANSITIONS: Readonly<
  Record<GoalState, readonly GoalState[]>
> = {
  DRAFT: ["ACTIVE"],
  ACTIVE: ["CHANGED", "CLOSED"],
  CHANGED: ["CHANGED", "CLOSED"],
  CLOSED: [],
};

export const DEVELOPMENT_PLAN_TRANSITIONS: Readonly<
  Record<DevelopmentPlanState, readonly DevelopmentPlanState[]>
> = {
  DRAFT: ["ACTIVE"],
  ACTIVE: ["COMPLETED"],
  COMPLETED: ["CLOSED"],
  CLOSED: [],
};
export function canTransitionDevelopmentPlan(
  from: DevelopmentPlanState,
  to: DevelopmentPlanState,
): boolean {
  return DEVELOPMENT_PLAN_TRANSITIONS[from]?.includes(to) ?? false;
}
export function canTransitionCycle(
  from: CycleState,
  to: CycleState,
  options: { enableCalibration?: boolean } = {},
): boolean {
  if (!CYCLE_TRANSITIONS[from]?.includes(to)) return false;
  if (to === "CALIBRATION" && options.enableCalibration === false) return false;
  return true;
}

export function canTransitionReview(
  from: ReviewState,
  to: ReviewState,
): boolean {
  return REVIEW_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionGoal(from: GoalState, to: GoalState): boolean {
  return GOAL_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Assessment window is open while the cycle is IN_PROGRESS. */
export function isAssessmentWindowOpen(status: CycleState): boolean {
  return status === "IN_PROGRESS";
}

/** Reviews are resolved once aggregated, calibrated or final. */
export function isResolvedReviewStatus(status: ReviewState): boolean {
  return (
    status === "IN_REVIEW" || status === "CALIBRATED" || status === "FINAL"
  );
}

export function isOutstandingReviewStatus(status: ReviewState): boolean {
  return status === "DRAFT" || status === "SUBMITTED";
}

export const ASSESSMENT_AUDIT_ACTIONS: Record<
  "SELF" | "MANAGER" | "PEER",
  string
> = {
  SELF: "SELF_ASSESSMENT_SUBMITTED",
  MANAGER: "MANAGER_ASSESSMENT_SUBMITTED",
  PEER: "REVIEW_360_SUBMITTED",
};
