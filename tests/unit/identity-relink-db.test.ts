import "dotenv/config";
import { ulid } from "ulid";
import { describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { relinkIdentityLink } from "@/lib/identity/relink";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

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

async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected a PermissionError to be thrown.");
}

const PAST = new Date("2020-01-01T00:00:00.000Z");

async function seedFixture(tx: Prisma.TransactionClient) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `RG-${marker}`, name: "Relink test group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `RT-${marker}`,
      name: "Relink test tenant",
    },
  });
  const companyA = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `RA-${marker}`,
      name: "Relink company A",
    },
  });
  const companyB = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `RB-${marker}`,
      name: "Relink company B",
    },
  });
  const email = `relink-${marker}@example.com`;
  const user = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Relink User",
      email,
      status: "ACTIVE",
      accountType: "EMPLOYEE",
    },
  });
  const personA = await tx.person.create({
    data: {
      tenantId: tenant.id,
      legalName: "Original Person",
      personalEmail: `old-${marker}@example.com`,
    },
  });
  const personB = await tx.person.create({
    data: {
      tenantId: tenant.id,
      legalName: "Correct Person",
      personalEmail: email,
    },
  });
  const employeeA = await tx.employee.create({
    data: {
      tenantId: tenant.id,
      personId: personA.id,
      employeeCode: `EMP-A-${marker}`,
      companyId: companyA.id,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  const employeeB = await tx.employee.create({
    data: {
      tenantId: tenant.id,
      personId: personB.id,
      employeeCode: `EMP-B-${marker}`,
      companyId: companyA.id,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  const link = await tx.identityLink.create({
    data: {
      userId: user.id,
      tenantId: tenant.id,
      provider: "PASSWORD",
      externalSubject: user.id,
      emailSnapshot: `old-${marker}@example.com`,
      personId: personA.id,
      employeeId: employeeA.id,
      revokedAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  });
  return {
    tenantId: tenant.id,
    companyAId: companyA.id,
    companyBId: companyB.id,
    userId: user.id,
    email,
    personAId: personA.id,
    personBId: personB.id,
    employeeAId: employeeA.id,
    employeeBId: employeeB.id,
    linkId: link.id,
  };
}

function makeActor(
  fixture: { tenantId: string; companyAId: string },
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: `link-admin-${ulid()}`,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyAId],
    permissions: new Set(["hris.identity.link.manage"]),
    scopes: [
      {
        scopeType: "COMPANY",
        companyId: fixture.companyAId,
        orgUnitId: null,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_relink_test",
    ...overrides,
  };
}

describe("manual IdentityLink relink", () => {
  it("requires permission and relinks the existing PASSWORD link with audit", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const noPermission = await capturePermissionError(
        relinkIdentityLink(
          makeActor(fixture, {
            permissions: new Set(["hris.identity.user.manage"]),
          }),
          {
            userId: fixture.userId,
            employeeId: fixture.employeeBId,
            reason: "Correct wrong person link",
          },
          tx,
        ),
      );
      expect(noPermission.code).toBe("FORBIDDEN_SCOPE");

      const result = await relinkIdentityLink(
        makeActor(fixture),
        {
          userId: fixture.userId,
          employeeId: fixture.employeeBId,
          reason: "Correct wrong person link",
        },
        tx,
      );
      expect(result.ok).toBe(true);
      expect(result.created).toBe(false);
      expect(result.linkId).toBe(fixture.linkId);
      expect(result.employeeId).toBe(fixture.employeeBId);
      expect(result.personId).toBe(fixture.personBId);

      const link = await tx.identityLink.findUniqueOrThrow({
        where: { id: fixture.linkId },
      });
      expect(link.employeeId).toBe(fixture.employeeBId);
      expect(link.personId).toBe(fixture.personBId);
      expect(link.revokedAt).toBeNull();
      expect(link.emailSnapshot).toBe(fixture.email);
      expect(link.provider).toBe("PASSWORD");

      const user = await tx.user.findUniqueOrThrow({
        where: { id: fixture.userId },
      });
      expect(user.email).toBe(fixture.email);

      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId: fixture.tenantId,
          action: "IDENTITY_LINK_RELINKED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.entityId).toBe(fixture.linkId);
      expect(audits[0]?.sensitive).toBe(true);
      expect(audits[0]?.reason).toBe("Correct wrong person link");
      const after = audits[0]?.after as Record<string, unknown>;
      expect(after.employeeId).toBe(fixture.employeeBId);
      expect(after.personId).toBe(fixture.personBId);
    });
  }, 20_000);

  it("creates a missing PASSWORD link and rejects out-of-scope employees", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      await tx.identityLink.delete({ where: { id: fixture.linkId } });
      const created = await relinkIdentityLink(
        makeActor(fixture),
        {
          userId: fixture.userId,
          employeeId: fixture.employeeBId,
          reason: "Create missing link",
        },
        tx,
      );
      expect(created.created).toBe(true);
      const link = await tx.identityLink.findUniqueOrThrow({
        where: { id: created.linkId },
      });
      expect(link.provider).toBe("PASSWORD");
      expect(link.externalSubject).toBe(fixture.userId);
      expect(link.employeeId).toBe(fixture.employeeBId);
      expect(link.personId).toBe(fixture.personBId);
      expect(link.emailSnapshot).toBe(fixture.email);

      const otherCompanyPerson = await tx.person.create({
        data: {
          tenantId: fixture.tenantId,
          legalName: "Other Company Person",
        },
      });
      const otherCompanyEmployee = await tx.employee.create({
        data: {
          tenantId: fixture.tenantId,
          personId: otherCompanyPerson.id,
          employeeCode: `EMP-B2-${ulid()}`,
          companyId: fixture.companyBId,
          status: "ACTIVE",
          statusEffectiveAt: PAST,
        },
      });
      const scopeError = await capturePermissionError(
        relinkIdentityLink(
          makeActor(fixture),
          {
            userId: fixture.userId,
            employeeId: otherCompanyEmployee.id,
            reason: "Out of scope target",
          },
          tx,
        ),
      );
      expect(scopeError.code).toBe("FORBIDDEN_SCOPE");

      const missingEmployee = await captureDomainError(
        relinkIdentityLink(
          makeActor(fixture),
          {
            userId: fixture.userId,
            employeeId: `missing-${ulid()}`,
            reason: "Missing employee target",
          },
          tx,
        ),
      );
      expect(missingEmployee.code).toBe("NOT_FOUND");

      const blankReason = await captureDomainError(
        relinkIdentityLink(
          makeActor(fixture),
          {
            userId: fixture.userId,
            employeeId: fixture.employeeBId,
            reason: "   ",
          },
          tx,
        ),
      );
      expect(blankReason.code).toBe("VALIDATION_FAILED");
    });
  }, 20_000);

  it("enforces tenant boundary and platform-admin targeting", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const otherTenantActor = makeActor(fixture, {
        tenantId: `other-${ulid()}`,
      });
      const tenantError = await capturePermissionError(
        relinkIdentityLink(
          otherTenantActor,
          {
            userId: fixture.userId,
            employeeId: fixture.employeeBId,
            reason: "Cross tenant attempt",
          },
          tx,
        ),
      );
      expect(tenantError.code).toBe("TENANT_SCOPE_VIOLATION");

      await tx.user.update({
        where: { id: fixture.userId },
        data: { accountType: "PLATFORM_ADMIN" },
      });
      const platformError = await capturePermissionError(
        relinkIdentityLink(
          makeActor(fixture),
          {
            userId: fixture.userId,
            employeeId: fixture.employeeBId,
            reason: "Non-platform admin relink",
          },
          tx,
        ),
      );
      expect(platformError.code).toBe("FORBIDDEN_SCOPE");
    });
  }, 20_000);
});
