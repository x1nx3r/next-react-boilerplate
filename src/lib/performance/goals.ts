import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
} from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  categoryScores,
  compositeRating,
  daysBetween,
  durationWeightedAchievement,
  isValidBehavioralRef,
  readCycleWeights,
  roundHalfUp,
  weightedScore,
  type CycleWeights,
} from "@/lib/performance/calc";
import {
  changeGoalTargetSchema,
  parsePerformanceInput,
  setGoalsSchema,
  type ChangeGoalTargetInput,
  type SetGoalsInput,
  type SetGoalsParsed,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import {
  serializeGoal,
  serializeGoalVersion,
  toNumber,
} from "@/lib/performance/serialize";
import { canTransitionGoal } from "@/lib/performance/state";

const GOAL_MANAGE = "hris.performance.goal.manage";
const CYCLE_MANAGE = "hris.performance.cycle.manage";

async function resolveCycle(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
) {
  const cycle = await tx.performanceCycle.findFirst({
    where: { id: cycleId, tenantId: actor.tenantId },
  });
  if (cycle) return cycle;
  const probe = await tx.performanceCycle.findUnique({
    where: { id: cycleId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}

async function resolveEmployee(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
) {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (employee) return employee;
  const probe = await tx.employee.findUnique({
    where: { id: employeeId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}

/**
 * Goal management is allowed for HRD (cycle manage in company scope) or for
 * the active PRIMARY manager of the employee.
 */
async function assertGoalManager(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: { companyId: string },
  employeeId: string,
): Promise<void> {
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  if (can(actor, CYCLE_MANAGE, resource)) return;
  const [actorEmployeeId, directReports] = await Promise.all([
    resolveActorEmployeeId(actor, tx as never),
    getDirectReportEmployeeIds(actor, tx as never),
  ]);
  if (actorEmployeeId && directReports.includes(employeeId)) return;
  throw domainError(
    "FORBIDDEN_SCOPE",
    undefined,
    "Only HRD or the employee's active PRIMARY manager may manage goals.",
  );
}

async function setGoalsInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
  parsed: SetGoalsParsed,
) {
  const cycle = await resolveCycle(tx, actor, cycleId);
  await assertGoalManager(tx, actor, cycle, parsed.employeeId);
  const employee = await resolveEmployee(tx, actor, parsed.employeeId);
  if (employee.companyId !== cycle.companyId) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "outside_cycle_company",
    });
  }
  if (cycle.status !== "PUBLISHED" && cycle.status !== "IN_PROGRESS") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Goals can only be set on a published cycle.",
    );
  }
  const ratingScale = cycle.ratingScale;
  let weightSum = 0;
  parsed.goals.forEach((goal, index) => {
    if (!isValidBehavioralRef(goal.behavioralRef, ratingScale)) {
      throw domainError("VALIDATION_FAILED", {
        [`goals.${index}.behavioralRef`]: "must_describe_each_scale_score",
      });
    }
    weightSum += goal.weight;
  });
  if (Math.abs(weightSum - 100) > 1e-6) {
    throw domainError("WEIGHT_CONFIG_INVALID", {
      goals: "must_sum_to_100",
    });
  }
  const existing = await tx.goal.count({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      employeeId: employee.id,
      status: { not: "CLOSED" },
    },
  });
  if (existing > 0) {
    throw domainError(
      "CONFLICT_STATE",
      { goals: "already_set" },
      "Goals are already set for this employee and cycle.",
    );
  }
  const createdGoals = [];
  for (const goalInput of parsed.goals) {
    const goal = await tx.goal.create({
      data: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: employee.id,
        title: goalInput.title,
        description: goalInput.description ?? null,
        unit: goalInput.unit ?? null,
        weight: goalInput.weight,
        measurementMethod: goalInput.measurementMethod ?? null,
        behavioralRef: toJsonValue(goalInput.behavioralRef),
        status: "ACTIVE",
      },
    });
    const version = await tx.goalVersion.create({
      data: {
        goalId: goal.id,
        effectiveFrom: cycle.periodStart,
        targetValue: goalInput.targetValue,
        weight: goalInput.weight,
        reason: "INITIAL",
        createdBy: actor.userId,
      },
    });
    createdGoals.push(serializeGoal(goal, [version]));
  }
  if (cycle.status === "PUBLISHED") {
    await tx.performanceCycle.update({
      where: { id: cycle.id },
      data: { status: "IN_PROGRESS" },
    });
  }
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "PERFORMANCE_GOALS_SET",
    entityType: "PerformanceCycle",
    entityId: cycle.id,
    after: {
      cycleId: cycle.id,
      employeeId: employee.id,
      goalIds: createdGoals.map((goal) => goal.id),
      weights: createdGoals.map((goal) => goal.weight),
    },
  });
  return { cycleId: cycle.id, employeeId: employee.id, goals: createdGoals };
}

