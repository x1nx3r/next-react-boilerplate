import "server-only";
import { getPlatformPrisma } from "@/lib/platform/db";
import { listDocuments } from "@/lib/documents/documents";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { assertEmployeeInScope, type ScopeDb } from "@/lib/identity/scope";
import { listEmployees } from "@/lib/people/employee-queries";
import { selectUsableCompanyOptions } from "@/lib/people/ui-record-helpers";
import { getConfig } from "@/lib/platform/config";

export type EmployeeDocumentView = {
  id: string;
  title: string | null;
  documentTypeCode: string;
  documentTypeName: string;
  sensitive: boolean;
  versionNumber: number | null;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  uploadedAt: string | null;
  createdAt: string;
  hasCurrentVersion: boolean;
};

type DocumentTypeOption = {
  id: string;
  code: string;
  name: string;
  sensitive: boolean;
};

type EventOption = { id: string; label: string };
type EventOrgUnitOption = EventOption & { companyId: string };
type EventPositionOption = EventOption & {
  companyId: string | null;
  tenantId: string;
};
type EventEmploymentTypeOption = EventOption & { tenantId: string };
type EventCompanyOption = EventOption & { tenantId: string };

export type EmploymentEventOptions = {
  positions: EventPositionOption[];
  orgUnits: EventOrgUnitOption[];
  managers: EventOption[];
  companies: EventCompanyOption[];
  employmentTypes: EventEmploymentTypeOption[];
};

export async function listEmployeeDocuments(
  actor: ActorContext,
  employeeId: string,
): Promise<EmployeeDocumentView[]> {
  if (!can(actor, "hris.document.read")) return [];
  const result = await listDocuments(actor, {
    entityType: "EMPLOYEE",
    entityId: employeeId,
    includeArchived: false,
    limit: 100,
  });
  return result.data.map((document) => ({
    id: document.id,
    title: document.title ?? null,
    documentTypeCode: document.documentType.code,
    documentTypeName: document.documentType.name,
    sensitive: document.documentType.sensitive,
    versionNumber: document.currentVersion?.versionNumber ?? null,
    fileName: document.currentVersion?.fileName ?? null,
    mimeType: document.currentVersion?.mimeType ?? null,
    sizeBytes: document.currentVersion?.sizeBytes ?? null,
    uploadedAt: document.currentVersion?.uploadedAt
      ? document.currentVersion.uploadedAt.toISOString()
      : null,
    createdAt: document.createdAt.toISOString(),
    hasCurrentVersion: Boolean(document.currentVersion),
  }));
}

export async function listDocumentTypeOptions(
  actor: ActorContext,
): Promise<DocumentTypeOption[]> {
  if (
    !can(actor, "hris.document.read") &&
    !can(actor, "hris.document.upload")
  ) {
    return [];
  }
  return getPlatformPrisma().documentType.findMany({
    where: { tenantId: actor.tenantId, active: true },
    select: { id: true, code: true, name: true, sensitive: true },
    orderBy: [{ name: "asc" }, { code: "asc" }],
  });
}

export async function listEmploymentEventOptions(
  actor: ActorContext,
  employeeId: string,
): Promise<EmploymentEventOptions> {
  const empty: EmploymentEventOptions = {
    positions: [],
    orgUnits: [],
    managers: [],
    companies: [],
    employmentTypes: [],
  };
  if (!can(actor, "hris.event.create")) return empty;
  const db = getPlatformPrisma();
  const baseCompanies =
    actor.companyIds.length > 0
      ? await db.company.findMany({
          where: { id: { in: actor.companyIds }, status: "ACTIVE" },
          select: { id: true, code: true, name: true, tenantId: true },
          orderBy: [{ code: "asc" }],
        })
      : [];
  const tenantIds = [
    ...new Set(baseCompanies.map((company) => company.tenantId)),
  ];
  const [positionRows, orgUnitRows, managers, employmentTypeRows] =
    await Promise.all([
      can(actor, "hris.position.read") &&
      actor.companyIds.length > 0 &&
      tenantIds.length > 0
        ? db.position.findMany({
            where: {
              tenantId: { in: tenantIds },
              status: "ACTIVE",
              OR: [
                { companyId: { in: actor.companyIds } },
                { companyId: null },
              ],
            },
            select: {
              id: true,
              title: true,
              companyId: true,
              tenantId: true,
            },
            orderBy: [{ title: "asc" }, { id: "asc" }],
          })
        : Promise.resolve([]),
      can(actor, "hris.org.read") &&
      actor.companyIds.length > 0 &&
      tenantIds.length > 0
        ? db.organizationUnit.findMany({
            where: {
              tenantId: { in: tenantIds },
              companyId: { in: actor.companyIds },
              status: "ACTIVE",
            },
            select: { id: true, name: true, code: true, companyId: true },
            orderBy: [{ code: "asc" }, { name: "asc" }],
          })
        : Promise.resolve([]),
      can(actor, "hris.employee.read")
        ? listEmployees(actor, { limit: 100, sort: "legalName:asc" }).then(
            (result) =>
              result.data
                .filter((row) => row.employeeId !== employeeId)
                .map((row) => ({
                  id: row.employeeId,
                  label: `${row.legalName ?? row.employeeCode ?? row.employeeId} (${row.employeeCode ?? "—"})`,
                })),
          )
        : Promise.resolve([]),
      can(actor, "hris.master.read") && tenantIds.length > 0
        ? db.masterValue.findMany({
            where: {
              tenantId: { in: tenantIds },
              type: "EMPLOYMENT_TYPE",
              active: true,
            },
            select: { id: true, name: true, code: true, tenantId: true },
            orderBy: [{ rank: "asc" }, { code: "asc" }],
          })
        : Promise.resolve([]),
    ]);
  const positions = positionRows.map((row) => ({
    id: row.id,
    label: row.title,
    companyId: row.companyId,
    tenantId: row.tenantId,
  }));
  const orgUnits = orgUnitRows.map((row) => ({
    id: row.id,
    label: `${row.name} (${row.code})`,
    companyId: row.companyId,
  }));
  const companies = selectUsableCompanyOptions(baseCompanies, {
    orgUnits: orgUnitRows,
    positions: positionRows,
    employmentTypes: employmentTypeRows,
  });
  const employmentTypes = employmentTypeRows.map((row) => ({
    id: row.id,
    label: `${row.name} (${row.code})`,
    tenantId: row.tenantId,
  }));
  return { positions, orgUnits, managers, companies, employmentTypes };
}

export async function getOnboardingActivationGateInfo(
  actor: ActorContext,
  employeeId: string,
): Promise<{ enabled: boolean; employmentStatus: string | null }> {
  requirePermission(actor, "hris.employee.read", {
    tenantId: actor.tenantId,
  });
  const db = getPlatformPrisma();
  await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: {
      status: true,
      companyId: true,
      employment: { select: { status: true, companyId: true } },
    },
  });
  if (!employee) return { enabled: false, employmentStatus: null };
  const companyId = employee.employment?.companyId ?? employee.companyId;
  const enabled = await getConfig<unknown>(
    actor.tenantId,
    companyId,
    "EMPLOYMENT",
    "onboarding_gate_activation",
  );
  return {
    enabled: enabled === true,
    employmentStatus: employee.employment?.status ?? employee.status,
  };
}
