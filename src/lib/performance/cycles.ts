import type { PerformanceCycle, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { notify } from "@/lib/notifications/notify";
import { getConfig } from "@/lib/platform/config";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { enqueueEvent } from "@/lib/platform/outbox";
import {
  aggregate360,
  DEFAULT_RATING_SCALE,
  effectiveGoalWeights,
  effectiveWeightForCriterion,
  isAllowedRatingScale,
  isPeriodOrdered,
  isValidPopulationFilter,
  readCycleWeights,
  weightsSumTo100,
  compositeRating,
  roundHalfUp,
  weightedScore,
  categoryScores,
  resolveFinalRating,
  type CycleWeights,
  type PopulationFilter,
  type WeightedCriterion,
} from "@/lib/performance/calc";
import {
  parsePerformanceInput,
  closeCycleSchema,
  createCycleSchema,
  updateCycleSchema,
  type CloseCycleInput,
  type CreateCycleInput,
  type CreateCycleParsed,
  type UpdateCycleInput,
  type UpdateCycleParsed,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import { serializeCycle, toNumber } from "@/lib/performance/serialize";
import {
  canTransitionCycle,
  isOutstandingReviewStatus,
  isResolvedReviewStatus,
  type CycleState,
} from "@/lib/performance/state";

const CYCLE_MANAGE = "hris.performance.cycle.manage";
const PARTICIPANT_STATUSES = ["ACTIVE", "PROBATION", "NOTICE_PERIOD"] as const;

function assertCycleWeights(weights: unknown): CycleWeights {
  if (!weightsSumTo100(weights)) {
    throw domainError("WEIGHT_CONFIG_INVALID", {
      weights: "must_sum_to_100",
    });
  }
  const pair = readCycleWeights(weights);
  if (!pair) {
    throw domainError("WEIGHT_CONFIG_INVALID", {
      weights: "kpi_and_competency_required",
    });
  }
  if (Math.abs(pair.kpi + pair.competency - 100) > 1e-6) {
    throw domainError("WEIGHT_CONFIG_INVALID", {
      weights: "kpi_and_competency_must_sum_to_100",
    });
  }
  return pair;
}

async function resolveRatingScale(
  tx: Prisma.TransactionClient,
  tenantId: string,
  requested: number | undefined,
): Promise<number> {
  const allowTenPoint =
    (await getConfig<boolean>(
      tenantId,
      null,
      "PERFORMANCE",
      "allow_ten_point_scale",
      tx,
    )) === true;
  if (requested !== undefined) {
    if (!isAllowedRatingScale(requested, allowTenPoint)) {
      throw domainError("VALIDATION_FAILED", {
        ratingScale: "invalid_rating_scale",
      });
    }
    return requested;
  }
  const configured = await getConfig<number>(
    tenantId,
    null,
    "PERFORMANCE",
    "rating_scale",
    tx,
  );
  const scale =
    typeof configured === "number" ? configured : DEFAULT_RATING_SCALE;
  return isAllowedRatingScale(scale, allowTenPoint)
    ? scale
    : DEFAULT_RATING_SCALE;
}

function assertPeriodOrdered(start: Date, end: Date): void {
  if (!isPeriodOrdered(start, end)) {
    throw domainError("VALIDATION_FAILED", {
      periodEnd: "must_be_after_period_start",
    });
  }
}

function assertPopulationValid(population: unknown): void {
  if (!isValidPopulationFilter(population)) {
    throw domainError("VALIDATION_FAILED", { population: "invalid_filter" });
  }
}

async function assertCompanyScoped(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  companyId: string,
) {
  const company = await tx.company.findFirst({
    where: { id: companyId, tenantId: actor.tenantId },
  });
  if (!company) {
    const other = await tx.company.findUnique({
      where: { id: companyId },
      select: { tenantId: true },
    });
    if (other && other.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("VALIDATION_FAILED", { companyId: "not_found" });
  }
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor.tenantId,
    companyId: company.id,
  });
  return company;
}

async function resolveCycleForActor(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
): Promise<PerformanceCycle> {
  if (typeof cycleId !== "string" || cycleId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { cycleId: "must_not_be_empty" });
  }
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

async function createCycleInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: CreateCycleParsed,
) {
  assertCycleWeights(parsed.weights);
  assertPeriodOrdered(parsed.periodStart, parsed.periodEnd);
  assertPopulationValid(parsed.population);
  await assertCompanyScoped(tx, actor, parsed.companyId);
  const ratingScale = await resolveRatingScale(
    tx,
    actor.tenantId,
    parsed.ratingScale,
  );
  const cycle = await tx.performanceCycle.create({
    data: {
      tenantId: actor.tenantId,
      companyId: parsed.companyId,
      name: parsed.name,
      periodStart: parsed.periodStart,
      periodEnd: parsed.periodEnd,
      frequency: parsed.frequency,
      weights: toJsonValue(parsed.weights),
      ratingScale,
      enable360: parsed.enable360 ?? false,
      enableCalibration: parsed.enableCalibration ?? false,
      population:
        parsed.population === undefined || parsed.population === null
          ? undefined
          : toJsonValue(parsed.population),
      status: "DRAFT",
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "PERFORMANCE_CYCLE_CREATED",
    entityType: "PerformanceCycle",
    entityId: cycle.id,
    after: serializeCycle(cycle),
  });
  return serializeCycle(cycle);
}

export async function createCycle(
  actor: ActorContext,
  input: CreateCycleInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(createCycleSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/cycles",
    input,
    rawOptions,
    201,
    (tx) => createCycleInTx(tx, actor, parsed),
  );
}

async function updateCycleInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
  parsed: UpdateCycleParsed,
) {
  const cycle = await resolveCycleForActor(tx, actor, cycleId);
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  if (cycle.status !== "DRAFT") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Only DRAFT cycles can be reconfigured.",
    );
  }
  const weights = parsed.weights ?? (cycle.weights as Record<string, number>);
  assertCycleWeights(weights);
  const periodStart = parsed.periodStart ?? cycle.periodStart;
  const periodEnd = parsed.periodEnd ?? cycle.periodEnd;
  assertPeriodOrdered(periodStart, periodEnd);
  if (parsed.population !== undefined) {
    assertPopulationValid(parsed.population);
  }
  const ratingScale =
    parsed.ratingScale !== undefined
      ? await resolveRatingScale(tx, actor.tenantId, parsed.ratingScale)
      : cycle.ratingScale;
  const before = serializeCycle(cycle);
  const updated = await tx.performanceCycle.update({
    where: { id: cycle.id },
    data: {
      name: parsed.name ?? cycle.name,
      periodStart,
      periodEnd,
      frequency: parsed.frequency ?? cycle.frequency,
      weights: parsed.weights ? toJsonValue(parsed.weights) : undefined,
      ratingScale,
      enable360: parsed.enable360 ?? cycle.enable360,
      enableCalibration: parsed.enableCalibration ?? cycle.enableCalibration,
      population:
        parsed.population === undefined
          ? undefined
          : toJsonValue(parsed.population),
    },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: updated.companyId,
    action: "PERFORMANCE_CYCLE_UPDATED",
    entityType: "PerformanceCycle",
    entityId: updated.id,
    before,
    after: serializeCycle(updated),
  });
  return serializeCycle(updated);
}

