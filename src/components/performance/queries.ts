import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, can } from "@/lib/identity/authorize";
import {
  employeeScopeWhere,
  resolveActorEmployeeId,
} from "@/lib/identity/scope";
import { isValidPopulationFilter } from "@/lib/performance/calc";
import { listCycles } from "@/lib/performance/queries";
import { parseScoreRecords } from "./helpers";
import type {
  CompanyOption,
  CycleParticipant,
  EmployeeOption,
  JobFamilyLabel,
  PeerAssignmentView,
  PerformanceCycleView,
  PositionOption,
} from "./types";

const PERFORMANCE_TOKENS = [
  "hris.performance.cycle.read",
  "hris.performance.cycle.manage",
  "hris.performance.goal.manage",
  "hris.performance.assessment.self",
  "hris.performance.assessment.manager",
  "hris.performance.assessment.peer",
  "hris.performance.calibrate",
  "hris.competency.framework.manage",
  "hris.competency.mapping.manage",
  "hris.competency.gap.read",
  "hris.developmentplan.manage",
  "hris.careerpath.manage",
] as const;

function hasAnyPerformanceToken(actor: ActorContext): boolean {
  return PERFORMANCE_TOKENS.some((token) => can(actor, token));
}

function companyIdsOf(actor: ActorContext): string[] {
  return (actor.companyIds ?? []).filter(Boolean);
}

function employeeLabel(employee: {
  employeeCode: string;
  person: { legalName: string };
}): string {
  return `${employee.employeeCode} — ${employee.person.legalName}`;
}

/** Companies visible to a performance reader/manager for forms and labels. */
export async function listPerformanceCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  const allowed =
    can(actor, "hris.performance.cycle.read") ||
    can(actor, "hris.performance.cycle.manage") ||
    can(actor, "hris.performance.calibrate") ||
    can(actor, "hris.careerpath.manage");
  const companyIds = companyIdsOf(actor);
  if (!allowed || companyIds.length === 0) return [];
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: companyIds } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

/** Employees inside the actor's scope, labelled for performance selects. */
export async function listPerformanceEmployeeOptions(
  actor: ActorContext,
  filters: { companyId?: string; excludeId?: string; limit?: number } = {},
): Promise<EmployeeOption[]> {
  if (!hasAnyPerformanceToken(actor)) return [];
  if (filters.companyId && !companyIdsOf(actor).includes(filters.companyId)) {
    return [];
  }
  const scope = await employeeScopeWhere(actor);
  const where: Prisma.EmployeeWhereInput = {
    AND: [
      {
        tenantId: actor.tenantId,
        ...(filters.companyId ? { companyId: filters.companyId } : {}),
        ...(filters.excludeId ? { id: { not: filters.excludeId } } : {}),
      },
      scope,
    ],
  };
  const requestedLimit = filters.limit ?? 200;
  const take = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 2000)
    : 200;
  const rows = await prisma.employee.findMany({
    where,
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
    orderBy: { employeeCode: "asc" },
    take,
  });
  return rows.map((row) => ({ id: row.id, label: employeeLabel(row) }));
}

/** The signed-in actor's own employee record, resolved from session email. */
export async function getPerformanceSelfEmployee(
  actor: ActorContext,
): Promise<EmployeeOption | null> {
  if (!hasAnyPerformanceToken(actor)) return null;
  const employeeId = await resolveActorEmployeeId(actor);
  if (!employeeId) return null;
  const row = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
  });
  return row ? { id: row.id, label: employeeLabel(row) } : null;
}

/** Labels for employee ids already returned by a scoped performance query. */
export async function listPerformanceEmployeeLabels(
  actor: ActorContext,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id))];
  if (unique.length === 0 || !hasAnyPerformanceToken(actor)) return {};
  const rows = await prisma.employee.findMany({
    where: { tenantId: actor.tenantId, id: { in: unique } },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
  });
  const labels: Record<string, string> = {};
  for (const row of rows) labels[row.id] = employeeLabel(row);
  return labels;
}

export async function listPerformanceCycles(
  actor: ActorContext,
  options: { includeDraft?: boolean; status?: string } = {},
): Promise<PerformanceCycleView[]> {
  const page = await listCycles(actor, { limit: 100 });
  return page.data.filter((cycle) => {
    if (!options.includeDraft && cycle.status === "DRAFT") return false;
    if (options.status && cycle.status !== options.status) return false;
    return true;
  }) as PerformanceCycleView[];
}