export async function setGoals(
  actor: ActorContext,
  input: SetGoalsInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, GOAL_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(setGoalsSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/cycles/${parsed.cycleId}/goals`,
    input,
    rawOptions,
    201,
    (tx) => setGoalsInTx(tx, actor, parsed.cycleId, parsed),
  );
}

function parseScores(scores: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(scores)) return [];
  return scores.filter(
    (item): item is Record<string, unknown> =>
      item !== null && typeof item === "object" && !Array.isArray(item),
  );
}

function matchesGoal(
  criterion: Record<string, unknown>,
  goalId: string,
): boolean {
  const criterionId = criterion.criterionId;
  if (typeof criterionId !== "string") return false;
  return criterionId === goalId || criterionId === `goal:${goalId}`;
}

async function changeGoalTargetInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  goalId: string,
  parsed: ReturnType<
    typeof parsePerformanceInput<typeof changeGoalTargetSchema>
  >,
) {
  const goal = await tx.goal.findFirst({
    where: { id: goalId, tenantId: actor.tenantId },
  });
  if (!goal) {
    const probe = await tx.goal.findUnique({
      where: { id: goalId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const cycle = await resolveCycle(tx, actor, goal.cycleId);
  await assertGoalManager(tx, actor, cycle, goal.employeeId);
  if (cycle.status !== "PUBLISHED" && cycle.status !== "IN_PROGRESS") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Goal targets can only change while the cycle is open.",
    );
  }
  if (!canTransitionGoal(goal.status, "CHANGED")) {
    throw domainError(
      "CONFLICT_STATE",
      { status: goal.status },
      "Goal target cannot change in its current state.",
    );
  }
  if (
    parsed.effectiveFrom.getTime() < cycle.periodStart.getTime() ||
    parsed.effectiveFrom.getTime() > cycle.periodEnd.getTime()
  ) {
    throw domainError("VALIDATION_FAILED", {
      effectiveFrom: "outside_cycle_period",
    });
  }
  const existingVersions = await tx.goalVersion.findMany({
    where: { goalId: goal.id },
    orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
  });
  const latestVersion = existingVersions[existingVersions.length - 1];
  if (
    latestVersion &&
    parsed.effectiveFrom.getTime() < latestVersion.effectiveFrom.getTime()
  ) {
    throw domainError("VALIDATION_FAILED", {
      effectiveFrom: "must_not_precede_previous_version",
    });
  }
  const currentWeight = toNumber(goal.weight) ?? 0;
  const nextWeight = parsed.weight ?? currentWeight;
  if (
    parsed.weight !== undefined &&
    Math.abs(parsed.weight - currentWeight) > 1e-9
  ) {
    const otherGoals = await tx.goal.findMany({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: goal.employeeId,
        id: { not: goal.id },
        status: { not: "CLOSED" },
      },
      select: { weight: true },
    });
    const total =
      nextWeight +
      otherGoals.reduce((sum, entry) => sum + (toNumber(entry.weight) ?? 0), 0);
    if (Math.abs(total - 100) > 1e-6) {
      throw domainError("WEIGHT_CONFIG_INVALID", {
        weight: "weights_must_sum_to_100",
      });
    }
  }
  const version = await tx.goalVersion.create({
    data: {
      goalId: goal.id,
      effectiveFrom: parsed.effectiveFrom,
      targetValue: parsed.targetValue,
      weight: nextWeight,
      reason: parsed.reason,
      createdBy: actor.userId,
    },
  });
  const updatedGoal = await tx.goal.update({
    where: { id: goal.id },
    data: {
      status: "CHANGED",
      ...(parsed.weight !== undefined ? { weight: nextWeight } : {}),
    },
  });
  const allVersions = [...existingVersions, version];
  const periodEnd = cycle.periodEnd;
  const effectiveEntries = allVersions.map((entry, index) => {
    const next = allVersions[index + 1];
    const end = next ? next.effectiveFrom : periodEnd;
    return {
      achievement: toNumber(entry.weight) ?? nextWeight,
      days: Math.max(1, daysBetween(entry.effectiveFrom, end)),
    };
  });
  const effectiveWeight = Math.max(
    0.0001,
    durationWeightedAchievement(effectiveEntries),
  );
  const reviews = await tx.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      employeeId: goal.employeeId,
    },
  });
  const cycleWeights =
    readCycleWeights(cycle.weights) ??
    ({ kpi: 70, competency: 30 } satisfies CycleWeights);
  const recalculatedReviewIds: string[] = [];
  for (const review of reviews) {
    const criteria = parseScores(review.scores);
    if (criteria.length === 0) continue;
    let changed = false;
    const recalibratedCriteria = criteria.map((criterion) => {
      if (!matchesGoal(criterion, goal.id)) return criterion;
      changed = true;
      return { ...criterion, weight: effectiveWeight };
    });
    if (!changed) continue;
    const weighted = recalibratedCriteria.map((criterion) => ({
      score: typeof criterion.score === "number" ? criterion.score : 0,
      weight: typeof criterion.weight === "number" ? criterion.weight : 1,
      category:
        typeof criterion.category === "string" ? criterion.category : "KPI",
    }));
    const nextWeightedScore = roundHalfUp(weightedScore(weighted), 4);
    const categories = categoryScores(weighted);
    const nextOverall =
      categories.kpi !== null && categories.competency !== null
        ? roundHalfUp(
            compositeRating(
              {
                kpiScore: categories.kpi,
                competencyScore: categories.competency,
              },
              cycleWeights,
            ),
            4,
          )
        : nextWeightedScore;
    await tx.performanceReview.update({
      where: { id: review.id },
      data: {
        weightedScore: nextWeightedScore,
        ...(toNumber(review.overallRating) !== null
          ? { overallRating: nextOverall }
          : {}),
      },
    });
    recalculatedReviewIds.push(review.id);
  }
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "GOAL_TARGET_CHANGED",
    entityType: "Goal",
    entityId: goal.id,
    before: {
      status: goal.status,
      weight: currentWeight,
      latestVersion: latestVersion ? serializeGoalVersion(latestVersion) : null,
    },
    after: {
      status: updatedGoal.status,
      weight: toNumber(updatedGoal.weight),
      version: serializeGoalVersion(version),
      effectiveWeight: roundHalfUp(effectiveWeight, 4),
      recalculatedReviewIds,
    },
    reason: parsed.reason,
  });
  return {
    goal: serializeGoal(updatedGoal, allVersions),
    effectiveWeight: roundHalfUp(effectiveWeight, 4),
    recalculatedReviewIds,
  };
}

export async function changeGoalTarget(
  actor: ActorContext,
  goalId: string,
  input: ChangeGoalTargetInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, GOAL_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(changeGoalTargetSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/goals/${goalId}/target`,
    { goalId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    (tx) => changeGoalTargetInTx(tx, actor, goalId, parsed),
  );
}