export async function updateCycle(
  actor: ActorContext,
  cycleId: string,
  input: UpdateCycleInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(updateCycleSchema, input, "patch");
  return runPerformanceMutation(
    actor,
    `PATCH /api/v1/performance/cycles/${cycleId}`,
    { cycleId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    (tx) => updateCycleInTx(tx, actor, cycleId, parsed),
  );
}

type ParticipantSnapshot = {
  employeeIds: string[];
  userIds: string[];
};

async function resolvePopulationParticipants(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: PerformanceCycle,
): Promise<ParticipantSnapshot> {
  const filter = (cycle.population ?? null) as PopulationFilter | null;
  const requestedCompanyIds = [
    ...new Set([
      ...(filter?.companyId ? [filter.companyId] : []),
      ...(filter?.companyIds ?? []),
      ...(filter && (filter.companyId || filter.companyIds)
        ? []
        : [cycle.companyId]),
    ]),
  ];
  const scopedCompanyIds = requestedCompanyIds.filter(
    (companyId) =>
      companyId === cycle.companyId ||
      (actor.companyIds ?? []).includes(companyId),
  );
  const companyIds =
    scopedCompanyIds.length > 0 ? scopedCompanyIds : [cycle.companyId];
  const employmentFilter: Prisma.EmploymentWhereInput = {};
  if (filter?.orgUnitIds) {
    employmentFilter.orgUnitId = { in: filter.orgUnitIds };
  }
  if (filter?.employmentTypeIds) {
    employmentFilter.employmentTypeId = { in: filter.employmentTypeIds };
  }
  const hasEmploymentFilter = Object.keys(employmentFilter).length > 0;
  const employees = await tx.employee.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: companyIds },
      status: { in: [...PARTICIPANT_STATUSES] },
      ...(hasEmploymentFilter ? { employment: { is: employmentFilter } } : {}),
    },
    select: {
      id: true,
      person: { select: { personalEmail: true } },
    },
    orderBy: { id: "asc" },
  });
  const employeeIds = employees.map((employee) => employee.id);
  const emails = new Set<string>();
  for (const employee of employees) {
    const email = employee.person.personalEmail?.trim();
    if (email) emails.add(email.toLowerCase());
  }
  if (employeeIds.length > 0) {
    const now = new Date();
    const assignments = await tx.reportingAssignment.findMany({
      where: {
        tenantId: actor.tenantId,
        employeeId: { in: employeeIds },
        type: "PRIMARY",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: {
        managerEmployee: {
          select: { person: { select: { personalEmail: true } } },
        },
      },
    });
    for (const assignment of assignments) {
      const email = assignment.managerEmployee.person.personalEmail?.trim();
      if (email) emails.add(email.toLowerCase());
    }
  }
  const users =
    emails.size === 0
      ? []
      : await tx.user.findMany({
          where: {
            tenantId: actor.tenantId,
            email: { in: [...emails], mode: "insensitive" },
          },
          select: { id: true, email: true },
        });
  return {
    employeeIds,
    userIds: users.map((user) => user.id),
  };
}

