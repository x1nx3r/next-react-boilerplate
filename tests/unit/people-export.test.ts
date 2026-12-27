import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext, ActorScope } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getStorage } from "@/lib/documents/storage";
import { invalidateConfigCache } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  downloadExportJob,
  listExportJobs,
  requestEmployeeExport,
  runExportExpireJob,
  runExportProcessJob,
} from "@/lib/people/export";
import {
  readXlsxMetadata,
  readXlsxSheetRecords,
  xlsxDocumentText,
} from "./xlsx-test-helper";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const uploadDir = mkdtempSync(path.join(os.tmpdir(), "hris-people-export-"));
process.env.UPLOAD_DIR = uploadDir;
const DB_TEST_TIMEOUT = 25_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
const NOW = new Date("2026-06-01T10:00:00.000Z");
let groupId: string;
let tenantId: string;
let companyId: string;
let orgUnitId: string;
let positionId: string;
let fullTimeId: string;
const orgUnitCode = `ENG-${runMarker}`;
const positionTitle = "Software Engineer";
const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSignal();
    });
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}

async function captureDomainError(
  promise: Promise<unknown>,
): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError.");
}

async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected a PermissionError.");
}

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

async function seedRequester(
  tx: Prisma.TransactionClient,
  input: {
    permissions: string[];
    scopeType?: "COMPANY" | "TENANT";
    tenantId?: string;
    companyId?: string;
  },
): Promise<{
  actor: ActorContext;
  userId: string;
  userRoleId: string;
  scopeId: string;
}> {
  const targetTenant = input.tenantId ?? tenantId;
  const user = await tx.user.create({
    data: {
      name: `Export Requester ${ulid()}`,
      email: `export-req-${ulid()}@example.com`,
      tenantId: targetTenant,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const role = await tx.role.create({
    data: {
      tenantId: targetTenant,
      code: `TEST-EXPORT-ROLE-${ulid()}`,
      name: "Export test role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  const existing = await tx.permission.findMany({
    where: { key: { in: input.permissions } },
  });
  const byKey = new Map(
    existing.map((permission) => [permission.key, permission]),
  );
  const permissions = [];
  for (const key of input.permissions) {
    let permission = byKey.get(key);
    if (!permission) {
      permission = await tx.permission.create({
        data: { key, module: "test", action: "test", label: key },
      });
    }
    permissions.push(permission);
  }
  if (permissions.length > 0) {
    await tx.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
    });
  }
  const userRole = await tx.userRole.create({
    data: {
      userId: user.id,
      roleId: role.id,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const scopeType = input.scopeType ?? "COMPANY";
  const scopeCompanyId =
    scopeType === "COMPANY" ? (input.companyId ?? companyId) : null;
  const scope = await tx.accessScope.create({
    data: {
      userId: user.id,
      scopeType,
      companyId: scopeCompanyId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const actorScope: ActorScope = {
    id: scope.id,
    scopeType,
    companyId: scopeCompanyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
  };
  return {
    userId: user.id,
    userRoleId: userRole.id,
    scopeId: scope.id,
    actor: {
      userId: user.id,
      tenantId: targetTenant,
      companyIds: [scopeCompanyId ?? companyId],
      permissions: new Set(input.permissions),
      scopes: [actorScope],
      impersonation: null,
      requestId: "req_people_export_test",
    },
  };
}

async function seedEmployee(
  tx: Prisma.TransactionClient,
  options: {
    tenantId?: string;
    companyId?: string;
    orgUnitId?: string;
    positionId?: string;
    code?: string;
    status?: "ACTIVE" | "PROBATION" | "PREBOARDING";
    legalName?: string;
    personalEmail?: string;
    phone?: string;
    nik?: string;
    npwp?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountHolder?: string;
    baseSalary?: number;
    startDate?: string;
  } = {},
) {
  const targetTenant = options.tenantId ?? tenantId;
  const targetCompany = options.companyId ?? companyId;
  const targetOrgUnit = options.orgUnitId ?? orgUnitId;
  const targetPosition = options.positionId ?? positionId;
  const person = await tx.person.create({
    data: {
      tenantId: targetTenant,
      legalName: options.legalName ?? `Export Person ${ulid()}`,
      preferredName: "Preferred",
      personalEmail:
        options.personalEmail ?? `export-person-${ulid()}@example.com`,
      phone: options.phone ?? "08123456789",
      nik: options.nik ?? null,
      npwp: options.npwp ?? null,
      bpjsKesehatanNo: options.nik ? "1234567890123" : null,
      bpjsTkNo: options.nik ? "9876543210987" : null,
      bankName: options.bankName ?? null,
      bankAccountNumber: options.bankAccountNumber ?? null,
      bankAccountHolder: options.bankAccountHolder ?? null,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId: targetTenant,
      personId: person.id,
      employeeCode: options.code ?? `EMP-${ulid()}`,
      companyId: targetCompany,
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  await tx.employment.create({
    data: {
      tenantId: targetTenant,
      employeeId: employee.id,
      companyId: targetCompany,
      orgUnitId: targetOrgUnit,
      positionId: targetPosition,
      employmentTypeId: fullTimeId,
      startDate: new Date(`${options.startDate ?? "2024-01-01"}T00:00:00.000Z`),
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  if (options.baseSalary !== undefined) {
    await tx.compensation.create({
      data: {
        tenantId: targetTenant,
        employeeId: employee.id,
        effectiveDate: new Date("2024-01-01T00:00:00.000Z"),
        baseSalary: options.baseSalary,
        createdBy: "test",
      },
    });
  }
  return {
    employeeId: employee.id,
    employeeCode: employee.employeeCode,
    personId: person.id,
  };
}

function parseXlsxTable(bytes: Uint8Array): {
  header: string[];
  records: Array<{ cells: string[]; values: Record<string, string> }>;
} {
  const parsed = readXlsxSheetRecords(bytes, "Report");
  return {
    header: parsed.header,
    records: parsed.records.map((values) => ({
      cells: parsed.header.map((key) => values[key] ?? ""),
      values,
    })),
  };
}

function exportText(bytes: Uint8Array): string {
  return xlsxDocumentText(bytes);
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-EXP-GROUP-${runMarker}`, name: "W1.5 export test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-EXP-TENANT-${runMarker}`,
      name: "W1.5 export tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyId = company.id;
  const orgUnit = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId,
      type: "DEPARTMENT",
      name: "Engineering",
      code: orgUnitCode,
      status: "ACTIVE",
    },
  });
  orgUnitId = orgUnit.id;
  const position = await prisma.position.create({
    data: {
      tenantId,
      companyId,
      title: positionTitle,
      orgUnitId,
      status: "ACTIVE",
    },
  });
  positionId = position.id;
  const fullTime = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      active: true,
    },
  });
  fullTimeId = fullTime.id;
  await prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "TST-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
});

afterEach(() => {
  invalidateConfigCache();
});

afterAll(async () => {
  invalidateConfigCache();
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only export audits, found ${strayAuditRows} rows.`,
    );
  }
  const users = await prisma.user.findMany({
    where: { tenantId },
    select: { id: true },
  });
  const userIds = users.map((user) => user.id);
  await prisma.reportExportJob.deleteMany({ where: { tenantId } });
  await prisma.importJob.deleteMany({ where: { tenantId } });
  await prisma.compensation.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.accessScope.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.role.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  rmSync(uploadDir, { recursive: true, force: true });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error(
      `Seeded audit counts changed: STC ${seededAuditBaseline.STC}->${stcAfter}, TCN ${seededAuditBaseline.TCN}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});

describe("employee export", () => {
  it(
    "masks statutory, bank and salary columns for a requester without those tokens",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: [
            "hris.bulk.export",
            "hris.employee.read",
            "hris.employee.update",
          ],
        });
        const seeded = await seedEmployee(tx, {
          legalName: "Masked Employee",
          personalEmail: `masked-${ulid()}@example.com`,
          nik: "3273010101010001",
          npwp: "01.234.567.8-901.000",
          bankName: "Bank Mandiri",
          bankAccountNumber: "9876543210",
          bankAccountHolder: "Masked Holder",
          baseSalary: 15000000,
        });
        const jobId = await requestEmployeeExport(
          actor,
          { orgUnitId, ignoredFilter: "dropped" },
          "XLSX",
          { tx },
        );
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: jobId },
        });
        expect(stored.reportKey).toBe("employee.directory");
        expect(stored.format).toBe("XLSX");
        expect(stored.status).toBe("QUEUED");
        expect(stored.filters).toEqual({
          orgUnitId,
          __requestedCompanyIds: [companyId],
        });
        const result = await runExportProcessJob(NOW, { tx });
        expect(result.jobs.find((job) => job.jobId === jobId)?.status).toBe(
          "DONE",
        );
        const download = await downloadExportJob(actor, jobId, {
          tx,
          now: NOW,
        });
        const text = exportText(download.bytes);
        const metadata = readXlsxMetadata(download.bytes);
        expect(metadata.report).toBe("employee.directory");
        expect(Number(metadata.rowCount)).toBeGreaterThanOrEqual(1);
        expect(text).toContain("employee.directory");
        const parsed = parseXlsxTable(new Uint8Array(download.bytes));
        for (const hidden of [
          "nik",
          "npwp",
          "bpjsKesehatanNo",
          "bpjsTkNo",
          "bankName",
          "bankAccountNumber",
          "bankAccountHolder",
          "baseSalary",
        ]) {
          expect(parsed.header).not.toContain(hidden);
        }
        expect(parsed.header).toContain("legalName");
        expect(parsed.header).toContain("personalEmail");
        const row = parsed.records.find(
          (record) => record.values.employeeCode === seeded.employeeCode,
        );
        expect(row?.values.legalName).toBe("Masked Employee");
        expect(row?.values.phone).toBe("08123456789");
        expect(row?.values.orgUnitCode).toBe(orgUnitCode);
        expect(row?.values.orgUnitName).toBe("Engineering");
        expect(row?.values.positionTitle).toBe(positionTitle);
        expect(row?.values.employmentTypeCode).toBe("FULL_TIME");
        expect(text).not.toContain("3273010101010001");
        expect(text).not.toContain("9876543210");
        expect(text).not.toContain("Masked Holder");
        expect(text).not.toContain("15000000");
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, entityId: jobId },
          orderBy: { occurredAt: "asc" },
        });
        expect(audits.map((audit) => audit.action)).toEqual([
          "EXPORT_REQUESTED",
          "EXPORT_COMPLETED",
          "EXPORT_DOWNLOADED",
        ]);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "includes statutory, bank and salary columns when the requester holds the tokens",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: [
            "hris.bulk.export",
            "hris.employee.read",
            "hris.employee.update",
            "hris.statutory.view",
            "hris.salary.view",
          ],
        });
        const seeded = await seedEmployee(tx, {
          legalName: "Full Access Employee",
          personalEmail: `full-${ulid()}@example.com`,
          nik: "3273010101010002",
          npwp: "01.234.567.8-901.001",
          bankName: "Bank BCA",
          bankAccountNumber: "1122334455",
          bankAccountHolder: "Full Holder",
          baseSalary: 22500000,
        });
        const jobId = await requestEmployeeExport(actor, {}, "XLSX", { tx });
        await runExportProcessJob(NOW, { tx });
        const download = await downloadExportJob(actor, jobId, {
          tx,
          now: NOW,
        });
        const parsed = parseXlsxTable(new Uint8Array(download.bytes));
        for (const visible of [
          "nik",
          "npwp",
          "bankName",
          "bankAccountNumber",
          "bankAccountHolder",
          "baseSalary",
        ]) {
          expect(parsed.header).toContain(visible);
        }
        const row = parsed.records.find(
          (record) => record.values.employeeCode === seeded.employeeCode,
        );
        expect(row?.values.nik).toBe("3273010101010002");
        expect(row?.values.bankAccountNumber).toBe("1122334455");
        expect(row?.values.bankAccountHolder).toBe("Full Holder");
        expect(Number(row?.values.baseSalary)).toBe(22500000);
        expect(exportText(download.bytes)).toContain("22500000");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "excludes employees from another tenant from the export rows",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: [
            "hris.bulk.export",
            "hris.employee.read",
            "hris.employee.update",
          ],
        });
        const own = await seedEmployee(tx, {
          legalName: "Own Tenant Employee",
          personalEmail: `own-${ulid()}@example.com`,
        });
        const otherTenant = await tx.tenant.create({
          data: {
            groupId,
            code: `TEST-EXP-OTHER-${ulid()}`,
            name: "Other export tenant",
            defaultTimezone: "Asia/Jakarta",
          },
        });
        const otherCompany = await tx.company.create({
          data: {
            tenantId: otherTenant.id,
            groupId,
            code: `B-${runMarker}-${ulid()}`,
            name: "Other Company",
          },
        });
        const otherOrg = await tx.organizationUnit.create({
          data: {
            tenantId: otherTenant.id,
            companyId: otherCompany.id,
            type: "DEPARTMENT",
            name: "Other Org",
            code: `OTH-${ulid()}`,
            status: "ACTIVE",
          },
        });
        const otherPosition = await tx.position.create({
          data: {
            tenantId: otherTenant.id,
            companyId: otherCompany.id,
            title: "Other Role",
            orgUnitId: otherOrg.id,
            status: "ACTIVE",
          },
        });
        const other = await seedEmployee(tx, {
          tenantId: otherTenant.id,
          companyId: otherCompany.id,
          orgUnitId: otherOrg.id,
          positionId: otherPosition.id,
          legalName: "Other Tenant Person",
          personalEmail: `other-${ulid()}@example.com`,
        });
        const jobId = await requestEmployeeExport(actor, {}, "XLSX", { tx });
        await runExportProcessJob(NOW, { tx });
        const download = await downloadExportJob(actor, jobId, {
          tx,
          now: NOW,
        });
        const text = exportText(download.bytes);
        const parsed = parseXlsxTable(new Uint8Array(download.bytes));
        const dataRows = parsed.records.filter(
          (record) =>
            record.cells.length === parsed.header.length &&
            !record.cells[0]?.startsWith("# "),
        );
        const codes = dataRows.map((record) => record.values.employeeCode);
        expect(codes).toContain(own.employeeCode);
        expect(codes).not.toContain(other.employeeCode);
        expect(text).not.toContain("Other Tenant Person");
        expect(dataRows).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "does not force HR field visibility for a non-HR export requester",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.export", "hris.employee.read"],
        });
        const seeded = await seedEmployee(tx, {
          legalName: "Hidden Identity",
          personalEmail: `hidden-${ulid()}@example.com`,
          phone: "081200001111",
          nik: "3273010101010099",
          bankName: "Bank Hidden",
          bankAccountNumber: "9988776655",
          bankAccountHolder: "Hidden Holder",
          baseSalary: 17500000,
        });
        const jobId = await requestEmployeeExport(actor, {}, "XLSX", { tx });
        await runExportProcessJob(NOW, { tx });
        const download = await downloadExportJob(actor, jobId, {
          tx,
          now: NOW,
        });
        const text = exportText(download.bytes);
        const parsed = parseXlsxTable(new Uint8Array(download.bytes));
        expect(parsed.header).not.toContain("nik");
        expect(parsed.header).not.toContain("bankAccountNumber");
        expect(parsed.header).not.toContain("baseSalary");
        const dataRows = parsed.records.filter(
          (record) =>
            record.cells.length === parsed.header.length &&
            !record.cells[0]?.startsWith("# "),
        );
        expect(dataRows).toHaveLength(1);
        const row = dataRows[0];
        for (const column of [
          "employeeCode",
          "legalName",
          "preferredName",
          "personalEmail",
          "phone",
          "status",
          "orgUnitCode",
          "orgUnitName",
          "positionTitle",
          "employmentTypeCode",
          "startDate",
        ]) {
          expect(row.values[column], column).toBe("");
        }
        for (const secret of [
          seeded.employeeCode,
          "Hidden Identity",
          seeded.personId,
          "081200001111",
          "3273010101010099",
          "Bank Hidden",
          "9988776655",
          "Hidden Holder",
          "17500000",
          orgUnitCode,
          "Engineering",
          positionTitle,
          "FULL_TIME",
          "2024-01-01",
        ]) {
          expect(text).not.toContain(secret);
        }
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "fails the job with FORBIDDEN_SCOPE when the requester lost the token",
    async () => {
      await withRollback(async (tx) => {
        const { actor, userRoleId } = await seedRequester(tx, {
          permissions: ["hris.bulk.export"],
        });
        await seedEmployee(tx);
        const jobId = await requestEmployeeExport(actor, {}, "XLSX", { tx });
        await tx.userRole.delete({ where: { id: userRoleId } });
        const result = await runExportProcessJob(NOW, { tx });
        expect(result.jobs.find((job) => job.jobId === jobId)?.status).toBe(
          "FAILED",
        );
        const job = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: jobId },
        });
        expect(job.status).toBe("FAILED");
        expect(job.error).toBe("FORBIDDEN_SCOPE");
        expect(job.artifactStorageKey).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects unsupported formats and honors list ownership permissions",
    async () => {
      await withRollback(async (tx) => {
        const first = await seedRequester(tx, {
          permissions: ["hris.bulk.export"],
        });
        const second = await seedRequester(tx, {
          permissions: ["hris.bulk.export"],
        });
        const unsupported = await captureDomainError(
          requestEmployeeExport(first.actor, {}, "CSV", { tx }),
        );
        expect(unsupported.code).toBe("EXPORT_FORMAT_UNSUPPORTED");
        expect(unsupported.httpStatus).toBe(422);
        const pdfUnsupported = await captureDomainError(
          requestEmployeeExport(first.actor, {}, "PDF", { tx }),
        );
        expect(pdfUnsupported.code).toBe("EXPORT_FORMAT_UNSUPPORTED");
        expect(pdfUnsupported.httpStatus).toBe(422);

        const jobOne = await requestEmployeeExport(first.actor, {}, "XLSX", {
          tx,
        });
        const jobTwo = await requestEmployeeExport(second.actor, {}, "XLSX", {
          tx,
        });
        const firstList = await listExportJobs(first.actor, { tx });
        expect(firstList.data.map((job) => job.id)).toEqual([jobOne]);
        const secondList = await listExportJobs(second.actor, { tx });
        expect(secondList.data.map((job) => job.id)).toEqual([jobTwo]);

        const noToken = await seedRequester(tx, {
          permissions: ["hris.employee.read"],
        });
        const deniedList = await capturePermissionError(
          listExportJobs(noToken.actor, { tx }),
        );
        expect(deniedList.code).toBe("FORBIDDEN_SCOPE");

        await runExportProcessJob(NOW, { tx });
        const notOwner = await capturePermissionError(
          downloadExportJob(second.actor, jobOne, { tx, now: NOW }),
        );
        expect(notOwner.code).toBe("FORBIDDEN_SCOPE");
        const otherTenant = await captureDomainError(
          downloadExportJob(
            { ...first.actor, tenantId: "other-tenant" },
            jobOne,
            { tx, now: NOW },
          ),
        );
        expect(otherTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "returns 410 EXPORT_EXPIRED after retention and clears artifacts in export.expire",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.export", "hris.employee.read"],
        });
        await seedEmployee(tx);
        const firstJob = await requestEmployeeExport(actor, {}, "XLSX", { tx });
        await runExportProcessJob(NOW, { tx });
        const storedFirst = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: firstJob },
        });
        expect(storedFirst.status).toBe("DONE");
        expect(storedFirst.artifactStorageKey).toBe(
          `tenants/${tenantId}/exports/${firstJob}.xlsx`,
        );
        expect(storedFirst.artifactExpiresAt?.toISOString()).toBe(
          new Date(NOW.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        );
        const firstKey = storedFirst.artifactStorageKey as string;
        const ok = await downloadExportJob(actor, firstJob, {
          tx,
          now: new Date(NOW.getTime() + 60 * 60 * 1000),
        });
        expect(ok.fileName).toBe(`employee-directory-${firstJob}.xlsx`);
        expect(ok.contentType).toBe(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );

        const expiredAt = new Date(NOW.getTime() + 25 * 60 * 60 * 1000);
        const expired = await captureDomainError(
          downloadExportJob(actor, firstJob, { tx, now: expiredAt }),
        );
        expect(expired.code).toBe("EXPORT_EXPIRED");
        expect(expired.httpStatus).toBe(410);

        const secondJob = await requestEmployeeExport(actor, {}, "XLSX", {
          tx,
        });
        const laterNow = new Date(NOW.getTime() + 2 * 60 * 60 * 1000);
        await runExportProcessJob(laterNow, { tx });
        const storedSecond = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: secondJob },
        });
        expect(storedSecond.status).toBe("DONE");
        const secondKey = storedSecond.artifactStorageKey as string;
        expect(secondKey.length).toBeGreaterThan(0);

        const expiry = await runExportExpireJob(expiredAt, { tx });
        expect(expiry.cleared).toBeGreaterThanOrEqual(1);
        const firstAfter = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: firstJob },
        });
        expect(firstAfter.artifactStorageKey).toBeNull();
        const secondAfter = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: secondJob },
        });
        expect(secondAfter.artifactStorageKey).toBe(secondKey);
        await expect(getStorage().get(firstKey)).rejects.toMatchObject({
          code: "NOT_FOUND",
        });
        await expect(getStorage().get(secondKey)).resolves.toBeInstanceOf(
          Buffer,
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});
