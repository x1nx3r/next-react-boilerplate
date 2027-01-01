import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import {
  assertPortalTenant,
  resolveCandidateForUser,
} from "@/lib/hiring/candidates";
import { getPublicStageLabels } from "@/lib/hiring/config";
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import {
  parseCursorParam,
  parseDateParam,
  parseLimitParam,
} from "@/lib/hiring/schemas";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
import { resolvePublicStageLabel, stageLabelFor } from "@/lib/hiring/state";
import { resolvePublicTenant } from "@/lib/hiring/vacancy-queries";
const APPLICATION_STATUSES = [
  "IN_PROGRESS",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
] as const;
function resolveLimit(value: number | undefined): number {
  if (value === undefined) return 20;
  if (!Number.isFinite(value) || Math.trunc(value) < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(Math.trunc(value), TABLE_PAGE_SIZE_MAX);
}
function parseDateFilter(
  value: string | Date | undefined,
  field: string,
): Date | undefined {
  if (value === undefined || value === null) return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
    }
    return value;
  }
  return parseDateParam(value, field);
}
export type ApplicationSummary = {
  applicationId: string;
  tenantId: string;
  vacancyId: string;
  vacancyTitle: string;
  companyId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  currentStage: string;
  status: string;
  source: string | null;
  sourceDetail: string | null;
  appliedAt: string;
  updatedAt: string;
};
type ApplicationSummaryRow = Prisma.ApplicationGetPayload<{
  include: {
    candidate: { select: { id: true; fullName: true; email: true } };
    vacancy: { select: { id: true; title: true; companyId: true } };
  };
}>;
function toApplicationSummary(row: ApplicationSummaryRow): ApplicationSummary {
  return {
    applicationId: row.id,
    tenantId: row.tenantId,
    vacancyId: row.vacancyId,
    vacancyTitle: row.vacancy.title,
    companyId: row.vacancy.companyId,
    candidateId: row.candidateId,
    candidateName: row.candidate.fullName,
    candidateEmail: row.candidate.email,
    currentStage: row.currentStage,
    status: row.status,
    source: row.source,
    sourceDetail: row.sourceDetail,
    appliedAt: row.appliedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
export type ListApplicationsFilter = {
  vacancyId?: string;
  candidateId?: string;
  stage?: string;
  status?: string;
  source?: string;
  from?: string | Date;
  to?: string | Date;
  cursor?: string;
  limit?: number;
};
export async function listApplications(
  actor: ActorContext,
  filters: ListApplicationsFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: ApplicationSummary[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const scope = await resolveHiringScope(actor, tx);
  const where: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: visibleVacancyWhere(scope),
  };
  if (filters.vacancyId && filters.vacancyId.trim().length > 0) {
    where.vacancyId = filters.vacancyId.trim();
  }
  if (filters.candidateId && filters.candidateId.trim().length > 0) {
    where.candidateId = filters.candidateId.trim();
  }
  if (filters.stage && filters.stage.trim().length > 0) {
    where.currentStage = filters.stage.trim().toUpperCase();
  }
  if (filters.status && filters.status.trim().length > 0) {
    const status = filters.status.trim();
    if (!(APPLICATION_STATUSES as readonly string[]).includes(status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    where.status = status as (typeof APPLICATION_STATUSES)[number];
  }
  if (filters.source && filters.source.trim().length > 0) {
    where.source = filters.source.trim().toUpperCase();
  }
  const from = parseDateFilter(filters.from, "from");
  const to = parseDateFilter(filters.to, "to");
  if (from || to) {
    where.appliedAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }
  const limit = resolveLimit(filters.limit);
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.application.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.application.findMany({
    where,
    include: {
      candidate: { select: { id: true, fullName: true, email: true } },
      vacancy: { select: { id: true, title: true, companyId: true } },
    },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return { data: page.map(toApplicationSummary), nextCursor };
}
export type StageHistoryEntry = {
  from: Record<string, unknown> | null;
  to: Record<string, unknown> | null;
  reason: string | null;
  actorUserId: string | null;
  occurredAt: string;
};
export async function getApplication(
  actor: ActorContext,
  applicationId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  if (typeof applicationId !== "string" || applicationId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      applicationId: "must_not_be_empty",
    });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const probe = await db.application.findUnique({
    where: { id: applicationId.trim() },
    select: { id: true, tenantId: true, vacancyId: true },
  });
  if (!probe) throw domainError("NOT_FOUND");
  if (probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      applicationId: "not_in_tenant",
    });
  }
  const vacancy = await db.vacancy.findUnique({
    where: { id: probe.vacancyId },
    select: { tenantId: true, companyId: true, hiringManagerEmployeeId: true },
  });
  if (!vacancy) throw domainError("NOT_FOUND");
  await assertVacancyInScope(actor, vacancy, tx);
  const application = await db.application.findUniqueOrThrow({
    where: { id: probe.id },
    include: {
      candidate: { select: { id: true, fullName: true, email: true } },
      vacancy: { select: { id: true, title: true, companyId: true } },
    },
  });
  const auditRows = await db.auditEvent.findMany({
    where: {
      tenantId: actor.tenantId,
      entityType: "Application",
      entityId: application.id,
      action: "APPLICATION_STAGE_CHANGED",
    },
    orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
  });
  const stageHistory: StageHistoryEntry[] = auditRows.map((row) => ({
    from:
      row.before && typeof row.before === "object" && !Array.isArray(row.before)
        ? (row.before as Record<string, unknown>)
        : null,
    to:
      row.after && typeof row.after === "object" && !Array.isArray(row.after)
        ? (row.after as Record<string, unknown>)
        : null,
    reason: row.reason,
    actorUserId: row.actorUserId,
    occurredAt: row.occurredAt.toISOString(),
  }));
  return {
    ...toApplicationSummary(application),
    snapshot:
      application.snapshot &&
      typeof application.snapshot === "object" &&
      !Array.isArray(application.snapshot)
        ? (application.snapshot as Record<string, unknown>)
        : null,
    stageHistory,
  };
}
export type MyApplicationQuery = {
  cursor?: string;
  limit?: string | number;
};
export type MyApplicationView = {
  applicationId: string;
  vacancyId: string;
  vacancyTitle: string;
  stageLabel: string;
  appliedAt: string;
};
export async function listMyApplications(
  session: PortalCandidateSession,
  tenantCode: string,
  query: MyApplicationQuery = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: MyApplicationView[]; nextCursor: string | null }> {
  const tenant = await resolvePublicTenant(tenantCode, tx);
  assertPortalTenant(session, tenant);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const candidate = await resolveCandidateForUser(
    db,
    {
      tenantId: tenant.id,
      userId: session.userId,
      email: session.email,
      name: session.name,
    },
    { create: false, link: false },
  );
  if (!candidate) return { data: [], nextCursor: null };
  const limit = parseLimitParam(
    query.limit === undefined ? null : String(query.limit),
    20,
    50,
  );
  const cursorId = parseCursorParam(
    query.cursor === undefined ? null : String(query.cursor),
  );
  if (cursorId) {
    const cursorRow = await db.application.findFirst({
      where: { id: cursorId, tenantId: tenant.id, candidateId: candidate.id },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const labels = await getPublicStageLabels(tenant.id, tx);
  const rows = await db.application.findMany({
    where: { tenantId: tenant.id, candidateId: candidate.id },
    include: {
      vacancy: { select: { id: true, title: true, pipelineConfig: true } },
    },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return {
    data: page.map((application) => ({
      applicationId: application.id,
      vacancyId: application.vacancyId,
      vacancyTitle: application.vacancy.title,
      stageLabel: resolvePublicStageLabel({
        stage: application.currentStage,
        status: application.status,
        labels,
        fallbackLabel: stageLabelFor(
          application.vacancy.pipelineConfig,
          application.currentStage,
        ),
      }),
      appliedAt: application.appliedAt.toISOString(),
    })),
    nextCursor,
  };
}
