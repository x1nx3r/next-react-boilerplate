import type { PerformanceReview, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  aggregate360,
  calibrationDelta,
  categoryScores,
  compositeRating,
  effectiveGoalWeights,
  effectiveWeightForCriterion,
  isValidCalibratedRating,
  isValidScoreValue,
  readCycleWeights,
  roundHalfUp,
  weightedScore,
  type CycleWeights,
  type WeightedCriterion,
} from "@/lib/performance/calc";
import {
  assignPeerReviewersSchema,
  calibrateReviewSchema,
  parsePerformanceInput,
  submitAssessmentSchema,
  type AssignPeerReviewersInput,
  type AssignPeerReviewersParsed,
  type CalibrateReviewInput,
  type SubmitAssessmentInput,
  type SubmitAssessmentParsed,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import { serializeReview, toNumber } from "@/lib/performance/serialize";
import {
  ASSESSMENT_AUDIT_ACTIONS,
  canTransitionCycle,
  canTransitionReview,
  isAssessmentWindowOpen,
  type CycleState,
} from "@/lib/performance/state";

const CYCLE_MANAGE = "hris.performance.cycle.manage";
const CALIBRATE = "hris.performance.calibrate";
const REVIEW_PERMISSIONS = {
  SELF: "hris.performance.assessment.self",
  MANAGER: "hris.performance.assessment.manager",
  PEER: "hris.performance.assessment.peer",
} as const;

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

async function isPrimaryManagerOrDelegate(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  subjectEmployeeId: string,
): Promise<boolean> {
  const actorEmployeeId = await resolveActorEmployeeId(actor, tx as never);
  if (!actorEmployeeId) return false;
  const now = new Date();
  const activeWhere: Prisma.ReportingAssignmentWhereInput = {
    tenantId: actor.tenantId,
    employeeId: subjectEmployeeId,
    type: "PRIMARY",
    effectiveFrom: { lte: now },
    OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
  };
  const direct = await tx.reportingAssignment.findFirst({
    where: { ...activeWhere, managerEmployeeId: actorEmployeeId },
    select: { id: true },
  });
  if (direct) return true;
  const primary = await tx.reportingAssignment.findFirst({
    where: activeWhere,
    select: {
      managerEmployee: {
        select: { person: { select: { personalEmail: true } } },
      },
    },
  });
  const managerEmail = primary?.managerEmployee.person.personalEmail?.trim();
  if (!managerEmail) return false;
  const managerUser = await tx.user.findFirst({
    where: {
      tenantId: actor.tenantId,
      email: { equals: managerEmail, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (!managerUser) return false;
  const delegation = await tx.workflowDelegation.findFirst({
    where: {
      tenantId: actor.tenantId,
      delegatorUserId: managerUser.id,
      delegateUserId: actor.userId,
      active: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    select: { id: true },
  });
  return Boolean(delegation);
}

function parseStoredScores(scores: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(scores)) return [];
  return scores.filter(
    (item): item is Record<string, unknown> =>
      item !== null && typeof item === "object" && !Array.isArray(item),
  );
}

function toCriteria(
  scores: unknown,
  goalWeights: Readonly<Record<string, number>> = {},
): WeightedCriterion[] {
  return parseStoredScores(scores).map((record) => ({
    score: typeof record.score === "number" ? record.score : 0,
    weight: effectiveWeightForCriterion(record, goalWeights),
    category: typeof record.category === "string" ? record.category : "KPI",
  }));
}
async function loadGoalWeights(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: { id: string; periodEnd: Date },
  employeeId: string,
): Promise<Record<string, number>> {
  const goals = await tx.goal.findMany({
    where: { tenantId: actor.tenantId, cycleId: cycle.id, employeeId },
    include: {
      versions: {
        orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  return effectiveGoalWeights(
    goals.map((goal) => ({
      id: goal.id,
      versions: goal.versions.map((version) => ({
        effectiveFrom: version.effectiveFrom,
        weight: toNumber(version.weight) ?? 0,
      })),
    })),
    cycle.periodEnd,
  );
}

function canonicalScores(value: unknown): string {
  const normalized = parseStoredScores(value)
    .map((record) => ({
      criterionId:
        typeof record.criterionId === "string" ? record.criterionId : "",
      score:
        typeof record.score === "number" ? record.score : Number(record.score),
      weight:
        typeof record.weight === "number"
          ? record.weight
          : Number(record.weight),
      category: typeof record.category === "string" ? record.category : "KPI",
    }))
    .sort((left, right) => left.criterionId.localeCompare(right.criterionId));
  return JSON.stringify(normalized);
}

function scoresEqual(a: unknown, b: unknown): boolean {
  return canonicalScores(a) === canonicalScores(b);
}

type NormalizedScore = {
  criterionId: string;
  score: number;
  weight: number;
  category: "KPI" | "COMPETENCY";
};

async function normalizeScores(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
  employeeId: string,
  ratingScale: number,
  parsed: SubmitAssessmentParsed,
): Promise<NormalizedScore[]> {
  const goalWeights = new Map<string, number>();
  const goals = await tx.goal.findMany({
    where: { tenantId: actor.tenantId, cycleId, employeeId },
    select: { id: true, weight: true },
  });
  for (const goal of goals) {
    goalWeights.set(goal.id, toNumber(goal.weight) ?? 1);
  }
  const seen = new Set<string>();
  const normalized: NormalizedScore[] = [];
  parsed.scores.forEach((criterion, index) => {
    if (seen.has(criterion.criterionId)) {
      throw domainError("VALIDATION_FAILED", {
        [`scores.${index}.criterionId`]: "duplicate_criterion",
      });
    }
    seen.add(criterion.criterionId);
    if (!isValidScoreValue(criterion.score, ratingScale)) {
      throw domainError("SCORE_OUT_OF_RANGE", {
        [`scores.${index}.score`]: "out_of_range",
      });
    }
    const goalWeight =
      goalWeights.get(criterion.criterionId) ??
      (criterion.criterionId.startsWith("goal:")
        ? goalWeights.get(criterion.criterionId.slice("goal:".length))
        : undefined);
    const weight = criterion.weight ?? goalWeight ?? 1;
    const category =
      criterion.category ??
      (criterion.criterionId.startsWith("competency:") ? "COMPETENCY" : "KPI");
    normalized.push({
      criterionId: criterion.criterionId,
      score: criterion.score,
      weight,
      category,
    });
  });
  return normalized;
}

function computeReviewAggregates(
  review: PerformanceReview,
  weights: CycleWeights,
  goalWeights: Readonly<Record<string, number>>,
): { weightedScore: number | null; overallRating: number | null } {
  const criteria = toCriteria(review.scores, goalWeights);
  if (criteria.length === 0) {
    return {
      weightedScore: toNumber(review.weightedScore),
      overallRating: toNumber(review.overallRating),
    };
  }
  const weighted = roundHalfUp(weightedScore(criteria), 4);
  const categories = categoryScores(criteria);
  const overall =
    categories.kpi !== null && categories.competency !== null
      ? roundHalfUp(
          compositeRating(
            {
              kpiScore: categories.kpi,
              competencyScore: categories.competency,
            },
            weights,
          ),
          4,
        )
      : roundHalfUp(weighted, 4);
  return { weightedScore: weighted, overallRating: overall };
}

async function aggregateReviewRow(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: {
    id: string;
    companyId: string;
    periodEnd: Date;
    enable360: boolean;
    weights: unknown;
  },
  review: PerformanceReview,
) {
  if (review.status !== "SUBMITTED" && review.status !== "IN_REVIEW") {
    throw domainError(
      "CONFLICT_STATE",
      { status: review.status },
      "Only SUBMITTED or IN_REVIEW assessments can be aggregated.",
    );
  }
  const weights =
    readCycleWeights(cycle.weights) ??
    ({ kpi: 70, competency: 30 } satisfies CycleWeights);
  const goalWeights = await loadGoalWeights(
    tx,
    actor,
    cycle,
    review.employeeId,
  );
  const computed = computeReviewAggregates(review, weights, goalWeights);
  let overallRating = computed.overallRating;
  let missingReviewers: string[] = [];
  let includedReviewers: string[] = [review.id];
  if (cycle.enable360) {
    const employeeReviews = await tx.performanceReview.findMany({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: review.employeeId,
        reviewType: { in: ["SELF", "MANAGER", "PEER"] },
      },
      orderBy: { id: "asc" },
    });
    const aggregation = aggregate360(
      employeeReviews.map((entry) => {
        const scores = toCriteria(entry.scores, goalWeights);
        return {
          reviewerId: entry.id,
          submitted:
            scores.length > 0 &&
            (entry.status === "SUBMITTED" ||
              entry.status === "IN_REVIEW" ||
              entry.status === "CALIBRATED" ||
              entry.status === "FINAL"),
          scores,
        };
      }),
    );
    if (aggregation.includedReviewers.length > 1) {
      overallRating = aggregation.overallRating;
      missingReviewers = aggregation.missingReviewers;
      includedReviewers = aggregation.includedReviewers;
    } else {
      missingReviewers = aggregation.missingReviewers;
    }
  }
  const updated = await tx.performanceReview.update({
    where: { id: review.id },
    data: {
      weightedScore: computed.weightedScore,
      overallRating,
      status: "IN_REVIEW",
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "RATING_AGGREGATED",
    entityType: "PerformanceReview",
    entityId: review.id,
    before: { status: review.status },
    after: {
      status: updated.status,
      weightedScore: computed.weightedScore,
      overallRating,
      includedReviewers,
      missingReviewers,
    },
  });
  return updated;
}

async function allRequiredAssessorsSubmitted(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: { id: string; enable360: boolean },
  employeeId: string,
): Promise<boolean> {
  const reviews = await tx.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      employeeId,
    },
    select: { id: true, reviewType: true, status: true },
  });
  const submittedStatuses = new Set([
    "SUBMITTED",
    "IN_REVIEW",
    "CALIBRATED",
    "FINAL",
  ]);
  const selfRequired = reviews.some(
    (review) =>
      review.reviewType === "SELF" && submittedStatuses.has(review.status),
  );
  const managerRequired = reviews.some(
    (review) =>
      review.reviewType === "MANAGER" && submittedStatuses.has(review.status),
  );
  if (!selfRequired || !managerRequired) return false;
  if (!cycle.enable360) return true;
  const peers = reviews.filter((review) => review.reviewType === "PEER");
  if (peers.length === 0) return true;
  return peers.every((review) => submittedStatuses.has(review.status));
}

async function autoAggregateIfComplete(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: {
    id: string;
    companyId: string;
    periodEnd: Date;
    enable360: boolean;
    weights: unknown;
  },
  employeeId: string,
): Promise<void> {
  if (!(await allRequiredAssessorsSubmitted(tx, actor, cycle, employeeId))) {
    return;
  }
  const reviews = await tx.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      employeeId,
      status: "SUBMITTED",
    },
    orderBy: { id: "asc" },
  });
  for (const review of reviews) {
    await aggregateReviewRow(tx, actor, cycle, review);
  }
}

async function submitAssessmentInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: SubmitAssessmentParsed,
) {
  const cycle = await resolveCycle(tx, actor, parsed.cycleId);
  requirePermission(actor, REVIEW_PERMISSIONS[parsed.reviewType], {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  const actorEmployeeId = await resolveActorEmployeeId(actor, tx as never);
  const subjectEmployeeId = parsed.employeeId ?? actorEmployeeId;
  if (!subjectEmployeeId) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "must_not_be_empty",
    });
  }
  const subject = await resolveEmployee(tx, actor, subjectEmployeeId);
  if (subject.companyId !== cycle.companyId) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "outside_cycle_company",
    });
  }
  if (
    parsed.reviewerEmployeeId &&
    parsed.reviewerEmployeeId !== actorEmployeeId
  ) {
    throw domainError("VALIDATION_FAILED", {
      reviewerEmployeeId: "must_match_actor_employee",
    });
  }
  if (parsed.reviewType === "SELF" && actorEmployeeId !== subject.id) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Self assessments must be submitted by the employee.",
    );
  }
  if (parsed.reviewType === "MANAGER") {
    const allowed = await isPrimaryManagerOrDelegate(tx, actor, subject.id);
    if (!allowed || !actorEmployeeId) {
      throw domainError(
        "FORBIDDEN_SCOPE",
        undefined,
        "Manager assessments are limited to the active PRIMARY manager or delegate.",
      );
    }
  }
  if (parsed.reviewType === "PEER") {
    if (!actorEmployeeId) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    const assignment = await tx.performanceReview.findFirst({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: subject.id,
        reviewType: "PEER",
        reviewerEmployeeId: actorEmployeeId,
      },
    });
    if (!assignment) {
      throw domainError(
        "FORBIDDEN_SCOPE",
        undefined,
        "Peer assessments are limited to assigned reviewers.",
      );
    }
  }
  const isDraft = parsed.draft === true;
  if (isDraft) {
    if (cycle.status !== "PUBLISHED" && cycle.status !== "IN_PROGRESS") {
      throw domainError("ASSESSMENT_WINDOW_CLOSED");
    }
  } else if (!isAssessmentWindowOpen(cycle.status as CycleState)) {
    throw domainError("ASSESSMENT_WINDOW_CLOSED");
  }
  const normalizedScores = await normalizeScores(
    tx,
    actor,
    cycle.id,
    subject.id,
    cycle.ratingScale,
    parsed,
  );
  const reviewerEmployeeId = actorEmployeeId;
  let existing: PerformanceReview | null = null;
  if (parsed.reviewType === "PEER") {
    existing = await tx.performanceReview.findFirst({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: subject.id,
        reviewType: "PEER",
        reviewerEmployeeId,
      },
    });
  } else {
    existing = await tx.performanceReview.findFirst({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: subject.id,
        reviewType: parsed.reviewType,
        reviewerEmployeeId,
      },
    });
  }
  const comments = parsed.comments ?? null;
  if (existing && existing.status !== "DRAFT") {
    const sameScores = scoresEqual(existing.scores, normalizedScores);
    const sameComments = (existing.comments ?? null) === comments;
    if (sameScores && sameComments) {
      return {
        review: serializeReview(existing),
        replayed: true,
      };
    }
    throw domainError(
      "CONFLICT_STATE",
      { status: existing.status },
      "Submitted assessment scores cannot be overwritten.",
    );
  }
  const status = isDraft ? "DRAFT" : "SUBMITTED";
  const data = {
    scores: toJsonValue(normalizedScores),
    comments,
    status: status as "DRAFT" | "SUBMITTED",
    submittedAt: isDraft ? null : new Date(),
  };
  const review = existing
    ? await tx.performanceReview.update({
        where: { id: existing.id },
        data,
      })
    : await tx.performanceReview.create({
        data: {
          tenantId: actor.tenantId,
          cycleId: cycle.id,
          employeeId: subject.id,
          reviewType: parsed.reviewType,
          reviewerEmployeeId,
          ...data,
        },
      });
  if (!isDraft) {
    await writeAudit(tx, {
      ctx: actor,
      companyId: cycle.companyId,
      action: ASSESSMENT_AUDIT_ACTIONS[parsed.reviewType],
      entityType: "PerformanceReview",
      entityId: review.id,
      after: serializeReview(review),
    });
    await autoAggregateIfComplete(tx, actor, cycle, subject.id);
    const refreshed = await tx.performanceReview.findUniqueOrThrow({
      where: { id: review.id },
    });
    return { review: serializeReview(refreshed), replayed: false };
  }
  return { review: serializeReview(review), replayed: false };
}

