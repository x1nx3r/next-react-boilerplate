import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { hasAny, PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import {
  serializeInterview,
  type InterviewView,
  type ScorecardView,
} from "@/lib/hiring/interviews";
import {
  parseCursorParam,
  parseDateParam,
  parseLimitParam,
} from "@/lib/hiring/schemas";

const INTERVIEW_STATUSES = [
  "SCHEDULED",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;

export type ListInterviewsFilter = {
  applicationId?: string;
  vacancyId?: string;
  status?: string;
  from?: string | Date;
  to?: string | Date;
  upcoming?: boolean | string;
  cursor?: string;
  limit?: number | string;
};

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

function resolveLimit(value: number | string | undefined): number {
  if (value === undefined) return 20;
  if (typeof value === "string") {
    return parseLimitParam(value, 20, 100);
  }
  if (!Number.isFinite(value) || Math.trunc(value) < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(Math.trunc(value), 100);
}

function assertReadPermission(actor: ActorContext): void {
  if (
    !hasAny(actor, [
      "hris.hiring.candidate.read",
      "hris.hiring.application.manage",
    ])
  ) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission to read interviews",
    );
  }
}

export async function listInterviews(
  actor: ActorContext,
  filters: ListInterviewsFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: InterviewView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  assertReadPermission(actor);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const scope = await resolveHiringScope(actor, tx);
  const applicationFilter: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: visibleVacancyWhere(scope),
  };
  if (filters.applicationId && filters.applicationId.trim().length > 0) {
    applicationFilter.id = filters.applicationId.trim();
  }
  if (filters.vacancyId && filters.vacancyId.trim().length > 0) {
    applicationFilter.vacancyId = filters.vacancyId.trim();
  }
  const where: Prisma.InterviewWhereInput = {
    tenantId: actor.tenantId,
    application: applicationFilter,
  };
  if (filters.status && filters.status.trim().length > 0) {
    const status = filters.status.trim().toUpperCase();
    if (!(INTERVIEW_STATUSES as readonly string[]).includes(status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    where.status = status as (typeof INTERVIEW_STATUSES)[number];
  }
  const from = parseDateFilter(filters.from, "from");
  const to = parseDateFilter(filters.to, "to");
  const upcoming =
    filters.upcoming === true ||
    (typeof filters.upcoming === "string" &&
      filters.upcoming.trim().toLowerCase() === "true");
  if (upcoming) {
    where.status = where.status ?? "SCHEDULED";
    where.scheduledAt = { gte: new Date() };
  }
  if (from || to) {
    where.scheduledAt = {
      ...(typeof where.scheduledAt === "object" && where.scheduledAt !== null
        ? where.scheduledAt
        : {}),
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }
  const limit = resolveLimit(filters.limit);
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.interview.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.interview.findMany({
    where,
    include: {
      interviewers: true,
      application: {
        include: {
          candidate: { select: { fullName: true } },
          vacancy: true,
        },
      },
    },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return {
    data: page.map((row) =>
      serializeInterview(row, {
        vacancy: row.application.vacancy,
        candidateId: row.application.candidateId,
        candidateName: row.application.candidate.fullName,
      }),
    ),
    nextCursor,
  };
}

export async function getInterview(
  actor: ActorContext,
  interviewId: string,
  tx?: Prisma.TransactionClient,
): Promise<InterviewView> {
  requireActorIdentity(actor);
  assertReadPermission(actor);
  if (typeof interviewId !== "string" || interviewId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      interviewId: "must_not_be_empty",
    });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const interview = await db.interview.findUnique({
    where: { id: interviewId.trim() },
    include: {
      interviewers: true,
      scorecards: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
      application: {
        include: {
          candidate: { select: { fullName: true } },
          vacancy: true,
        },
      },
    },
  });
  if (!interview) throw domainError("NOT_FOUND");
  if (interview.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      interviewId: "not_in_tenant",
    });
  }
  await assertVacancyInScope(actor, interview.application.vacancy, tx);
  return serializeInterview(interview, {
    vacancy: interview.application.vacancy,
    candidateId: interview.application.candidateId,
    candidateName: interview.application.candidate.fullName,
  });
}

export async function listInterviewScorecards(
  actor: ActorContext,
  interviewId: string,
  tx?: Prisma.TransactionClient,
): Promise<{ data: ScorecardView[] }> {
  requireActorIdentity(actor);
  assertReadPermission(actor);
  const interview = await getInterview(actor, interviewId, tx);
  return { data: interview.scorecards ?? [] };
}
