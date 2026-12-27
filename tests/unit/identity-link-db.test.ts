import "dotenv/config";
import { describe, expect, it } from "vitest";
import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import type { ScopeDb } from "@/lib/identity/scope";
import { resolveActorEmployeeId } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";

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

async function seedLinkedEmployee(tx: Prisma.TransactionClient) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `IL-G-${marker}`, name: "IdentityLink test group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `IL-T-${marker}`,
      name: "IdentityLink test tenant",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `IL-C-${marker}`,
      name: "IdentityLink test company",
    },
  });
  const email = `linked-${marker}@example.com`;
  const user = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Linked Employee",
      email,
      status: "ACTIVE",
      accountType: "EMPLOYEE",
    },
  });
  const person = await tx.person.create({
    data: {
      tenantId: tenant.id,
      legalName: "Linked Employee",
      personalEmail: email,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      employeeCode: `IL-EMP-${marker}`,
      companyId: company.id,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2020-01-01T00:00:00.000Z"),
    },
  });
  await tx.identityLink.create({
    data: {
      userId: user.id,
      tenantId: tenant.id,
      provider: "PASSWORD",
      externalSubject: user.id,
      emailSnapshot: email,
      personId: person.id,
      employeeId: employee.id,
    },
  });
  return {
    tenantId: tenant.id,
    userId: user.id,
    employeeId: employee.id,
    personId: person.id,
    email,
  };
}

describe("IdentityLink employee mapping", () => {
  it("resolves the employee from the persisted link and survives an email change", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedLinkedEmployee(tx);
      const actor = { userId: fixture.userId, tenantId: fixture.tenantId };
      expect(
        await resolveActorEmployeeId(actor, tx as unknown as ScopeDb),
      ).toBe(fixture.employeeId);

      const changedEmail = `changed-${ulid()}@example.com`;
      await tx.user.update({
        where: { id: fixture.userId },
        data: { email: changedEmail },
      });

      expect(
        await resolveActorEmployeeId(actor, tx as unknown as ScopeDb),
      ).toBe(fixture.employeeId);
      const link = await tx.identityLink.findFirstOrThrow({
        where: { userId: fixture.userId },
      });
      expect(link.employeeId).toBe(fixture.employeeId);
      expect(link.personId).toBe(fixture.personId);
      expect(link.emailSnapshot).toBe(fixture.email);
    });
  });

  it("does not resolve an employee from email alone without an IdentityLink", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedLinkedEmployee(tx);
      await tx.identityLink.deleteMany({ where: { userId: fixture.userId } });
      expect(
        await resolveActorEmployeeId(
          { userId: fixture.userId, tenantId: fixture.tenantId },
          tx as unknown as ScopeDb,
        ),
      ).toBeNull();
    });
  });
});
