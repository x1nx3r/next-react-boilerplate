import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { getRegisteredJobNames, resetJobs } from "@/lib/platform/jobs";
import { runLeaveAccrualJob } from "@/lib/attendance/leave-accrual";
const DB_TEST_TIMEOUT = 20_000;
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyId: string;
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
async function ensureEmploymentType(
  tx: Prisma.TransactionClient,
  code: string,
): Promise<string> {
  const existing = await tx.masterValue.findFirst({
    where: { tenantId, type: "EMPLOYMENT_TYPE", code },
  });
  if (existing) return existing.id;
  const created = await tx.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code,
      name: code,
      active: true,
    },
  });
  return created.id;
}
async function createActiveEmployee(
  tx: Prisma.TransactionClient,
  code: string,
  employmentTypeCode = "FULL_TIME",
): Promise<string> {
  const employmentTypeId = await ensureEmploymentType(tx, employmentTypeCode);
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: `Accrual Employee ${code}`,
      personalEmail: `${code.toLowerCase()}-${runMarker}@example.com`,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `ACC-${code}-${runMarker}`,
      companyId,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      employmentTypeId,
      startDate: new Date("2020-01-01T00:00:00.000Z"),
      status: "ACTIVE",
      statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  return employee.id;
}
async function createLeaveType(
  tx: Prisma.TransactionClient,
  input: {
    code: string;
    accrualMethod: "MONTHLY" | "ANNUAL_GRANT" | "NONE";
    annualQuota: string | null;
    carryForwardCap?: string | null;
    expiryPolicy?: Prisma.InputJsonValue | null;
    eligibleEmploymentTypes?: string[];
  },
): Promise<string> {
  const type = await tx.leaveType.create({
    data: {
      tenantId,
      code: input.code,
      name: input.code,
      unit: "DAY",
      accrualMethod: input.accrualMethod,
      annualQuota: input.annualQuota,
      carryForwardCap: input.carryForwardCap ?? null,
      expiryPolicy: input.expiryPolicy ?? undefined,
      eligibleEmploymentTypes: input.eligibleEmploymentTypes ?? ["FULL_TIME"],
      active: true,
    },
  });
  return type.id;
}
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Accrual Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Accrual Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Accrual Company",
      timezone: "Asia/Jakarta",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
});
afterAll(async () => {
  await prisma.leaveBalanceLedger.deleteMany({ where: { tenantId } });
  await prisma.leaveBalance.deleteMany({ where: { tenantId } });
  await prisma.leaveRequest.deleteMany({ where: { tenantId } });
  await prisma.leaveType.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});
