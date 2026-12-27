import "dotenv/config";
import { ulid } from "ulid";
import { describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { purgeEmployee } from "@/lib/identity/purge";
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
const FUTURE = new Date("2030-01-01T00:00:00.000Z");

async function seedFixture(
  tx: Prisma.TransactionClient,
  options: { status?: "ACTIVE" | "TERMINATED"; legalHold?: boolean } = {},
) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `PG-${marker}`, name: "Purge test group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `PT-${marker}`,
      name: "Purge test tenant",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `PC-${marker}`,
      name: "Purge test company",
    },
  });
  const email = `purge-${marker}@example.com`;
  const person = await tx.person.create({
    data: {
      tenantId: tenant.id,
      legalName: "Budi Sensitive",
      preferredName: "Budi",
      dateOfBirth: new Date("1990-05-01T00:00:00.000Z"),
      gender: "MALE",
      personalEmail: email,
      phone: "+628123456789",
      address: { line1: "Jl. Rahasia 1", city: "Jakarta" },
      maritalStatus: "MARRIED",
      dependents: [{ name: "Anak", relation: "CHILD" }],
      emergencyContact: { name: "Ibu", phone: "+62811111111" },
      education: [{ school: "Universitas", level: "S1" }],
      photoDocumentId: "doc-photo",
      nik: "3171234567890001",
      npwp: "09.111.222.3-444.000",
      bpjsKesehatanNo: "0001234567890",
      bpjsTkNo: "19001234567",
      bankName: "Bank Test",
      bankAccountNumber: "1234567890",
      bankAccountHolder: "Budi Sensitive",
      legalHold: options.legalHold ?? false,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      employeeCode: `EMP-${marker}`,
      companyId: company.id,
      status: options.status ?? "TERMINATED",
      statusEffectiveAt: PAST,
    },
  });
  const user = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Budi Sensitive",
      email,
      status: "ACTIVE",
      accountType: "EMPLOYEE",
      jobTitle: "Engineer",
      phoneNumber: "+628123456789",
      twoFactorEnabled: true,
    },
  });
  const link = await tx.identityLink.create({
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
  await tx.session.create({
    data: {
      id: ulid(),
      userId: user.id,
      token: `token-${marker}`,
      expiresAt: FUTURE,
    },
  });
  await tx.twoFactor.create({
    data: {
      id: ulid(),
      userId: user.id,
      secret: "SECRET",
      backupCodes: "[]",
    },
  });
  const role = await tx.role.create({
    data: {
      tenantId: null,
      code: `CUSTOM_${marker.replace(/[^A-Z0-9]/g, "").slice(0, 12)}`,
      name: "Purge test role",
      kind: "SYSTEM",
    },
  });
  await tx.userRole.create({
    data: {
      userId: user.id,
      roleId: role.id,
      companyId: company.id,
      effectiveFrom: PAST,
    },
  });
  await tx.accessScope.create({
    data: {
      userId: user.id,
      scopeType: "COMPANY",
      companyId: company.id,
      effectiveFrom: PAST,
    },
  });
  return {
    tenantId: tenant.id,
    companyId: company.id,
    personId: person.id,
    employeeId: employee.id,
    employeeCode: employee.employeeCode,
    userId: user.id,
    email,
    linkId: link.id,
  };
}

function makeActor(
  tenantId: string,
  companyId: string,
  permissions: string[] = ["hris.employee.purge"],
): ActorContext {
  return {
    userId: `hrd-${tenantId}`,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "COMPANY",
        companyId,
        orgUnitId: null,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_purge_test",
  };
}

describe("controlled purge/anonymization", () => {
  it("requires explicit confirmation and returns 422 VALIDATION_FAILED on confirm", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const actor = makeActor(fixture.tenantId, fixture.companyId);
      const missing = await captureDomainError(
        purgeEmployee(
          actor,
          fixture.employeeId,
          {
            confirm: false,
          } as never,
          tx,
        ),
      );
      expect(missing.code).toBe("VALIDATION_FAILED");
      expect(missing.httpStatus).toBe(422);
      expect(missing.fields?.confirm).toBeTruthy();
      const stillActive = await tx.person.findUniqueOrThrow({
        where: { id: fixture.personId },
      });
      expect(stillActive.anonymizedAt).toBeNull();
    });
  }, 20_000);

  it("blocks legal hold, active employment, linked document hold and open workflow", async () => {
    await withRollback(async (tx) => {
      const legalHold = await seedFixture(tx, { legalHold: true });
      const holdActor = makeActor(legalHold.tenantId, legalHold.companyId);
      const holdError = await captureDomainError(
        purgeEmployee(holdActor, legalHold.employeeId, { confirm: true }, tx),
      );
      expect(holdError.code).toBe("PURGE_BLOCKED");
      expect(holdError.httpStatus).toBe(409);
      expect(holdError.fields?.reason).toBe("LEGAL_HOLD");

      const active = await seedFixture(tx, { status: "ACTIVE" });
      const activeActor = makeActor(active.tenantId, active.companyId);
      const activeError = await captureDomainError(
        purgeEmployee(activeActor, active.employeeId, { confirm: true }, tx),
      );
      expect(activeError.code).toBe("PURGE_BLOCKED");
      expect(activeError.httpStatus).toBe(409);
      expect(activeError.fields?.reason).toBe("ACTIVE_EMPLOYMENT");

      const docCase = await seedFixture(tx);
      const docActor = makeActor(docCase.tenantId, docCase.companyId);
      const docType = await tx.documentType.create({
        data: {
          tenantId: docCase.tenantId,
          code: `HOLD-${ulid()}`,
          name: "Contract",
        },
      });
      await tx.document.create({
        data: {
          tenantId: docCase.tenantId,
          companyId: docCase.companyId,
          documentTypeId: docType.id,
          entityType: "EMPLOYEE",
          entityId: docCase.employeeId,
          legalHold: true,
          createdBy: docActor.userId,
        },
      });
      const docError = await captureDomainError(
        purgeEmployee(docActor, docCase.employeeId, { confirm: true }, tx),
      );
      expect(docError.code).toBe("PURGE_BLOCKED");
      expect(docError.fields?.reason).toBe("DOCUMENT_LEGAL_HOLD");

      const wfCase = await seedFixture(tx);
      const wfActor = makeActor(wfCase.tenantId, wfCase.companyId);
      const definition = await tx.workflowDefinition.create({
        data: {
          tenantId: wfCase.tenantId,
          type: "EMPLOYMENT_EVENT",
          version: 1,
          config: { steps: [] },
        },
      });
      await tx.workflowInstance.create({
        data: {
          tenantId: wfCase.tenantId,
          companyId: wfCase.companyId,
          definitionId: definition.id,
          type: "EMPLOYMENT_EVENT",
          entityType: "Employee",
          entityId: wfCase.employeeId,
          status: "IN_REVIEW",
          requestedBy: wfActor.userId,
        },
      });
      const wfError = await captureDomainError(
        purgeEmployee(wfActor, wfCase.employeeId, { confirm: true }, tx),
      );
      expect(wfError.code).toBe("PURGE_BLOCKED");
      expect(wfError.fields?.reason).toBe("OPEN_WORKFLOW");
    });
  }, 20_000);

  it("anonymizes PII, revokes linked accounts, preserves history and audit, and replays idempotently", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const actor = makeActor(fixture.tenantId, fixture.companyId);
      const result = await purgeEmployee(
        actor,
        fixture.employeeId,
        {
          confirm: true,
          reason: "Data subject erasure request",
        },
        tx,
      );
      expect(result.ok).toBe(true);
      expect(result.alreadyAnonymized).toBe(false);
      expect(result.employeeCode).toBe(fixture.employeeCode);

      const person = await tx.person.findUniqueOrThrow({
        where: { id: fixture.personId },
      });
      expect(person.anonymizedAt).not.toBeNull();
      expect(person.legalName).not.toBe("Budi Sensitive");
      expect(person.preferredName).toBeNull();
      expect(person.dateOfBirth).toBeNull();
      expect(person.gender).toBeNull();
      expect(person.personalEmail).toBeNull();
      expect(person.phone).toBeNull();
      expect(person.address).toBeNull();
      expect(person.maritalStatus).toBeNull();
      expect(person.dependents).toBeNull();
      expect(person.emergencyContact).toBeNull();
      expect(person.education).toBeNull();
      expect(person.photoDocumentId).toBeNull();
      expect(person.nik).toBeNull();
      expect(person.npwp).toBeNull();
      expect(person.bpjsKesehatanNo).toBeNull();
      expect(person.bpjsTkNo).toBeNull();
      expect(person.bankName).toBeNull();
      expect(person.bankAccountNumber).toBeNull();
      expect(person.bankAccountHolder).toBeNull();

      const employee = await tx.employee.findUniqueOrThrow({
        where: { id: fixture.employeeId },
      });
      expect(employee.employeeCode).toBe(fixture.employeeCode);
      expect(employee.personId).toBe(fixture.personId);

      const user = await tx.user.findUniqueOrThrow({
        where: { id: fixture.userId },
      });
      expect(user.status).toBe("REVOKED");
      expect(user.name).not.toBe("Budi Sensitive");
      expect(user.email).not.toBe(fixture.email);
      expect(user.jobTitle).toBeNull();
      expect(user.phoneNumber).toBeNull();
      expect(
        await tx.session.count({ where: { userId: fixture.userId } }),
      ).toBe(0);
      expect(
        await tx.twoFactor.count({ where: { userId: fixture.userId } }),
      ).toBe(0);
      const roles = await tx.userRole.findMany({
        where: { userId: fixture.userId },
      });
      expect(roles.every((role) => role.effectiveTo !== null)).toBe(true);
      const scopes = await tx.accessScope.findMany({
        where: { userId: fixture.userId },
      });
      expect(scopes.every((scope) => scope.effectiveTo !== null)).toBe(true);

      const link = await tx.identityLink.findUniqueOrThrow({
        where: { id: fixture.linkId },
      });
      expect(link.emailSnapshot).toBeNull();
      expect(link.employeeId).toBe(fixture.employeeId);
      expect(link.personId).toBe(fixture.personId);

      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId: fixture.tenantId,
          action: "PURGE_EXECUTED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.sensitive).toBe(true);
      expect(audits[0]?.reason).toBe("Data subject erasure request");
      const after = audits[0]?.after as Record<string, unknown>;
      expect(after.result).toBe("ANONYMIZED");
      expect(Array.isArray(after.changedFields)).toBe(true);

      const replay = await purgeEmployee(
        actor,
        fixture.employeeId,
        { confirm: true },
        tx,
      );
      expect(replay.alreadyAnonymized).toBe(true);
      expect(replay.anonymizedAt).toBe(result.anonymizedAt);
      expect(
        await tx.auditEvent.count({
          where: {
            tenantId: fixture.tenantId,
            action: "PURGE_EXECUTED",
          },
        }),
      ).toBe(1);
    });
  }, 20_000);

  it("enforces permission, tenant and employee scope", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const manager = makeActor(fixture.tenantId, fixture.companyId, [
        "hris.employee.read",
      ]);
      const permissionError = await capturePermissionError(
        purgeEmployee(manager, fixture.employeeId, { confirm: true }, tx),
      );
      expect(permissionError.code).toBe("FORBIDDEN_SCOPE");

      const otherTenantActor = makeActor(`other-${ulid()}`, fixture.companyId);
      const tenantError = await capturePermissionError(
        purgeEmployee(
          otherTenantActor,
          fixture.employeeId,
          { confirm: true },
          tx,
        ),
      );
      expect(tenantError.code).toBe("TENANT_SCOPE_VIOLATION");

      const otherCompany = await tx.company.create({
        data: {
          tenantId: fixture.tenantId,
          groupId: (
            await tx.tenant.findUniqueOrThrow({
              where: { id: fixture.tenantId },
            })
          ).groupId,
          code: `OTHER-${ulid()}`,
          name: "Other company",
        },
      });
      const narrowActor = makeActor(fixture.tenantId, otherCompany.id);
      const scopeError = await capturePermissionError(
        purgeEmployee(narrowActor, fixture.employeeId, { confirm: true }, tx),
      );
      expect(scopeError.code).toBe("FORBIDDEN_SCOPE");
    });
  }, 20_000);
});
