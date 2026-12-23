import type {
  MasterValue,
  Prisma,
  ReportingAssignment,
} from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  collectOrgSubtreeIds,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  MASTER_TYPES,
  ORG_UNIT_TYPES,
  POSITION_STATUSES,
  requireActorIdentity,
  type MasterTypeValue,
  type OrgUnitTypeValue,
} from "./org-schemas";

export type OrgTreeInputUnit = {
  id: string;
  parentId: string | null;
  type: string;
  name: string;
  code: string;
  status: string;
};

export type OrgTreeNode = {
  orgUnitId: string;
  type: OrgUnitTypeValue;
  name: string;
  code: string;
  status: string;
  occupancyCount: number;
  children: OrgTreeNode[];
};

export type OrgTreeFilter = {
  rootUnitId?: string;
  type?: string;
};

export type PositionSummary = {
  positionId: string;
  title: string;
  companyId: string | null;
  orgUnitId: string | null;
  jobFamilyId: string | null;
  levelId: string | null;
  gradeId: string | null;
  status: string;
  occupancyCount: number;
};

export type PositionFilter = {
  companyId?: string;
  orgUnitId?: string;
  status?: string;
};

export type MasterValueFilter = {
  type?: string;
  active?: boolean;
};

function sortTree(nodes: OrgTreeNode[]): void {
  nodes.sort(
    (a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name),
  );
  for (const node of nodes) sortTree(node.children);
}

/**
 * Pure assembly of a nested org tree from flat units. Units whose parent is
 * missing (for example after a type filter) become roots so nothing is lost.
 */
export function buildOrgTree(
  units: readonly OrgTreeInputUnit[],
  occupancyByUnit: ReadonlyMap<string, number>,
): OrgTreeNode[] {
  const nodes = new Map<string, OrgTreeNode>();
  for (const unit of units) {
    nodes.set(unit.id, {
      orgUnitId: unit.id,
      type: unit.type as OrgUnitTypeValue,
      name: unit.name,
      code: unit.code,
      status: unit.status,
      occupancyCount: occupancyByUnit.get(unit.id) ?? 0,
      children: [],
    });
  }
  const roots: OrgTreeNode[] = [];
  for (const unit of units) {
    const node = nodes.get(unit.id);
    if (!node) continue;
    const parent = unit.parentId ? nodes.get(unit.parentId) : undefined;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  sortTree(roots);
  return roots;
}

function readDb(tx?: Prisma.TransactionClient): Prisma.TransactionClient {
  return tx ?? (getPlatformPrisma() as unknown as Prisma.TransactionClient);
}

export async function getOrgTree(
  actor: ActorContext,
  filters: OrgTreeFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<OrgTreeNode[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.org.read", {
    tenantId: actor.tenantId,
  });
  const typeFilter = filters.type;
  if (
    typeFilter !== undefined &&
    !(ORG_UNIT_TYPES as readonly string[]).includes(typeFilter)
  ) {
    throw domainError("VALIDATION_FAILED", { type: "invalid_value" });
  }
  const companyIds = actor.companyIds ?? [];
  if (companyIds.length === 0) return [];
  const db = readDb(tx);
  const allUnits = await db.organizationUnit.findMany({
    where: {
      tenantId: actor.tenantId,
      companyId: { in: companyIds },
    },
    select: {
      id: true,
      parentId: true,
      type: true,
      name: true,
      code: true,
      status: true,
    },
    orderBy: [{ code: "asc" }],
  });
  let units = allUnits;
  if (filters.rootUnitId) {
    const rootExists = allUnits.some((unit) => unit.id === filters.rootUnitId);
    if (!rootExists) {
      throw domainError("NOT_FOUND", { rootUnitId: "not_found" });
    }
    const subtree = new Set(
      collectOrgSubtreeIds(
        filters.rootUnitId,
        allUnits.map((unit) => ({ id: unit.id, parentId: unit.parentId })),
      ),
    );
    units = allUnits.filter((unit) => subtree.has(unit.id));
  }
  if (typeFilter) {
    units = units.filter((unit) => unit.type === typeFilter);
  }
  if (units.length === 0) return [];
  const unitIds = units.map((unit) => unit.id);
  const employments = await db.employment.findMany({
    where: {
      tenantId: actor.tenantId,
      orgUnitId: { in: unitIds },
      status: { notIn: ["TERMINATED", "ARCHIVED"] },
    },
    select: { orgUnitId: true },
  });
  const occupancy = new Map<string, number>();
  for (const employment of employments) {
    if (!employment.orgUnitId) continue;
    occupancy.set(
      employment.orgUnitId,
      (occupancy.get(employment.orgUnitId) ?? 0) + 1,
    );
  }
  return buildOrgTree(units, occupancy);
}