/** Resolves the current participants for a cycle from its population filter. */
export async function listCycleParticipants(
  actor: ActorContext,
  cycle: PerformanceCycleView,
): Promise<CycleParticipant[]> {
  const resource = { tenantId: actor.tenantId, companyId: cycle.companyId };
  const allowed =
    can(actor, "hris.performance.cycle.manage", resource) ||
    can(actor, "hris.performance.calibrate", resource);
  if (!allowed) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Cycle participants are restricted to HRD and calibrators.",
    );
  }
  const actorCompanyIds = companyIdsOf(actor);
  const population = isValidPopulationFilter(cycle.population)
    ? cycle.population
    : null;
  const requestedCompanyIds = [
    ...new Set([
      ...(population?.companyId ? [population.companyId] : []),
      ...(population?.companyIds ?? []),
      ...(population && (population.companyId || population.companyIds)
        ? []
        : [cycle.companyId]),
    ]),
  ];
  for (const companyId of requestedCompanyIds) {
    if (!actorCompanyIds.includes(companyId)) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Population selects a company outside the actor's scope.",
      );
    }
  }
  const employmentFilter: Prisma.EmploymentWhereInput = {};
  if (population?.orgUnitIds) {
    employmentFilter.orgUnitId = { in: population.orgUnitIds };
  }
  if (population?.employmentTypeIds) {
    employmentFilter.employmentTypeId = {
      in: population.employmentTypeIds,
    };
  }
  const hasEmploymentFilter = Object.keys(employmentFilter).length > 0;
  const employees = await prisma.employee.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: requestedCompanyIds },
      status: { in: ["ACTIVE", "PROBATION", "NOTICE_PERIOD"] },
      ...(hasEmploymentFilter ? { employment: { is: employmentFilter } } : {}),
    },
    select: {
      id: true,
      employeeCode: true,
      status: true,
      person: { select: { legalName: true } },
      employment: {
        select: { position: { select: { title: true } } },
      },
    },
    orderBy: { employeeCode: "asc" },
    take: 500,
  });
  return employees.map((employee) => ({
    id: employee.id,
    label: employeeLabel(employee),
    status: employee.status,
    positionTitle: employee.employment?.position?.title ?? null,
  }));
}

/**
 * Peer review assignments for the signed-in reviewer only. Visibility is keyed
 * on reviewerEmployeeId = the actor's employee record, never on a client id.
 */
export async function listPeerAssignments(
  actor: ActorContext,
): Promise<PeerAssignmentView[]> {
  if (!can(actor, "hris.performance.assessment.peer")) return [];
  const actorEmployeeId = await resolveActorEmployeeId(actor);
  if (!actorEmployeeId) return [];
  const rows = await prisma.performanceReview.findMany({
    where: {
      tenantId: actor.tenantId,
      reviewType: "PEER",
      reviewerEmployeeId: actorEmployeeId,
    },
    select: {
      id: true,
      cycleId: true,
      employeeId: true,
      status: true,
      scores: true,
      comments: true,
      cycle: { select: { name: true, status: true, ratingScale: true } },
      employee: {
        select: {
          employeeCode: true,
          person: { select: { legalName: true } },
        },
      },
    },
    orderBy: { id: "asc" },
    take: 50,
  });
  const results: PeerAssignmentView[] = [];
  for (const row of rows) {
    const goals = await prisma.goal.findMany({
      where: {
        tenantId: actor.tenantId,
        cycleId: row.cycleId,
        employeeId: row.employeeId,
        status: { not: "CLOSED" },
      },
      select: { id: true, title: true, unit: true, weight: true },
      orderBy: { id: "asc" },
    });
    results.push({
      reviewId: row.id,
      cycleId: row.cycleId,
      cycleName: row.cycle.name,
      cycleStatus: row.cycle.status,
      ratingScale: row.cycle.ratingScale,
      status: row.status,
      subjectId: row.employeeId,
      subjectLabel: employeeLabel(row.employee),
      goals: goals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        unit: goal.unit,
        weight: Number(goal.weight),
        targetValue: null,
      })),
      scores: parseScoreRecords(row.scores).map((record) => ({
        ...record,
        criterionId: record.criterionId,
      })),
      comments: row.comments,
    });
  }
  return results;
}

/** Positions for competency mapping and career path forms. */
export async function listPerformancePositions(
  actor: ActorContext,
): Promise<PositionOption[]> {
  const allowed =
    can(actor, "hris.competency.mapping.manage") ||
    can(actor, "hris.careerpath.manage");
  const companyIds = companyIdsOf(actor);
  if (!allowed || companyIds.length === 0) return [];
  return prisma.position.findMany({
    where: {
      tenantId: actor.tenantId,
      OR: [{ companyId: null }, { companyId: { in: companyIds } }],
    },
    select: { id: true, title: true, companyId: true },
    orderBy: { title: "asc" },
    take: 200,
  });
}

export async function listPerformanceJobFamilies(
  actor: ActorContext,
): Promise<JobFamilyLabel[]> {
  if (!can(actor, "hris.careerpath.manage")) return [];
  return prisma.masterValue.findMany({
    where: { tenantId: actor.tenantId, type: "JOB_FAMILY", active: true },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
    take: 200,
  });
}

export async function listJobFamilyLabels(
  actor: ActorContext,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const allowed =
    can(actor, "hris.careerpath.manage") ||
    can(actor, "hris.performance.cycle.read");
  const unique = [...new Set(ids.filter(Boolean))];
  if (!allowed || unique.length === 0) return {};
  const rows = await prisma.masterValue.findMany({
    where: {
      tenantId: actor.tenantId,
      type: "JOB_FAMILY",
      id: { in: unique },
    },
    select: { id: true, code: true, name: true },
  });
  const labels: Record<string, string> = {};
  for (const row of rows) labels[row.id] = `${row.code} — ${row.name}`;
  return labels;
}

export async function listPositionLabels(
  actor: ActorContext,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const allowed =
    can(actor, "hris.careerpath.manage") ||
    can(actor, "hris.performance.cycle.read") ||
    can(actor, "hris.competency.mapping.manage");
  const unique = [...new Set(ids.filter(Boolean))];
  if (!allowed || unique.length === 0) return {};
  const rows = await prisma.position.findMany({
    where: { tenantId: actor.tenantId, id: { in: unique } },
    select: { id: true, title: true },
  });
  const labels: Record<string, string> = {};
  for (const row of rows) labels[row.id] = row.title;
  return labels;
}
