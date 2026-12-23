import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext, ActorScope } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { invalidateConfigCache } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { createEmployee } from "@/lib/people/employees";
import {
  getImportJob,
  listImportJobs,
  runEmployeeImportJob,
  startEmployeeImport,
} from "@/lib/people/import";
import { serializeCsvRow } from "@/lib/people/import-csv";
import type { CreateEmployeeInput } from "@/lib/people/employee-schemas";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const uploadDir = mkdtempSync(path.join(os.tmpdir(), "hris-people-import-"));
process.env.UPLOAD_DIR = uploadDir;
const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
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
    companyId?: string;
  },
): Promise<{ actor: ActorContext; userId: string; userRoleId: string }> {
  const user = await tx.user.create({
    data: {
      name: `Import Requester ${ulid()}`,
      email: `import-req-${ulid()}@example.com`,
      tenantId,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const role = await tx.role.create({
    data: {
      tenantId,
      code: `TEST-IMPORT-ROLE-${ulid()}`,
      name: "Import test role",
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
    actor: {
      userId: user.id,
      tenantId,
      companyIds: [companyId],
      permissions: new Set(input.permissions),
      scopes: [actorScope],
      impersonation: null,
      requestId: "req_people_import_test",
    },
  };
}

const HEADER = [
  "legalName",
  "personalEmail",
  "startDate",
  "employmentTypeCode",
  "orgUnitCode",
  "positionTitle",
  "preferredName",
  "phone",
  "nik",
  "npwp",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
];

function validRow(
  overrides: Record<string, string> = {},
): Record<string, string> {
  return {
    legalName: "Ayu Lestari",
    personalEmail: `ayu-${ulid()}@example.com`,
    startDate: "2026-01-15",
    employmentTypeCode: "FULL_TIME",
    orgUnitCode,
    positionTitle,
    preferredName: "Ayu",
    phone: "081200000000",
    nik: "",
    npwp: "",
    bankName: "Bank Mandiri",
    bankAccountNumber: "1234567890",
    bankAccountHolder: "Ayu Lestari",
    ...overrides,
  };
}

function csvFromRows(
  rows: Array<Record<string, string>>,
  header: string[] = HEADER,
): string {
  const lines = [serializeCsvRow(header)];
  for (const row of rows) {
    lines.push(serializeCsvRow(header.map((column) => row[column] ?? "")));
  }
  return `${lines.join("\n")}\n`;
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-IMP-GROUP-${runMarker}`, name: "W1.5 import test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-IMP-TENANT-${runMarker}`,
      name: "W1.5 import tenant",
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
      `Expected rollback-only import audits, found ${strayAuditRows} persisted rows.`,
    );
  }
  await prisma.importJob.deleteMany({ where: { tenantId } });
  await prisma.reportExportJob.deleteMany({ where: { tenantId } });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.employmentEvent.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.accessScope.deleteMany({
    where: {
      userId: {
        in: await prisma.user
          .findMany({ where: { tenantId }, select: { id: true } })
          .then((rows) => rows.map((row) => row.id)),
      },
    },
  });
  await prisma.userRole.deleteMany({
    where: {
      userId: {
        in: await prisma.user
          .findMany({ where: { tenantId }, select: { id: true } })
          .then((rows) => rows.map((row) => row.id)),
      },
    },
  });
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

describe("employee import", () => {
  it(
    "imports valid CSV rows to DONE with per-row createEmployee transactions",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const rows = [
          validRow({ legalName: "Ayu Lestari" }),
          validRow({ legalName: "Budi Santoso" }),
          validRow({ legalName: "Citra Dewi" }),
        ];
        const jobId = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(csvFromRows(rows), "utf8"),
            fileName: "employees.csv",
            mode: "CREATE",
          },
          { tx },
        );
        const queued = await getImportJob(actor, jobId, tx);
        expect(queued.status).toBe("QUEUED");
        expect(queued.totalRows).toBe(3);
        expect(queued.successRows).toBe(0);
        expect(queued.errors).toEqual([]);
        const listed = await listImportJobs(actor, { tx });
        expect(listed.data.map((job) => job.id)).toContain(jobId);
        expect(listed.nextCursor).toBeNull();

        const result = await runEmployeeImportJob(new Date(), { tx });
        expect(result.jobs.find((job) => job.jobId === jobId)?.status).toBe(
          "DONE",
        );
        const done = await getImportJob(actor, jobId, tx);
        expect(done.status).toBe("DONE");
        expect(done.successRows).toBe(3);
        expect(done.errorRows).toBe(0);
        expect(done.errors).toEqual([]);
        expect(done.finishedAt).not.toBeNull();

        const employees = await tx.employee.findMany({
          where: {
            tenantId,
            person: {
              personalEmail: {
                in: rows.map((row) => row.personalEmail),
              },
            },
          },
          include: { person: true, employment: true },
        });
        expect(employees).toHaveLength(3);
        for (const employee of employees) {
          expect(employee.employeeCode.startsWith("TST-")).toBe(true);
          expect(employee.status).toBe("PREBOARDING");
          expect(employee.employment?.orgUnitId).toBe(orgUnitId);
          expect(employee.employment?.positionId).toBe(positionId);
          expect(employee.employment?.employmentTypeId).toBe(fullTimeId);
        }
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, entityId: jobId },
          orderBy: { occurredAt: "asc" },
        });
        expect(audits.map((audit) => audit.action)).toEqual([
          "BULK_IMPORT_STARTED",
          "BULK_IMPORT_COMPLETED",
        ]);
        const created = await tx.auditEvent.count({
          where: { tenantId, action: "EMPLOYEE_CREATED" },
        });
        expect(created).toBe(3);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "ends PARTIAL with a per-row error report for 3 valid and 1 invalid row",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const rows = [
          validRow({ legalName: "Valid One" }),
          validRow({ legalName: "Valid Two" }),
          validRow({ legalName: "Valid Three" }),
          validRow({ legalName: "Invalid Four", nik: "123" }),
        ];
        const jobId = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(csvFromRows(rows), "utf8"),
            fileName: "partial.csv",
            mode: "CREATE",
          },
          { tx },
        );
        const result = await runEmployeeImportJob(new Date(), { tx });
        expect(result.jobs.find((job) => job.jobId === jobId)?.status).toBe(
          "PARTIAL",
        );
        const job = await getImportJob(actor, jobId, tx);
        expect(job.status).toBe("PARTIAL");
        expect(job.successRows).toBe(3);
        expect(job.errorRows).toBe(1);
        expect(job.errors).toHaveLength(1);
        expect(job.errors[0]?.row).toBe(4);
        expect(job.errors[0]?.code).toBe("VALIDATION_FAILED");
        expect(job.errors[0]?.message.toLowerCase()).toContain("nik");
        const employees = await tx.employee.count({
          where: {
            tenantId,
            person: {
              personalEmail: {
                in: rows.slice(0, 3).map((row) => row.personalEmail),
              },
            },
          },
        });
        expect(employees).toBe(3);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "ends FAILED when every row fails or the header is missing required columns",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const allBadJob = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(
              csvFromRows([
                validRow({ legalName: "Bad Row", startDate: "not-a-date" }),
              ]),
              "utf8",
            ),
            fileName: "bad-row.csv",
          },
          { tx },
        );
        await runEmployeeImportJob(new Date(), { tx });
        const failed = await getImportJob(actor, allBadJob, tx);
        expect(failed.status).toBe("FAILED");
        expect(failed.successRows).toBe(0);
        expect(failed.errorRows).toBe(1);
        expect(failed.errors[0]?.row).toBe(1);

        const missingHeader = [
          "legalName",
          "personalEmail",
          "employmentTypeCode",
          "orgUnitCode",
          "positionTitle",
        ];
        const headerJob = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(
              csvFromRows([validRow()], missingHeader),
              "utf8",
            ),
            fileName: "missing-header.csv",
          },
          { tx },
        );
        await runEmployeeImportJob(new Date(), { tx });
        const headerFailed = await getImportJob(actor, headerJob, tx);
        expect(headerFailed.status).toBe("FAILED");
        expect(headerFailed.errors).toHaveLength(1);
        expect(headerFailed.errors[0]?.row).toBe(0);
        expect(headerFailed.errors[0]?.code).toBe("VALIDATION_FAILED");
        expect(headerFailed.errors[0]?.message).toContain("startDate");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "supports UPDATE mode matched on employeeCode and updates only safe fields",
    async () => {
      await withRollback(async (tx) => {
        const { actor } = await seedRequester(tx, {
          permissions: ["hris.bulk.import", "hris.employee.create"],
        });
        const createInput: CreateEmployeeInput = {
          legalName: "Original Name",
          personalEmail: `update-${ulid()}@example.com`,
          phone: "081200000000",
          employmentTypeId: fullTimeId,
          startDate: "2026-02-01",
          orgUnitId,
          positionId,
        };
        const created = await createEmployee(actor, createInput, tx);
        const updateHeader = ["employeeCode", "legalName", "phone", "bankName"];
        const jobId = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(
              csvFromRows(
                [
                  {
                    employeeCode: created.employeeCode,
                    legalName: "Updated Name",
                    phone: "0812999999",
                    bankName: "Bank BCA",
                  },
                  {
                    employeeCode: "MISSING-CODE",
                    legalName: "Nobody",
                    phone: "",
                    bankName: "",
                  },
                ],
                updateHeader,
              ),
              "utf8",
            ),
            fileName: "updates.csv",
            mode: "UPDATE",
          },
          { tx },
        );
        await runEmployeeImportJob(new Date(), { tx });
        const job = await getImportJob(actor, jobId, tx);
        expect(job.status).toBe("PARTIAL");
        expect(job.successRows).toBe(1);
        expect(job.errorRows).toBe(1);
        expect(job.errors[0]?.row).toBe(2);
        expect(job.errors[0]?.code).toBe("NOT_FOUND");
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { person: true, employment: true },
        });
        expect(employee.person.legalName).toBe("Updated Name");
        expect(employee.person.phone).toBe("0812999999");
        expect(employee.person.bankName).toBe("Bank BCA");
        expect(employee.employment?.startDate.toISOString().slice(0, 10)).toBe(
          "2026-02-01",
        );
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "denies permission, tenant crossing and a requester who lost the token",
    async () => {
      await withRollback(async (tx) => {
        const { actor: noPermission } = await seedRequester(tx, {
          permissions: ["hris.employee.read"],
        });
        const denied = await capturePermissionError(
          startEmployeeImport(
            noPermission,
            { bytes: Buffer.from(csvFromRows([validRow()]), "utf8") },
            { tx },
          ),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");

        const { actor, userRoleId } = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const jobId = await startEmployeeImport(
          actor,
          {
            bytes: Buffer.from(csvFromRows([validRow()]), "utf8"),
            fileName: "lost-permission.csv",
          },
          { tx },
        );
        const otherTenant = await tx.tenant.create({
          data: {
            groupId,
            code: `TEST-IMP-OTHER-${ulid()}`,
            name: "Other tenant",
            defaultTimezone: "Asia/Jakarta",
          },
        });
        const otherJob = await tx.importJob.create({
          data: {
            tenantId: otherTenant.id,
            entityType: "EMPLOYEE",
            status: "QUEUED",
            totalRows: 0,
            createdBy: actor.userId,
          },
        });
        const crossTenant = await captureDomainError(
          getImportJob(actor, otherJob.id, tx),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
        await tx.importJob.delete({ where: { id: otherJob.id } });
        await tx.tenant.delete({ where: { id: otherTenant.id } });

        await tx.userRole.delete({ where: { id: userRoleId } });
        await runEmployeeImportJob(new Date(), { tx });
        const failed = await getImportJob(actor, jobId, tx);
        expect(failed.status).toBe("FAILED");
        expect(failed.successRows).toBe(0);
        expect(failed.errorRows).toBe(1);
        expect(failed.errors[0]?.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "fails queued jobs when the requester is suspended or deleted",
    async () => {
      await withRollback(async (tx) => {
        const suspended = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const suspendedEmail = `suspended-${ulid()}@example.com`;
        const suspendedJob = await startEmployeeImport(
          suspended.actor,
          {
            bytes: Buffer.from(
              csvFromRows([validRow({ personalEmail: suspendedEmail })]),
              "utf8",
            ),
            fileName: "suspended.csv",
          },
          { tx },
        );
        await tx.user.update({
          where: { id: suspended.userId },
          data: { status: "SUSPENDED" },
        });
        await runEmployeeImportJob(new Date(), { tx });
        const suspendedResult = await getImportJob(
          suspended.actor,
          suspendedJob,
          tx,
        );
        expect(suspendedResult.status).toBe("FAILED");
        expect(suspendedResult.successRows).toBe(0);
        expect(suspendedResult.errorRows).toBe(1);
        expect(suspendedResult.errors[0]?.code).toBe("FORBIDDEN_SCOPE");

        const deleted = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const deletedEmail = `deleted-${ulid()}@example.com`;
        const deletedJob = await startEmployeeImport(
          deleted.actor,
          {
            bytes: Buffer.from(
              csvFromRows([validRow({ personalEmail: deletedEmail })]),
              "utf8",
            ),
            fileName: "deleted.csv",
          },
          { tx },
        );
        await tx.accessScope.deleteMany({ where: { userId: deleted.userId } });
        await tx.userRole.deleteMany({ where: { userId: deleted.userId } });
        await tx.user.delete({ where: { id: deleted.userId } });
        await runEmployeeImportJob(new Date(), { tx });
        const deletedResult = await getImportJob(deleted.actor, deletedJob, tx);
        expect(deletedResult.status).toBe("FAILED");
        expect(deletedResult.successRows).toBe(0);
        expect(deletedResult.errorRows).toBe(1);
        expect(deletedResult.errors[0]?.code).toBe("FORBIDDEN_SCOPE");
        const employees = await tx.employee.count({
          where: {
            tenantId,
            person: {
              personalEmail: { in: [suspendedEmail, deletedEmail] },
            },
          },
        });
        expect(employees).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects non-CSV formats and oversized files",
    async () => {
      await withRollback(async (tx) => {
        const { actor, userId } = await seedRequester(tx, {
          permissions: ["hris.bulk.import"],
        });
        const unsupported = await captureDomainError(
          startEmployeeImport(
            actor,
            {
              bytes: Buffer.from(csvFromRows([validRow()]), "utf8"),
              fileName: "employees.xlsx",
            },
            { tx },
          ),
        );
        expect(unsupported.code).toBe("IMPORT_FORMAT_UNSUPPORTED");
        expect(unsupported.httpStatus).toBe(422);

        const zipMagic = await captureDomainError(
          startEmployeeImport(
            actor,
            { bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]) },
            { tx },
          ),
        );
        expect(zipMagic.code).toBe("IMPORT_FORMAT_UNSUPPORTED");

        const pdfMagic = await captureDomainError(
          startEmployeeImport(
            actor,
            {
              bytes: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8"),
              fileName: "employees.csv",
            },
            { tx },
          ),
        );
        expect(pdfMagic.code).toBe("IMPORT_FORMAT_UNSUPPORTED");
        expect(pdfMagic.httpStatus).toBe(422);

        await tx.configEntry.create({
          data: {
            tenantId,
            area: "DOCUMENTS",
            key: "max_upload_mb",
            value: 0.000001,
            effectiveFrom: PAST,
            createdBy: userId,
          },
        });
        invalidateConfigCache(tenantId);
        const tooLarge = await captureDomainError(
          startEmployeeImport(
            actor,
            {
              bytes: Buffer.from(csvFromRows([validRow()]), "utf8"),
              fileName: "big.csv",
            },
            { tx },
          ),
        );
        expect(tooLarge.code).toBe("VALIDATION_FAILED");
        expect(tooLarge.fields?.file).toBe("file_too_large");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
