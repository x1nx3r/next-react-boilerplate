import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  sliceReportPage,
  type ReportPageRequest,
} from "@/lib/reporting/pagination";
import {
  applyReportRowQuery,
  reportSort,
  reportStringValues,
  reportText,
} from "@/lib/reporting/query";
import type { TableQueryState } from "@/lib/table/query";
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
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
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
  const vacancyScope = visibleVacancyWhere(scope);
  const vacancyTitleFilter = reportText(tableQuery, "vacancyTitle");
  const where: Prisma.ApplicationWhereInput = {
    tenantId: actor.tenantId,
    vacancy: vacancyTitleFilter
      ? {
          AND: [
            vacancyScope,
            {
              title: {
                contains: vacancyTitleFilter,
                mode: "insensitive",
              },
            },
          ],
        }
      : vacancyScope,
  };
  if (parsed.vacancyId) where.vacancyId = parsed.vacancyId;
  if (parsed.stage) where.currentStage = parsed.stage;
  if (parsed.source) where.source = parsed.source;
  if (parsed.status) where.status = parsed.status;
  const typedStage = reportText(tableQuery, "stage");
  if (typedStage) {
    where.currentStage = {
      contains: typedStage,
      mode: "insensitive",
    };
  }
  const typedSource = reportText(tableQuery, "source");
  if (typedSource) {
    where.source = { contains: typedSource, mode: "insensitive" };
  }
  if (parsed.from || parsed.to) {
    where.appliedAt = {
      ...(parsed.from ? { gte: parsed.from } : {}),
      ...(parsed.to ? { lte: parsed.to } : {}),
    };
  }
  const applicationGroups = await db.application.groupBy({
    by: ["vacancyId", "currentStage", "source"],
    where,
    _count: { _all: true },
  });
  const vacancyIds = [
    ...new Set(applicationGroups.map((group) => group.vacancyId)),
  ];
  const vacancies =
    vacancyIds.length > 0
      ? await db.vacancy.findMany({
          where: { tenantId: actor.tenantId, id: { in: vacancyIds } },
          select: { id: true, title: true, companyId: true },
        })
      : [];
  const vacancyMap = new Map(vacancies.map((vacancy) => [vacancy.id, vacancy]));
  const rows = applyReportRowQuery(
    applicationGroups
      .map((group) => {
        const vacancy = vacancyMap.get(group.vacancyId);
        return {
          vacancyId: group.vacancyId,
          vacancyTitle: vacancy?.title ?? null,
          companyId: vacancy?.companyId ?? null,
          stage: group.currentStage,
          source: group.source,
          count: group._count._all,
        };
      })
      .sort(
        (left, right) =>
          left.vacancyId.localeCompare(right.vacancyId) ||
          left.stage.localeCompare(right.stage) ||
          String(left.source ?? "").localeCompare(String(right.source ?? "")),
      ),
    tableQuery,
    [
      { key: "vacancyTitle", type: "text" },
      { key: "stage", type: "enum" },
      { key: "source", type: "enum" },
      { key: "count", type: "number" },
    ],
  );
  if (!page) {
    return { rows, total: rows.length, asOf: new Date().toISOString() };
  }
  const sliced = sliceReportPage(rows, page);
  return {
    rows: sliced.rows,
    total: sliced.total,
    asOf: new Date().toISOString(),
  };
}
export async function hiringCandidatesReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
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
  const candidateAnd: Prisma.CandidateWhereInput[] = [];
  for (const [key, field] of [
    ["fullName", "fullName"],
    ["email", "email"],
    ["phone", "phone"],
  ] as const) {
    const value = reportText(tableQuery, key);
    if (value) {
      candidateAnd.push({
        [field]: { contains: value, mode: "insensitive" },
      } as Prisma.CandidateWhereInput);
    }
  }
  const tableStatuses = reportStringValues(tableQuery, "status").filter(
    (value) => (CANDIDATE_STATUSES as readonly string[]).includes(value),
  );
  if (tableStatuses.length > 0) {
    candidateAnd.push({
      status: {
        in: tableStatuses as Array<(typeof CANDIDATE_STATUSES)[number]>,
      },
    });
  }
  const candidateWhere: Prisma.CandidateWhereInput = {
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
    ...(candidateAnd.length > 0 ? { AND: candidateAnd } : {}),
  };
  const derivedFilterKeys = new Set([
    "latestVacancyTitle",
    "currentStage",
    "applicationStatus",
    "source",
    "appliedAt",
    "applicationCount",
  ]);
  const sort = reportSort(tableQuery);
  const usesDerivedControls = Boolean(
    (sort && derivedFilterKeys.has(sort.key)) ||
    Object.keys(tableQuery?.filters ?? {}).some((key) =>
      derivedFilterKeys.has(key),
    ),
  );
  const applicantSelect = {
    id: true,
    fullName: true,
    email: true,
    phone: true,
    status: true,
  } satisfies Prisma.CandidateSelect;
  type CandidateRow = Prisma.CandidateGetPayload<{
    select: typeof applicantSelect;
  }>;
  let candidates: CandidateRow[] = [];
  let total = 0;
  if (usesDerivedControls) {
    candidates = await db.candidate.findMany({
      where: candidateWhere,
      select: applicantSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    total = candidates.length;
  } else {
    const direction = sort?.direction === "asc" ? "asc" : "desc";
    let orderBy: Prisma.CandidateOrderByWithRelationInput[] = [
      { createdAt: "desc" },
      { id: "desc" },
    ];
    if (sort) {
      let primary: Prisma.CandidateOrderByWithRelationInput | null = null;
      switch (sort.key) {
        case "fullName":
          primary = { fullName: direction };
          break;
        case "email":
          primary = { email: direction };
          break;
        case "phone":
          primary = { phone: direction };
          break;
        case "status":
          primary = { status: direction };
          break;
        default:
          primary = null;
      }
      if (primary) orderBy = [primary, { id: direction }];
    }
    const [count, found] = await Promise.all([
      db.candidate.count({ where: candidateWhere }),
      db.candidate.findMany({
        where: candidateWhere,
        select: applicantSelect,
        orderBy,
        ...(page ? { skip: page.offset, take: page.limit } : {}),
      }),
    ]);
    total = count;
    candidates = found;
  }
  const candidateIds = candidates.map((candidate) => candidate.id);
  const [applicationCounts, latestApplications] =
    candidateIds.length > 0
      ? await Promise.all([
          db.application.groupBy({
            by: ["candidateId"],
            where: { ...applicationWhere, candidateId: { in: candidateIds } },
            _count: { _all: true },
          }),
          db.application.findMany({
            where: { ...applicationWhere, candidateId: { in: candidateIds } },
            select: {
              candidateId: true,
              currentStage: true,
              status: true,
              source: true,
              appliedAt: true,
              vacancy: {
                select: { id: true, title: true, companyId: true },
              },
            },
            orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
          }),
        ])
      : [[], []];
  const applicationCountMap = new Map(
    applicationCounts.map((group) => [group.candidateId, group._count._all]),
  );
  const latestApplicationMap = new Map<
    string,
    (typeof latestApplications)[number]
  >();
  for (const application of latestApplications) {
    if (!latestApplicationMap.has(application.candidateId)) {
      latestApplicationMap.set(application.candidateId, application);
    }
  }
  let rows = candidates.map((candidate) => {
    const latest = latestApplicationMap.get(candidate.id);
    return {
      candidateId: candidate.id,
      fullName: candidate.fullName,
      email: candidate.email,
      phone: candidate.phone,
      status: candidate.status,
      latestVacancyId: latest?.vacancy.id ?? null,
      latestVacancyTitle: latest?.vacancy.title ?? null,
      companyId: latest?.vacancy.companyId ?? null,
      currentStage: latest?.currentStage ?? null,
      applicationStatus: latest?.status ?? null,
      source: latest?.source ?? null,
      appliedAt: latest?.appliedAt ? latest.appliedAt.toISOString() : null,
      applicationCount: applicationCountMap.get(candidate.id) ?? 0,
    };
  });
  if (usesDerivedControls) {
    rows = applyReportRowQuery(rows, tableQuery, [
      { key: "fullName", type: "text" },
      { key: "email", type: "text" },
      { key: "phone", type: "text" },
      { key: "status", type: "enum" },
      { key: "latestVacancyTitle", type: "text" },
      { key: "currentStage", type: "enum" },
      { key: "applicationStatus", type: "enum" },
      { key: "source", type: "enum" },
      { key: "appliedAt", type: "datetime" },
      { key: "applicationCount", type: "number" },
    ]);
    total = rows.length;
    if (page) {
      rows = rows.slice(page.offset, page.offset + page.limit);
    }
  }
  return {
    rows,
    total: page ? total : rows.length,
    asOf: new Date().toISOString(),
  };
}
