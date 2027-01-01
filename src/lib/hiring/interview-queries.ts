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

const INTERVIEW_MODES = ["ONLINE", "OFFLINE"] as const;

export type ListInterviewsFilter = {
  applicationId?: string;
  vacancyId?: string;
  status?: string;
  statuses?: readonly string[];
  modes?: readonly string[];
  interviewerEmployeeIds?: readonly string[];
  candidateName?: string;
  vacancyTitle?: string;
  durationMin?: number;
  durationMax?: number;
  from?: string | Date;
  to?: string | Date;
  upcoming?: boolean | string;
  sort?: string;
  cursor?: string;
  limit?: number | string;
};

function parseInterviewSort(
  raw: string | undefined,
): { key: string; direction: "asc" | "desc" } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const separator = trimmed.lastIndexOf(":");
  const key = separator > 0 ? trimmed.slice(0, separator).trim() : "";
  const direction = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
  const allowed = ["scheduledAt", "duration", "mode", "status"];
  if (!allowed.includes(key) || (direction !== "asc" && direction !== "desc")) {
    throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
  }
  return { key, direction };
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
  const vacancyScopeWhere = visibleVacancyWhere(scope);
  const applicationFilter: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: filters.vacancyTitle?.trim()
      ? {
          AND: [
            vacancyScopeWhere,
            {
              title: {
                contains: filters.vacancyTitle.trim().slice(0, 120),
                mode: "insensitive",
              },
            },
          ],
        }
      : vacancyScopeWhere,
  };
  if (filters.applicationId && filters.applicationId.trim().length > 0) {
    applicationFilter.id = filters.applicationId.trim();
  }
  if (filters.vacancyId && filters.vacancyId.trim().length > 0) {
    applicationFilter.vacancyId = filters.vacancyId.trim();
  }
  if (filters.candidateName?.trim()) {
    applicationFilter.candidate = {
      fullName: {
        contains: filters.candidateName.trim().slice(0, 120),
        mode: "insensitive",
      },
    };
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
  if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
    const statuses: Array<(typeof INTERVIEW_STATUSES)[number]> = [];
    for (const raw of filters.statuses) {
      const status = raw.trim().toUpperCase();
      if (!(INTERVIEW_STATUSES as readonly string[]).includes(status)) {
        throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
      }
      if (!statuses.includes(status as (typeof INTERVIEW_STATUSES)[number])) {
        statuses.push(status as (typeof INTERVIEW_STATUSES)[number]);
      }
    }
    if (statuses.length > 0) where.status = { in: statuses };
  }
  if (Array.isArray(filters.modes) && filters.modes.length > 0) {
    const modes: Array<(typeof INTERVIEW_MODES)[number]> = [];
    for (const raw of filters.modes) {
      const mode = raw.trim().toUpperCase();
      if (!(INTERVIEW_MODES as readonly string[]).includes(mode)) {
        throw domainError("VALIDATION_FAILED", { mode: "invalid_mode" });
      }
      if (!modes.includes(mode as (typeof INTERVIEW_MODES)[number])) {
        modes.push(mode as (typeof INTERVIEW_MODES)[number]);
      }
    }
    if (modes.length > 0) where.mode = { in: modes };
  }
  if (
    Array.isArray(filters.interviewerEmployeeIds) &&
    filters.interviewerEmployeeIds.length > 0
  ) {
    const interviewerIds = [
      ...new Set(
        filters.interviewerEmployeeIds
          .map((id) => id.trim())
          .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)),
      ),
    ].slice(0, 50);
    if (interviewerIds.length > 0) {
      where.interviewers = {
        some: { employeeId: { in: interviewerIds } },
      };
    }
  }
  if (filters.durationMin !== undefined || filters.durationMax !== undefined) {
    const duration: Prisma.IntFilter = {};
    if (filters.durationMin !== undefined) {
      if (!Number.isFinite(filters.durationMin)) {
        throw domainError("VALIDATION_FAILED", {
          durationMin: "invalid_number",
        });
      }
      duration.gte = Math.trunc(filters.durationMin);
    }
    if (filters.durationMax !== undefined) {
      if (!Number.isFinite(filters.durationMax)) {
        throw domainError("VALIDATION_FAILED", {
          durationMax: "invalid_number",
        });
      }
      duration.lte = Math.trunc(filters.durationMax);
    }
    where.durationMinutes = duration;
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
  const sort = parseInterviewSort(filters.sort);
  const direction = sort?.direction ?? "asc";
  const orderBy: Prisma.InterviewOrderByWithRelationInput[] =
    sort?.key === "duration"
      ? [{ durationMinutes: direction }, { id: direction }]
      : sort?.key === "mode"
        ? [{ mode: direction }, { id: direction }]
        : sort?.key === "status"
          ? [{ status: direction }, { id: direction }]
          : [{ scheduledAt: direction }, { id: direction }];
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
    orderBy,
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
