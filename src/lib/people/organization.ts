import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { assertTenant, requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { domainError } from "@/lib/platform/errors";
import {
  assertActorWritable,
  createOrgUnitSchema,
  isUniqueViolation,
  parseWithSchema,
  peopleError,
  requireActorIdentity,
  updateOrgUnitSchema,
  withOptionalTransaction,
  type CreateOrgUnitInput,
  type UpdateOrgUnitInput,
} from "./org-schemas";

export type OrgUnitEdge = { id: string; parentId: string | null };

const DEFAULT_MAX_ORG_DEPTH = 5;

type OrgUnitRecord = {
  id: string;
  tenantId: string;
  companyId: string;
  parentId: string | null;
  type: string;
  name: string;
  code: string;
  status: string;
};

function serializeOrgUnit(unit: OrgUnitRecord) {
  return {
    orgUnitId: unit.id,
    companyId: unit.companyId,
    parentId: unit.parentId,
    type: unit.type,
    name: unit.name,
    code: unit.code,
    status: unit.status,
  };
}

/**
 * Walks the ancestor chain of the proposed parent. Returns true when the
 * proposed parent is the unit itself, a descendant of it, or sits on an
 * already-cyclic chain.
 */
export function wouldCreateCycle(
  unitId: string,
  newParentId: string | null,
  edges: readonly OrgUnitEdge[],
): boolean {
  if (!newParentId) return false;
  if (newParentId === unitId) return true;
  const parentById = new Map(edges.map((unit) => [unit.id, unit.parentId]));
  const seen = new Set<string>();
  let current: string | null | undefined = newParentId;
  while (current) {
    if (current === unitId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    current = parentById.get(current) ?? null;
  }
  return false;
}

/** Root depth is 1; unknown units return 0. */
export function computeUnitDepth(
  unitId: string,
  edges: readonly OrgUnitEdge[],
): number {
  const parentById = new Map(edges.map((unit) => [unit.id, unit.parentId]));
  if (!parentById.has(unitId)) return 0;
  let depth = 1;
  let current = parentById.get(unitId) ?? null;
  const seen = new Set<string>([unitId]);
  while (current) {
    if (seen.has(current)) return depth;
    seen.add(current);
    depth += 1;
    current = parentById.get(current) ?? null;
  }
  return depth;
}

/** Longest number of edges below the unit; a leaf has height 0. */
export function computeSubtreeHeight(
  unitId: string,
  edges: readonly OrgUnitEdge[],
): number {
  const childrenByParent = new Map<string, string[]>();
  for (const unit of edges) {
    if (!unit.parentId) continue;
    const children = childrenByParent.get(unit.parentId);
    if (children) children.push(unit.id);
    else childrenByParent.set(unit.parentId, [unit.id]);
  }
  const seen = new Set<string>([unitId]);
  let frontier: string[] = [unitId];
  let height = 0;
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const child of childrenByParent.get(id) ?? []) {
        if (seen.has(child)) continue;
        seen.add(child);
        next.push(child);
      }
    }
    if (next.length > 0) height += 1;
    frontier = next;
  }
  return height;
}

async function resolveMaxOrgDepth(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
): Promise<number> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "ORGANIZATION",
    "max_org_depth",
    db,
  );
  if (typeof value === "number" && Number.isFinite(value) && value >= 1) {
    return Math.floor(value);
  }
  return DEFAULT_MAX_ORG_DEPTH;
}

async function loadCompanyEdges(
  db: Prisma.TransactionClient,
  tenantId: string,
  companyId: string,
): Promise<OrgUnitEdge[]> {
  return db.organizationUnit.findMany({
    where: { tenantId, companyId },
    select: { id: true, parentId: true },
  });
}

