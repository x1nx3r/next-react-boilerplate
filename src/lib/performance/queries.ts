import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  PermissionError,
  can,
  requirePermission,
} from "@/lib/identity/authorize";
import {
  employeeScopeWhere,
  resolveActorEmployeeId,
} from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  ratingBand,
  ratingDistribution,
  resolveFinalRating,
} from "@/lib/performance/calc";
import {
  serializeCareerPath,
  serializeCompetency,
  serializeCompetencyFramework,
  serializeCompetencyGap,
  serializeCompetencyMapping,
  serializeCycle,
  serializeDevelopmentPlan,
  serializeGoal,
  serializeReview,
  serializeTalentReview,
  toNumber,
} from "@/lib/performance/serialize";

const CYCLE_READ = "hris.performance.cycle.read";
const CYCLE_MANAGE = "hris.performance.cycle.manage";
const CALIBRATE = "hris.performance.calibrate";
const CYCLE_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "IN_PROGRESS",
  "CALIBRATION",
  "FINALIZED",
  "CLOSED",
];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function encodeCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): string {
  const trimmed = cursor.trim();
  if (!trimmed) {
    throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(trimmed, "base64url").toString("utf8"),
    ) as { id?: unknown };
    if (typeof parsed.id === "string" && parsed.id.trim().length > 0) {
      return parsed.id.trim();
    }
  } catch {
    // fall through to raw-id validation
  }
  if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return trimmed;
  throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
}

function parseLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_LIMIT;
  if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}

