import "server-only";
import { getPlatformPrisma } from "@/lib/platform/db";
import { listDocuments } from "@/lib/documents/documents";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import { listEmployees } from "@/lib/people/employee-queries";
import { listMasterValues, listPositions } from "@/lib/people/org-queries";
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

export type EmploymentEventOptions = {
  positions: EventOption[];
  orgUnits: EventOrgUnitOption[];
  managers: EventOption[];
  companies: EventOption[];
  employmentTypes: EventOption[];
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
  const [positions, orgUnits, managers, companies, employmentTypes] =
    await Promise.all([
      can(actor, "hris.position.read")
        ? listPositions(actor).then((rows) =>
            rows
              .filter((row) => row.status === "ACTIVE")
              .map((row) => ({ id: row.positionId, label: row.title })),
          )
        : Promise.resolve([]),
      can(actor, "hris.org.read") && actor.companyIds.length > 0
        ? db.organizationUnit
            .findMany({
              where: {
                tenantId: actor.tenantId,
                companyId: { in: actor.companyIds },
                status: "ACTIVE",
              },
              select: { id: true, name: true, code: true, companyId: true },
              orderBy: [{ code: "asc" }, { name: "asc" }],
            })
            .then((rows) =>
              rows.map((row) => ({
                id: row.id,
                label: `${row.name} (${row.code})`,
                companyId: row.companyId,
              })),
            )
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
      actor.companyIds.length > 0
        ? db.company
            .findMany({
              where: { id: { in: actor.companyIds } },
              select: { id: true, code: true, name: true },
              orderBy: [{ code: "asc" }],
            })
            .then((rows) =>
              rows.map((row) => ({
                id: row.id,
                label: `${row.code} · ${row.name}`,
              })),
            )
        : Promise.resolve([]),
      can(actor, "hris.master.read")
        ? listMasterValues(actor, {
            type: "EMPLOYMENT_TYPE",
            active: true,
          }).then((rows) =>
            rows.map((row) => ({
              id: row.id,
              label: `${row.name} (${row.code})`,
            })),
          )
        : Promise.resolve([]),
    ]);
  return { positions, orgUnits, managers, companies, employmentTypes };
}

export async function isOnboardingActivationGateEnabled(
  tenantId: string,
  companyId: string | null,
): Promise<boolean> {
  const value = await getConfig<unknown>(
    tenantId,
    companyId,
    "EMPLOYMENT",
    "onboarding_gate_activation",
  );
  return value === true;
}
