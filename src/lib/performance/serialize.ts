import type {
  Goal,
  GoalVersion,
  PerformanceCycle,
  PerformanceReview,
} from "@/generated/prisma/client";

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "object") {
    const maybe = value as { toString?: () => string };
    if (typeof maybe.toString === "function") {
      const parsed = Number(maybe.toString());
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

export function dateOnlyString(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

export function isoString(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString();
}

export function serializeCycle(cycle: PerformanceCycle) {
  return {
    id: cycle.id,
    tenantId: cycle.tenantId,
    companyId: cycle.companyId,
    name: cycle.name,
    periodStart: dateOnlyString(cycle.periodStart),
    periodEnd: dateOnlyString(cycle.periodEnd),
    frequency: cycle.frequency,
    weights: cycle.weights,
    ratingScale: cycle.ratingScale,
    enable360: cycle.enable360,
    enableCalibration: cycle.enableCalibration,
    population: cycle.population,
    status: cycle.status,
    publishedAt: isoString(cycle.publishedAt),
    closedAt: isoString(cycle.closedAt),
    createdAt: isoString(cycle.createdAt),
    updatedAt: isoString(cycle.updatedAt),
  };
}

export function serializeGoalVersion(version: GoalVersion) {
  return {
    id: version.id,
    goalId: version.goalId,
    effectiveFrom: dateOnlyString(version.effectiveFrom),
    targetValue: toNumber(version.targetValue),
    weight: toNumber(version.weight),
    reason: version.reason,
    createdBy: version.createdBy,
    createdAt: isoString(version.createdAt),
  };
}

export function serializeGoal(goal: Goal, versions: GoalVersion[] = []) {
  return {
    id: goal.id,
    tenantId: goal.tenantId,
    cycleId: goal.cycleId,
    employeeId: goal.employeeId,
    title: goal.title,
    description: goal.description,
    unit: goal.unit,
    weight: toNumber(goal.weight),
    measurementMethod: goal.measurementMethod,
    behavioralRef: goal.behavioralRef,
    status: goal.status,
    createdAt: isoString(goal.createdAt),
    updatedAt: isoString(goal.updatedAt),
    versions: versions.map(serializeGoalVersion),
  };
}

export type SerializeReviewOptions = {
  maskReviewerIdentity?: boolean;
  hideCalibrationNotes?: boolean;
};

export function serializeReview(
  review: PerformanceReview,
  options: SerializeReviewOptions = {},
) {
  const maskedFields: string[] = [];
  let reviewerEmployeeId = review.reviewerEmployeeId;
  if (options.maskReviewerIdentity && reviewerEmployeeId !== null) {
    reviewerEmployeeId = null;
    maskedFields.push("reviewerEmployeeId");
  }
  let calibrationNotes = review.calibrationNotes;
  if (options.hideCalibrationNotes && calibrationNotes !== null) {
    calibrationNotes = null;
    maskedFields.push("calibrationNotes");
  }
  return {
    id: review.id,
    tenantId: review.tenantId,
    cycleId: review.cycleId,
    employeeId: review.employeeId,
    reviewType: review.reviewType,
    reviewerEmployeeId,
    status: review.status,
    scores: review.scores,
    comments: review.comments,
    overallRating: toNumber(review.overallRating),
    weightedScore: toNumber(review.weightedScore),
    calibratedRating: toNumber(review.calibratedRating),
    calibrationNotes,
    submittedAt: isoString(review.submittedAt),
    createdAt: isoString(review.createdAt),
    updatedAt: isoString(review.updatedAt),
    maskedFields,
  };
}