async function loadCycleScoped(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string,
  token: string,
) {
  const cycle = await db.performanceCycle.findFirst({
    where: { id: cycleId, tenantId: actor.tenantId },
  });
  if (!cycle) {
    const probe = await db.performanceCycle.findUnique({
      where: { id: cycleId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  requirePermission(actor, token, {
    tenantId: actor.tenantId,
    companyId: cycle.companyId,
  });
  return cycle;
}

function isCompanyInScope(actor: ActorContext, companyId: string): boolean {
  return (actor.companyIds ?? []).includes(companyId);
}

export type ListCyclesFilter = {
  status?: string;
  companyId?: string;
  cursor?: string;
  limit?: number;
};

export async function listCycles(
  actor: ActorContext,
  filters: ListCyclesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const where: Prisma.PerformanceCycleWhereInput = {
    tenantId: actor.tenantId,
    companyId: { in: [...(actor.companyIds ?? [])] },
  };
  if (filters.status !== undefined) {
    if (!CYCLE_STATUSES.includes(filters.status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    where.status = filters.status as Prisma.EnumCycleStatusFilter["equals"];
  }
  if (filters.companyId !== undefined) {
    if (!isCompanyInScope(actor, filters.companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    where.companyId = filters.companyId;
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.performanceCycle.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeCycle), nextCursor };
}

export async function getCycle(
  actor: ActorContext,
  cycleId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const cycle = await loadCycleScoped(db, actor, cycleId, CYCLE_READ);
  return serializeCycle(cycle);
}

async function employeeInActorScope(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
  scopeWhere?: Prisma.EmployeeWhereInput,
): Promise<boolean> {
  const filter = scopeWhere ?? (await employeeScopeWhere(actor, db as never));
  const match = await db.employee.findFirst({
    where: {
      AND: [{ id: employeeId, tenantId: actor.tenantId }, filter],
    },
    select: { id: true },
  });
  return Boolean(match);
}
async function canViewEmployeeReviews(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  cycle: { companyId: string },
  employeeId: string,
): Promise<{ visible: boolean; isSelf: boolean; isHrd: boolean }> {
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  const isHrd =
    can(actor, CYCLE_MANAGE, resource) || can(actor, CALIBRATE, resource);
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const isSelf = actorEmployeeId === employeeId;
  if (isSelf) return { visible: true, isSelf, isHrd };
  const visible = await employeeInActorScope(db, actor, employeeId);
  return { visible, isSelf, isHrd };
}

function reviewMaskOptions(
  actor: ActorContext,
  cycle: { companyId: string },
  reviewType: string,
  peerAnonymous: boolean,
  viewer: { isSelf: boolean; isHrd: boolean },
) {
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  const canManage =
    can(actor, CYCLE_MANAGE, resource) || can(actor, CALIBRATE, resource);
  const maskReviewerIdentity =
    reviewType === "PEER" && peerAnonymous && !canManage;
  const hideCalibrationNotes = !canManage;
  const hideScores = viewer.isSelf && !viewer.isHrd && reviewType !== "SELF";
  return { maskReviewerIdentity, hideCalibrationNotes, hideScores };
}

export type ListGoalsFilter = {
  cycleId: string;
  employeeId?: string;
  cursor?: string;
  limit?: number;
};

export async function listGoals(
  actor: ActorContext,
  filters: ListGoalsFilter,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const cycle = await loadCycleScoped(db, actor, filters.cycleId, CYCLE_READ);
  const limit = parseLimit(filters.limit);
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  const where: Prisma.GoalWhereInput = {
    tenantId: actor.tenantId,
    cycleId: cycle.id,
  };
  if (filters.employeeId !== undefined) {
    const isSelf = filters.employeeId === actorEmployeeId;
    if (
      !isSelf &&
      !(await employeeInActorScope(db, actor, filters.employeeId, scopeWhere))
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    where.employeeId = filters.employeeId;
  } else {
    const visibilityOr: Prisma.GoalWhereInput[] = [];
    if (actorEmployeeId) visibilityOr.push({ employeeId: actorEmployeeId });
    visibilityOr.push({ employee: { is: scopeWhere } });
    where.OR = visibilityOr;
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const goals = await db.goal.findMany({
    where,
    include: {
      versions: { orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }] },
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = goals.length > limit;
  const page = hasNext ? goals.slice(0, limit) : goals;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return {
    data: page.map((goal) => serializeGoal(goal, goal.versions)),
    nextCursor,
  };
}

export async function getReview(
  actor: ActorContext,
  reviewId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const review = await db.performanceReview.findFirst({
    where: { id: reviewId, tenantId: actor.tenantId },
    include: { cycle: true },
  });
  if (!review) {
    const probe = await db.performanceReview.findUnique({
      where: { id: reviewId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor.tenantId,
    companyId: review.cycle.companyId,
  });
  const viewer = await canViewEmployeeReviews(
    db,
    actor,
    review.cycle,
    review.employeeId,
  );
  if (!viewer.visible) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Review is outside the caller's scope.",
    );
  }
  const peerAnonymous =
    (await getConfig<boolean>(
      actor.tenantId,
      null,
      "PERFORMANCE",
      "peer_anonymous",
      tx,
    )) !== false;
  const options = reviewMaskOptions(
    actor,
    review.cycle,
    review.reviewType,
    peerAnonymous,
    viewer,
  );
  const serialized = serializeReview(review, options);
  if (options.hideScores && review.scores !== null) {
    serialized.scores = null;
    serialized.maskedFields.push("scores");
  }
  return serialized;
}

export type ListReviewsFilter = {
  cycleId?: string;
  employeeId?: string;
  reviewType?: string;
  cursor?: string;
  limit?: number;
};

export async function listReviews(
  actor: ActorContext,
  filters: ListReviewsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, CYCLE_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  let cycleIdFilter: string | undefined;
  if (filters.cycleId !== undefined) {
    const cycle = await loadCycleScoped(db, actor, filters.cycleId, CYCLE_READ);
    cycleIdFilter = cycle.id;
  }
  const cycles = await db.performanceCycle.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: [...(actor.companyIds ?? [])] },
      ...(cycleIdFilter ? { id: cycleIdFilter } : {}),
    },
    select: { id: true, companyId: true },
  });
  if (cycleIdFilter && cycles.length === 0) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  const cycleMap = new Map(cycles.map((cycle) => [cycle.id, cycle]));
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  if (filters.employeeId !== undefined) {
    const isSelf = filters.employeeId === actorEmployeeId;
    if (
      !isSelf &&
      !(await employeeInActorScope(db, actor, filters.employeeId, scopeWhere))
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  if (filters.reviewType !== undefined) {
    if (!["SELF", "MANAGER", "PEER"].includes(filters.reviewType)) {
      throw domainError("VALIDATION_FAILED", { reviewType: "invalid_type" });
    }
  }
  const where: Prisma.PerformanceReviewWhereInput = {
    tenantId: actor.tenantId,
    cycleId: { in: cycles.map((cycle) => cycle.id) },
  };
  if (filters.employeeId !== undefined) {
    where.employeeId = filters.employeeId;
  } else {
    const visibilityOr: Prisma.PerformanceReviewWhereInput[] = [];
    if (actorEmployeeId) visibilityOr.push({ employeeId: actorEmployeeId });
    visibilityOr.push({ employee: { is: scopeWhere } });
    where.OR = visibilityOr;
  }
  if (filters.reviewType !== undefined) {
    where.reviewType =
      filters.reviewType as Prisma.EnumReviewTypeFilter["equals"];
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const reviews = await db.performanceReview.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = reviews.length > limit;
  const page = hasNext ? reviews.slice(0, limit) : reviews;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  const peerAnonymous =
    (await getConfig<boolean>(
      actor.tenantId,
      null,
      "PERFORMANCE",
      "peer_anonymous",
      tx,
    )) !== false;
  const data = [];
  for (const review of page) {
    const cycle = cycleMap.get(review.cycleId);
    if (!cycle) continue;
    const viewer = await canViewEmployeeReviews(
      db,
      actor,
      cycle,
      review.employeeId,
    );
    if (!viewer.visible) continue;
    const options = reviewMaskOptions(
      actor,
      cycle,
      review.reviewType,
      peerAnonymous,
      viewer,
    );
    const serialized = serializeReview(review, options);
    if (options.hideScores && review.scores !== null) {
      serialized.scores = null;
      serialized.maskedFields.push("scores");
    }
    data.push(serialized);
  }
  return { data, nextCursor };
}

/**
 * Bonus feed for Payroll: only closed cycles, no payout computed here.
 * Accessible to HRD cycle managers and payroll run readers/executors in
 * company scope; a plain cycle reader (e.g. OWN scope self-service) is denied.
 */
export async function getCycleResultsForBonus(
  actor: ActorContext,
  cycleId: string,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? getPlatformPrisma();
  const cycle = await db.performanceCycle.findFirst({
    where: { id: cycleId, tenantId: actor.tenantId },
  });
  if (!cycle) {
    const probe = await db.performanceCycle.findUnique({
      where: { id: cycleId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  const allowed =
    can(actor, CYCLE_MANAGE, resource) ||
    can(actor, "hris.payroll.run.read", resource) ||
    can(actor, "hris.payroll.run.execute", resource);
  if (!allowed) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Cycle results are restricted to HRD and Payroll.",
    );
  }
  if (cycle.status !== "CLOSED") {
    throw domainError(
      "CONFLICT_STATE",
      { status: cycle.status },
      "Cycle results are only available after the cycle is closed.",
    );
  }
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  const visibilityOr: Prisma.PerformanceReviewWhereInput[] = [];
  if (actorEmployeeId) visibilityOr.push({ employeeId: actorEmployeeId });
  visibilityOr.push({ employee: { is: scopeWhere } });
  const reviews = await db.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      cycleId: cycle.id,
      OR: visibilityOr,
    },
    orderBy: { id: "asc" },
  });
  const byEmployee = new Map<string, typeof reviews>();
  for (const review of reviews) {
    const group = byEmployee.get(review.employeeId);
    if (group) group.push(review);
    else byEmployee.set(review.employeeId, [review]);
  }
  const results = [...byEmployee.entries()].map(([employeeId, entries]) => {
    const calibrated = entries.find(
      (entry) => toNumber(entry.calibratedRating) !== null,
    );
    const managerEntry = entries.find(
      (entry) => entry.reviewType === "MANAGER",
    );
    const chosen = calibrated ?? managerEntry ?? entries[0];
    const resolved = resolveFinalRating({
      calibratedRating: toNumber(chosen?.calibratedRating),
      overallRating: toNumber(chosen?.overallRating),
      weightedScore: toNumber(chosen?.weightedScore),
    });
    return {
      employeeId,
      rating: resolved.rating,
      band:
        resolved.rating === null
          ? null
          : ratingBand(resolved.rating, cycle.ratingScale),
      source: resolved.source,
    };
  });
  const ratings = results
    .map((result) => result.rating)
    .filter((rating): rating is number => rating !== null);
  return {
    cycleId: cycle.id,
    ratingScale: cycle.ratingScale,
    closedAt: cycle.closedAt ? cycle.closedAt.toISOString() : null,
    results,
    distribution: ratingDistribution(ratings, cycle.ratingScale),
  };
}

const FRAMEWORK_MANAGE = "hris.competency.framework.manage";
const MAPPING_MANAGE = "hris.competency.mapping.manage";
const GAP_READ = "hris.competency.gap.read";
const DEVELOPMENT_MANAGE = "hris.developmentplan.manage";
const CAREER_MANAGE = "hris.careerpath.manage";
const TALENT_REVIEW = "hris.talent.review";
function requireAnyPermission(
  actor: ActorContext,
  tokens: readonly string[],
  resource?: { tenantId?: string | null; companyId?: string | null },
): void {
  if (tokens.some((token) => can(actor, token, resource))) return;
  const denied = new PermissionError(
    "FORBIDDEN_SCOPE",
    "Role or data scope does not cover this resource.",
  );
  throw denied;
}
export type ListCompetencyFrameworksFilter = {
  status?: string;
  cursor?: string;
  limit?: number;
};
export async function listCompetencyFrameworks(
  actor: ActorContext,
  filters: ListCompetencyFrameworksFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [FRAMEWORK_MANAGE, GAP_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.competencyFramework.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filters.status ? { status: filters.status } : {}),
    },
    include: { competencies: { orderBy: { code: "asc" } } },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return {
    data: page.map((framework) =>
      serializeCompetencyFramework(framework, framework.competencies),
    ),
    nextCursor,
  };
}
export async function getCompetencyFramework(
  actor: ActorContext,
  frameworkId: string,
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [FRAMEWORK_MANAGE, GAP_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const framework = await db.competencyFramework.findFirst({
    where: { id: frameworkId, tenantId: actor.tenantId },
    include: { competencies: { orderBy: { code: "asc" } } },
  });
  if (!framework) {
    const probe = await db.competencyFramework.findUnique({
      where: { id: frameworkId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  return serializeCompetencyFramework(framework, framework.competencies);
}
export type ListCompetenciesFilter = {
  frameworkId?: string;
  cursor?: string;
  limit?: number;
};
export async function listCompetencies(
  actor: ActorContext,
  filters: ListCompetenciesFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [FRAMEWORK_MANAGE, GAP_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.competency.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filters.frameworkId ? { frameworkId: filters.frameworkId } : {}),
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeCompetency), nextCursor };
}
export async function getCompetency(
  actor: ActorContext,
  competencyId: string,
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [FRAMEWORK_MANAGE, GAP_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const competency = await db.competency.findFirst({
    where: { id: competencyId, tenantId: actor.tenantId },
  });
  if (!competency) {
    const probe = await db.competency.findUnique({
      where: { id: competencyId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  return serializeCompetency(competency);
}
export type ListCompetencyMappingsFilter = {
  positionId?: string;
  frameworkId?: string;
  competencyId?: string;
  cursor?: string;
  limit?: number;
};
export async function listCompetencyMappings(
  actor: ActorContext,
  filters: ListCompetencyMappingsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [MAPPING_MANAGE, GAP_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const companyIds = actor.companyIds ?? [];
  const rows = await db.competencyMapping.findMany({
    where: {
      tenantId: actor.tenantId,
      position: {
        is: {
          OR: [{ companyId: null }, { companyId: { in: [...companyIds] } }],
        },
      },
      ...(filters.positionId ? { positionId: filters.positionId } : {}),
      ...(filters.frameworkId ? { frameworkId: filters.frameworkId } : {}),
      ...(filters.competencyId ? { competencyId: filters.competencyId } : {}),
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeCompetencyMapping), nextCursor };
}
export type ListCompetencyGapsFilter = {
  employeeId?: string;
  cycleId?: string;
  competencyId?: string;
  status?: string;
  cursor?: string;
  limit?: number;
};
export async function listCompetencyGaps(
  actor: ActorContext,
  filters: ListCompetencyGapsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, GAP_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  if (filters.employeeId !== undefined) {
    const isSelf = filters.employeeId === actorEmployeeId;
    if (
      !isSelf &&
      !(await employeeInActorScope(db, actor, filters.employeeId, scopeWhere))
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  if (
    filters.status !== undefined &&
    !["OPEN", "ACKNOWLEDGED", "RESOLVED"].includes(filters.status)
  ) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  const where: Prisma.CompetencyGapWhereInput = {
    tenantId: actor.tenantId,
  };
  if (filters.employeeId !== undefined) {
    where.employeeId = filters.employeeId;
  } else {
    const visibilityOr: Prisma.CompetencyGapWhereInput[] = [];
    if (actorEmployeeId) visibilityOr.push({ employeeId: actorEmployeeId });
    visibilityOr.push({ employee: { is: scopeWhere } });
    where.OR = visibilityOr;
  }
  if (filters.cycleId !== undefined) where.cycleId = filters.cycleId;
  if (filters.competencyId !== undefined) {
    where.competencyId = filters.competencyId;
  }
  if (filters.status !== undefined) {
    where.status = filters.status as Prisma.EnumGapStatusFilter["equals"];
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.competencyGap.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeCompetencyGap), nextCursor };
}
export async function getCompetencyGap(
  actor: ActorContext,
  gapId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, GAP_READ, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const gap = await db.competencyGap.findFirst({
    where: { id: gapId, tenantId: actor.tenantId },
  });
  if (!gap) {
    const probe = await db.competencyGap.findUnique({
      where: { id: gapId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const isSelf = actorEmployeeId === gap.employeeId;
  if (!isSelf && !(await employeeInActorScope(db, actor, gap.employeeId))) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return serializeCompetencyGap(gap);
}
export type ListDevelopmentPlansFilter = {
  employeeId?: string;
  cycleId?: string;
  status?: string;
  cursor?: string;
  limit?: number;
};
export async function listDevelopmentPlans(
  actor: ActorContext,
  filters: ListDevelopmentPlansFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  if (filters.employeeId !== undefined) {
    const isSelf = filters.employeeId === actorEmployeeId;
    if (
      !isSelf &&
      !(await employeeInActorScope(db, actor, filters.employeeId, scopeWhere))
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  if (
    filters.status !== undefined &&
    !["DRAFT", "ACTIVE", "COMPLETED", "CLOSED"].includes(filters.status)
  ) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  const where: Prisma.DevelopmentPlanWhereInput = {
    tenantId: actor.tenantId,
  };
  if (filters.employeeId !== undefined) {
    where.employeeId = filters.employeeId;
  } else {
    const visibilityOr: Prisma.DevelopmentPlanWhereInput[] = [];
    if (actorEmployeeId) visibilityOr.push({ employeeId: actorEmployeeId });
    visibilityOr.push({ employee: { is: scopeWhere } });
    where.OR = visibilityOr;
  }
  if (filters.cycleId !== undefined) where.cycleId = filters.cycleId;
  if (filters.status !== undefined) {
    where.status =
      filters.status as Prisma.EnumDevelopmentPlanStatusFilter["equals"];
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.developmentPlan.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeDevelopmentPlan), nextCursor };
}
export async function getDevelopmentPlan(
  actor: ActorContext,
  planId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const plan = await db.developmentPlan.findFirst({
    where: { id: planId, tenantId: actor.tenantId },
  });
  if (!plan) {
    const probe = await db.developmentPlan.findUnique({
      where: { id: planId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  const isSelf = actorEmployeeId === plan.employeeId;
  if (!isSelf && !(await employeeInActorScope(db, actor, plan.employeeId))) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return serializeDevelopmentPlan(plan);
}
export type ListCareerPathsFilter = {
  fromPositionId?: string;
  jobFamilyId?: string;
  active?: boolean;
  cursor?: string;
  limit?: number;
};
export async function listCareerPaths(
  actor: ActorContext,
  filters: ListCareerPathsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [CAREER_MANAGE, CYCLE_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  const canManage = can(actor, CAREER_MANAGE, { tenantId: actor.tenantId });
  let ownPositionId: string | null = null;
  let ownJobFamilyId: string | null = null;
  if (!canManage) {
    const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
    if (!actorEmployeeId) return { data: [], nextCursor: null };
    const employment = await db.employment.findFirst({
      where: { tenantId: actor.tenantId, employeeId: actorEmployeeId },
      select: {
        positionId: true,
        position: { select: { jobFamilyId: true } },
      },
    });
    ownPositionId = employment?.positionId ?? null;
    ownJobFamilyId = employment?.position?.jobFamilyId ?? null;
    if (!ownPositionId && !ownJobFamilyId) {
      return { data: [], nextCursor: null };
    }
  }
  const where: Prisma.CareerPathWhereInput = {
    tenantId: actor.tenantId,
    ...(filters.fromPositionId
      ? { fromPositionId: filters.fromPositionId }
      : {}),
    ...(filters.jobFamilyId ? { jobFamilyId: filters.jobFamilyId } : {}),
    ...(filters.active !== undefined ? { active: filters.active } : {}),
  };
  if (canManage) {
    const companyIds = actor.companyIds ?? [];
    where.OR = [
      { fromPositionId: null },
      {
        fromPosition: {
          is: {
            OR: [{ companyId: null }, { companyId: { in: [...companyIds] } }],
          },
        },
      },
    ];
  }
  if (!canManage) {
    const branches: Prisma.CareerPathWhereInput[] = [];
    if (ownPositionId) branches.push({ fromPositionId: ownPositionId });
    if (ownJobFamilyId) branches.push({ jobFamilyId: ownJobFamilyId });
    where.OR = branches;
  }
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.careerPath.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeCareerPath), nextCursor };
}
export async function getCareerPath(
  actor: ActorContext,
  pathId: string,
  tx?: Prisma.TransactionClient,
) {
  requireAnyPermission(actor, [CAREER_MANAGE, CYCLE_READ], {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const path = await db.careerPath.findFirst({
    where: { id: pathId, tenantId: actor.tenantId },
  });
  if (!path) {
    const probe = await db.careerPath.findUnique({
      where: { id: pathId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  const canManage = can(actor, CAREER_MANAGE, { tenantId: actor.tenantId });
  if (canManage && path.fromPositionId) {
    const position = await db.position.findFirst({
      where: { id: path.fromPositionId, tenantId: actor.tenantId },
      select: { companyId: true },
    });
    if (
      position?.companyId &&
      !(actor.companyIds ?? []).includes(position.companyId)
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  if (!canManage) {
    const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
    const employment = actorEmployeeId
      ? await db.employment.findFirst({
          where: { tenantId: actor.tenantId, employeeId: actorEmployeeId },
          select: {
            positionId: true,
            position: { select: { jobFamilyId: true } },
          },
        })
      : null;
    const matchesPosition =
      path.fromPositionId !== null &&
      path.fromPositionId === employment?.positionId;
    const matchesFamily =
      path.jobFamilyId !== null &&
      path.jobFamilyId === employment?.position?.jobFamilyId;
    if (!matchesPosition && !matchesFamily) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  return serializeCareerPath(path);
}
export type ListTalentReviewsFilter = {
  cycleId?: string;
  status?: string;
  cursor?: string;
  limit?: number;
};
export async function listTalentReviews(
  actor: ActorContext,
  filters: ListTalentReviewsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, TALENT_REVIEW, {
    tenantId: actor?.tenantId ?? undefined,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = parseLimit(filters.limit);
  if (
    filters.status !== undefined &&
    !["DRAFT", "FINALIZED"].includes(filters.status)
  ) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  const companyIds = actor.companyIds ?? [];
  if (companyIds.length === 0) {
    return { data: [], nextCursor: null };
  }
  const where: Prisma.TalentReviewWhereInput = {
    tenantId: actor.tenantId,
    ...(filters.cycleId ? { cycleId: filters.cycleId } : {}),
    ...(filters.status
      ? {
          status:
            filters.status as Prisma.EnumTalentReviewStatusFilter["equals"],
        }
      : {}),
    AND: [
      {
        cycle: { is: { companyId: { in: [...companyIds] } } },
      },
    ],
  };
  const cursorId = filters.cursor ? decodeCursor(filters.cursor) : null;
  const rows = await db.talentReview.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasNext = rows.length > limit;
  const page = hasNext ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasNext && page.length > 0 ? encodeCursor(page[page.length - 1].id) : null;
  return { data: page.map(serializeTalentReview), nextCursor };
}
export async function getTalentReview(
  actor: ActorContext,
  reviewId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, TALENT_REVIEW, {
    tenantId: actor?.tenantId ?? undefined,
  });
  if ((actor.companyIds ?? []).length === 0) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  const db = tx ?? getPlatformPrisma();
  const review = await db.talentReview.findFirst({
    where: { id: reviewId, tenantId: actor.tenantId },
    include: { cycle: { select: { companyId: true } } },
  });
  if (!review) {
    const probe = await db.talentReview.findUnique({
      where: { id: reviewId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  if (
    !review.cycleId ||
    !review.cycle?.companyId ||
    !(actor.companyIds ?? []).includes(review.cycle.companyId)
  ) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return serializeTalentReview(review);
}
