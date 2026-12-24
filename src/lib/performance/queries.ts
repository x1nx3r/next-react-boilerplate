import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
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
  serializeCycle,
  serializeGoal,
  serializeReview,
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
