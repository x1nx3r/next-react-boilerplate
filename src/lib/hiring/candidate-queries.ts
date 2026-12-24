import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import {
  serializeCandidate,
  type CandidateView,
} from "@/lib/hiring/candidates";
import { parseCursorParam, parseDateParam } from "@/lib/hiring/schemas";
function resolveLimit(value: number | undefined): number {
  if (value === undefined) return 20;
  if (!Number.isFinite(value) || Math.trunc(value) < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(Math.trunc(value), 100);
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
export type ListCandidatesFilter = {
  vacancyId?: string;
  stage?: string;
  source?: string;
  from?: string | Date;
  to?: string | Date;
  cursor?: string;
  limit?: number;
};
export type CandidateListRow = CandidateView & {
  applications: Array<{
    applicationId: string;
    vacancyId: string;
    vacancyTitle: string;
    currentStage: string;
    status: string;
    source: string | null;
    appliedAt: string;
  }>;
};
export async function listCandidates(
  actor: ActorContext,
  filters: ListCandidatesFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: CandidateListRow[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const scope = await resolveHiringScope(actor, tx);
  const vacancyWhere = visibleVacancyWhere(scope);
  const matchWhere: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: vacancyWhere,
  };
  if (filters.vacancyId && filters.vacancyId.trim().length > 0) {
    matchWhere.vacancyId = filters.vacancyId.trim();
  }
  if (filters.stage && filters.stage.trim().length > 0) {
    matchWhere.currentStage = filters.stage.trim().toUpperCase();
  }
  if (filters.source && filters.source.trim().length > 0) {
    matchWhere.source = filters.source.trim().toUpperCase();
  }
  const from = parseDateFilter(filters.from, "from");
  const to = parseDateFilter(filters.to, "to");
  if (from || to) {
    matchWhere.appliedAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }
  const limit = resolveLimit(filters.limit);
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.candidate.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.candidate.findMany({
    where: {
      tenantId: actor.tenantId,
      applications: { some: matchWhere },
    },
    include: {
      applications: {
        where: matchWhere,
        include: { vacancy: { select: { id: true, title: true } } },
        orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return {
    data: page.map((candidate) => ({
      ...serializeCandidate(candidate),
      applications: candidate.applications.map((application) => ({
        applicationId: application.id,
        vacancyId: application.vacancyId,
        vacancyTitle: application.vacancy.title,
        currentStage: application.currentStage,
        status: application.status,
        source: application.source,
        appliedAt: application.appliedAt.toISOString(),
      })),
    })),
    nextCursor,
  };
}
export async function getCandidate(
  actor: ActorContext,
  candidateId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  if (typeof candidateId !== "string" || candidateId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      candidateId: "must_not_be_empty",
    });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const candidate = await db.candidate.findUnique({
    where: { id: candidateId.trim() },
  });
  if (!candidate) throw domainError("NOT_FOUND");
  if (candidate.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      candidateId: "not_in_tenant",
    });
  }
  const scope = await resolveHiringScope(actor, tx);
  const vacancyWhere = visibleVacancyWhere(scope);
  const applications = await db.application.findMany({
    where: {
      tenantId: actor.tenantId,
      candidateId: candidate.id,
      vacancy: vacancyWhere,
    },
    include: {
      vacancy: { select: { id: true, title: true, companyId: true } },
    },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
  });
  if (applications.length === 0) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Candidate is outside the actor's vacancy scope",
    );
  }
  return {
    ...serializeCandidate(candidate),
    applications: applications.map((application) => ({
      applicationId: application.id,
      vacancyId: application.vacancyId,
      vacancyTitle: application.vacancy.title,
      companyId: application.vacancy.companyId,
      currentStage: application.currentStage,
      status: application.status,
      source: application.source,
      sourceDetail: application.sourceDetail,
      appliedAt: application.appliedAt.toISOString(),
      updatedAt: application.updatedAt.toISOString(),
    })),
  };
}
