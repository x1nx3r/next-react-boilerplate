import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import type {
  CompanyOption,
  OrgUnitRef,
  OrgUnitStatusValue,
  OrgUnitTypeValue,
} from "./types";

/** Companies the actor may create organization units in. */
export async function listOrganizationCompanies(
  actor: ActorContext,
): Promise<CompanyOption[]> {
  if (!can(actor, "hris.org.manage") || actor.companyIds.length === 0) {
    return [];
  }
  return prisma.company.findMany({
    where: { tenantId: actor.tenantId, id: { in: actor.companyIds } },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

/** Flat unit references used to build parent selects and annotate the tree. */
export async function listOrganizationUnitRefs(
  actor: ActorContext,
): Promise<OrgUnitRef[]> {
  if (!can(actor, "hris.org.read") || actor.companyIds.length === 0) {
    return [];
  }
  const units = await prisma.organizationUnit.findMany({
    where: { tenantId: actor.tenantId, companyId: { in: actor.companyIds } },
    select: {
      id: true,
      companyId: true,
      parentId: true,
      type: true,
      name: true,
      code: true,
      status: true,
    },
    orderBy: [{ code: "asc" }, { name: "asc" }],
  });
  return units.map((unit) => ({
    ...unit,
    type: unit.type as OrgUnitTypeValue,
    status: unit.status as OrgUnitStatusValue,
  }));
}
