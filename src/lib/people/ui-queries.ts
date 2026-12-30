import "server-only";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { maskPersonFields } from "@/lib/identity/mask";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";

export type DirectoryOrgUnitOption = {
  id: string;
  name: string;
  code: string;
};

export async function listDirectoryOrgUnits(
  actor: ActorContext,
): Promise<DirectoryOrgUnitOption[]> {
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor.tenantId,
  });
  const companyIds = actor.companyIds ?? [];
  if (companyIds.length === 0) return [];
  const units = await getPlatformPrisma().organizationUnit.findMany({
    where: { tenantId: actor.tenantId, companyId: { in: companyIds } },
    select: { id: true, name: true, code: true },
    orderBy: [{ code: "asc" }, { name: "asc" }],
  });
  return units;
}

const SELF_PERSON_FIELDS = [
  "legalName",
  "preferredName",
  "dateOfBirth",
  "gender",
  "religion",
  "personalEmail",
  "phone",
  "address",
  "maritalStatus",
  "dependents",
  "emergencyContact",
  "education",
  "photoDocumentId",
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
] as const;

export type SelfProfileSummary = {
  employeeId: string;
  person: Record<string, unknown>;
  employeeCode: string | null;
  companyId: string | null;
  orgUnitName: string | null;
  positionTitle: string | null;
  employmentTypeName: string | null;
  status: string | null;
  startDate: Date | null;
  endDate: Date | null;
  maskedFields: string[];
};

/**
 * Reads the caller's own employee record through the shared scope resolver
 * and maskPersonFields, so self-service uses the same masking rules as the
 * directory and detail queries without requiring hris.employee.read.
 */
export async function getSelfProfileSummary(
  actor: ActorContext,
): Promise<SelfProfileSummary | null> {
  requirePermission(actor, "hris.self.read", {
    tenantId: actor.tenantId,
  });
  const db = getPlatformPrisma();
  const scopeDb = db as unknown as ScopeDb;
  const actorEmployeeId = await resolveActorEmployeeId(actor, scopeDb);
  if (!actorEmployeeId) return null;
  const employee = await db.employee.findFirst({
    where: { id: actorEmployeeId, tenantId: actor.tenantId },
    include: {
      person: true,
      employment: {
        include: { orgUnit: true, position: true, employmentType: true },
      },
    },
  });
  if (!employee) return null;
  const personRecord = employee.person as unknown as Record<string, unknown>;
  const source: Record<string, unknown> = {};
  for (const field of SELF_PERSON_FIELDS) {
    source[field] = personRecord[field] ?? null;
  }
  source.employeeCode = employee.employeeCode;
  source.companyId = employee.companyId;
  source.orgUnitId = employee.employment?.orgUnitId ?? null;
  source.positionId = employee.employment?.positionId ?? null;
  source.status = employee.status;
  const masked = maskPersonFields(source, actor, {
    subjectEmployeeId: employee.id,
    actorEmployeeId,
    isSelf: true,
    isHr: can(actor, "hris.employee.update"),
  });
  const data = masked.data as Record<string, unknown>;
  const person: Record<string, unknown> = {};
  for (const field of SELF_PERSON_FIELDS) {
    person[field] = data[field] ?? null;
  }
  return {
    employeeId: employee.id,
    person,
    employeeCode: (data.employeeCode as string | null) ?? null,
    companyId: (data.companyId as string | null) ?? null,
    orgUnitName: employee.employment?.orgUnit?.name ?? null,
    positionTitle: employee.employment?.position?.title ?? null,
    employmentTypeName: employee.employment?.employmentType?.name ?? null,
    status: (data.status as string | null) ?? null,
    startDate: employee.employment?.startDate ?? null,
    endDate: employee.employment?.endDate ?? null,
    maskedFields: masked.maskedFields,
  };
}
