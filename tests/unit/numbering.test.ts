import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { nextEmployeeCode } from "@/lib/people/numbering";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyId: string;
let templateId: string;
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
  throw new Error("Expected a DomainError to be thrown.");
}

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

async function createExistingEmployee(
  tx: Prisma.TransactionClient,
  employeeCode: string,
): Promise<void> {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Collision ${employeeCode} ${ulid()}` },
  });
  await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode,
      companyId,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
    },
  });
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-NUM-GROUP-${runMarker}`, name: "W1.1 numbering test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-NUM-TENANT-${runMarker}`,
      name: "W1.1 numbering tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: { tenantId, groupId, code: `NUM-${runMarker}`, name: "Numbering Co" },
  });
  companyId = company.id;
  const template = await prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "NUM-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
  templateId = template.id;
});

afterEach(async () => {
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(`Expected no audit rows, found ${strayAuditRows}`);
  }
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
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

describe("nextEmployeeCode", () => {
  it(
    "allocates sequential codes and creates the counter row using the template key",
    async () => {
      await withRollback(async (tx) => {
        const first = await nextEmployeeCode(tx, tenantId);
        const second = await nextEmployeeCode(tx, tenantId);
        expect(first).toBe("NUM-00001");
        expect(second).toBe("NUM-00002");
        const rows = await tx.numberSequence.findMany({ where: { tenantId } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.key).toBe(templateId);
        expect(rows[0]?.nextValue).toBe(2);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "uses a per-year key for YEARLY templates and never the bare template id",
    async () => {
      const year = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
        }).format(new Date()),
      );
      await withRollback(async (tx) => {
        await tx.employeeCodeTemplate.update({
          where: { id: templateId },
          data: { resetPolicy: "YEARLY", yearFlag: true },
        });
        const code = await nextEmployeeCode(tx, tenantId);
        expect(code).toBe(`NUM-00001-${year}`);
        const rows = await tx.numberSequence.findMany({ where: { tenantId } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.key).toBe(`${templateId}:${year}`);
        expect(rows[0]?.key).not.toBe(templateId);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "retries once when the allocated code already exists",
    async () => {
      await withRollback(async (tx) => {
        await createExistingEmployee(tx, "NUM-00001");
        const code = await nextEmployeeCode(tx, tenantId);
        expect(code).toBe("NUM-00002");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "throws EMPLOYEE_CODE_CONFLICT after a second collision",
    async () => {
      await withRollback(async (tx) => {
        await createExistingEmployee(tx, "NUM-00001");
        await createExistingEmployee(tx, "NUM-00002");
        const error = await captureDomainError(nextEmployeeCode(tx, tenantId));
        expect(error.code).toBe("EMPLOYEE_CODE_CONFLICT");
        expect(error.httpStatus).toBe(409);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "allocates unique codes across concurrent transactions",
    async () => {
      await prisma.numberSequence.deleteMany({ where: { tenantId } });
      const codes = await Promise.all(
        Array.from({ length: 5 }, () =>
          prisma.$transaction((tx) => nextEmployeeCode(tx, tenantId)),
        ),
      );
      expect(new Set(codes).size).toBe(5);
      expect([...codes].sort()).toEqual([
        "NUM-00001",
        "NUM-00002",
        "NUM-00003",
        "NUM-00004",
        "NUM-00005",
      ]);
      const rows = await prisma.numberSequence.findMany({
        where: { tenantId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.nextValue).toBe(5);
    },
    DB_TEST_TIMEOUT,
  );
});
