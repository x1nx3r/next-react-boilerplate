import type {
  CareerPath,
  Competency,
  CompetencyFramework,
  CompetencyGap,
  CompetencyMapping,
  DevelopmentPlan,
  Goal,
  GoalVersion,
  PerformanceCycle,
  PerformanceReview,
  TalentReview,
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

export function serializeCompetency(competency: Competency) {
  return {
    id: competency.id,
    tenantId: competency.tenantId,
    frameworkId: competency.frameworkId,
    code: competency.code,
    name: competency.name,
    category: competency.category,
    description: competency.description,
    levels: competency.levels,
    createdAt: isoString(competency.createdAt),
    updatedAt: isoString(competency.updatedAt),
  };
}
export function serializeCompetencyFramework(
  framework: CompetencyFramework,
  competencies: Competency[] = [],
) {
  return {
    id: framework.id,
    tenantId: framework.tenantId,
    name: framework.name,
    status: framework.status,
    competencies: competencies.map(serializeCompetency),
    createdAt: isoString(framework.createdAt),
    updatedAt: isoString(framework.updatedAt),
  };
}
export function serializeCompetencyMapping(mapping: CompetencyMapping) {
  return {
    id: mapping.id,
    tenantId: mapping.tenantId,
    positionId: mapping.positionId,
    frameworkId: mapping.frameworkId,
    competencyId: mapping.competencyId,
    expectedLevel: mapping.expectedLevel,
    required: mapping.required,
    createdAt: isoString(mapping.createdAt),
    updatedAt: isoString(mapping.updatedAt),
  };
}
export function serializeCompetencyGap(gap: CompetencyGap) {
  const context =
    gap.context &&
    typeof gap.context === "object" &&
    !Array.isArray(gap.context)
      ? (gap.context as Record<string, unknown>)
      : null;
  return {
    id: gap.id,
    tenantId: gap.tenantId,
    employeeId: gap.employeeId,
    cycleId: gap.cycleId,
    competencyId: gap.competencyId,
    expectedLevel: gap.expectedLevel,
    currentLevel: gap.currentLevel,
    gap: gap.gap,
    incomplete: gap.gap === null && context?.incomplete === true,
    status: gap.status,
    computedAt: isoString(gap.computedAt),
    context: gap.context,
    createdAt: isoString(gap.createdAt),
    updatedAt: isoString(gap.updatedAt),
  };
}
export function serializeDevelopmentPlan(plan: DevelopmentPlan) {
  return {
    id: plan.id,
    tenantId: plan.tenantId,
    employeeId: plan.employeeId,
    cycleId: plan.cycleId,
    items: plan.items,
    status: plan.status,
    workflowInstanceId: plan.workflowInstanceId,
    approvedAt: isoString(plan.approvedAt),
    createdAt: isoString(plan.createdAt),
    updatedAt: isoString(plan.updatedAt),
  };
}
export function serializeCareerPath(careerPath: CareerPath) {
  return {
    id: careerPath.id,
    tenantId: careerPath.tenantId,
    fromPositionId: careerPath.fromPositionId,
    jobFamilyId: careerPath.jobFamilyId,
    nextRoles: careerPath.nextRoles,
    readinessCriteria: careerPath.readinessCriteria,
    active: careerPath.active,
    createdAt: isoString(careerPath.createdAt),
    updatedAt: isoString(careerPath.updatedAt),
  };
}
export function serializeTalentReview(review: TalentReview) {
  return {
    id: review.id,
    tenantId: review.tenantId,
    cycleId: review.cycleId,
    name: review.name,
    status: review.status,
    placements: review.placements,
    createdAt: isoString(review.createdAt),
    updatedAt: isoString(review.updatedAt),
  };
}