export async function submitAssessment(
  actor: ActorContext,
  input: SubmitAssessmentInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(submitAssessmentSchema, input);
  const token = REVIEW_PERMISSIONS[parsed.reviewType];
  requirePermission(actor, token, { tenantId: actor?.tenantId ?? undefined });
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/reviews",
    input,
    rawOptions,
    201,
    (tx) => submitAssessmentInTx(tx, actor, parsed),
  );
}

async function assignPeerReviewersInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: AssignPeerReviewersParsed,
) {
  const cycle = await resolveCycle(tx, actor, parsed.cycleId);
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  const isHrd = can(actor, CYCLE_MANAGE, resource);
  const isManager =
    can(actor, REVIEW_PERMISSIONS.MANAGER, resource) &&
    (await isPrimaryManagerOrDelegate(tx, actor, parsed.employeeId));
  if (!isHrd && !isManager) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Only HRD or the employee's active PRIMARY manager may assign peer reviewers.",
    );
  }
  const subject = await resolveEmployee(tx, actor, parsed.employeeId);
  if (subject.companyId !== cycle.companyId) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "outside_cycle_company",
    });
  }
  if (cycle.status !== "PUBLISHED" && cycle.status !== "IN_PROGRESS") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Peer reviewers can only be assigned on a published cycle.",
    );
  }
  const reviewerIds = [...new Set(parsed.reviewerEmployeeIds)];
  for (const reviewerId of reviewerIds) {
    if (reviewerId === subject.id) {
      throw domainError("VALIDATION_FAILED", {
        reviewerEmployeeIds: "cannot_include_self",
      });
    }
    await resolveEmployee(tx, actor, reviewerId);
  }
  const created: PerformanceReview[] = [];
  for (const reviewerId of reviewerIds) {
    const existing = await tx.performanceReview.findFirst({
      where: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: subject.id,
        reviewType: "PEER",
        reviewerEmployeeId: reviewerId,
      },
    });
    if (existing) {
      if (existing.status !== "DRAFT") {
        throw domainError(
          "CONFLICT_STATE",
          { reviewerEmployeeId: reviewerId, status: existing.status },
          "Peer reviewer has already submitted an assessment.",
        );
      }
      created.push(existing);
      continue;
    }
    const review = await tx.performanceReview.create({
      data: {
        tenantId: actor.tenantId,
        cycleId: cycle.id,
        employeeId: subject.id,
        reviewType: "PEER",
        reviewerEmployeeId: reviewerId,
        status: "DRAFT",
      },
    });
    created.push(review);
  }
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "PEER_REVIEWER_ASSIGNED",
    entityType: "PerformanceCycle",
    entityId: cycle.id,
    after: {
      cycleId: cycle.id,
      employeeId: subject.id,
      reviewerEmployeeIds: reviewerIds,
      reviewIds: created.map((review) => review.id),
    },
  });
  return {
    cycleId: cycle.id,
    employeeId: subject.id,
    reviews: created.map((review) => serializeReview(review)),
  };
}