async function publishCycleInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
) {
  const cycle = await resolveCycleForActor(tx, actor, cycleId);
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  if (!canTransitionCycle(cycle.status as CycleState, "PUBLISHED")) {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Cycle can only be published from DRAFT.",
    );
  }
  const snapshot = await resolvePopulationParticipants(tx, actor, cycle);
  const now = new Date();
  const updated = await tx.performanceCycle.update({
    where: { id: cycle.id },
    data: { status: "PUBLISHED", publishedAt: now },
  });
  await enqueueEvent(tx, {
    tenantId: actor.tenantId,
    eventType: "performance.cycle.published",
    aggregateType: "PerformanceCycle",
    aggregateId: cycle.id,
    payload: {
      cycleId: cycle.id,
      companyId: cycle.companyId,
      name: cycle.name,
      periodStart: cycle.periodStart.toISOString().slice(0, 10),
      periodEnd: cycle.periodEnd.toISOString().slice(0, 10),
      participantEmployeeIds: snapshot.employeeIds,
      participantCount: snapshot.employeeIds.length,
    },
    correlationId: actor.requestId,
  });
  const notificationSummary = await notify(
    {
      tenantId: actor.tenantId,
      userIds: snapshot.userIds,
      templateCode: "performance.cycle.published",
      channels: ["IN_APP"],
      variables: {
        cycle_name: cycle.name,
        period_start: cycle.periodStart.toISOString().slice(0, 10),
        period_end: cycle.periodEnd.toISOString().slice(0, 10),
      },
    },
    tx,
  );
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "PERFORMANCE_CYCLE_PUBLISHED",
    entityType: "PerformanceCycle",
    entityId: cycle.id,
    before: { status: cycle.status },
    after: {
      status: updated.status,
      participantEmployeeIds: snapshot.employeeIds,
      participantCount: snapshot.employeeIds.length,
      notifiedUsers: snapshot.userIds.length,
    },
  });
  return {
    cycle: serializeCycle(updated),
    participantEmployeeIds: snapshot.employeeIds,
    notificationSummary,
  };
}

