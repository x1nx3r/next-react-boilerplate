import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import { getDefaultPipeline, getHiringSources } from "@/lib/hiring/config";
import {
  normalizeHiringSources,
  normalizeScorecardConfig,
} from "@/lib/hiring/state";
import type {
  CompanyOption,
  EmploymentTypeOption,
  HiringEmployeeOption,
  OrgUnitOption,
  PositionOption,
  StageOption,
} from "./types";

const HIRING_TOKENS = [
  "hris.hiring.vacancy.read",
  "hris.hiring.vacancy.edit",
  "hris.hiring.config.manage",
  "hris.hiring.candidate.read",
  "hris.hiring.application.manage",
  "hris.hiring.scorecard.submit",
  "hris.hiring.offer.manage",
  "hris.hiring.convert",
  "hris.hiring.portal.manage",
] as const;

function hasAnyHiringToken(actor: ActorContext): boolean {
  return HIRING_TOKENS.some((token) => can(actor, token));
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

/** Companies visible to a hiring reader for forms, filters and labels. */
export async function listHiringCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  const companyIds = companyIdsOf(actor);
  if (!hasAnyHiringToken(actor) || companyIds.length === 0) return [];
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: companyIds } },
    select: { id: true, code: true, name: true, timezone: true },
    orderBy: { code: "asc" },
  });
}

export async function listHiringPositions(
  actor: ActorContext,
): Promise<PositionOption[]> {
  const allowed =
    can(actor, "hris.hiring.vacancy.edit") ||
    can(actor, "hris.hiring.vacancy.read");
  const companyIds = companyIdsOf(actor);
  if (!allowed) return [];
  const where: Prisma.PositionWhereInput = {
    tenantId: actor.tenantId,
    ...(companyIds.length > 0
      ? {
          OR: [{ companyId: null }, { companyId: { in: companyIds } }],
        }
      : { companyId: null }),
  };
  return prisma.position.findMany({
    where,
    select: { id: true, title: true, companyId: true, orgUnitId: true },
    orderBy: { title: "asc" },
    take: 200,
  });
}

export async function listHiringOrgUnits(
  actor: ActorContext,
): Promise<OrgUnitOption[]> {
  const companyIds = companyIdsOf(actor);
  if (!hasAnyHiringToken(actor) || companyIds.length === 0) return [];
  return prisma.organizationUnit.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: companyIds },
      status: "ACTIVE",
    },
    select: { id: true, name: true, companyId: true },
    orderBy: { name: "asc" },
    take: 500,
  });
}

export async function listHiringEmploymentTypes(
  actor: ActorContext,
): Promise<EmploymentTypeOption[]> {
  const allowed =
    can(actor, "hris.hiring.vacancy.edit") ||
    can(actor, "hris.hiring.vacancy.read") ||
    can(actor, "hris.hiring.convert");
  if (!allowed) return [];
  return prisma.masterValue.findMany({
    where: {
      tenantId: actor.tenantId,
      type: "EMPLOYMENT_TYPE",
      active: true,
    },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
    take: 200,
  });
}

export async function listHiringEmployees(
  actor: ActorContext,
  companyIds: readonly string[] = companyIdsOf(actor),
): Promise<HiringEmployeeOption[]> {
  const allowed =
    can(actor, "hris.hiring.vacancy.edit") ||
    can(actor, "hris.hiring.application.manage") ||
    can(actor, "hris.hiring.scorecard.submit");
  if (!allowed || companyIds.length === 0) return [];
  const rows = await prisma.employee.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: [...companyIds] },
      status: { in: ["ACTIVE", "PROBATION"] },
    },
    select: {
      id: true,
      employeeCode: true,
      person: { select: { legalName: true } },
    },
    orderBy: { employeeCode: "asc" },
    take: 500,
  });
  return rows.map((row) => ({ id: row.id, label: employeeLabel(row) }));
}

export async function listHiringEmployeeLabels(
  actor: ActorContext,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const unique = [
    ...new Set(ids.filter((id) => typeof id === "string" && id.length > 0)),
  ];
  if (unique.length === 0 || !hasAnyHiringToken(actor)) return {};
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

export async function listHiringSourcesForActor(
  actor: ActorContext,
): Promise<string[]> {
  if (!hasAnyHiringToken(actor)) return [];
  try {
    return await getHiringSources(actor.tenantId, null);
  } catch {
    return normalizeHiringSources(undefined);
  }
}

export async function listHiringDefaultPipeline(
  actor: ActorContext,
): Promise<StageOption[]> {
  if (!can(actor, "hris.hiring.vacancy.edit")) return [];
  try {
    const rows = await getDefaultPipeline(actor.tenantId);
    return rows.map((stage) => ({
      key: stage.key,
      label: stage.label,
      terminal: stage.terminal,
    }));
  } catch {
    return [];
  }
}

/**
 * Scorecard criteria for vacancies already returned by an authorized interview
 * or offer query. Scoped by tenant; the caller never supplies arbitrary ids
 * outside the authorized result set.
 */
export async function getVacancyScorecardCriteria(
  actor: ActorContext,
  vacancyIds: readonly string[],
): Promise<
  Record<
    string,
    Array<{ key: string; label: string; weight: number; maxScore: number }>
  >
> {
  const allowed =
    can(actor, "hris.hiring.candidate.read") ||
    can(actor, "hris.hiring.application.manage") ||
    can(actor, "hris.hiring.scorecard.submit") ||
    can(actor, "hris.hiring.offer.manage");
  const unique = [
    ...new Set(vacancyIds.filter((id) => typeof id === "string" && id)),
  ];
  if (!allowed || unique.length === 0) return {};
  const rows = await prisma.vacancy.findMany({
    where: { tenantId: actor.tenantId, id: { in: unique } },
    select: { id: true, scorecardConfig: true },
  });
  const result: Record<
    string,
    Array<{ key: string; label: string; weight: number; maxScore: number }>
  > = {};
  for (const row of rows) {
    try {
      result[row.id] = normalizeScorecardConfig(row.scorecardConfig);
    } catch {
      result[row.id] = [];
    }
  }
  return result;
}
