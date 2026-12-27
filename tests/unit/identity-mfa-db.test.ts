import "dotenv/config";
import { ulid } from "ulid";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { resetUserMfa } from "@/lib/identity/mfa";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

const stepUpState = vi.hoisted(() => ({ confirmed: false }));
vi.mock("@/lib/auth/confirm-password", () => ({
  hasRecentPasswordConfirmation: async () => stepUpState.confirmed,
}));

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
  options: { targetAccountType?: "EMPLOYEE" | "PLATFORM_ADMIN" } = {},
) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `MG-${marker}`, name: "MFA test group" },
  });
  const tenant = await tx.tenant.create({
    data: { groupId: group.id, code: `MT-${marker}`, name: "MFA test tenant" },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `MC-${marker}`,
      name: "MFA test company",
    },
  });
  const actor = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Identity Admin",
      email: `admin-${marker}@example.com`,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  const target = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "MFA Target",
      email: `target-${marker}@example.com`,
      status: "ACTIVE",
      accountType: options.targetAccountType ?? "EMPLOYEE",
      twoFactorEnabled: true,
    },
  });
  await tx.twoFactor.create({
    data: {
      id: ulid(),
      userId: target.id,
      secret: "TOTP-SECRET",
      backupCodes: "[]",
    },
  });
  await tx.session.create({
    data: {
      id: ulid(),
      userId: target.id,
      token: `target-token-${marker}`,
      expiresAt: FUTURE,
    },
  });
  await tx.session.create({
    data: {
      id: ulid(),
      userId: actor.id,
      token: `actor-token-${marker}`,
      expiresAt: FUTURE,
    },
  });
  return {
    tenantId: tenant.id,
    companyId: company.id,
    actorUserId: actor.id,
    targetUserId: target.id,
  };
}

function makeActor(
  fixture: { tenantId: string; companyId: string; actorUserId: string },
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: fixture.actorUserId,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyId],
    permissions: new Set(["hris.identity.mfa.admin"]),
    scopes: [
      {
        scopeType: "COMPANY",
        companyId: fixture.companyId,
        orgUnitId: null,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_mfa_test",
    ...overrides,
  };
}

describe("MFA factor administration reset", () => {
  beforeEach(() => {
    stepUpState.confirmed = false;
  });

  it("requires permission and recent password confirmation", async () => {
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const noPermission = await capturePermissionError(
        resetUserMfa(
          makeActor(fixture, {
            permissions: new Set(["hris.identity.user.manage"]),
          }),
          { userId: fixture.targetUserId },
          tx,
        ),
      );
      expect(noPermission.code).toBe("FORBIDDEN_SCOPE");

      const stepUpError = await captureDomainError(
        resetUserMfa(makeActor(fixture), { userId: fixture.targetUserId }, tx),
      );
      expect(stepUpError.code).toBe("STEP_UP_REQUIRED");
      expect(stepUpError.httpStatus).toBe(403);

      expect(
        await tx.twoFactor.count({ where: { userId: fixture.targetUserId } }),
      ).toBe(1);
      expect(
        await tx.session.count({ where: { userId: fixture.targetUserId } }),
      ).toBe(1);
    });
  }, 20_000);

  it("revokes factors and sessions, clears the flag and writes a sensitive audit", async () => {
    stepUpState.confirmed = true;
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const result = await resetUserMfa(
        makeActor(fixture),
        { userId: fixture.targetUserId, reason: "Lost authenticator device" },
        tx,
      );
      expect(result.ok).toBe(true);
      expect(result.twoFactorsDeleted).toBe(1);
      expect(result.sessionsDeleted).toBe(1);
      expect(result.twoFactorEnabled).toBe(false);

      expect(
        await tx.twoFactor.count({ where: { userId: fixture.targetUserId } }),
      ).toBe(0);
      expect(
        await tx.session.count({ where: { userId: fixture.targetUserId } }),
      ).toBe(0);
      expect(
        await tx.session.count({ where: { userId: fixture.actorUserId } }),
      ).toBe(1);
      const target = await tx.user.findUniqueOrThrow({
        where: { id: fixture.targetUserId },
      });
      expect(target.twoFactorEnabled).toBe(false);

      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId: fixture.tenantId,
          action: "IDENTITY_MFA_RESET",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]?.entityType).toBe("User");
      expect(audits[0]?.entityId).toBe(fixture.targetUserId);
      expect(audits[0]?.sensitive).toBe(true);
      expect(audits[0]?.reason).toBe("Lost authenticator device");
      const after = audits[0]?.after as Record<string, unknown>;
      expect(after.twoFactorEnabled).toBe(false);
      expect(after.reEnrollmentRequired).toBe(true);
    });
  }, 20_000);

  it("enforces tenant boundary and platform-admin targeting", async () => {
    stepUpState.confirmed = true;
    await withRollback(async (tx) => {
      const fixture = await seedFixture(tx);
      const otherActor = makeActor(fixture, {
        tenantId: `other-${ulid()}`,
      });
      const tenantError = await capturePermissionError(
        resetUserMfa(otherActor, { userId: fixture.targetUserId }, tx),
      );
      expect(tenantError.code).toBe("TENANT_SCOPE_VIOLATION");

      const platformFixture = await seedFixture(tx, {
        targetAccountType: "PLATFORM_ADMIN",
      });
      const platformError = await capturePermissionError(
        resetUserMfa(
          makeActor(platformFixture),
          { userId: platformFixture.targetUserId },
          tx,
        ),
      );
      expect(platformError.code).toBe("FORBIDDEN_SCOPE");

      await tx.user.update({
        where: { id: platformFixture.actorUserId },
        data: { accountType: "PLATFORM_ADMIN" },
      });
      const allowed = await resetUserMfa(
        makeActor(platformFixture),
        { userId: platformFixture.targetUserId },
        tx,
      );
      expect(allowed.ok).toBe(true);
    });
  }, 20_000);
});
