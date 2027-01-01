import type { Prisma, Vacancy, VacancyStatus } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertVacancyInScope,
  loadVacancyForActor,
  requireActorIdentity,
  resolveHiringScope,
  visibleVacancyWhere,
} from "@/lib/hiring/access";
import {
  parseCursorParam,
  parseDateParam,
  parseLimitParam,
} from "@/lib/hiring/schemas";
import { normalizePipelineConfig } from "@/lib/hiring/state";
import { serializeVacancy, type VacancyView } from "@/lib/hiring/vacancies";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";
const VACANCY_STATUSES = [
  "DRAFT",
  "OPEN",
  "ON_HOLD",
  "CLOSED",
  "ARCHIVED",
] as const;
const TENANT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
function resolveLimit(value: number | undefined): number {
  if (value === undefined) return 20;
  if (!Number.isFinite(value) || Math.trunc(value) < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(Math.trunc(value), TABLE_PAGE_SIZE_MAX);
}
function parseVacancySort(
  raw: string | undefined,
): { key: string; direction: "asc" | "desc" } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const separator = trimmed.lastIndexOf(":");
  const key = separator > 0 ? trimmed.slice(0, separator).trim() : "";
  const direction = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
  const allowed = ["title", "company", "headcount", "status", "publishedAt"];
  if (!allowed.includes(key) || (direction !== "asc" && direction !== "desc")) {
    throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
  }
  return { key, direction };
}
export type ListVacanciesFilter = {
  companyId?: string;
  companyIds?: readonly string[];
  status?: string;
  statuses?: readonly string[];
  hiringManagerEmployeeId?: string;
  title?: string;
  headcountMin?: number;
  headcountMax?: number;
  publishedFrom?: string | Date;
  publishedTo?: string | Date;
  q?: string;
  sort?: string;
  cursor?: string;
  limit?: number;
};
export async function listVacancies(
  actor: ActorContext,
  filters: ListVacanciesFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: VacancyView[]; nextCursor: string | null }> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.vacancy.read", {
    tenantId: actor.tenantId,
  });
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const scope = await resolveHiringScope(actor, tx);
  const and: Prisma.VacancyWhereInput[] = [visibleVacancyWhere(scope)];
  if (filters.companyId && filters.companyId.trim().length > 0) {
    and.push({ companyId: filters.companyId.trim() });
  }
  if (Array.isArray(filters.companyIds) && filters.companyIds.length > 0) {
    const companyIds = [
      ...new Set(
        filters.companyIds
          .map((id) => id.trim())
          .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)),
      ),
    ].slice(0, 50);
    if (companyIds.length > 0) {
      and.push({ companyId: { in: companyIds } });
    }
  }
  if (filters.status && filters.status.trim().length > 0) {
    const status = filters.status.trim();
    if (!(VACANCY_STATUSES as readonly string[]).includes(status)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
    and.push({ status: status as VacancyStatus });
  }
  if (Array.isArray(filters.statuses) && filters.statuses.length > 0) {
    const statuses: VacancyStatus[] = [];
    for (const raw of filters.statuses) {
      const status = raw.trim();
      if (!(VACANCY_STATUSES as readonly string[]).includes(status)) {
        throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
      }
      if (!statuses.includes(status as VacancyStatus)) {
        statuses.push(status as VacancyStatus);
      }
    }
    if (statuses.length > 0) and.push({ status: { in: statuses } });
  }
  if (
    filters.hiringManagerEmployeeId &&
    filters.hiringManagerEmployeeId.trim().length > 0
  ) {
    and.push({
      hiringManagerEmployeeId: filters.hiringManagerEmployeeId.trim(),
    });
  }
  if (typeof filters.title === "string" && filters.title.trim().length > 0) {
    and.push({
      title: {
        contains: filters.title.trim().slice(0, 120),
        mode: "insensitive",
      },
    });
  }
  if (
    filters.headcountMin !== undefined ||
    filters.headcountMax !== undefined
  ) {
    const range: Prisma.IntFilter = {};
    if (filters.headcountMin !== undefined) {
      if (!Number.isFinite(filters.headcountMin)) {
        throw domainError("VALIDATION_FAILED", {
          headcountMin: "invalid_number",
        });
      }
      range.gte = Math.trunc(filters.headcountMin);
    }
    if (filters.headcountMax !== undefined) {
      if (!Number.isFinite(filters.headcountMax)) {
        throw domainError("VALIDATION_FAILED", {
          headcountMax: "invalid_number",
        });
      }
      range.lte = Math.trunc(filters.headcountMax);
    }
    and.push({ headcount: range });
  }
  const publishedFrom =
    filters.publishedFrom instanceof Date
      ? filters.publishedFrom
      : filters.publishedFrom
        ? parseDateParam(filters.publishedFrom, "publishedFrom")
        : undefined;
  const publishedTo =
    filters.publishedTo instanceof Date
      ? filters.publishedTo
      : filters.publishedTo
        ? parseDateParam(filters.publishedTo, "publishedTo")
        : undefined;
  if (publishedFrom || publishedTo) {
    and.push({
      publishedAt: {
        ...(publishedFrom ? { gte: publishedFrom } : {}),
        ...(publishedTo ? { lte: publishedTo } : {}),
      },
    });
  }
  if (filters.q && filters.q.trim().length > 0) {
    const q = filters.q.trim();
    if (q.length > 100) {
      throw domainError("VALIDATION_FAILED", { q: "too_long" });
    }
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  const sort = parseVacancySort(filters.sort);
  const direction = sort?.direction ?? "desc";
  const orderBy: Prisma.VacancyOrderByWithRelationInput[] =
    sort?.key === "title"
      ? [{ title: direction }, { id: direction }]
      : sort?.key === "company"
        ? [{ company: { name: direction } }, { id: direction }]
        : sort?.key === "headcount"
          ? [{ headcount: direction }, { id: direction }]
          : sort?.key === "status"
            ? [{ status: direction }, { id: direction }]
            : sort?.key === "publishedAt"
              ? [{ publishedAt: direction }, { id: direction }]
              : [{ createdAt: "desc" }, { id: "desc" }];
  const limit = resolveLimit(filters.limit);
  const cursorId = parseCursorParam(filters.cursor);
  if (cursorId) {
    const cursorRow = await db.vacancy.findFirst({
      where: { id: cursorId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.vacancy.findMany({
    where: { AND: and },
    orderBy,
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return { data: page.map(serializeVacancy), nextCursor };
}
export async function getVacancy(
  actor: ActorContext,
  vacancyId: string,
  tx?: Prisma.TransactionClient,
): Promise<VacancyView> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.vacancy.read", {
    tenantId: actor.tenantId,
  });
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const vacancy = await loadVacancyForActor<Vacancy>(db, actor, vacancyId);
  await assertVacancyInScope(actor, vacancy, tx);
  return serializeVacancy(vacancy);
}
export type PipelineStageApplication = {
  applicationId: string;
  candidateId: string;
  candidateName: string;
  status: string;
  source: string | null;
  appliedAt: string;
};
export type PipelineView = {
  vacancyId: string;
  vacancyStatus: string;
  stages: Array<{
    key: string;
    label: string;
    order: number;
    applications: PipelineStageApplication[];
  }>;
  totals: {
    total: number;
    inProgress: number;
    hired: number;
    rejected: number;
    withdrawn: number;
  };
};
export async function getPipeline(
  actor: ActorContext,
  vacancyId: string,
  tx?: Prisma.TransactionClient,
): Promise<PipelineView> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.hiring.vacancy.read", {
    tenantId: actor.tenantId,
  });
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const vacancy = await loadVacancyForActor<Vacancy>(db, actor, vacancyId);
  await assertVacancyInScope(actor, vacancy, tx);
  let pipeline = normalizePipelineConfig(vacancy.pipelineConfig);
  const applications = await db.application.findMany({
    where: { tenantId: vacancy.tenantId, vacancyId: vacancy.id },
    include: { candidate: { select: { fullName: true } } },
    orderBy: [{ appliedAt: "asc" }, { id: "asc" }],
  });
  const known = new Set(pipeline.map((stage) => stage.key));
  for (const application of applications) {
    if (!known.has(application.currentStage)) {
      known.add(application.currentStage);
      pipeline = [
        ...pipeline,
        {
          key: application.currentStage,
          label: application.currentStage,
          allowSkip: false,
          terminal: false,
        },
      ];
    }
  }
  const byStage = new Map<string, PipelineStageApplication[]>();
  const totals = {
    total: applications.length,
    inProgress: 0,
    hired: 0,
    rejected: 0,
    withdrawn: 0,
  };
  for (const application of applications) {
    if (application.status === "IN_PROGRESS") totals.inProgress += 1;
    if (application.status === "HIRED") totals.hired += 1;
    if (application.status === "REJECTED") totals.rejected += 1;
    if (application.status === "WITHDRAWN") totals.withdrawn += 1;
    const row: PipelineStageApplication = {
      applicationId: application.id,
      candidateId: application.candidateId,
      candidateName: application.candidate.fullName,
      status: application.status,
      source: application.source,
      appliedAt: application.appliedAt.toISOString(),
    };
    const list = byStage.get(application.currentStage) ?? [];
    list.push(row);
    byStage.set(application.currentStage, list);
  }
  return {
    vacancyId: vacancy.id,
    vacancyStatus: vacancy.status,
    stages: pipeline.map((stage, index) => ({
      key: stage.key,
      label: stage.label,
      order: index + 1,
      applications: byStage.get(stage.key) ?? [],
    })),
    totals,
  };
}
export type PublicTenant = {
  id: string;
  code: string;
  name: string;
  defaultTimezone: string;
};
export async function resolvePublicTenant(
  tenantCode: string,
  tx?: Prisma.TransactionClient,
): Promise<PublicTenant> {
  const code = typeof tenantCode === "string" ? tenantCode.trim() : "";
  if (!TENANT_CODE_PATTERN.test(code)) {
    throw domainError("NOT_FOUND");
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const tenant = await db.tenant.findUnique({
    where: { code },
    select: {
      id: true,
      code: true,
      name: true,
      defaultTimezone: true,
      status: true,
    },
  });
  if (!tenant || tenant.status !== "ACTIVE") {
    throw domainError("NOT_FOUND");
  }
  return {
    id: tenant.id,
    code: tenant.code,
    name: tenant.name,
    defaultTimezone: tenant.defaultTimezone,
  };
}
const PUBLIC_VACANCY_SELECT = {
  id: true,
  title: true,
  description: true,
  requirements: true,
  headcount: true,
  publishedAt: true,
  company: { select: { name: true } },
  position: { select: { title: true } },
  orgUnit: { select: { name: true } },
  employmentType: { select: { name: true } },
} satisfies Prisma.VacancySelect;
type PublicVacancyRow = Prisma.VacancyGetPayload<{
  select: typeof PUBLIC_VACANCY_SELECT;
}>;
export type PublicVacancyView = {
  vacancyId: string;
  title: string;
  description: string;
  requirements: string | null;
  headcount: number;
  companyName: string;
  positionTitle: string | null;
  orgUnitName: string | null;
  employmentTypeName: string | null;
  publishedAt: string | null;
};
function toPublicVacancyView(row: PublicVacancyRow): PublicVacancyView {
  return {
    vacancyId: row.id,
    title: row.title,
    description: row.description,
    requirements: row.requirements,
    headcount: row.headcount,
    companyName: row.company.name,
    positionTitle: row.position?.title ?? null,
    orgUnitName: row.orgUnit?.name ?? null,
    employmentTypeName: row.employmentType?.name ?? null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  };
}
export type PublicVacancyQuery = {
  q?: string;
  cursor?: string;
  limit?: string | number;
};
export async function listPublicVacancies(
  tenantCode: string,
  query: PublicVacancyQuery = {},
  tx?: Prisma.TransactionClient,
): Promise<{ data: PublicVacancyView[]; nextCursor: string | null }> {
  const tenant = await resolvePublicTenant(tenantCode, tx);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const limit = parseLimitParam(
    query.limit === undefined ? null : String(query.limit),
    20,
    50,
  );
  const cursorId = parseCursorParam(
    query.cursor === undefined ? null : String(query.cursor),
  );
  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q.length > 100) {
    throw domainError("VALIDATION_FAILED", { q: "too_long" });
  }
  const where: Prisma.VacancyWhereInput = {
    tenantId: tenant.id,
    status: "OPEN",
    ...(q.length > 0
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  if (cursorId) {
    const cursorRow = await db.vacancy.findFirst({
      where: { id: cursorId, tenantId: tenant.id, status: "OPEN" },
      select: { id: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
  }
  const rows = await db.vacancy.findMany({
    where,
    select: PUBLIC_VACANCY_SELECT,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor =
    hasMore && page.length > 0 ? page[page.length - 1].id : null;
  return { data: page.map(toPublicVacancyView), nextCursor };
}
export async function getPublicVacancy(
  tenantCode: string,
  vacancyId: string,
  tx?: Prisma.TransactionClient,
): Promise<PublicVacancyView> {
  const tenant = await resolvePublicTenant(tenantCode, tx);
  if (typeof vacancyId !== "string" || vacancyId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      vacancyId: "must_not_be_empty",
    });
  }
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const row = await db.vacancy.findFirst({
    where: { id: vacancyId.trim(), tenantId: tenant.id, status: "OPEN" },
    select: PUBLIC_VACANCY_SELECT,
  });
  if (!row) throw domainError("NOT_FOUND");
  return toPublicVacancyView(row);
}