export async function assignPeerReviewers(
  actor: ActorContext,
  input: AssignPeerReviewersInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(assignPeerReviewersSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/cycles/${parsed.cycleId}/peer-assignments`,
    input,
    rawOptions,
    201,
    (tx) => assignPeerReviewersInTx(tx, actor, parsed),
  );
}

async function aggregateReviewInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  reviewId: string,
) {
  const review = await tx.performanceReview.findFirst({
    where: { id: reviewId, tenantId: actor.tenantId },
  });
  if (!review) {
    const probe = await tx.performanceReview.findUnique({
      where: { id: reviewId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const cycle = await resolveCycle(tx, actor, review.cycleId);
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  const updated = await aggregateReviewRow(tx, actor, cycle, review);
  return serializeReview(updated);
}

export async function aggregateReview(
  actor: ActorContext,
  reviewId: string,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  assertPerformanceWritable(actor);
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/reviews/${reviewId}/aggregate`,
    { reviewId },
    rawOptions,
    200,
    (tx) => aggregateReviewInTx(tx, actor, reviewId),
  );
}

async function calibrateReviewInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  reviewId: string,
  parsed: ReturnType<
    typeof parsePerformanceInput<typeof calibrateReviewSchema>
  >,
) {
  const review = await tx.performanceReview.findFirst({
    where: { id: reviewId, tenantId: actor.tenantId },
  });
  if (!review) {
    const probe = await tx.performanceReview.findUnique({
      where: { id: reviewId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const cycle = await resolveCycle(tx, actor, review.cycleId);
  requirePermission(actor, CALIBRATE, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  if (!cycle.enableCalibration) {
    throw domainError("CALIBRATION_NOT_ENABLED");
  }
  if (cycle.status !== "IN_PROGRESS" && cycle.status !== "CALIBRATION") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Calibration is only available while the cycle is open.",
    );
  }
  if (
    review.status !== "SUBMITTED" &&
    review.status !== "IN_REVIEW" &&
    review.status !== "CALIBRATED"
  ) {
    throw domainError(
      "CONFLICT_STATE",
      { status: review.status },
      "Review cannot be calibrated in its current state.",
    );
  }
  if (review.status !== "CALIBRATED") {
    if (!canTransitionReview(review.status, "CALIBRATED")) {
      throw domainError("CONFLICT_STATE", { status: review.status });
    }
  }
  if (!isValidCalibratedRating(parsed.calibratedRating, cycle.ratingScale)) {
    throw domainError("VALIDATION_FAILED", {
      calibratedRating: "outside_rating_scale",
    });
  }
  const updated = await tx.performanceReview.update({
    where: { id: review.id },
    data: {
      calibratedRating: parsed.calibratedRating,
      calibrationNotes: parsed.calibrationNotes ?? null,
      status: "CALIBRATED",
    },
  });
  if (cycle.status === "IN_PROGRESS") {
    if (
      canTransitionCycle(cycle.status as CycleState, "CALIBRATION", {
        enableCalibration: true,
      })
    ) {
      await tx.performanceCycle.update({
        where: { id: cycle.id },
        data: { status: "CALIBRATION" },
      });
    }
  }
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "CALIBRATION_APPLIED",
    entityType: "PerformanceReview",
    entityId: review.id,
    before: {
      status: review.status,
      overallRating: toNumber(review.overallRating),
      weightedScore: toNumber(review.weightedScore),
    },
    after: {
      status: updated.status,
      calibratedRating: parsed.calibratedRating,
      calibrationNotes: parsed.calibrationNotes ?? null,
      delta: calibrationDelta(
        toNumber(review.overallRating),
        parsed.calibratedRating,
      ),
    },
  });
  return serializeReview(updated);
}

export async function calibrateReview(
  actor: ActorContext,
  reviewId: string,
  input: CalibrateReviewInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  assertPerformanceWritable(actor);
  requirePermission(actor, CALIBRATE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const parsed = parsePerformanceInput(calibrateReviewSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/reviews/${reviewId}/calibrate`,
    { reviewId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    (tx) => calibrateReviewInTx(tx, actor, reviewId, parsed),
  );
}