export async function listPositions(
  actor: ActorContext,
  filters: PositionFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<PositionSummary[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.position.read", {
    tenantId: actor.tenantId,
  });
  if (filters.companyId) {
    requirePermission(actor, "hris.position.read", {
      tenantId: actor.tenantId,
      companyId: filters.companyId,
    });
  }
  if (
    filters.status !== undefined &&
    !(POSITION_STATUSES as readonly string[]).includes(filters.status)
  ) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_value" });
  }
  const companyScope = filters.companyId
    ? [filters.companyId]
    : (actor.companyIds ?? []);
  if (companyScope.length === 0) return [];
  const where: Prisma.PositionWhereInput = {
    tenantId: actor.tenantId,
    ...(filters.companyId
      ? { companyId: filters.companyId }
      : {
          OR: [{ companyId: { in: companyScope } }, { companyId: null }],
        }),
    ...(filters.orgUnitId ? { orgUnitId: filters.orgUnitId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const db = readDb(tx);
  const positions = await db.position.findMany({
    where,
    orderBy: [{ id: "asc" }],
  });
  if (positions.length === 0) return [];
  const employments = await db.employment.findMany({
    where: {
      tenantId: actor.tenantId,
      positionId: { in: positions.map((position) => position.id) },
      status: { notIn: ["TERMINATED", "ARCHIVED"] },
    },
    select: { positionId: true },
  });
  const occupancy = new Map<string, number>();
  for (const employment of employments) {
    if (!employment.positionId) continue;
    occupancy.set(
      employment.positionId,
      (occupancy.get(employment.positionId) ?? 0) + 1,
    );
  }
  return positions.map((position) => ({
    positionId: position.id,
    title: position.title,
    companyId: position.companyId,
    orgUnitId: position.orgUnitId,
    jobFamilyId: position.jobFamilyId,
    levelId: position.levelId,
    gradeId: position.gradeId,
    status: position.status,
    occupancyCount: occupancy.get(position.id) ?? 0,
  }));
}

export async function listMasterValues(
  actor: ActorContext,
  filters: MasterValueFilter = {},
  tx?: Prisma.TransactionClient,
): Promise<MasterValue[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.master.read", {
    tenantId: actor.tenantId,
  });
  if (!filters.type) {
    throw domainError("VALIDATION_FAILED", { type: "must_not_be_empty" });
  }
  if (!(MASTER_TYPES as readonly string[]).includes(filters.type)) {
    throw domainError("VALIDATION_FAILED", { type: "invalid_value" });
  }
  const where: Prisma.MasterValueWhereInput = {
    tenantId: actor.tenantId,
    type: filters.type as MasterTypeValue,
    ...(filters.active !== undefined ? { active: filters.active } : {}),
  };
  return readDb(tx).masterValue.findMany({
    where,
    orderBy: [{ rank: "asc" }, { code: "asc" }],
  });
}

export async function listReportingAssignments(
  actor: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
): Promise<ReportingAssignment[]> {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor.tenantId,
  });
  if (typeof employeeId !== "string" || employeeId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "must_not_be_empty",
    });
  }
  const db = readDb(tx);
  await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { id: true },
  });
  if (!employee) {
    throw domainError("NOT_FOUND", { employeeId: "not_found" });
  }
  return db.reportingAssignment.findMany({
    where: { tenantId: actor.tenantId, employeeId },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
  });
}