describe("leave.accrual job", () => {
  it("is registered in the built-in job registry", () => {
    resetJobs();
    expect(getRegisteredJobNames()).toContain("leave.accrual");
  });
  it(
    "grants monthly accrual once per month and never double-grants on rerun",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "MONTHLY");
        const leaveTypeId = await createLeaveType(tx, {
          code: "MONTHLY_ACCRUAL",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
        });
        const feb = new Date("2026-02-01T06:00:00.000Z");
        const first = await runLeaveAccrualJob(feb, { tenantId, tx });
        expect(first.grants).toBe(1);
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(balance.granted)).toBe(1);
        const rerun = await runLeaveAccrualJob(feb, { tenantId, tx });
        expect(rerun.grants).toBe(0);
        const afterRerun = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: balance.id },
        });
        expect(Number(afterRerun.granted)).toBe(1);
        const march = await runLeaveAccrualJob(
          new Date("2026-03-01T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(march.grants).toBe(1);
        const marchBalance = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: balance.id },
        });
        expect(Number(marchBalance.granted)).toBe(2);
        const grants = await tx.leaveBalanceLedger.findMany({
          where: { employeeId, leaveTypeId, bucket: "GRANT" },
          orderBy: { createdAt: "asc" },
        });
        expect(grants.map((row) => row.referenceId)).toEqual([
          "2026-02",
          "2026-03",
        ]);
        expect(grants.every((row) => Number(row.delta) === 1)).toBe(true);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "uses employee leave quota overrides for monthly accrual",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "OVERRIDE");
        const leaveTypeId = await createLeaveType(tx, {
          code: "OVERRIDE_ACCRUAL",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
        });
        await tx.employeeLeaveQuotaOverride.create({
          data: {
            tenantId,
            employeeId,
            leaveTypeId,
            periodYear: 2026,
            annualQuota: 24,
            reason: "Approved employee quota",
            createdBy: "test-admin",
          },
        });
        await runLeaveAccrualJob(new Date("2026-02-01T06:00:00.000Z"), {
          tenantId,
          tx,
        });
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(balance.granted)).toBe(2);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "caps monthly accrual at the annual quota",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "CAP");
        const leaveTypeId = await createLeaveType(tx, {
          code: "CAP_ACCRUAL",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
        });
        await tx.leaveBalance.create({
          data: {
            tenantId,
            employeeId,
            leaveTypeId,
            periodYear: 2026,
            granted: "11.50",
          },
        });
        const result = await runLeaveAccrualJob(
          new Date("2026-02-01T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(result.grants).toBe(1);
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(balance.granted)).toBe(12);
        const capped = await runLeaveAccrualJob(
          new Date("2026-03-01T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(capped.grants).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "grants ANNUAL_GRANT once per year",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "ANNUAL");
        const leaveTypeId = await createLeaveType(tx, {
          code: "ANNUAL_GRANT_TYPE",
          accrualMethod: "ANNUAL_GRANT",
          annualQuota: "10",
        });
        const now = new Date("2026-02-01T06:00:00.000Z");
        const first = await runLeaveAccrualJob(now, { tenantId, tx });
        expect(first.grants).toBe(1);
        const second = await runLeaveAccrualJob(now, { tenantId, tx });
        expect(second.grants).toBe(0);
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(balance.granted)).toBe(10);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { employeeId, leaveTypeId, bucket: "GRANT" },
        });
        expect(ledger).toHaveLength(1);
        expect(ledger[0]?.referenceId).toBe("2026");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "computes carry-forward at period start from the previous year",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "CARRY");
        const leaveTypeId = await createLeaveType(tx, {
          code: "CARRY_TYPE",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
          carryForwardCap: "6",
          expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
        });
        await tx.leaveBalance.create({
          data: {
            tenantId,
            employeeId,
            leaveTypeId,
            periodYear: 2025,
            granted: "10",
            used: "2",
          },
        });
        const jan1 = new Date("2026-01-01T06:00:00.000Z");
        const first = await runLeaveAccrualJob(jan1, { tenantId, tx });
        expect(first.carryForwards).toBe(1);
        expect(first.grants).toBe(1);
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(balance.carriedForward)).toBe(4);
        expect(Number(balance.granted)).toBe(1);
        const rerun = await runLeaveAccrualJob(jan1, { tenantId, tx });
        expect(rerun.carryForwards).toBe(0);
        expect(rerun.grants).toBe(0);
        const carried = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: balance.id },
        });
        expect(Number(carried.carriedForward)).toBe(4);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { employeeId, leaveTypeId, bucket: "CARRY_FORWARD" },
        });
        expect(ledger).toHaveLength(1);
        expect(Number(ledger[0]?.delta)).toBe(4);
        expect(ledger[0]?.referenceId).toBe("2025->2026");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "expires unused carry-forward after the expiry date once",
    async () => {
      await withRollback(async (tx) => {
        const employeeId = await createActiveEmployee(tx, "EXPIRE");
        const leaveTypeId = await createLeaveType(tx, {
          code: "EXPIRE_TYPE",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
          carryForwardCap: "6",
          expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
        });
        await tx.leaveBalance.create({
          data: {
            tenantId,
            employeeId,
            leaveTypeId,
            periodYear: 2026,
            granted: "12",
            carriedForward: "6",
            used: "4",
          },
        });
        const before = await runLeaveAccrualJob(
          new Date("2026-03-30T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(before.expiries).toBe(0);
        const untouched = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId,
              leaveTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(untouched.expired)).toBe(0);
        const expiryDate = new Date("2026-03-31T06:00:00.000Z");
        const first = await runLeaveAccrualJob(expiryDate, { tenantId, tx });
        expect(first.expiries).toBe(1);
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: untouched.id },
        });
        expect(Number(balance.expired)).toBe(6);
        const rerun = await runLeaveAccrualJob(expiryDate, { tenantId, tx });
        expect(rerun.expiries).toBe(0);
        const afterRerun = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: untouched.id },
        });
        expect(Number(afterRerun.expired)).toBe(6);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { employeeId, leaveTypeId, bucket: "EXPIRE" },
        });
        expect(ledger).toHaveLength(1);
        expect(Number(ledger[0]?.delta)).toBe(6);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "filters accrual by eligibleEmploymentTypes and audits the run per tenant",
    async () => {
      await withRollback(async (tx) => {
        const internId = await createActiveEmployee(tx, "INTERN", "INTERN");
        const fullTimeId = await createActiveEmployee(tx, "FULL", "FULL_TIME");
        const scopedTypeId = await createLeaveType(tx, {
          code: "FULL_ONLY",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
          eligibleEmploymentTypes: ["FULL_TIME"],
        });
        const openTypeId = await createLeaveType(tx, {
          code: "ALL_TYPES",
          accrualMethod: "MONTHLY",
          annualQuota: "12",
          eligibleEmploymentTypes: [],
        });
        const result = await runLeaveAccrualJob(
          new Date("2026-02-01T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(result.grants).toBe(3);
        const internScoped = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: internId,
              leaveTypeId: scopedTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(internScoped).toBeNull();
        const fullScoped = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: fullTimeId,
              leaveTypeId: scopedTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(fullScoped.granted)).toBe(1);
        const internOpen = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: internId,
              leaveTypeId: openTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(internOpen.granted)).toBe(1);
        const fullOpen = await tx.leaveBalance.findUniqueOrThrow({
          where: {
            employeeId_leaveTypeId_periodYear: {
              employeeId: fullTimeId,
              leaveTypeId: openTypeId,
              periodYear: 2026,
            },
          },
        });
        expect(Number(fullOpen.granted)).toBe(1);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_ACCRUAL_COMPLETED" },
        });
        expect(audits).toHaveLength(1);
        const after = audits[0]?.after as Record<string, unknown> | null;
        expect(after?.grants).toBe(3);
        expect(after?.employees).toBe(2);
        expect(after?.carryForwards).toBe(0);
        expect(after?.expiries).toBe(0);
        expect(Object.keys(after ?? {}).sort()).toEqual([
          "carryForwards",
          "employees",
          "expiries",
          "grants",
          "runId",
          "triggeredAt",
        ]);
        const rerun = await runLeaveAccrualJob(
          new Date("2026-02-01T06:00:00.000Z"),
          { tenantId, tx },
        );
        expect(rerun.grants).toBe(0);
        const afterRerun = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_ACCRUAL_COMPLETED" },
        });
        expect(afterRerun).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
