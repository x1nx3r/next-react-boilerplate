import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  loadVacancyForActor,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
const APPLICATION_STATUSES = [
  "IN_PROGRESS",
  "HIRED",
  "REJECTED",
  "WITHDRAWN",
] as const;
const CANDIDATE_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
function parseDateFilter(value: string, field: string): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === trimmed
    ) {
      return parsed;
    }
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return parsed;
}
function applicationFilters(
  actor: ActorContext,
  filters: FilterInput,
  strictStatus = true,
): {
  stage?: string;
  source?: string;
  status?: (typeof APPLICATION_STATUSES)[number];
  from?: Date;
  to?: Date;
  vacancyId?: string;
} {
  const stageRaw = filterString(filters, "stage");
  const stage = stageRaw ? stageRaw.toUpperCase() : undefined;
  const sourceRaw = filterString(filters, "source");
  const source = sourceRaw ? sourceRaw.toUpperCase() : undefined;
  const statusRaw = filterString(filters, "status", "applicationStatus");
  let status: (typeof APPLICATION_STATUSES)[number] | undefined;
  if (statusRaw) {
    const upper = statusRaw.toUpperCase();
    if ((APPLICATION_STATUSES as readonly string[]).includes(upper)) {
      status = upper as (typeof APPLICATION_STATUSES)[number];
    } else if (strictStatus) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
  }
  const fromRaw = filterString(filters, "from", "startDate", "dateFrom");
  const toRaw = filterString(filters, "to", "endDate", "dateTo");
  const from = fromRaw ? parseDateFilter(fromRaw, "from") : undefined;
  const to = toRaw ? parseDateFilter(toRaw, "to") : undefined;
  if (from && to && from.getTime() > to.getTime()) {
    throw domainError("VALIDATION_FAILED", { to: "must_be_on_or_after_from" });
  }
  void actor;
  return {
    stage,
    source,
    status,
    from,
    to,
    vacancyId: filterString(filters, "vacancyId"),
  };
}
export async function hiringPipelineReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.vacancy.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const scope = await resolveHiringScope(actor, tx);
  const parsed = applicationFilters(actor, filters);
  if (parsed.vacancyId) {
    const vacancy = await loadVacancyForActor<{
      id: string;
      tenantId: string;
      companyId: string;
      hiringManagerEmployeeId: string | null;
    }>(db, actor, parsed.vacancyId);
    await assertVacancyInScope(actor, vacancy, tx);
  }
  const where: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: visibleVacancyWhere(scope),
  };
  if (parsed.vacancyId) where.vacancyId = parsed.vacancyId;
  if (parsed.stage) where.currentStage = parsed.stage;
  if (parsed.source) where.source = parsed.source;
  if (parsed.status) where.status = parsed.status;
  if (parsed.from || parsed.to) {
    where.appliedAt = {
      ...(parsed.from ? { gte: parsed.from } : {}),
      ...(parsed.to ? { lte: parsed.to } : {}),
    };
  }
  const applications = await db.application.findMany({
    where,
    include: {
      vacancy: { select: { id: true, title: true, companyId: true } },
    },
    orderBy: [{ appliedAt: "asc" }, { id: "asc" }],
  });
  const groups = new Map<
    string,
    {
      vacancyId: string;
      vacancyTitle: string;
      companyId: string;
      stage: string;
      source: string | null;
      count: number;
    }
  >();
  for (const application of applications) {
    const key = [
      application.vacancyId,
      application.currentStage,
      application.source ?? "",
    ].join("\u0000");
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(key, {
        vacancyId: application.vacancyId,
        vacancyTitle: application.vacancy.title,
        companyId: application.vacancy.companyId,
        stage: application.currentStage,
        source: application.source,
        count: 1,
      });
    }
  }
  const rows = [...groups.values()].sort(
    (left, right) =>
      left.vacancyId.localeCompare(right.vacancyId) ||
      left.stage.localeCompare(right.stage) ||
      String(left.source ?? "").localeCompare(String(right.source ?? "")),
  );
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
export async function hiringCandidatesReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const scope = await resolveHiringScope(actor, tx);
  const parsed = applicationFilters(actor, filters, false);
  const statusFilterRaw = filterString(filters, "status");
  let candidateStatus: (typeof CANDIDATE_STATUSES)[number] | undefined;
  if (statusFilterRaw) {
    const upper = statusFilterRaw.toUpperCase();
    if ((CANDIDATE_STATUSES as readonly string[]).includes(upper)) {
      candidateStatus = upper as (typeof CANDIDATE_STATUSES)[number];
    } else if (!(APPLICATION_STATUSES as readonly string[]).includes(upper)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
  }
  if (parsed.vacancyId) {
    const vacancy = await loadVacancyForActor<{
      id: string;
      tenantId: string;
      companyId: string;
      hiringManagerEmployeeId: string | null;
    }>(db, actor, parsed.vacancyId);
    await assertVacancyInScope(actor, vacancy, tx);
  }
  const applicationWhere: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: visibleVacancyWhere(scope),
  };
  if (parsed.vacancyId) applicationWhere.vacancyId = parsed.vacancyId;
  if (parsed.stage) applicationWhere.currentStage = parsed.stage;
  if (parsed.source) applicationWhere.source = parsed.source;
  if (parsed.status) applicationWhere.status = parsed.status;
  if (parsed.from || parsed.to) {
    applicationWhere.appliedAt = {
      ...(parsed.from ? { gte: parsed.from } : {}),
      ...(parsed.to ? { lte: parsed.to } : {}),
    };
  }
  const q = filterString(filters, "q");
  const candidates = await db.candidate.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(candidateStatus ? { status: candidateStatus } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      applications: { some: applicationWhere },
    },
    include: {
      applications: {
        where: applicationWhere,
        include: {
          vacancy: { select: { id: true, title: true, companyId: true } },
        },
        orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const contactVisible = can(actor, "hris.hiring.candidate.read", {
    tenantId: actor.tenantId,
  });
  const rows = candidates.map((candidate) => {
    const latest = candidate.applications[0];
    return {
      candidateId: candidate.id,
      fullName: contactVisible ? candidate.fullName : null,
      email: contactVisible ? candidate.email : null,
      phone: contactVisible ? candidate.phone : null,
      status: candidate.status,
      latestVacancyId: latest?.vacancy.id ?? null,
      latestVacancyTitle: latest?.vacancy.title ?? null,
      companyId: latest?.vacancy.companyId ?? null,
      currentStage: latest?.currentStage ?? null,
      applicationStatus: latest?.status ?? null,
      source: latest?.source ?? null,
      appliedAt: latest?.appliedAt ? latest.appliedAt.toISOString() : null,
      applicationCount: candidate.applications.length,
    };
  });
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
