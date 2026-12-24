import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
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
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  computeTenureYears,
  evaluatePromotionReadiness,
  parseReadinessCriteria,
  resolveFinalRating,
} from "@/lib/performance/calc";
import {
  parsePerformanceInput,
  upsertCareerPathSchema,
  type UpsertCareerPathInput,
  type UpsertCareerPathParsed,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import { serializeCareerPath, toNumber } from "@/lib/performance/serialize";
const CAREER_MANAGE = "hris.careerpath.manage";
const CYCLE_READ = "hris.performance.cycle.read";
async function resolvePosition(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  positionId: string,
) {
  const position = await tx.position.findFirst({
    where: { id: positionId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (position) {
    if (
      position.companyId &&
      !(actor.companyIds ?? []).includes(position.companyId)
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    return position;
  }
  const probe = await tx.position.findUnique({
    where: { id: positionId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("VALIDATION_FAILED", { positionId: "not_found" });
}
async function resolveJobFamily(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  jobFamilyId: string,
) {
  const family = await tx.masterValue.findFirst({
    where: { id: jobFamilyId, tenantId: actor.tenantId },
    select: { id: true },
  });
  if (family) return family;
  const probe = await tx.masterValue.findUnique({
    where: { id: jobFamilyId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("VALIDATION_FAILED", { jobFamilyId: "not_found" });
}
async function upsertCareerPathInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  parsed: UpsertCareerPathParsed,
) {
  const existing = parsed.id
    ? await tx.careerPath.findFirst({
        where: { id: parsed.id, tenantId: actor.tenantId },
      })
    : null;
  if (parsed.id && !existing) {
    const probe = await tx.careerPath.findUnique({
      where: { id: parsed.id },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  if (parsed.jobFamilyId) {
    await resolveJobFamily(tx, actor, parsed.jobFamilyId);
  }
  const fromPositionId =
    parsed.fromPositionId === undefined
      ? (existing?.fromPositionId ?? null)
      : parsed.fromPositionId;
  const jobFamilyId =
    parsed.jobFamilyId === undefined
      ? (existing?.jobFamilyId ?? null)
      : parsed.jobFamilyId;
  if (!fromPositionId && !jobFamilyId) {
    throw domainError("VALIDATION_FAILED", {
      fromPositionId: "position_or_job_family_required",
    });
  }
  if (fromPositionId) {
    await resolvePosition(tx, actor, fromPositionId);
  }
  const nextRoles = parsed.nextRoles ?? existing?.nextRoles;
  if (nextRoles === undefined || nextRoles === null) {
    throw domainError("VALIDATION_FAILED", {
      nextRoles: "validation.required",
    });
  }
  const readinessUpdate =
    parsed.readinessCriteria === null
      ? { readinessCriteria: toJsonValue(null) }
      : parsed.readinessCriteria !== undefined
        ? { readinessCriteria: toJsonValue(parsed.readinessCriteria) }
        : {};
  const data = {
    fromPositionId,
    jobFamilyId,
    nextRoles: toJsonValue(nextRoles),
    ...readinessUpdate,
    active: parsed.active ?? existing?.active ?? true,
  };
  const row = existing
    ? await tx.careerPath.update({
        where: { id: existing.id },
        data,
      })
    : await tx.careerPath.create({
        data: {
          tenantId: actor.tenantId,
          fromPositionId,
          jobFamilyId,
          nextRoles: toJsonValue(nextRoles),
          ...readinessUpdate,
          active: parsed.active ?? true,
        },
      });
  const serialized = serializeCareerPath(row);
  await writeAudit(tx, {
    ctx: actor,
    action: "CAREER_PATH_UPDATED",
    entityType: "CareerPath",
    entityId: row.id,
    before: existing ? serializeCareerPath(existing) : null,
    after: serialized,
  });
  return serialized;
}
export async function upsertCareerPath(
  actor: ActorContext,
  input: UpsertCareerPathInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, CAREER_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(upsertCareerPathSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/career-paths",
    input,
    rawOptions,
    200,
    (tx) => upsertCareerPathInTx(tx, actor, parsed),
  );
}
async function assertReadinessAccess(
  db: Prisma.TransactionClient | ReturnType<typeof getPlatformPrisma>,
  actor: ActorContext,
  employee: { id: string; companyId: string },
) {
  const actorEmployeeId = await resolveActorEmployeeId(actor, db as never);
  if (actorEmployeeId && actorEmployeeId === employee.id) return;
  const resource = { tenantId: actor.tenantId, companyId: employee.companyId };
  if (!can(actor, CYCLE_READ, resource)) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside scope.");
  }
  const scopeWhere = await employeeScopeWhere(actor, db as never);
  const visible = await db.employee.findFirst({
    where: { AND: [{ id: employee.id }, scopeWhere] },
    select: { id: true },
  });
  if (!visible) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside scope.");
  }
}
export async function getPromotionReadiness(
  actor: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? getPlatformPrisma();
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: {
      id: true,
      companyId: true,
      employment: {
        select: {
          positionId: true,
          startDate: true,
          position: { select: { id: true, title: true, jobFamilyId: true } },
        },
      },
    },
  });
  if (!employee) {
    const probe = await db.employee.findUnique({
      where: { id: employeeId },
      select: { tenantId: true },
    });
    if (probe && probe.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    throw domainError("NOT_FOUND");
  }
  await assertReadinessAccess(db, actor, employee);
  const positionId = employee.employment?.positionId ?? null;
  const jobFamilyId = employee.employment?.position?.jobFamilyId ?? null;
  const careerPath =
    positionId || jobFamilyId
      ? await db.careerPath.findFirst({
          where: {
            tenantId: actor.tenantId,
            active: true,
            OR: [
              ...(positionId ? [{ fromPositionId: positionId }] : []),
              ...(jobFamilyId ? [{ jobFamilyId }] : []),
            ],
          },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        })
      : null;
  // Readiness reflects the calibrated/final manager rating. Self and peer
  // rows are excluded even when closeCycle backfills an aggregate onto every
  // review row.
  const reviews = await db.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      reviewType: "MANAGER",
    },
    include: {
      cycle: { select: { periodEnd: true, ratingScale: true, status: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const sortedReviews = [...reviews].sort((left, right) => {
    const leftTime = left.cycle.periodEnd.getTime();
    const rightTime = right.cycle.periodEnd.getTime();
    if (rightTime !== leftTime) return rightTime - leftTime;
    return right.createdAt.getTime() - left.createdAt.getTime();
  });
  let performanceRating: number | null = null;
  let performanceRatingSource = "NONE";
  let ratingScale = 5;
  for (const review of sortedReviews) {
    const resolved = resolveFinalRating({
      calibratedRating: toNumber(review.calibratedRating),
      overallRating: toNumber(review.overallRating),
      weightedScore: toNumber(review.weightedScore),
    });
    if (resolved.rating !== null) {
      performanceRating = resolved.rating;
      performanceRatingSource = resolved.source;
      ratingScale = review.cycle.ratingScale;
      break;
    }
  }
  const gaps = await db.competencyGap.findMany({
    where: { tenantId: actor.tenantId, employeeId: employee.id },
    orderBy: [{ computedAt: "desc" }, { id: "desc" }],
  });
  const latestByCompetency = new Map<string, (typeof gaps)[number]>();
  for (const gap of gaps) {
    if (!latestByCompetency.has(gap.competencyId)) {
      latestByCompetency.set(gap.competencyId, gap);
    }
  }
  const latestGaps = [...latestByCompetency.values()];
  const openDevelopmentPlans = await db.developmentPlan.count({
    where: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      status: { in: ["DRAFT", "ACTIVE"] },
    },
  });
  const now = new Date();
  const latestPositionChange = await db.employmentEvent.findFirst({
    where: {
      tenantId: actor.tenantId,
      employeeId: employee.id,
      eventType: "PROMOTION",
      status: "APPLIED",
      effectiveDate: { lte: now },
    },
    orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
    select: { effectiveDate: true },
  });
  const positionStartDate =
    latestPositionChange?.effectiveDate ??
    employee.employment?.startDate ??
    null;
  const tenureYears = computeTenureYears(positionStartDate, now);
  const gapValues = latestGaps.map((gap) => gap.gap);
  const criteria = parseReadinessCriteria(
    careerPath?.readinessCriteria ?? null,
  );
  const readiness = evaluatePromotionReadiness({
    performanceRating,
    ratingScale,
    competencyGaps: gapValues,
    tenureYears,
    openDevelopmentPlans,
    criteria,
  });
  return {
    employeeId: employee.id,
    positionId,
    positionTitle: employee.employment?.position?.title ?? null,
    jobFamilyId,
    performanceRating,
    performanceRatingSource,
    ratingScale,
    competencyGaps: latestGaps.map((gap) => ({
      id: gap.id,
      competencyId: gap.competencyId,
      expectedLevel: gap.expectedLevel,
      currentLevel: gap.currentLevel,
      gap: gap.gap,
      status: gap.status,
      incomplete:
        gap.gap === null &&
        Boolean(
          (gap.context as Record<string, unknown> | null)?.incomplete === true,
        ),
    })),
    tenureYears,
    positionStartDate: positionStartDate
      ? positionStartDate.toISOString().slice(0, 10)
      : null,
    openDevelopmentPlans,
    careerPath: careerPath ? serializeCareerPath(careerPath) : null,
    criteria,
    readiness: readiness.status,
    status: readiness.status,
    sufficientData: readiness.sufficientData,
    insufficientData: !readiness.sufficientData,
    rating: performanceRating,
    summary: readiness.summary,
    missingData: readiness.missingData,
    failedCriteria: readiness.failedCriteria,
    maxCompetencyGap: readiness.maxCompetencyGap,
    descriptiveOnly: true,
  };
}