export async function publishCycle(
  actor: ActorContext,
  cycleId: string,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/cycles/${cycleId}/publish`,
    { cycleId },
    rawOptions,
    200,
    (tx) => publishCycleInTx(tx, actor, cycleId),
  );
}

function parseScores(
  scores: unknown,
  goalWeights: Readonly<Record<string, number>> = {},
): WeightedCriterion[] {
  if (!Array.isArray(scores)) return [];
  const criteria: WeightedCriterion[] = [];
  for (const item of scores) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.score !== "number") continue;
    criteria.push({
      score: record.score,
      weight: effectiveWeightForCriterion(record, goalWeights),
      category: typeof record.category === "string" ? record.category : "KPI",
    });
  }
  return criteria;
}
function summarizeCriteria(
  criteria: readonly WeightedCriterion[],
  weights: CycleWeights,
) {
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

async function closeCycleInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
  parsed: ReturnType<typeof parsePerformanceInput<typeof closeCycleSchema>>,
) {
  const cycle = await resolveCycleForActor(tx, actor, cycleId);
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  if (!canTransitionCycle(cycle.status as CycleState, "FINALIZED")) {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Cycle cannot be closed from its current state.",
    );
  }
  const reviews = await tx.performanceReview.findMany({
    where: { tenantId: actor.tenantId, cycleId: cycle.id },
    orderBy: { id: "asc" },
  });
  const waivers = new Map(
    (parsed.waivers ?? []).map((waiver) => [
      waiver.reviewId,
      waiver.reason ?? null,
    ]),
  );
  const outstanding = reviews.filter((review) =>
    isOutstandingReviewStatus(review.status),
  );
  const missingWaivers = outstanding.filter(
    (review) => !waivers.has(review.id),
  );
  if (missingWaivers.length > 0) {
    const ids = missingWaivers.map((review) => review.id);
    throw domainError(
      "CONFLICT_STATE",
      { outstandingReviews: ids.join(",") },
      `Outstanding reviews require a waiver: ${ids.join(", ")}`,
    );
  }
  const weights =
    readCycleWeights(cycle.weights) ??
    ({ kpi: 70, competency: 30 } satisfies CycleWeights);
  const goalRows = await tx.goal.findMany({
    where: { tenantId: actor.tenantId, cycleId: cycle.id },
    include: {
      versions: {
        orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  const goalsByEmployee = new Map<
    string,
    Array<{
      id: string;
      versions: Array<{ effectiveFrom: Date; weight: number }>;
    }>
  >();
  for (const goal of goalRows) {
    const list = goalsByEmployee.get(goal.employeeId) ?? [];
    list.push({
      id: goal.id,
      versions: goal.versions.map((version) => ({
        effectiveFrom: version.effectiveFrom,
        weight: toNumber(version.weight) ?? 0,
      })),
    });
    goalsByEmployee.set(goal.employeeId, list);
  }
  const finalizedReviewIds: string[] = [];
  const reviewsByEmployee = new Map<string, typeof reviews>();
  for (const review of reviews) {
    const group = reviewsByEmployee.get(review.employeeId);
    if (group) group.push(review);
    else reviewsByEmployee.set(review.employeeId, [review]);
  }
  for (const [employeeId, entries] of reviewsByEmployee) {
    const goalWeights = effectiveGoalWeights(
      goalsByEmployee.get(employeeId) ?? [],
      cycle.periodEnd,
    );
    let aggregated360: number | null = null;
    if (cycle.enable360) {
      const aggregation = aggregate360(
        entries.map((entry) => {
          const scores = parseScores(entry.scores, goalWeights);
          return {
            reviewerId: entry.id,
            submitted: scores.length > 0 && entry.status !== "DRAFT",
            scores,
          };
        }),
      );
      if (aggregation.includedReviewers.length > 1) {
        aggregated360 = aggregation.overallRating;
      }
    }
    for (const review of entries) {
      const criteria = parseScores(review.scores, goalWeights);
      const hasScores = criteria.length > 0;
      const computed = hasScores
        ? summarizeCriteria(criteria, weights)
        : { weightedScore: null, overallRating: null };
      // Preserve aggregates already reconciled by aggregation or
      // changeGoalTarget; only derive missing ones from the immutable scores.
      const weightedScore =
        toNumber(review.weightedScore) ?? computed.weightedScore;
      const fallbackOverall = hasScores
        ? (aggregated360 ?? computed.overallRating)
        : null;
      const overallRating = toNumber(review.overallRating) ?? fallbackOverall;
      const final = resolveFinalRating({
        calibratedRating: toNumber(review.calibratedRating),
        overallRating,
        weightedScore,
      });
      await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          status: "FINAL",
          weightedScore,
          overallRating: final.rating,
        },
      });
      finalizedReviewIds.push(review.id);
    }
  }
  await tx.goal.updateMany({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      status: { in: ["DRAFT", "ACTIVE", "CHANGED"] },
    },
    data: { status: "CLOSED" },
  });
  await tx.performanceCycle.update({
    where: { id: cycle.id },
    data: { status: "FINALIZED" },
  });
  const closed = await tx.performanceCycle.update({
    where: { id: cycle.id },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: cycle.companyId,
    action: "PERFORMANCE_CYCLE_CLOSED",
    entityType: "PerformanceCycle",
    entityId: cycle.id,
    before: { status: cycle.status },
    after: {
      status: closed.status,
      finalizedReviewIds,
      resolvedReviewIds: reviews
        .filter((review) => isResolvedReviewStatus(review.status))
        .map((review) => review.id),
      waivedReviewIds: outstanding
        .filter((review) => waivers.has(review.id))
        .map((review) => review.id),
    },
  });
  return serializeCycle(closed);
}

export async function closeCycle(
  actor: ActorContext,
  cycleId: string,
  input: CloseCycleInput = {},
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, CYCLE_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(closeCycleSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/cycles/${cycleId}/close`,
    { cycleId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    (tx) => closeCycleInTx(tx, actor, cycleId, parsed),
  );
}
