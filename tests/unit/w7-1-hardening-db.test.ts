import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { getPlatformPrisma } from "@/lib/platform/db";
import { REDACTED_VALUE } from "@/lib/platform/redaction";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;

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

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `TEST-W71-GROUP-${runMarker}`, name: "W7.1 hardening test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-W71-TENANT-${runMarker}`,
      name: "W7.1 hardening tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
});

afterAll(async () => {
  // Rollback-only test: no audit rows may remain for the throwaway tenant.
  const auditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (auditRows !== 0) {
    throw new Error(`Expected rollback-only audits, found ${auditRows}.`);
  }
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});

describe("audit snapshot redaction", () => {
  it("redacts identity, contact, statutory, bank, payroll, assessment and offer values in DB snapshots", async () => {
    const sensitivePayload = {
      legalName: "Siti Rahma",
      preferredName: "Siti",
      fullName: "Budi Candidate",
      candidateName: "Budi Candidate",
      personalEmail: "siti.personal@example.com",
      email: "user@example.com",
      phone: "+628123456789",
      nik: "3173010101900001",
      npwp: "09.123.456.7-890.000",
      bpjsKesehatanNo: "0001234567890",
      bpjsTkNo: "2101123456789",
      bankName: "Bank Mandiri",
      bankAccountNumber: "1234567890123456",
      bankAccountHolder: "Siti Rahma",
      baseSalary: "15000000.00",
      gross: "15500000.00",
      net: "14000000.00",
      amount: "1000000.00",
      scores: { self: 4, manager: 5 },
      comments: "Strong performer",
      overallRating: "4.5",
      calibratedRating: "4.3",
      calibrationNotes: "Calibration note",
      evaluationNote: "Evaluation note secret",
      offeredSalary: "25000000",
      offerAmount: "25.000.000",
      totalCompensation: "25.000.000",
      nested: {
        candidate_name: "Budi Candidate",
        bank_account_number: "1234567890123456",
        offer_salary: "25000000",
        safe: "visible",
      },
    };
    const stored = await withRollback(async (tx) => {
      await writeAudit(tx, {
        tenantId,
        action: "W7_HARDENING_REDACTION_TEST",
        entityType: "Test",
        entityId: `w71-${runMarker}`,
        before: { ...sensitivePayload, safeNote: "before" },
        after: { ...sensitivePayload, safeNote: "after" },
      });
      return tx.auditEvent.findFirstOrThrow({
        where: { tenantId, action: "W7_HARDENING_REDACTION_TEST" },
      });
    });
    const after = stored.after as Record<string, unknown>;
    const before = stored.before as Record<string, unknown>;
    for (const key of [
      "legalName",
      "preferredName",
      "fullName",
      "candidateName",
      "personalEmail",
      "email",
      "phone",
      "nik",
      "npwp",
      "bpjsKesehatanNo",
      "bpjsTkNo",
      "bankName",
      "bankAccountNumber",
      "bankAccountHolder",
      "baseSalary",
      "gross",
      "net",
      "amount",
      "scores",
      "comments",
      "overallRating",
      "calibratedRating",
      "calibrationNotes",
      "evaluationNote",
      "offeredSalary",
      "offerAmount",
      "totalCompensation",
    ]) {
      expect(after[key], key).toBe(REDACTED_VALUE);
      expect(before[key], `before.${key}`).toBe(REDACTED_VALUE);
    }
    expect(after.safeNote).toBe("after");
    expect(after.nested).toEqual({
      candidate_name: REDACTED_VALUE,
      bank_account_number: REDACTED_VALUE,
      offer_salary: REDACTED_VALUE,
      safe: "visible",
    });
    const serialized = JSON.stringify({ before, after });
    for (const secret of [
      "Siti Rahma",
      "Budi Candidate",
      "siti.personal@example.com",
      "user@example.com",
      "+628123456789",
      "3173010101900001",
      "09.123.456.7-890.000",
      "0001234567890",
      "2101123456789",
      "Bank Mandiri",
      "1234567890123456",
      "15000000.00",
      "15500000.00",
      "14000000.00",
      "1000000.00",
      "Strong performer",
      "Calibration note",
      "Evaluation note secret",
      "25000000",
      "25.000.000",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });
});
