import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@/generated/prisma/client";
import type { Prisma as PrismaTypes } from "@/generated/prisma/client";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ActorContext, ActorScope } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getStorage } from "@/lib/documents/storage";
import { invalidateConfigCache } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  readXlsxMetadata,
  readXlsxSheetRecords,
  xlsxDocumentText,
} from "./xlsx-test-helper";
import {
  getReportDefinition,
  REPORT_CATALOG_KEYS,
} from "@/lib/reporting/catalog";
import { verifyExportDownloadToken } from "@/lib/reporting/download";
import {
  createExportDownloadToken,
  downloadExportArtifactByToken,
  downloadExportJob,
  getExportJob,
  listExports,
  requestExport,
  runExportExpireJob,
  runExportProcessJob,
} from "@/lib/reporting/export";
import {
  downloadExportJob as downloadPeopleExportJob,
  requestEmployeeExport,
  runExportProcessJob as runPeopleExportProcessJob,
} from "@/lib/people/export";
import { listReportCatalog, runReport } from "@/lib/reporting/queries";
import {
  createSavedView,
  deleteSavedView,
  listSavedViews,
  updateSavedView,
} from "@/lib/reporting/saved-views";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
process.env.BETTER_AUTH_SECRET ??= "reporting-test-secret-1234567890";
const uploadDir = mkdtempSync(path.join(os.tmpdir(), "hris-reporting-"));
process.env.UPLOAD_DIR = uploadDir;
const DB_TEST_TIMEOUT = 25_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
const NOW = new Date("2026-06-01T10:00:00.000Z");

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
let groupId: string;
let tenantId: string;
let companyId: string;
class RollbackSignal extends Error {}
async function withRollback<T>(
  fn: (tx: PrismaTypes.TransactionClient) => Promise<T>,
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
async function captureDomainError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError.");
}
async function capturePermissionError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected a PermissionError.");
}
async function seedActor(
  tx: PrismaTypes.TransactionClient,
  input: {
    permissions: string[];
    scopeType?: ActorScope["scopeType"];
    email?: string;
    effectiveTo?: Date | null;
  },
): Promise<ActorContext> {
  const user = await tx.user.create({
    data: {
      name: `Reporting Actor ${ulid()}`,
      email: input.email ?? `reporting-${ulid()}@example.com`,
      tenantId,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const role = await tx.role.create({
    data: {
      tenantId,
      code: `RPT-ROLE-${ulid()}`,
      name: "Reporting test role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  const existing = await tx.permission.findMany({
    where: { key: { in: input.permissions } },
  });
  const byKey = new Map(existing.map((perm) => [perm.key, perm]));
  const permissionRows = [];
  for (const key of input.permissions) {
    let permission = byKey.get(key);
    if (!permission) {
      permission = await tx.permission.create({
        data: { key, module: "test", action: "test", label: key },
      });
    }
    permissionRows.push(permission);
  }
  if (permissionRows.length > 0) {
    await tx.rolePermission.createMany({
      data: permissionRows.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
    });
  }
  const scopeType = input.scopeType ?? "COMPANY";
  await tx.userRole.create({
    data: {
      userId: user.id,
      roleId: role.id,
      effectiveFrom: PAST,
      effectiveTo: input.effectiveTo ?? null,
    },
  });
  const scope = await tx.accessScope.create({
    data: {
      userId: user.id,
      scopeType,
      companyId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const scopes: ActorScope[] = [
    {
      id: scope.id,
      scopeType,
      companyId,
      orgUnitId: null,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  ];
  const permissions = new Set(input.permissions);
  // Keep the actor consistent with resolveRequesterActor: effective role
  // permissions only.
  if (input.effectiveTo && input.effectiveTo.getTime() <= NOW.getTime()) {
    permissions.clear();
  }
  return {
    userId: user.id,
    tenantId,
    companyIds: [companyId],
    permissions,
    scopes,
    impersonation: null,
    requestId: "req_reporting_test",
  };
}
const FULL_PERMISSIONS = [
  "hris.employee.read",
  "hris.employee.create",
  "hris.employee.update",
  "hris.report.view",
  "hris.report.export",
  "hris.report.catalog.manage",
  "hris.export",
  "hris.statutory.view",
  "hris.salary.view",
  "hris.attendance.read",
  "hris.leave.read",
  "hris.payroll.run.read",
  "hris.hiring.vacancy.read",
  "hris.hiring.candidate.read",
  "hris.hiring.vacancy.edit",
  "hris.hiring.application.manage",
  "hris.performance.cycle.read",
  "hris.competency.gap.read",
  "hris.identity.user.read",
  "hris.audit.read",
];
const LIMITED_PERMISSIONS = [
  "hris.employee.read",
  "hris.employee.update",
  "hris.report.view",
  "hris.report.export",
  "hris.export",
  "hris.attendance.read",
  "hris.leave.read",
  "hris.payroll.run.read",
  "hris.hiring.vacancy.read",
  "hris.hiring.candidate.read",
  "hris.performance.cycle.read",
  "hris.competency.gap.read",
  "hris.identity.user.read",
  "hris.audit.read",
];
async function seedEmployee(
  tx: PrismaTypes.TransactionClient,
  input: {
    code: string;
    name: string;
    email: string;
    orgUnitId: string;
    positionId: string;
    employmentTypeId: string;
    baseSalary: number;
    departmentScope?: boolean;
  },
) {
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: input.name,
      preferredName: input.name.split(" ")[0],
      personalEmail: input.email,
      phone: "08123456789",
      nik: `3273010101${input.code.replace(/[^0-9]/g, "").padEnd(8, "0")}`,
      npwp: `01.234.567.8-901.${input.code}`,
      bpjsKesehatanNo: `BPJS-K-${input.code}`,
      bpjsTkNo: `BPJS-T-${input.code}`,
      bankName: "Bank BCA",
      bankAccountNumber: `11223344-${input.code}`,
      bankAccountHolder: `${input.name} Holder`,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: input.code,
      companyId,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      orgUnitId: input.orgUnitId,
      positionId: input.positionId,
      employmentTypeId: input.employmentTypeId,
      startDate: new Date("2020-01-01T00:00:00.000Z"),
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  await tx.compensation.create({
    data: {
      tenantId,
      employeeId: employee.id,
      effectiveDate: new Date("2020-01-01T00:00:00.000Z"),
      baseSalary: new Prisma.Decimal(input.baseSalary),
      createdBy: "test",
    },
  });
  return { person, employee };
}
async function seedReportingFixture(tx: PrismaTypes.TransactionClient) {
  const orgUnit = await tx.organizationUnit.create({
    data: {
      tenantId,
      companyId,
      type: "DEPARTMENT",
      name: "Engineering",
      code: `ENG-${runMarker}`,
      status: "ACTIVE",
    },
  });
  const position = await tx.position.create({
    data: {
      tenantId,
      companyId,
      title: "Software Engineer",
      orgUnitId: orgUnit.id,
      status: "ACTIVE",
    },
  });
  const employmentType = await tx.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: `FT-${runMarker}`,
      name: "Full Time",
      active: true,
    },
  });
  const fullActor = await seedActor(tx, {
    permissions: FULL_PERMISSIONS,
    scopeType: "COMPANY",
  });
  const limitedActor = await seedActor(tx, {
    permissions: LIMITED_PERMISSIONS,
    scopeType: "COMPANY",
  });
  const managerPersonEmail = `manager-${runMarker}@example.com`;
  const managerActor = await seedActor(tx, {
    permissions: [
      "hris.employee.read",
      "hris.report.view",
      "hris.attendance.read",
      "hris.leave.read",
    ],
    scopeType: "DIRECT_REPORTS",
    email: managerPersonEmail,
  });
  const employee1 = await seedEmployee(tx, {
    code: `EMP-1001-${runMarker.slice(-4)}`,
    name: "Report Employee",
    email: `report-emp-${runMarker}@example.com`,
    orgUnitId: orgUnit.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    baseSalary: 15000000,
  });
  const employee2 = await seedEmployee(tx, {
    code: `EMP-1002-${runMarker.slice(-4)}`,
    name: "Manager Employee",
    email: managerPersonEmail,
    orgUnitId: orgUnit.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    baseSalary: 25000000,
  });
  const employee3 = await seedEmployee(tx, {
    code: `EMP-1003-${runMarker.slice(-4)}`,
    name: "Other Employee",
    email: `other-emp-${runMarker}@example.com`,
    orgUnitId: orgUnit.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    baseSalary: 99000000,
  });
  await linkUserToEmployeeByEmail(tx, {
    userId: managerActor.userId,
    tenantId,
    email: managerPersonEmail,
    employeeId: employee2.employee.id,
  });
  await tx.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: employee1.employee.id,
      managerEmployeeId: employee2.employee.id,
      type: "PRIMARY",
      effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  await tx.attendanceDay.create({
    data: {
      tenantId,
      employeeId: employee1.employee.id,
      workDate: new Date("2026-06-01T00:00:00.000Z"),
      timezone: "Asia/Jakarta",
      clockInAt: new Date("2026-06-01T01:00:00.000Z"),
      clockOutAt: new Date("2026-06-01T10:00:00.000Z"),
      workedMinutes: 480,
      lateMinutes: 5,
      dayStatus: "PRESENT",
      workMode: "WFO",
      geofenceResult: "INSIDE",
      computedAt: NOW,
    },
  });
  const leaveType = await tx.leaveType.create({
    data: {
      tenantId,
      code: `ANNUAL-${runMarker.slice(-4)}`,
      name: "Annual Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "ANNUAL_GRANT",
      annualQuota: new Prisma.Decimal(12),
      eligibleEmploymentTypes: [],
      active: true,
    },
  });
  await tx.leaveBalance.create({
    data: {
      tenantId,
      employeeId: employee1.employee.id,
      leaveTypeId: leaveType.id,
      periodYear: 2026,
      opening: new Prisma.Decimal(0),
      granted: new Prisma.Decimal(12),
      used: new Prisma.Decimal(2),
      pending: new Prisma.Decimal(0),
    },
  });
  await tx.leaveRequest.create({
    data: {
      tenantId,
      employeeId: employee1.employee.id,
      leaveTypeId: leaveType.id,
      startDate: new Date("2026-05-01T00:00:00.000Z"),
      endDate: new Date("2026-05-02T00:00:00.000Z"),
      daysRequested: new Prisma.Decimal(2),
      reason: "Family",
      status: "APPROVED",
      requestedBy: fullActor.userId,
      decidedAt: new Date("2026-04-20T00:00:00.000Z"),
    },
  });
  const periodPrev = await tx.payrollPeriod.create({
    data: {
      tenantId,
      companyId,
      periodMonth: "2026-05",
      cutOffDate: new Date("2026-05-25T00:00:00.000Z"),
      status: "CLOSED",
    },
  });
  const periodCurrent = await tx.payrollPeriod.create({
    data: {
      tenantId,
      companyId,
      periodMonth: "2026-06",
      cutOffDate: new Date("2026-06-25T00:00:00.000Z"),
      status: "CLOSED",
    },
  });
  const runPrev = await tx.payrollRun.create({
    data: {
      tenantId,
      companyId,
      periodId: periodPrev.id,
      status: "FINALIZED",
      employeeCount: 1,
      totalGross: new Prisma.Decimal("100.00"),
      totalNet: new Prisma.Decimal("90.00"),
      createdBy: fullActor.userId,
      finalizedAt: new Date("2026-05-28T00:00:00.000Z"),
      finalizedBy: fullActor.userId,
    },
  });
  const runCurrent = await tx.payrollRun.create({
    data: {
      tenantId,
      companyId,
      periodId: periodCurrent.id,
      status: "FINALIZED",
      employeeCount: 1,
      totalGross: new Prisma.Decimal("120.00"),
      totalNet: new Prisma.Decimal("108.00"),
      createdBy: fullActor.userId,
      finalizedAt: new Date("2026-06-28T00:00:00.000Z"),
      finalizedBy: fullActor.userId,
    },
  });
  await tx.payrollItem.createMany({
    data: [
      {
        tenantId,
        runId: runPrev.id,
        employeeId: employee1.employee.id,
        componentCode: "BASE",
        type: "EARNING",
        amount: new Prisma.Decimal("100.00"),
      },
      {
        tenantId,
        runId: runCurrent.id,
        employeeId: employee1.employee.id,
        componentCode: "BASE",
        type: "EARNING",
        amount: new Prisma.Decimal("120.00"),
      },
      {
        tenantId,
        runId: runCurrent.id,
        employeeId: employee1.employee.id,
        componentCode: "TAX",
        type: "DEDUCTION",
        amount: new Prisma.Decimal("12.00"),
      },
    ],
  });
  const vacancy = await tx.vacancy.create({
    data: {
      tenantId,
      companyId,
      title: "Backend Engineer",
      description: "Build reporting",
      pipelineConfig: { stages: [] },
      scorecardConfig: {},
      status: "OPEN",
      createdBy: fullActor.userId,
      publishedAt: NOW,
    },
  });
  const candidate = await tx.candidate.create({
    data: {
      tenantId,
      email: `candidate-${runMarker}@example.com`,
      phone: "0899999999",
      fullName: "Candidate Person",
      status: "ACTIVE",
    },
  });
  await tx.application.create({
    data: {
      tenantId,
      vacancyId: vacancy.id,
      candidateId: candidate.id,
      currentStage: "SCREENING",
      status: "IN_PROGRESS",
      source: "REFERRAL",
      appliedAt: NOW,
    },
  });
  const cycle = await tx.performanceCycle.create({
    data: {
      tenantId,
      companyId,
      name: "2026 Annual",
      periodStart: new Date("2026-01-01T00:00:00.000Z"),
      periodEnd: new Date("2026-12-31T00:00:00.000Z"),
      frequency: "ANNUAL",
      weights: { kpi: 70, competency: 30 },
      status: "PUBLISHED",
    },
  });
  await tx.performanceReview.create({
    data: {
      tenantId,
      cycleId: cycle.id,
      employeeId: employee1.employee.id,
      reviewType: "MANAGER",
      status: "FINAL",
      overallRating: new Prisma.Decimal("4.0000"),
    },
  });
  const framework = await tx.competencyFramework.create({
    data: { tenantId, name: "Engineering Framework", status: "ACTIVE" },
  });
  const competency = await tx.competency.create({
    data: {
      tenantId,
      frameworkId: framework.id,
      code: "COMMUNICATION",
      name: "Communication",
    },
  });
  await tx.competencyGap.create({
    data: {
      tenantId,
      employeeId: employee1.employee.id,
      cycleId: cycle.id,
      competencyId: competency.id,
      expectedLevel: 4,
      currentLevel: 2,
      gap: 2,
      status: "OPEN",
      computedAt: NOW,
    },
  });
  await tx.auditEvent.create({
    data: {
      tenantId,
      companyId,
      actorUserId: fullActor.userId,
      action: "REPORT_TEST_EVENT",
      entityType: "TestEntity",
      entityId: "entity-1",
      before: {
        baseSalary: 987654321,
        nik: "9999888877776666",
        legalName: "Secret Audit Name",
        candidateName: "Secret Candidate",
        comments: "Secret Assessment",
        offeredSalary: 777777,
      },
      after: {
        gross: 123456789,
        bankAccountNumber: "000011112222",
        overallRating: 4.9,
      },
      occurredAt: NOW,
    },
  });
  return {
    fullActor,
    limitedActor,
    managerActor,
    orgUnit,
    position,
    employmentType,
    employee1,
    employee2,
    employee3,
    leaveType,
    runPrev,
    runCurrent,
    vacancy,
    candidate,
    cycle,
    competency,
  };
}
const REPORT_FILTERS: Record<string, Record<string, unknown>> = {
  "employee.directory": {},
  "employee.headcount": { year: 2026 },
  "attendance.recap": {
    from: "2026-06-01",
    to: "2026-06-30",
  },
  "leave.balances": { year: 2026 },
  "leave.recap": { from: "2026-01-01", to: "2026-12-31" },
  "payroll.summary": { year: 2026 },
  "payroll.variance": {},
  "hiring.pipeline": {},
  "hiring.candidates": {},
  "performance.rating_distribution": {},
  "performance.competency_gap": {},
  "identity.access_review": {},
  "audit.events": {},
};
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `RPT-G-${runMarker}`, name: "Reporting Test Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `RPT-T-${runMarker}`,
      name: "Reporting Test Tenant",
      status: "ACTIVE",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `RPT-C-${runMarker}`,
      name: "Reporting Test Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
});
afterEach(() => {
  invalidateConfigCache();
});
afterAll(async () => {
  invalidateConfigCache();
  rmSync(uploadDir, { recursive: true, force: true });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});
describe("W6.A reporting catalog and scoped queries", () => {
  it(
    "returns asOf and results for every v1 report key",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const catalog = listReportCatalog(fixture.fullActor);
        expect(catalog.map((entry) => entry.key).sort()).toEqual(
          [...REPORT_CATALOG_KEYS].sort(),
        );
        for (const key of REPORT_CATALOG_KEYS) {
          const result = await runReport(
            fixture.fullActor,
            key,
            REPORT_FILTERS[key] ?? {},
            { tx },
          );
          expect(result.key).toBe(key);
          expect(typeof result.asOf).toBe("string");
          expect(Number.isNaN(Date.parse(result.asOf))).toBe(false);
          expect(Array.isArray(result.columns)).toBe(true);
          expect(result.columns.length).toBeGreaterThan(0);
          expect(
            result.columns.some((column) =>
              /(?:^id$|Id$|Ids$|ID$|IDs$)/.test(column.key),
            ),
          ).toBe(false);
          expect(Array.isArray(result.rows)).toBe(true);
          expect(result.rows.length).toBeGreaterThan(0);
          expect(result.total).toBe(result.rows.length);
        }
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "masks sensitive columns and enforces scope isolation",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const directory = await runReport(
          fixture.limitedActor,
          "employee.directory",
          { orgUnitId: fixture.orgUnit.id },
          { tx },
        );
        const directoryKeys = directory.columns.map((column) => column.key);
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
          expect(directoryKeys).not.toContain(hidden);
          expect(directory.maskedFields).toContain(hidden);
        }
        const directoryJson = JSON.stringify(directory.rows);
        expect(directoryJson).not.toContain("15000000");
        expect(directoryJson).not.toContain("3273010101");
        expect(directoryJson).not.toContain("11223344");

        const payroll = await runReport(
          fixture.limitedActor,
          "payroll.summary",
          {},
          { tx },
        );
        const payrollKeys = payroll.columns.map((column) => column.key);
        expect(payrollKeys).not.toContain("gross");
        expect(payrollKeys).not.toContain("deductions");
        expect(payrollKeys).not.toContain("net");
        expect(JSON.stringify(payroll.rows)).not.toContain("120.00");
        expect(payroll.maskedFields).toEqual(
          expect.arrayContaining(["gross", "deductions", "net"]),
        );

        const managerDirectory = await runReport(
          fixture.managerActor,
          "employee.directory",
          {},
          { tx },
        );
        const managerCodes = managerDirectory.rows.map(
          (row) => row.employeeCode,
        );
        expect(managerCodes).toContain(fixture.employee1.employee.employeeCode);
        expect(managerCodes).not.toContain(
          fixture.employee2.employee.employeeCode,
        );
        expect(managerCodes).not.toContain(
          fixture.employee3.employee.employeeCode,
        );

        const outOfScope = await capturePermissionError(
          runReport(
            fixture.managerActor,
            "attendance.recap",
            { employeeId: fixture.employee3.employee.id },
            { tx },
          ),
        );
        expect(outOfScope.code).toBe("FORBIDDEN_SCOPE");

        const otherTenant = await tx.tenant.create({
          data: {
            groupId,
            code: `RPT-OT-${runMarker}`,
            name: "Other Reporting Tenant",
            status: "ACTIVE",
          },
        });
        const otherCompany = await tx.company.create({
          data: {
            tenantId: otherTenant.id,
            groupId,
            code: `RPT-OC-${runMarker}`,
            name: "Other Reporting Company",
            status: "ACTIVE",
          },
        });
        const otherPerson = await tx.person.create({
          data: {
            tenantId: otherTenant.id,
            legalName: "Other Tenant Person",
            personalEmail: `other-tenant-${runMarker}@example.com`,
          },
        });
        const otherEmployee = await tx.employee.create({
          data: {
            tenantId: otherTenant.id,
            personId: otherPerson.id,
            employeeCode: `OTH-${runMarker}`,
            companyId: otherCompany.id,
            status: "ACTIVE",
            statusEffectiveAt: PAST,
          },
        });
        const crossTenant = await captureDomainError(
          runReport(
            fixture.fullActor,
            "attendance.recap",
            { employeeId: otherEmployee.id },
            { tx },
          ),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
        expect(crossTenant.httpStatus).toBe(403);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "masks audit snapshots in the audit.events report",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const auditReport = await runReport(
          fixture.fullActor,
          "audit.events",
          { action: "REPORT_TEST_EVENT" },
          { tx },
        );
        expect(auditReport.rows).toHaveLength(1);
        const row = auditReport.rows[0]!;
        const serialized = JSON.stringify(row);
        for (const secret of [
          "987654321",
          "9999888877776666",
          "Secret Audit Name",
          "Secret Candidate",
          "Secret Assessment",
          "777777",
          "123456789",
          "000011112222",
          "4.9",
        ]) {
          expect(serialized).not.toContain(secret);
        }
        expect(serialized).toContain("[REDACTED]");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "limits audit.events report rows to the actor's company scope",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const otherCompany = await tx.company.create({
          data: {
            tenantId,
            groupId,
            code: `RPT-C2-${runMarker}`,
            name: "Reporting Test Company B",
            status: "ACTIVE",
          },
        });
        const entityId = `probe-audit-${runMarker}`;
        await tx.auditEvent.createMany({
          data: [
            {
              tenantId,
              companyId,
              action: "PROBE_A",
              entityType: "Probe",
              entityId,
              occurredAt: new Date(NOW.getTime() + 1000),
            },
            {
              tenantId,
              companyId: otherCompany.id,
              action: "PROBE_B",
              entityType: "Probe",
              entityId,
              occurredAt: new Date(NOW.getTime() + 2000),
            },
          ],
        });
        const companyActor = await seedActor(tx, {
          permissions: ["hris.audit.read"],
          scopeType: "COMPANY",
        });
        const report = await runReport(
          companyActor,
          "audit.events",
          { entityId },
          { tx },
        );
        expect(report.rows.map((row) => row.action)).toEqual(["PROBE_A"]);
        const tenantActor = await seedActor(tx, {
          permissions: ["hris.audit.read"],
          scopeType: "TENANT",
        });
        const tenantReport = await runReport(
          tenantActor,
          "audit.events",
          { entityId },
          { tx },
        );
        expect(tenantReport.rows.map((row) => row.action)).toEqual([
          "PROBE_B",
          "PROBE_A",
        ]);
        expect(fixture.fullActor).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "supports unknown-report 404, disallowed filter 422 and missing permission 403",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const missing = await captureDomainError(
          runReport(fixture.fullActor, "missing.report", {}, { tx }),
        );
        expect(missing.code).toBe("REPORT_NOT_FOUND");
        expect(missing.httpStatus).toBe(404);
        const disallowed = await captureDomainError(
          runReport(
            fixture.fullActor,
            "employee.directory",
            { notAllowed: "x" },
            { tx },
          ),
        );
        expect(disallowed.code).toBe("FILTER_NOT_ALLOWED");
        expect(disallowed.httpStatus).toBe(422);
        const forbidden = await capturePermissionError(
          runReport(fixture.managerActor, "payroll.summary", {}, { tx }),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("W6.A report pagination", () => {
  it(
    "paginates row reports with totals and page metadata",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const first = await runReport(
          fixture.fullActor,
          "employee.directory",
          {},
          { tx, pagination: { limit: 1, offset: 0 } },
        );
        expect(first.rows).toHaveLength(1);
        expect(first.total).toBeGreaterThan(1);
        expect(first.limit).toBe(1);
        expect(first.offset).toBe(0);
        expect(first.nextOffset).toBe(1);
        const second = await runReport(
          fixture.fullActor,
          "employee.directory",
          {},
          { tx, pagination: { limit: 1, offset: 1 } },
        );
        expect(second.rows).toHaveLength(1);
        expect(second.rows[0]?.employeeId).not.toBe(first.rows[0]?.employeeId);
        expect(second.offset).toBe(1);
        expect(second.total).toBe(first.total);
        expect(second.nextOffset).toBe(2);
        await expect(
          runReport(
            fixture.fullActor,
            "employee.directory",
            {},
            {
              tx,
              pagination: { limit: 0, offset: 0 },
            },
          ),
        ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

        const attendanceFilters = {
          from: "2026-06-01",
          to: "2026-06-30",
        };
        const allAttendance = await runReport(
          fixture.fullActor,
          "attendance.recap",
          attendanceFilters,
          { tx, pagination: { limit: 200, offset: 0 } },
        );
        expect(allAttendance.rows.length).toBeGreaterThan(1);
        const attendancePage1 = await runReport(
          fixture.fullActor,
          "attendance.recap",
          attendanceFilters,
          { tx, pagination: { limit: 1, offset: 0 } },
        );
        const attendancePage2 = await runReport(
          fixture.fullActor,
          "attendance.recap",
          attendanceFilters,
          { tx, pagination: { limit: 1, offset: 1 } },
        );
        expect(attendancePage1.total).toBe(allAttendance.total);
        expect(attendancePage2.total).toBe(allAttendance.total);
        expect([...attendancePage1.rows, ...attendancePage2.rows]).toEqual(
          allAttendance.rows.slice(0, 2),
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("W6.A export pipeline", () => {
  it(
    "requests, processes, signs and expires XLSX/HTML artifacts with redacted audits",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const storage = getStorage();
        const xlsxJob = await requestExport(
          fixture.limitedActor,
          {
            reportKey: "employee.directory",
            format: "XLSX",
            filters: { q: "Report Employee" },
            clientRequestId: `xlsx-${runMarker}`,
          },
          { tx, now: NOW },
        );
        expect(xlsxJob.status).toBe("QUEUED");
        const htmlJob = await requestExport(
          fixture.limitedActor,
          {
            reportKey: "employee.directory",
            format: "HTML",
            filters: {},
            clientRequestId: `html-${runMarker}`,
          },
          { tx, now: NOW },
        );
        const processed = await runExportProcessJob(NOW, { tx, storage });
        expect(processed.processed).toBeGreaterThanOrEqual(2);
        expect(processed.failed).toBe(0);
        const storedXlsx = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: xlsxJob.id },
        });
        expect(storedXlsx.status).toBe("DONE");
        expect(storedXlsx.rowCount).toBeGreaterThan(0);
        expect(storedXlsx.artifactStorageKey).toBeTruthy();
        expect(storedXlsx.artifactExpiresAt?.toISOString()).toBe(
          new Date(NOW.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        );
        const download = await downloadExportJob(
          fixture.limitedActor,
          xlsxJob.id,
          { tx, now: NOW, storage },
        );
        expect(download.contentType).toBe(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        const xlsxText = xlsxDocumentText(download.bytes);
        const workbookSheet = readXlsxSheetRecords(download.bytes, "Report");
        expect(workbookSheet.header).toContain("employeeCode");
        expect(workbookSheet.header).toContain("legalName");
        expect(
          workbookSheet.records.some(
            (row) => row.legalName === "Report Employee",
          ),
        ).toBe(true);
        const metadata = readXlsxMetadata(download.bytes);
        expect(metadata.report).toBe("employee.directory");
        expect(xlsxText).toContain("Report Employee");
        expect(xlsxText).not.toContain("baseSalary");
        expect(xlsxText).not.toContain("15000000");
        expect(xlsxText).not.toContain("11223344");
        expect(xlsxText).not.toContain("3273010101");

        const htmlDownload = await downloadExportJob(
          fixture.limitedActor,
          htmlJob.id,
          { tx, now: NOW, storage },
        );
        const htmlText = Buffer.from(htmlDownload.bytes).toString("utf8");
        expect(htmlText).toContain("CONFIDENTIAL");
        expect(htmlText).toContain("Reporting Test Company");
        expect(htmlText).toContain("Generated:");
        expect(htmlText).not.toContain("15000000");

        const issued = await createExportDownloadToken(
          fixture.limitedActor,
          xlsxJob.id,
          { tx, now: NOW },
        );
        expect(issued.url).toMatch(/^\/api\/v1\/files\//);
        const token = issued.url.split("/").pop()!;
        expect(verifyExportDownloadToken(token, NOW).exportJobId).toBe(
          xlsxJob.id,
        );
        const tokenDownload = await downloadExportArtifactByToken(token, {
          tx,
          now: NOW,
          storage,
        });
        expect(xlsxDocumentText(tokenDownload.bytes)).toContain(
          "Report Employee",
        );
        const xlsxDownloadAudits = await tx.auditEvent.findMany({
          where: {
            tenantId,
            entityType: "ReportExportJob",
            entityId: xlsxJob.id,
            action: "EXPORT_DOWNLOADED",
          },
        });
        expect(xlsxDownloadAudits).toHaveLength(2);
        const expired = await captureDomainError(
          createExportDownloadToken(fixture.limitedActor, xlsxJob.id, {
            tx,
            now: new Date(NOW.getTime() + 25 * 60 * 60 * 1000),
          }),
        );
        expect(expired.code).toBe("EXPORT_EXPIRED");
        expect(expired.httpStatus).toBe(410);

        const auditRows = await tx.auditEvent.findMany({
          where: {
            tenantId,
            entityType: "ReportExportJob",
            entityId: xlsxJob.id,
          },
          orderBy: { occurredAt: "asc" },
        });
        const actions = auditRows.map((row) => row.action);
        expect(actions).toEqual(
          expect.arrayContaining([
            "EXPORT_REQUESTED",
            "EXPORT_COMPLETED",
            "EXPORT_DOWNLOADED",
          ]),
        );
        const auditText = JSON.stringify(auditRows);
        expect(auditText).not.toContain("15000000");
        expect(auditText).not.toContain("3273010101");
        expect(auditText).not.toContain("Report Employee");

        const expiredAt = new Date(NOW.getTime() + 25 * 60 * 60 * 1000);
        const expireResult = await runExportExpireJob(expiredAt, {
          tx,
          storage,
        });
        expect(expireResult.cleared).toBeGreaterThanOrEqual(2);
        const afterExpire = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: xlsxJob.id },
        });
        expect(afterExpire.artifactStorageKey).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "fails a queued export with FORBIDDEN_SCOPE when the requester loses permission",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const storage = getStorage();
        const actor = await seedActor(tx, {
          permissions: LIMITED_PERMISSIONS,
          scopeType: "COMPANY",
        });
        const job = await requestExport(
          actor,
          {
            reportKey: "employee.headcount",
            format: "XLSX",
            filters: {},
            clientRequestId: `revoke-${runMarker}`,
          },
          { tx, now: NOW },
        );
        const assignment = await tx.userRole.findFirstOrThrow({
          where: { userId: actor.userId },
        });
        await tx.rolePermission.deleteMany({
          where: { roleId: assignment.roleId },
        });
        await runExportProcessJob(NOW, { tx, storage });
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.status).toBe("FAILED");
        expect(stored.error).toBe("FORBIDDEN_SCOPE");
        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId,
            entityType: "ReportExportJob",
            entityId: job.id,
            action: "EXPORT_FAILED",
          },
        });
        expect(audits).toHaveLength(1);
        expect(fixture.limitedActor).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "processes legacy employee.directory jobs through the people export path",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const storage = getStorage();
        const legacyActor = await seedActor(tx, {
          permissions: ["hris.bulk.export", "hris.employee.read"],
          scopeType: "COMPANY",
        });
        const jobId = await requestEmployeeExport(
          legacyActor,
          { contractExpiringBefore: "2030-01-01" },
          "XLSX",
          { tx },
        );
        const result = await runExportProcessJob(NOW, { tx, storage });
        expect(result.failed).toBe(0);
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: jobId },
        });
        expect(stored.status).toBe("DONE");
        expect(stored.error).toBeNull();
        expect(stored.artifactStorageKey).toBeTruthy();
        expect(fixture.managerActor).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "blocks a company-scoped audit admin from another company's export job metadata, token and download",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const otherCompany = await tx.company.create({
          data: {
            tenantId,
            groupId,
            code: `RPT-C3-${runMarker}`,
            name: "Reporting Test Company C",
            status: "ACTIVE",
          },
        });
        const otherUser = await tx.user.create({
          data: {
            name: "Other Company Requester",
            email: `other-company-requester-${runMarker}@example.com`,
            tenantId,
            status: "ACTIVE",
            accountType: "HRD",
          },
        });
        await tx.accessScope.create({
          data: {
            userId: otherUser.id,
            scopeType: "COMPANY",
            companyId: otherCompany.id,
            effectiveFrom: PAST,
            effectiveTo: null,
          },
        });
        const job = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: otherUser.id,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: {},
            origin: "REPORTING",
            status: "DONE",
            rowCount: 0,
            artifactStorageKey: `tenants/${tenantId}/exports/${runMarker}.xlsx`,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        const admin = await seedActor(tx, {
          permissions: ["hris.audit.read"],
          scopeType: "COMPANY",
        });
        const metadataError = await capturePermissionError(
          getExportJob(admin, job.id, { tx }),
        );
        expect(metadataError.code).toBe("FORBIDDEN_SCOPE");
        const tokenError = await capturePermissionError(
          createExportDownloadToken(admin, job.id, { tx, now: NOW }),
        );
        expect(tokenError.code).toBe("FORBIDDEN_SCOPE");
        const downloadError = await capturePermissionError(
          downloadExportJob(admin, job.id, { tx, now: NOW }),
        );
        expect(downloadError.code).toBe("FORBIDDEN_SCOPE");
        const tenantAdmin = await seedActor(tx, {
          permissions: ["hris.audit.read"],
          scopeType: "TENANT",
        });
        const visible = await getExportJob(tenantAdmin, job.id, { tx });
        expect(visible.id).toBe(job.id);
        const unboundUser = await tx.user.create({
          data: {
            name: "Tenant Wide Unbound User",
            email: `tenant-wide-unbound-${runMarker}@example.com`,
            tenantId,
            status: "ACTIVE",
            accountType: "TENANT_ADMIN",
          },
        });
        const unboundJob = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: unboundUser.id,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: {},
            origin: "REPORTING",
            status: "DONE",
            rowCount: 0,
            artifactStorageKey: `tenants/${tenantId}/exports/unbound-${runMarker}.xlsx`,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        const companyList = await listExports(admin, { tx });
        expect(companyList.data.map((item) => item.id)).not.toContain(
          unboundJob.id,
        );
        const unboundGet = await capturePermissionError(
          getExportJob(admin, unboundJob.id, { tx }),
        );
        expect(unboundGet.code).toBe("FORBIDDEN_SCOPE");
        const unboundToken = await capturePermissionError(
          createExportDownloadToken(admin, unboundJob.id, { tx, now: NOW }),
        );
        expect(unboundToken.code).toBe("FORBIDDEN_SCOPE");
        const tenantList = await listExports(tenantAdmin, { tx });
        expect(tenantList.data.map((item) => item.id)).toContain(unboundJob.id);
        const tenantUnboundGet = await getExportJob(
          tenantAdmin,
          unboundJob.id,
          {
            tx,
          },
        );
        expect(tenantUnboundGet.id).toBe(unboundJob.id);
        const accessReviewActor = await seedActor(tx, {
          permissions: ["hris.identity.user.read"],
          scopeType: "COMPANY",
        });
        const companyReview = await runReport(
          accessReviewActor,
          "identity.access_review",
          {},
          { tx },
        );
        expect(companyReview.rows.map((row) => row.userId)).not.toContain(
          unboundUser.id,
        );
        const tenantReview = await runReport(
          tenantAdmin,
          "identity.access_review",
          {},
          { tx },
        );
        expect(tenantReview.rows.map((row) => row.userId)).toContain(
          unboundUser.id,
        );
        expect(fixture.limitedActor).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "fails a revoked reporting HTML job instead of delegating it as a legacy XLSX job",
    async () => {
      await withRollback(async (tx) => {
        await seedReportingFixture(tx);
        const storage = getStorage();
        const actor = await seedActor(tx, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.report.view",
            "hris.report.export",
            "hris.export",
            "hris.bulk.export",
          ],
          scopeType: "COMPANY",
        });
        const job = await requestExport(
          actor,
          {
            reportKey: "employee.directory",
            format: "HTML",
            filters: {},
            clientRequestId: `html-revoke-${runMarker}`,
          },
          { tx, now: NOW },
        );
        const assignment = await tx.userRole.findFirstOrThrow({
          where: { userId: actor.userId },
        });
        const revoked = await tx.permission.findMany({
          where: { key: { in: ["hris.report.export", "hris.export"] } },
          select: { id: true },
        });
        await tx.rolePermission.deleteMany({
          where: {
            roleId: assignment.roleId,
            permissionId: { in: revoked.map((permission) => permission.id) },
          },
        });
        await runExportProcessJob(NOW, { tx, storage });
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: job.id },
        });
        expect(stored.format).toBe("HTML");
        expect(stored.status).toBe("FAILED");
        expect(stored.error).toBe("FORBIDDEN_SCOPE");
        expect(stored.artifactStorageKey).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "keeps requestEmployeeExport jobs on the legacy people export processor even when the actor also has reporting permissions",
    async () => {
      await withRollback(async (tx) => {
        await seedReportingFixture(tx);
        const storage = getStorage();
        const actor = await seedActor(tx, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.report.view",
            "hris.report.export",
            "hris.export",
            "hris.bulk.export",
            "hris.statutory.view",
            "hris.salary.view",
          ],
          scopeType: "COMPANY",
        });
        const jobId = await requestEmployeeExport(actor, { q: "x" }, "XLSX", {
          tx,
        });
        const result = await runExportProcessJob(NOW, { tx, storage });
        expect(result.failed).toBe(0);
        const stored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: jobId },
        });
        expect(stored.origin).toBe("PEOPLE_EXPORT");
        expect(stored.status).toBe("DONE");
        expect(stored.error).toBeNull();
        expect(stored.artifactStorageKey?.endsWith(".xlsx")).toBe(true);
        const download = await downloadExportJob(actor, jobId, {
          tx,
          now: NOW,
          storage,
        });
        expect(download.contentType).toBe(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        const parsed = readXlsxSheetRecords(download.bytes, "Report");
        expect(parsed.header).toContain("employeeCode");
        expect(parsed.header).toContain("legalName");
        expect(parsed.header).not.toContain("employeeId");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "requires hris.export for sensitive reports and report.export for any export",
    async () => {
      await withRollback(async (tx) => {
        await seedReportingFixture(tx);
        const noReportExport = await seedActor(tx, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.export",
          ],
          scopeType: "COMPANY",
        });
        const denied1 = await capturePermissionError(
          requestExport(
            noReportExport,
            {
              reportKey: "employee.headcount",
              format: "XLSX",
              filters: {},
              clientRequestId: `no-export-${runMarker}`,
            },
            { tx, now: NOW },
          ),
        );
        expect(denied1.code).toBe("FORBIDDEN_SCOPE");
        const noSensitiveExport = await seedActor(tx, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.report.export",
          ],
          scopeType: "COMPANY",
        });
        const denied2 = await capturePermissionError(
          requestExport(
            noSensitiveExport,
            {
              reportKey: "employee.directory",
              format: "XLSX",
              filters: {},
              clientRequestId: `no-sensitive-${runMarker}`,
            },
            { tx, now: NOW },
          ),
        );
        expect(denied2.code).toBe("FORBIDDEN_SCOPE");
        const allowed = await requestExport(
          noSensitiveExport,
          {
            reportKey: "employee.headcount",
            format: "XLSX",
            filters: {},
            clientRequestId: `allowed-${runMarker}`,
          },
          { tx, now: NOW },
        );
        expect(allowed.status).toBe("QUEUED");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "re-checks the requesting company scope snapshot for report and legacy export download/token/processing",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const storage = getStorage();
        const otherCompany = await tx.company.create({
          data: {
            tenantId,
            groupId,
            code: `RPT-OTHER-${runMarker.slice(-6)}`,
            name: "Reporting Other Company",
          },
        });
        const reportJob = await requestExport(
          fixture.limitedActor,
          {
            reportKey: "employee.headcount",
            format: "XLSX",
            filters: {},
            clientRequestId: `scope-report-${runMarker}`,
          },
          { tx, now: NOW },
        );
        const storedReport = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: reportJob.id },
        });
        expect(storedReport.filters).toMatchObject({
          __requestedCompanyIds: [companyId],
        });
        const processed = await runExportProcessJob(NOW, { tx, storage });
        expect(processed.failed).toBe(0);
        const issued = await createExportDownloadToken(
          fixture.limitedActor,
          reportJob.id,
          { tx, now: NOW },
        );
        const token = issued.url.split("/").pop()!;
        const authorizedDownload = await downloadExportArtifactByToken(token, {
          tx,
          now: NOW,
          storage,
        });
        expect(authorizedDownload.bytes.byteLength).toBeGreaterThan(0);

        const scope = await tx.accessScope.findFirstOrThrow({
          where: { userId: fixture.limitedActor.userId },
        });
        await tx.accessScope.update({
          where: { id: scope.id },
          data: { companyId: otherCompany.id },
        });
        const narrowedActor = {
          ...fixture.limitedActor,
          companyIds: [otherCompany.id],
          scopes: fixture.limitedActor.scopes.map((item) => ({
            ...item,
            companyId: otherCompany.id,
          })),
        };
        await expect(
          createExportDownloadToken(narrowedActor, reportJob.id, {
            tx,
            now: NOW,
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
        await expect(
          downloadExportArtifactByToken(token, { tx, now: NOW, storage }),
        ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });

        const queuedAfterNarrow = await requestExport(
          fixture.limitedActor,
          {
            reportKey: "employee.headcount",
            format: "XLSX",
            filters: {},
            clientRequestId: `scope-queued-${runMarker}`,
          },
          { tx, now: NOW },
        );
        const processedAfterNarrow = await runExportProcessJob(NOW, {
          tx,
          storage,
        });
        expect(processedAfterNarrow.failed).toBeGreaterThanOrEqual(1);
        const failedJob = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: queuedAfterNarrow.id },
        });
        expect(failedJob.status).toBe("FAILED");
        expect(failedJob.error).toBe("FORBIDDEN_SCOPE");

        const legacyActor = await seedActor(tx, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.bulk.export",
          ],
          scopeType: "COMPANY",
        });
        const legacyJobId = await requestEmployeeExport(
          legacyActor,
          {},
          "XLSX",
          {
            tx,
          },
        );
        const legacyStored = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: legacyJobId },
        });
        expect(legacyStored.filters).toMatchObject({
          __requestedCompanyIds: [companyId],
        });
        const legacyProcessed = await runPeopleExportProcessJob(NOW, {
          tx,
          storage,
        });
        expect(legacyProcessed.failed).toBe(0);
        const legacyDownload = await downloadPeopleExportJob(
          legacyActor,
          legacyJobId,
          { tx, now: NOW, storage },
        );
        expect(
          readXlsxSheetRecords(legacyDownload.bytes, "Report").header,
        ).toContain("employeeCode");
        const legacyScope = await tx.accessScope.findFirstOrThrow({
          where: { userId: legacyActor.userId },
        });
        await tx.accessScope.update({
          where: { id: legacyScope.id },
          data: { companyId: otherCompany.id },
        });
        const narrowedLegacyActor = {
          ...legacyActor,
          companyIds: [otherCompany.id],
          scopes: legacyActor.scopes.map((item) => ({
            ...item,
            companyId: otherCompany.id,
          })),
        };
        await expect(
          downloadPeopleExportJob(narrowedLegacyActor, legacyJobId, {
            tx,
            now: NOW,
            storage,
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });

        const legacyNullJob = await tx.reportExportJob.create({
          data: {
            tenantId,
            requestedBy: legacyActor.userId,
            reportKey: "employee.directory",
            format: "XLSX",
            filters: {},
            origin: "PEOPLE_EXPORT",
            status: "DONE",
            rowCount: 0,
            artifactStorageKey: `tenants/${tenantId}/exports/legacy-null-${runMarker}.xlsx`,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        await expect(
          downloadPeopleExportJob(narrowedLegacyActor, legacyNullJob.id, {
            tx,
            now: NOW,
            storage,
          }),
        ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("W6.A saved views", () => {
  it(
    "enforces private/shared visibility, duplicate conflict and ownership",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedReportingFixture(tx);
        const created = await createSavedView(
          fixture.limitedActor,
          {
            reportKey: "employee.directory",
            name: "My team",
            filters: { status: "ACTIVE" },
          },
          { tx },
        );
        expect(created.visibility).toBe("PRIVATE");
        const privateSharedAttempt = await capturePermissionError(
          createSavedView(
            fixture.limitedActor,
            {
              reportKey: "employee.directory",
              name: "Shared attempt",
              visibility: "SHARED",
            },
            { tx },
          ),
        );
        expect(privateSharedAttempt.code).toBe("FORBIDDEN_SCOPE");
        const duplicate = await captureDomainError(
          createSavedView(
            fixture.limitedActor,
            {
              reportKey: "employee.directory",
              name: "My team",
            },
            { tx },
          ),
        );
        expect(duplicate.code).toBe("REPORT_VIEW_CONFLICT");
        expect(duplicate.httpStatus).toBe(409);
        const shared = await createSavedView(
          fixture.fullActor,
          {
            reportKey: "employee.directory",
            name: "Shared view",
            visibility: "SHARED",
            filters: { q: "Report" },
          },
          { tx },
        );
        expect(shared.visibility).toBe("SHARED");
        const limitedViews = await listSavedViews(fixture.limitedActor, {
          reportKey: "employee.directory",
          tx,
        });
        expect(limitedViews.map((view) => view.id)).toEqual(
          expect.arrayContaining([created.id, shared.id]),
        );
        const managerViews = await listSavedViews(fixture.managerActor, {
          reportKey: "employee.directory",
          tx,
        });
        expect(managerViews.map((view) => view.id)).toContain(shared.id);
        expect(managerViews.map((view) => view.id)).not.toContain(created.id);
        const foreignUpdate = await capturePermissionError(
          updateSavedView(
            fixture.fullActor,
            created.id,
            { name: "Hijack" },
            { tx },
          ),
        );
        expect(foreignUpdate.code).toBe("FORBIDDEN_SCOPE");
        const updated = await updateSavedView(
          fixture.limitedActor,
          created.id,
          { name: "My team updated", filters: { status: "PROBATION" } },
          { tx },
        );
        expect(updated.name).toBe("My team updated");
        const deleted = await deleteSavedView(
          fixture.limitedActor,
          created.id,
          {
            tx,
          },
        );
        expect(deleted).toEqual({ id: created.id, deleted: true });
      });
    },
    DB_TEST_TIMEOUT,
  );
});

type W8B2World = {
  tenantId: string;
  companyId: string;
  orgUnitId: string;
  positionId: string;
  employmentTypeId: string;
  orgUnitCode: string;
  positionTitle: string;
  employmentTypeCode: string;
};
async function seedW8B2World(
  tx: PrismaTypes.TransactionClient,
): Promise<W8B2World> {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `W8B2-G-${marker}`, name: "W8B2 Test Group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `W8B2-T-${marker}`,
      name: "W8B2 Test Tenant",
      status: "ACTIVE",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `W8B2-C-${marker}`,
      name: "W8B2 Test Company",
      status: "ACTIVE",
    },
  });
  const orgUnit = await tx.organizationUnit.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      type: "DEPARTMENT",
      name: "Engineering",
      code: `ENG-${marker}`,
      status: "ACTIVE",
    },
  });
  const position = await tx.position.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      title: "Software Engineer",
      orgUnitId: orgUnit.id,
      status: "ACTIVE",
    },
  });
  const employmentType = await tx.masterValue.create({
    data: {
      tenantId: tenant.id,
      type: "EMPLOYMENT_TYPE",
      code: `FT-${marker}`,
      name: "Full Time",
      active: true,
    },
  });
  return {
    tenantId: tenant.id,
    companyId: company.id,
    orgUnitId: orgUnit.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    orgUnitCode: orgUnit.code,
    positionTitle: position.title,
    employmentTypeCode: employmentType.code,
  };
}
async function w8b2SeedActor(
  tx: PrismaTypes.TransactionClient,
  world: W8B2World,
  input: {
    permissions: string[];
    scopeType?: ActorScope["scopeType"];
    email?: string;
    orgUnitId?: string;
  },
): Promise<ActorContext> {
  const user = await tx.user.create({
    data: {
      name: `W8B2 Actor ${ulid()}`,
      email: input.email ?? `w8b2-actor-${ulid()}@example.com`,
      tenantId: world.tenantId,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const role = await tx.role.create({
    data: {
      tenantId: world.tenantId,
      code: `W8B2-ROLE-${ulid()}`,
      name: "W8B2 test role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  const existing = await tx.permission.findMany({
    where: { key: { in: input.permissions } },
  });
  const byKey = new Map(existing.map((perm) => [perm.key, perm]));
  const permissionRows = [];
  for (const key of input.permissions) {
    let permission = byKey.get(key);
    if (!permission) {
      permission = await tx.permission.create({
        data: { key, module: "test", action: "test", label: key },
      });
    }
    permissionRows.push(permission);
  }
  if (permissionRows.length > 0) {
    await tx.rolePermission.createMany({
      data: permissionRows.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
    });
  }
  const scopeType = input.scopeType ?? "COMPANY";
  await tx.userRole.create({
    data: {
      userId: user.id,
      roleId: role.id,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const orgUnitId = input.orgUnitId ?? null;
  const scope = await tx.accessScope.create({
    data: {
      userId: user.id,
      scopeType,
      companyId: world.companyId,
      orgUnitId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  return {
    userId: user.id,
    tenantId: world.tenantId,
    companyIds: [world.companyId],
    permissions: new Set(input.permissions),
    scopes: [
      {
        id: scope.id,
        scopeType,
        companyId: world.companyId,
        orgUnitId,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_w8b2_test",
  };
}
async function w8b2SeedEmployee(
  tx: PrismaTypes.TransactionClient,
  world: W8B2World,
  input: {
    code: string;
    name: string;
    email: string;
    phone: string;
    baseSalary: number;
    status?: "ACTIVE" | "TERMINATED" | "ARCHIVED";
  },
) {
  const marker = ulid();
  const person = await tx.person.create({
    data: {
      tenantId: world.tenantId,
      legalName: input.name,
      preferredName: input.name.split(" ")[0],
      personalEmail: input.email,
      phone: input.phone,
      nik: `3273010101-${marker}`,
      npwp: `01.234.567.8-901.${marker}`,
      bpjsKesehatanNo: `BPJS-K-${marker}`,
      bpjsTkNo: `BPJS-T-${marker}`,
      bankName: "Bank Mandiri",
      bankAccountNumber: `99887766-${marker}`,
      bankAccountHolder: `${input.name} Holder`,
    },
  });
  const status = input.status ?? "ACTIVE";
  const employee = await tx.employee.create({
    data: {
      tenantId: world.tenantId,
      personId: person.id,
      employeeCode: input.code,
      companyId: world.companyId,
      status,
      statusEffectiveAt: PAST,
    },
  });
  await tx.employment.create({
    data: {
      tenantId: world.tenantId,
      employeeId: employee.id,
      companyId: world.companyId,
      orgUnitId: world.orgUnitId,
      positionId: world.positionId,
      employmentTypeId: world.employmentTypeId,
      startDate: new Date("2020-01-01T00:00:00.000Z"),
      status,
      statusEffectiveAt: PAST,
    },
  });
  await tx.compensation.create({
    data: {
      tenantId: world.tenantId,
      employeeId: employee.id,
      effectiveDate: new Date("2020-01-01T00:00:00.000Z"),
      baseSalary: new Prisma.Decimal(input.baseSalary),
      createdBy: "test",
    },
  });
  return { employee, person, email: input.email, phone: input.phone };
}
async function w8b2LegacyXlsxRows(
  actor: ActorContext,
  tx: PrismaTypes.TransactionClient,
  storage: ReturnType<typeof getStorage>,
  filters: Record<string, unknown> = {},
): Promise<Array<Record<string, string>>> {
  const jobId = await requestEmployeeExport(actor, filters, "XLSX", { tx });
  const processed = await runPeopleExportProcessJob(NOW, { tx, storage });
  expect(processed.failed).toBe(0);
  const download = await downloadPeopleExportJob(actor, jobId, {
    tx,
    now: NOW,
    storage,
  });
  const parsed = parseXlsxTable(download.bytes);
  return parsed.records
    .filter(
      (record) =>
        record.cells.length === parsed.header.length &&
        !record.cells[0]?.startsWith("# "),
    )
    .map((record) => record.values);
}
async function w8b2LegacyXlsxRow(
  actor: ActorContext,
  tx: PrismaTypes.TransactionClient,
  storage: ReturnType<typeof getStorage>,
  filters: Record<string, unknown> = {},
): Promise<Record<string, string>> {
  const rows = await w8b2LegacyXlsxRows(actor, tx, storage, filters);
  expect(rows).toHaveLength(1);
  return rows[0];
}
describe("W8.B2 reporting privacy parity", () => {
  it(
    "hides contact and administrative fields and search matches for a restricted actor in report and legacy XLSX",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const actor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.bulk.export",
            "hris.report.view",
          ],
        });
        const seeded = await w8b2SeedEmployee(tx, world, {
          code: "EMP-RESTRICT-1",
          name: "Restricted Person",
          email: `restricted-${ulid()}@example.com`,
          phone: "081200001234",
          baseSalary: 17500000,
        });
        const storage = getStorage();
        const report = await runReport(actor, "employee.directory", {}, { tx });
        const row = report.rows.find(
          (item) => (item.employeeId as string) === seeded.employee.id,
        );
        expect(row).toBeTruthy();
        for (const field of [
          "employeeCode",
          "legalName",
          "preferredName",
          "personalEmail",
          "phone",
          "status",
          "orgUnitId",
          "orgUnitCode",
          "orgUnitName",
          "positionTitle",
          "employmentTypeId",
          "employmentTypeCode",
          "startDate",
        ]) {
          expect(row?.[field], field).toBeNull();
        }
        const reportText = JSON.stringify(report.rows);
        for (const secret of [
          seeded.email,
          seeded.phone,
          "EMP-RESTRICT-1",
          "Restricted Person",
          world.orgUnitCode,
          world.positionTitle,
          world.employmentTypeCode,
          "2020-01-01",
        ]) {
          expect(reportText).not.toContain(secret);
        }
        const definition = getReportDefinition("employee.directory");
        expect(definition).toBeTruthy();
        for (const field of [
          "employeeCode",
          "legalName",
          "preferredName",
          "personalEmail",
          "phone",
          "status",
          "orgUnitId",
          "orgUnitCode",
          "orgUnitName",
          "positionTitle",
          "employmentTypeId",
          "employmentTypeCode",
          "startDate",
        ]) {
          expect(report.maskedFields, field).toContain(field);
          expect(
            definition?.columns.some((column) => column.key === field),
            field,
          ).toBe(true);
        }
        expect(
          report.maskedFields.every((field) =>
            definition?.columns.some((column) => column.key === field),
          ),
        ).toBe(true);
        const xlsxRow = await w8b2LegacyXlsxRow(actor, tx, storage);
        for (const field of [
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
          expect(xlsxRow[field], field).toBe("");
        }
        const reportByEmail = await runReport(
          actor,
          "employee.directory",
          { q: seeded.email },
          { tx },
        );
        expect(reportByEmail.rows).toHaveLength(0);
        const reportByPhone = await runReport(
          actor,
          "employee.directory",
          { q: seeded.phone },
          { tx },
        );
        expect(reportByPhone.rows).toHaveLength(0);
        const jobId = await requestEmployeeExport(
          actor,
          { q: seeded.email },
          "XLSX",
          { tx },
        );
        await runPeopleExportProcessJob(NOW, { tx, storage });
        const queryDownload = await downloadPeopleExportJob(actor, jobId, {
          tx,
          now: NOW,
          storage,
        });
        const queryParsed = parseXlsxTable(queryDownload.bytes);
        const queryRows = queryParsed.records.filter(
          (record) =>
            record.cells.length === queryParsed.header.length &&
            !record.cells[0]?.startsWith("# "),
        );
        expect(queryRows).toHaveLength(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "keeps identity/administrative search for a manager while blocking hidden contact search in both paths",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const manager = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.bulk.export",
          ],
          scopeType: "DIRECT_REPORTS",
          email: `manager-${ulid()}@example.com`,
        });
        const managerEmployee = await w8b2SeedEmployee(tx, world, {
          code: "EMP-MGR-1",
          name: "Manager Person",
          email: `manager-emp-${ulid()}@example.com`,
          phone: "081200009999",
          baseSalary: 25000000,
        });
        await tx.user.update({
          where: { id: manager.userId },
          data: { email: managerEmployee.email },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: manager.userId,
          tenantId: world.tenantId,
          email: managerEmployee.email,
          employeeId: managerEmployee.employee.id,
        });
        const reportEmployee = await w8b2SeedEmployee(tx, world, {
          code: "EMP-REPORT-1",
          name: "Direct Report",
          email: `direct-${ulid()}@example.com`,
          phone: "081200008888",
          baseSalary: 15000000,
        });
        await tx.reportingAssignment.create({
          data: {
            tenantId: world.tenantId,
            employeeId: reportEmployee.employee.id,
            managerEmployeeId: managerEmployee.employee.id,
            type: "PRIMARY",
            effectiveFrom: PAST,
          },
        });
        const storage = getStorage();
        const report = await runReport(
          manager,
          "employee.directory",
          {},
          { tx },
        );
        expect(report.rows).toHaveLength(1);
        const row = report.rows[0];
        expect(row.employeeCode).toBe("EMP-REPORT-1");
        expect(row.legalName).toBe("Direct Report");
        expect(row.orgUnitCode).toBe(world.orgUnitCode);
        expect(row.personalEmail).toBeNull();
        expect(row.phone).toBeNull();
        expect(report.maskedFields).toContain("personalEmail");
        expect(report.maskedFields).toContain("phone");
        expect(report.maskedFields).not.toContain("employeeCode");
        const xlsxRow = await w8b2LegacyXlsxRow(manager, tx, storage);
        expect(xlsxRow.employeeCode).toBe("EMP-REPORT-1");
        expect(xlsxRow.legalName).toBe("Direct Report");
        expect(xlsxRow.orgUnitCode).toBe(world.orgUnitCode);
        expect(xlsxRow.personalEmail).toBe("");
        expect(xlsxRow.phone).toBe("");
        const hiddenContact = await runReport(
          manager,
          "employee.directory",
          { q: reportEmployee.email },
          { tx },
        );
        expect(hiddenContact.rows).toHaveLength(0);
        const visibleIdentity = await runReport(
          manager,
          "employee.directory",
          { q: "Direct Report" },
          { tx },
        );
        expect(visibleIdentity.rows).toHaveLength(1);
        const jobId = await requestEmployeeExport(
          manager,
          { q: reportEmployee.email },
          "XLSX",
          { tx },
        );
        await runPeopleExportProcessJob(NOW, { tx, storage });
        const download = await downloadPeopleExportJob(manager, jobId, {
          tx,
          now: NOW,
          storage,
        });
        const parsed = parseXlsxTable(download.bytes);
        const rows = parsed.records.filter(
          (record) =>
            record.cells.length === parsed.header.length &&
            !record.cells[0]?.startsWith("# "),
        );
        expect(rows).toHaveLength(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "returns identical field values for an authorized HR actor in report and legacy XLSX",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const actor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.report.view",
            "hris.bulk.export",
            "hris.statutory.view",
            "hris.salary.view",
          ],
        });
        const seeded = await w8b2SeedEmployee(tx, world, {
          code: "EMP-FULL-1",
          name: "Full Access Person",
          email: `full-${ulid()}@example.com`,
          phone: "081200007777",
          baseSalary: 22500000,
        });
        const storage = getStorage();
        const report = await runReport(actor, "employee.directory", {}, { tx });
        const row = report.rows.find(
          (item) => (item.employeeId as string) === seeded.employee.id,
        );
        expect(row).toBeTruthy();
        expect(report.maskedFields).toEqual([]);
        const xlsxRow = await w8b2LegacyXlsxRow(actor, tx, storage);
        const fields = [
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
          "nik",
          "npwp",
          "bpjsKesehatanNo",
          "bpjsTkNo",
          "bankName",
          "bankAccountNumber",
          "bankAccountHolder",
          "baseSalary",
        ];
        for (const field of fields) {
          expect(String(row?.[field] ?? ""), field).toBe(xlsxRow[field]);
        }
        const byEmailReport = await runReport(
          actor,
          "employee.directory",
          { q: seeded.email },
          { tx },
        );
        expect(byEmailReport.rows).toHaveLength(1);
        const jobId = await requestEmployeeExport(
          actor,
          { q: seeded.email },
          "XLSX",
          { tx },
        );
        await runPeopleExportProcessJob(NOW, { tx, storage });
        const download = await downloadPeopleExportJob(actor, jobId, {
          tx,
          now: NOW,
          storage,
        });
        const parsed = parseXlsxTable(download.bytes);
        const rows = parsed.records.filter(
          (record) =>
            record.cells.length === parsed.header.length &&
            !record.cells[0]?.startsWith("# "),
        );
        expect(rows).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "filters shared saved views by report permissions while preserving owner and tenant-admin rules",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const creator = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.report.catalog.manage",
          ],
        });
        const viewer = await w8b2SeedActor(tx, world, {
          permissions: ["hris.report.view"],
        });
        const tenantAdmin = await w8b2SeedActor(tx, world, {
          permissions: ["hris.report.view", "hris.report.catalog.manage"],
        });
        const sharedDirectory = await createSavedView(
          creator,
          {
            reportKey: "employee.directory",
            name: "Shared directory",
            visibility: "SHARED",
          },
          { tx },
        );
        const sharedHeadcount = await createSavedView(
          creator,
          {
            reportKey: "employee.headcount",
            name: "Shared headcount",
            visibility: "SHARED",
          },
          { tx },
        );
        const viewerOwn = await createSavedView(
          viewer,
          {
            reportKey: "employee.headcount",
            name: "Viewer own headcount",
          },
          { tx },
        );
        const privateDirectory = await createSavedView(
          creator,
          {
            reportKey: "employee.directory",
            name: "Private directory",
          },
          { tx },
        );
        const viewerViews = await listSavedViews(viewer, { tx });
        const viewerIds = viewerViews.map((view) => view.id);
        expect(viewerIds).toContain(viewerOwn.id);
        expect(viewerIds).toContain(sharedHeadcount.id);
        expect(viewerIds).not.toContain(sharedDirectory.id);
        expect(viewerIds).not.toContain(privateDirectory.id);
        const tenantAdminIds = (await listSavedViews(tenantAdmin, { tx })).map(
          (view) => view.id,
        );
        expect(tenantAdminIds).toContain(sharedDirectory.id);
        expect(tenantAdminIds).toContain(sharedHeadcount.id);
        expect(tenantAdminIds).not.toContain(privateDirectory.id);
        const ownerWithoutReportPermissions = {
          ...creator,
          permissions: new Set<string>(),
        };
        const ownerIds = (
          await listSavedViews(ownerWithoutReportPermissions, { tx })
        ).map((view) => view.id);
        expect(ownerIds).toContain(sharedDirectory.id);
        expect(ownerIds).toContain(privateDirectory.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces reporting permissions and hris.export on legacy download for REPORTING-origin artifacts only",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const storage = getStorage();
        const actor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.bulk.export",
            "hris.report.view",
            "hris.employee.read",
            "hris.report.export",
            "hris.export",
          ],
        });
        const baselessActor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.bulk.export",
            "hris.report.view",
            "hris.employee.read",
            "hris.report.export",
          ],
        });
        const legacyActor = await w8b2SeedActor(tx, world, {
          permissions: ["hris.bulk.export"],
        });
        const reportingKey = `tenants/${world.tenantId}/exports/reporting-${ulid()}.xlsx`;
        const legacyKey = `tenants/${world.tenantId}/exports/legacy-${ulid()}.xlsx`;
        await storage.put(
          reportingKey,
          new Uint8Array(Buffer.from("reporting-artifact", "utf8")),
        );
        await storage.put(
          legacyKey,
          new Uint8Array(Buffer.from("legacy-artifact", "utf8")),
        );
        const filters = { __requestedCompanyIds: [world.companyId] };
        const reportingJob = await tx.reportExportJob.create({
          data: {
            tenantId: world.tenantId,
            requestedBy: actor.userId,
            reportKey: "employee.directory",
            format: "XLSX",
            filters,
            origin: "REPORTING",
            status: "DONE",
            rowCount: 1,
            artifactStorageKey: reportingKey,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        const allowedReporting = await downloadPeopleExportJob(
          actor,
          reportingJob.id,
          { tx, now: NOW, storage },
        );
        expect(Buffer.from(allowedReporting.bytes).toString("utf8")).toBe(
          "reporting-artifact",
        );
        const baselessJob = await tx.reportExportJob.create({
          data: {
            tenantId: world.tenantId,
            requestedBy: baselessActor.userId,
            reportKey: "employee.directory",
            format: "XLSX",
            filters,
            origin: "REPORTING",
            status: "DONE",
            rowCount: 1,
            artifactStorageKey: reportingKey,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        const missingSensitive = await capturePermissionError(
          downloadPeopleExportJob(baselessActor, baselessJob.id, {
            tx,
            now: NOW,
            storage,
          }),
        );
        expect(missingSensitive.code).toBe("FORBIDDEN_SCOPE");
        const legacyJob = await tx.reportExportJob.create({
          data: {
            tenantId: world.tenantId,
            requestedBy: legacyActor.userId,
            reportKey: "employee.directory",
            format: "XLSX",
            filters,
            origin: "PEOPLE_EXPORT",
            status: "DONE",
            rowCount: 1,
            artifactStorageKey: legacyKey,
            artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
          },
        });
        const allowedLegacy = await downloadPeopleExportJob(
          legacyActor,
          legacyJob.id,
          { tx, now: NOW, storage },
        );
        expect(Buffer.from(allowedLegacy.bytes).toString("utf8")).toBe(
          "legacy-artifact",
        );
        const queuedReportingJob = await tx.reportExportJob.create({
          data: {
            tenantId: world.tenantId,
            requestedBy: actor.userId,
            reportKey: "employee.directory",
            format: "XLSX",
            filters,
            origin: "REPORTING",
            status: "QUEUED",
          },
        });
        const processResult = await runPeopleExportProcessJob(NOW, {
          tx,
          storage,
          jobIds: [queuedReportingJob.id],
        });
        expect(processResult.processed).toBe(0);
        const stillQueued = await tx.reportExportJob.findUniqueOrThrow({
          where: { id: queuedReportingJob.id },
        });
        expect(stillQueued.status).toBe("QUEUED");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "applies identical default and explicit status filtering in report and legacy XLSX",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const actor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.report.view",
            "hris.bulk.export",
          ],
        });
        const storage = getStorage();
        await w8b2SeedEmployee(tx, world, {
          code: "EMP-STATUS-A",
          name: "Active Status",
          email: `active-${ulid()}@example.com`,
          phone: "081200001001",
          baseSalary: 15000000,
          status: "ACTIVE",
        });
        await w8b2SeedEmployee(tx, world, {
          code: "EMP-STATUS-T",
          name: "Terminated Status",
          email: `terminated-${ulid()}@example.com`,
          phone: "081200001002",
          baseSalary: 16000000,
          status: "TERMINATED",
        });
        await w8b2SeedEmployee(tx, world, {
          code: "EMP-STATUS-AR",
          name: "Archived Status",
          email: `archived-${ulid()}@example.com`,
          phone: "081200001003",
          baseSalary: 17000000,
          status: "ARCHIVED",
        });
        const reportCodes = (result: {
          rows: Array<Record<string, unknown>>;
        }) => result.rows.map((row) => row.employeeCode);
        const xlsxCodes = (rows: Array<Record<string, string>>) =>
          rows.map((row) => row.employeeCode);
        const defaultReport = await runReport(
          actor,
          "employee.directory",
          {},
          { tx },
        );
        expect(reportCodes(defaultReport)).toEqual([
          "EMP-STATUS-A",
          "EMP-STATUS-AR",
          "EMP-STATUS-T",
        ]);
        expect(
          xlsxCodes(await w8b2LegacyXlsxRows(actor, tx, storage, {})),
        ).toEqual(reportCodes(defaultReport));
        const terminatedReport = await runReport(
          actor,
          "employee.directory",
          { status: "TERMINATED" },
          { tx },
        );
        expect(reportCodes(terminatedReport)).toEqual(["EMP-STATUS-T"]);
        expect(
          xlsxCodes(
            await w8b2LegacyXlsxRows(actor, tx, storage, {
              status: "TERMINATED",
            }),
          ),
        ).toEqual(["EMP-STATUS-T"]);
        const archivedReport = await runReport(
          actor,
          "employee.directory",
          { status: "ARCHIVED" },
          { tx },
        );
        expect(reportCodes(archivedReport)).toEqual(["EMP-STATUS-AR"]);
        expect(
          xlsxCodes(
            await w8b2LegacyXlsxRows(actor, tx, storage, {
              status: "ARCHIVED",
            }),
          ),
        ).toEqual(["EMP-STATUS-AR"]);
        const activeReport = await runReport(
          actor,
          "employee.directory",
          { status: "ACTIVE" },
          { tx },
        );
        expect(reportCodes(activeReport)).toEqual(["EMP-STATUS-A"]);
        expect(
          xlsxCodes(
            await w8b2LegacyXlsxRows(actor, tx, storage, { status: "ACTIVE" }),
          ),
        ).toEqual(["EMP-STATUS-A"]);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "scopes hidden-field search per row for a manager with mixed direct and non-direct colleagues",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const manager = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.bulk.export",
          ],
          scopeType: "COMPANY",
        });
        const selfEmployee = await w8b2SeedEmployee(tx, world, {
          code: "EMP-MGR-OWN",
          name: "Manager Person",
          email: `manager-own-${ulid()}@example.com`,
          phone: "081200002001",
          baseSalary: 26000000,
        });
        await tx.user.update({
          where: { id: manager.userId },
          data: { email: selfEmployee.email },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: manager.userId,
          tenantId: world.tenantId,
          email: selfEmployee.email,
          employeeId: selfEmployee.employee.id,
        });
        const directReport = await w8b2SeedEmployee(tx, world, {
          code: "EMP-MGR-DR",
          name: "Direct Report",
          email: `direct-report-${ulid()}@example.com`,
          phone: "081200002002",
          baseSalary: 18000000,
        });
        const hiddenColleague = await w8b2SeedEmployee(tx, world, {
          code: "EMP-HIDDEN-COL",
          name: "Hidden Colleague",
          email: `hidden-colleague-${ulid()}@example.com`,
          phone: "081200002003",
          baseSalary: 19000000,
        });
        await tx.reportingAssignment.create({
          data: {
            tenantId: world.tenantId,
            employeeId: directReport.employee.id,
            managerEmployeeId: selfEmployee.employee.id,
            type: "PRIMARY",
            effectiveFrom: PAST,
          },
        });
        const storage = getStorage();
        const report = await runReport(
          manager,
          "employee.directory",
          {},
          { tx },
        );
        const byId = new Map(
          report.rows.map((row) => [row.employeeId as string, row]),
        );
        const directRow = byId.get(directReport.employee.id);
        const hiddenRow = byId.get(hiddenColleague.employee.id);
        const selfRow = byId.get(selfEmployee.employee.id);
        expect(directRow).toBeTruthy();
        expect(directRow?.employeeCode).toBe("EMP-MGR-DR");
        expect(directRow?.legalName).toBe("Direct Report");
        expect(directRow?.orgUnitCode).toBe(world.orgUnitCode);
        expect(directRow?.personalEmail).toBeNull();
        expect(directRow?.phone).toBeNull();
        expect(hiddenRow).toBeTruthy();
        expect(hiddenRow?.employeeCode).toBeNull();
        expect(hiddenRow?.legalName).toBeNull();
        expect(hiddenRow?.personalEmail).toBeNull();
        expect(hiddenRow?.phone).toBeNull();
        expect(hiddenRow?.orgUnitCode).toBeNull();
        expect(hiddenRow?.status).toBeNull();
        expect(selfRow?.employeeCode).toBe("EMP-MGR-OWN");
        expect(selfRow?.legalName).toBe("Manager Person");
        expect(selfRow?.personalEmail).toBe(selfEmployee.email);
        expect(selfRow?.phone).toBe(selfEmployee.phone);
        expect(report.maskedFields).toEqual(
          expect.arrayContaining([
            "employeeCode",
            "legalName",
            "personalEmail",
          ]),
        );
        const xlsxRows = await w8b2LegacyXlsxRows(manager, tx, storage, {});
        expect(xlsxRows).toHaveLength(3);
        const xlsxDirect = xlsxRows.find(
          (row) => row.employeeCode === "EMP-MGR-DR",
        );
        const xlsxSelf = xlsxRows.find(
          (row) => row.employeeCode === "EMP-MGR-OWN",
        );
        const xlsxHidden = xlsxRows.find((row) => row.employeeCode === "");
        expect(xlsxDirect?.legalName).toBe("Direct Report");
        expect(xlsxDirect?.orgUnitCode).toBe(world.orgUnitCode);
        expect(xlsxDirect?.personalEmail).toBe("");
        expect(xlsxDirect?.phone).toBe("");
        expect(xlsxSelf?.legalName).toBe("Manager Person");
        expect(xlsxSelf?.personalEmail).toBe(selfEmployee.email);
        expect(xlsxHidden?.legalName).toBe("");
        expect(xlsxHidden?.personalEmail).toBe("");
        expect(xlsxHidden?.phone).toBe("");
        expect(xlsxHidden?.orgUnitCode).toBe("");
        expect(
          (
            await runReport(
              manager,
              "employee.directory",
              { q: "Hidden Colleague" },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(manager, tx, storage, {
            q: "Hidden Colleague",
          }),
        ).toHaveLength(0);
        expect(
          (
            await runReport(
              manager,
              "employee.directory",
              { q: "EMP-HIDDEN-COL" },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(manager, tx, storage, {
            q: "EMP-HIDDEN-COL",
          }),
        ).toHaveLength(0);
        expect(
          (
            await runReport(
              manager,
              "employee.directory",
              { q: hiddenColleague.email },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(manager, tx, storage, {
            q: hiddenColleague.email,
          }),
        ).toHaveLength(0);
        const visibleSearch = await runReport(
          manager,
          "employee.directory",
          { q: "Direct Report" },
          { tx },
        );
        expect(visibleSearch.rows).toHaveLength(1);
        expect(visibleSearch.rows[0]?.employeeCode).toBe("EMP-MGR-DR");
        const visibleXlsx = await w8b2LegacyXlsxRows(manager, tx, storage, {
          q: "Direct Report",
        });
        expect(visibleXlsx).toHaveLength(1);
        expect(visibleXlsx[0]?.employeeCode).toBe("EMP-MGR-DR");
        const restricted = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.bulk.export",
          ],
          scopeType: "COMPANY",
        });
        expect(
          (
            await runReport(
              restricted,
              "employee.directory",
              { q: "Hidden Colleague" },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(restricted, tx, storage, {
            q: "Hidden Colleague",
          }),
        ).toHaveLength(0);
        const authorized = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.employee.update",
            "hris.report.view",
            "hris.bulk.export",
          ],
          scopeType: "COMPANY",
        });
        const authorizedReport = await runReport(
          authorized,
          "employee.directory",
          { q: "Hidden Colleague" },
          { tx },
        );
        expect(authorizedReport.rows).toHaveLength(1);
        expect(authorizedReport.rows[0]?.legalName).toBe("Hidden Colleague");
        const authorizedXlsx = await w8b2LegacyXlsxRows(
          authorized,
          tx,
          storage,
          {
            q: "Hidden Colleague",
          },
        );
        expect(authorizedXlsx).toHaveLength(1);
        expect(authorizedXlsx[0]?.legalName).toBe("Hidden Colleague");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "does not grant manager field visibility or hidden-field search for department-scoped actors",
    async () => {
      await withRollback(async (tx) => {
        const world = await seedW8B2World(tx);
        const departmentActor = await w8b2SeedActor(tx, world, {
          permissions: [
            "hris.employee.read",
            "hris.report.view",
            "hris.bulk.export",
          ],
          scopeType: "DEPARTMENT",
          orgUnitId: world.orgUnitId,
        });
        const selfEmployee = await w8b2SeedEmployee(tx, world, {
          code: "EMP-DEPT-MGR",
          name: "Department Manager",
          email: `dept-manager-${ulid()}@example.com`,
          phone: "081200003001",
          baseSalary: 27000000,
        });
        await tx.user.update({
          where: { id: departmentActor.userId },
          data: { email: selfEmployee.email },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: departmentActor.userId,
          tenantId: world.tenantId,
          email: selfEmployee.email,
          employeeId: selfEmployee.employee.id,
        });
        const colleague = await w8b2SeedEmployee(tx, world, {
          code: "EMP-DEPT-COL",
          name: "Department Colleague",
          email: `dept-colleague-${ulid()}@example.com`,
          phone: "081200003002",
          baseSalary: 20000000,
        });
        const storage = getStorage();
        const report = await runReport(
          departmentActor,
          "employee.directory",
          {},
          { tx },
        );
        expect(report.rows).toHaveLength(2);
        const colleagueRow = report.rows.find(
          (row) => row.employeeId === colleague.employee.id,
        );
        const selfRow = report.rows.find(
          (row) => row.employeeId === selfEmployee.employee.id,
        );
        expect(colleagueRow?.employeeCode).toBeNull();
        expect(colleagueRow?.legalName).toBeNull();
        expect(colleagueRow?.orgUnitCode).toBeNull();
        expect(colleagueRow?.status).toBeNull();
        expect(colleagueRow?.personalEmail).toBeNull();
        expect(colleagueRow?.phone).toBeNull();
        expect(selfRow?.employeeCode).toBe("EMP-DEPT-MGR");
        expect(selfRow?.legalName).toBe("Department Manager");
        expect(report.maskedFields).toEqual(
          expect.arrayContaining([
            "employeeCode",
            "legalName",
            "personalEmail",
          ]),
        );
        const xlsxRows = await w8b2LegacyXlsxRows(
          departmentActor,
          tx,
          storage,
          {},
        );
        expect(xlsxRows).toHaveLength(2);
        const xlsxColleague = xlsxRows.find((row) => row.employeeCode === "");
        const xlsxSelf = xlsxRows.find(
          (row) => row.employeeCode === "EMP-DEPT-MGR",
        );
        expect(xlsxColleague?.legalName).toBe("");
        expect(xlsxColleague?.orgUnitCode).toBe("");
        expect(xlsxColleague?.status).toBe("");
        expect(xlsxColleague?.personalEmail).toBe("");
        expect(xlsxSelf?.legalName).toBe("Department Manager");
        expect(
          (
            await runReport(
              departmentActor,
              "employee.directory",
              { q: "Department Colleague" },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(departmentActor, tx, storage, {
            q: "Department Colleague",
          }),
        ).toHaveLength(0);
        expect(
          (
            await runReport(
              departmentActor,
              "employee.directory",
              { q: colleague.email },
              { tx },
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          await w8b2LegacyXlsxRows(departmentActor, tx, storage, {
            q: colleague.email,
          }),
        ).toHaveLength(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