export async function createOrgUnit(
  actor: ActorContext,
  input: CreateOrgUnitInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  const data = parseWithSchema(createOrgUnitSchema, input);
  const companyId = data.companyId;
  const parentId = data.parentId ?? null;
  requirePermission(actor, "hris.org.manage", {
    tenantId: actor.tenantId,
    companyId,
  });
  const run = async (db: Prisma.TransactionClient) => {
    const company = await db.company.findFirst({
      where: { id: companyId, tenantId: actor.tenantId },
      select: { id: true },
    });
    if (!company) {
      throw domainError("TENANT_SCOPE_VIOLATION", {
        companyId: "not_in_tenant",
      });
    }
    const duplicate = await db.organizationUnit.findUnique({
      where: {
        tenantId_companyId_code: {
          tenantId: actor.tenantId,
          companyId,
          code: data.code,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw peopleError("ORG_UNIT_CODE_CONFLICT", 409, {
        code: "already_exists",
      });
    }
    const edges = await loadCompanyEdges(db, actor.tenantId, companyId);
    let depth = 1;
    if (parentId) {
      const parent = await db.organizationUnit.findFirst({
        where: { id: parentId, tenantId: actor.tenantId, companyId },
        select: { id: true },
      });
      if (!parent) {
        throw domainError("VALIDATION_FAILED", {
          parentId: "invalid_parent",
        });
      }
      depth = computeUnitDepth(parentId, edges) + 1;
    }
    const maxDepth = await resolveMaxOrgDepth(db, actor.tenantId, companyId);
    if (depth > maxDepth) {
      throw peopleError("ORG_DEPTH_EXCEEDED", 422, {
        parentId: "max_org_depth_exceeded",
      });
    }
    try {
      const created = await db.organizationUnit.create({
        data: {
          tenantId: actor.tenantId,
          companyId,
          parentId,
          type: data.type,
          name: data.name,
          code: data.code,
          status: "ACTIVE",
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId,
        action: "ORG_UNIT_CREATED",
        entityType: "OrganizationUnit",
        entityId: created.id,
        after: serializeOrgUnit(created),
      });
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw peopleError("ORG_UNIT_CODE_CONFLICT", 409, {
          code: "already_exists",
        });
      }
      throw error;
    }
  };
  return withOptionalTransaction(tx, run);
}

export async function updateOrgUnit(
  actor: ActorContext,
  unitId: string,
  patch: UpdateOrgUnitInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  if (typeof unitId !== "string" || unitId.length === 0) {
    throw domainError("VALIDATION_FAILED", { unitId: "must_not_be_empty" });
  }
  const data = parseWithSchema(updateOrgUnitSchema, patch);
  if (Object.keys(data).length === 0) {
    throw domainError("VALIDATION_FAILED", { input: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const existing = await db.organizationUnit.findUnique({
      where: { id: unitId },
    });
    if (!existing) {
      throw domainError("NOT_FOUND", { unitId: "not_found" });
    }
    assertTenant(actor, existing.tenantId);
    requirePermission(actor, "hris.org.manage", {
      tenantId: existing.tenantId,
      companyId: existing.companyId,
    });
    if (data.code !== undefined && data.code !== existing.code) {
      const duplicate = await db.organizationUnit.findUnique({
        where: {
          tenantId_companyId_code: {
            tenantId: existing.tenantId,
            companyId: existing.companyId,
            code: data.code,
          },
        },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== existing.id) {
        throw peopleError("ORG_UNIT_CODE_CONFLICT", 409, {
          code: "already_exists",
        });
      }
    }
    const nextParentId =
      data.parentId !== undefined ? data.parentId : existing.parentId;
    const reparented =
      data.parentId !== undefined && data.parentId !== existing.parentId;
    if (reparented) {
      const edges = await loadCompanyEdges(
        db,
        existing.tenantId,
        existing.companyId,
      );
      if (nextParentId) {
        const parent = await db.organizationUnit.findFirst({
          where: {
            id: nextParentId,
            tenantId: existing.tenantId,
            companyId: existing.companyId,
          },
          select: { id: true },
        });
        if (!parent) {
          throw domainError("VALIDATION_FAILED", {
            parentId: "invalid_parent",
          });
        }
        if (wouldCreateCycle(existing.id, nextParentId, edges)) {
          throw peopleError("ORG_CYCLE_DETECTED", 409, {
            parentId: "cycle_detected",
          });
        }
      }
      const maxDepth = await resolveMaxOrgDepth(
        db,
        existing.tenantId,
        existing.companyId,
      );
      const nextDepth = nextParentId
        ? computeUnitDepth(nextParentId, edges) + 1
        : 1;
      const height = computeSubtreeHeight(existing.id, edges);
      if (nextDepth + height > maxDepth) {
        throw peopleError("ORG_DEPTH_EXCEEDED", 422, {
          parentId: "max_org_depth_exceeded",
        });
      }
    }
    try {
      const updated = await db.organizationUnit.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.type !== undefined ? { type: data.type } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: existing.tenantId,
        companyId: existing.companyId,
        action: "ORG_UNIT_UPDATED",
        entityType: "OrganizationUnit",
        entityId: existing.id,
        before: serializeOrgUnit(existing),
        after: serializeOrgUnit(updated),
      });
      return updated;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw peopleError("ORG_UNIT_CODE_CONFLICT", 409, {
          code: "already_exists",
        });
      }
      throw error;
    }
  };
  return withOptionalTransaction(tx, run);
}
