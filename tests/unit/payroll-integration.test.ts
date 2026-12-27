import "dotenv/config";
import { describe, expect, it } from "vitest";
import { ulid } from "ulid";
import { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  getPayrollIntegrationStatus,
  retryPayrollPaymentAttempt,
} from "@/lib/payroll/integration";

class RollbackSignal extends Error {}
async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const prisma = getPlatformPrisma();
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

async function seedFixture(tx: Prisma.TransactionClient) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `PI-G-${marker}`, name: "Payroll integration group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `PI-T-${marker}`,
      name: "Payroll integration tenant",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `PI-C-${marker}`,
      name: "Payroll integration company",
    },
  });
  const period = await tx.payrollPeriod.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      periodMonth: "2026-01",
      cutOffDate: new Date("2026-01-31T00:00:00.000Z"),
    },
  });
  const run = await tx.payrollRun.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      periodId: period.id,
      createdBy: "test",
    },
  });
  const failed = await tx.paymentAttempt.create({
    data: {
      tenantId: tenant.id,
      runId: run.id,
      amount: new Prisma.Decimal("1000000"),
      reference: "REF-FAILED",
      status: "FAILED",
      createdBy: "test",
    },
  });
  const actor: ActorContext = {
    userId: "payroll-integration-actor",
    tenantId: tenant.id,
    companyIds: [company.id],
    permissions: new Set(["hris.payroll.integration.manage"]),
    scopes: [
      {
        scopeType: "COMPANY",
        companyId: company.id,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_payroll_int",
  };
  return { tenant, company, run, failed, actor };
}

describe("payroll integration management", () => {
  it("returns status counts and retries a failed payment attempt with audit", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const status = await getPayrollIntegrationStatus(fixture.actor, {}, tx);
      expect(status.provider).toBe("LOCAL");
      expect(status.counts.failed).toBe(1);
      expect(status.recentFailures.map((row) => row.id)).toEqual([
        fixture.failed.id,
      ]);
      const retried = await retryPayrollPaymentAttempt(
        fixture.actor,
        { paymentAttemptId: fixture.failed.id, reason: "provider retry" },
        tx,
      );
      expect(retried.status).toBe("PENDING");
      const audit = await tx.auditEvent.findFirst({
        where: {
          tenantId: fixture.tenant.id,
          action: "PAYROLL_INTEGRATION_RETRY",
        },
      });
      expect(audit?.entityId).toBe(fixture.failed.id);
      const again = await retryPayrollPaymentAttempt(
        fixture.actor,
        { paymentAttemptId: fixture.failed.id },
        tx,
      ).catch((error) => error);
      expect(again).toBeInstanceOf(DomainError);
      expect((again as DomainError).code).toBe("CONFLICT_STATE");
    });
  });

  it("requires the integration permission", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const deniedActor = { ...fixture.actor, permissions: new Set<string>() };
      const error = await getPayrollIntegrationStatus(
        deniedActor,
        {},
        tx,
      ).catch((caught) => caught);
      expect(error).toBeInstanceOf(PermissionError);
      expect((error as PermissionError).code).toBe("FORBIDDEN_SCOPE");
    });
  });
});
