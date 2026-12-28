import "dotenv/config";
import { ulid } from "ulid";
import { describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "better-auth/crypto";

vi.mock("server-only", () => ({}));

import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  INVITATION_TTL_MS,
  INVITATION_TOKEN_PATTERN,
  acceptInvitation,
  buildInvitationUrl,
  generateInvitationToken,
  getInvitationPreview,
  hashInvitationToken,
  issueUserInvitation,
} from "@/lib/identity/invitations";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError, PermissionError } from "@/lib/platform/errors";

const DB_TEST_TIMEOUT = 20_000;
const PAST = new Date("2020-01-01T00:00:00.000Z");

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

function tokenFromUrl(url: string): string {
  return new URL(url).searchParams.get("token") ?? "";
}

async function seedFixture(
  tx: Prisma.TransactionClient,
  input: {
    targetStatus?: "ACTIVE" | "PENDING_ACTIVATION" | "SUSPENDED" | "REVOKED";
    targetAccountType?: "EMPLOYEE" | "PLATFORM_ADMIN";
    actorAccountType?: "PLATFORM_ADMIN" | "TENANT_ADMIN" | "HRD" | "EMPLOYEE";
    actorCanManage?: boolean;
    withCredential?: boolean;
  } = {},
) {
  const marker = ulid();
  const group = await tx.group.create({
    data: { code: `IG-${marker}`, name: "Invitation test group" },
  });
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `IT-${marker}`,
      name: "Invitation test tenant",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `IC-${marker}`,
      name: "Invitation test company",
    },
  });
  const actor = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Identity Admin",
      email: `invite-admin-${marker}@example.com`,
      status: "ACTIVE",
      accountType: input.actorAccountType ?? "PLATFORM_ADMIN",
    },
  });
  const target = await tx.user.create({
    data: {
      tenantId: tenant.id,
      name: "Invited Employee",
      email: `invite-target-${marker}@example.com`,
      status: input.targetStatus ?? "ACTIVE",
      accountType: input.targetAccountType ?? "EMPLOYEE",
    },
  });
  if (input.withCredential) {
    await tx.account.create({
      data: {
        id: ulid(),
        userId: target.id,
        accountId: target.id,
        providerId: "credential",
        password: await hashPassword("old-password-123"),
      },
    });
  }
  const permissions =
    input.actorCanManage === false
      ? new Set<string>()
      : new Set(["hris.identity.user.manage"]);
  const actorContext: ActorContext = {
    userId: actor.id,
    tenantId: tenant.id,
    companyIds: [company.id],
    permissions,
    scopes: [
      {
        scopeType: "COMPANY",
        companyId: company.id,
        orgUnitId: null,
        effectiveFrom: PAST,
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_invitation_test",
  };
  return {
    marker,
    tenantId: tenant.id,
    companyId: company.id,
    actorId: actor.id,
    targetId: target.id,
    targetEmail: `invite-target-${marker}@example.com`,
    actor: actorContext,
  };
}

describe("user invitation links", () => {
  it("generates opaque single-use token URLs and stores only the hash", async () => {
    const token = generateInvitationToken();
    expect(token).toMatch(INVITATION_TOKEN_PATTERN);
    expect(hashInvitationToken(token)).not.toBe(token);
    expect(buildInvitationUrl(token, "https://hr.example.com/")).toBe(
      `https://hr.example.com/accept-invitation?token=${token}`,
    );
  });

  it(
    "issues and regenerates a link, revoking the previous link and writing sensitive audit",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedFixture(tx);
        const first = await issueUserInvitation(
          fixture.actor,
          { userId: fixture.targetId },
          tx,
        );
        const firstToken = tokenFromUrl(first.url);
        expect(first.regenerated).toBe(false);
        expect(first.expiresAt).toBeTruthy();
        const expiresIn = new Date(first.expiresAt).getTime() - Date.now();
        expect(expiresIn).toBeGreaterThan(INVITATION_TTL_MS - 60_000);
        expect(expiresIn).toBeLessThanOrEqual(INVITATION_TTL_MS);

        const stored = await tx.userInvitation.findMany({
          where: { userId: fixture.targetId },
        });
        expect(stored).toHaveLength(1);
        expect(stored[0]?.tokenHash).toBe(hashInvitationToken(firstToken));
        expect(stored[0]?.tokenHash).not.toContain(firstToken);

        const preview = await getInvitationPreview(firstToken, tx);
        expect(preview).toMatchObject({
          valid: true,
          userEmail: fixture.targetEmail,
          pendingActivation: false,
        });

        const second = await issueUserInvitation(
          fixture.actor,
          { userId: fixture.targetId },
          tx,
        );
        const secondToken = tokenFromUrl(second.url);
        expect(second.regenerated).toBe(true);
        expect(secondToken).not.toBe(firstToken);

        const rows = await tx.userInvitation.findMany({
          where: { userId: fixture.targetId },
          orderBy: { createdAt: "asc" },
        });
        expect(rows).toHaveLength(2);
        expect(rows[0]?.revokedAt).not.toBeNull();
        expect(rows[1]?.revokedAt).toBeNull();
        expect(await getInvitationPreview(firstToken, tx)).toEqual({
          valid: false,
        });
        expect(await getInvitationPreview(secondToken, tx)).toMatchObject({
          valid: true,
        });

        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId: fixture.tenantId,
            action: "IDENTITY_INVITATION_ISSUED",
            entityId: fixture.targetId,
          },
          orderBy: { occurredAt: "asc" },
        });
        expect(audits).toHaveLength(2);
        expect(audits[1]?.sensitive).toBe(true);
        expect(JSON.stringify(audits)).not.toContain(secondToken);
        expect(audits[1]?.after).toMatchObject({
          userId: fixture.targetId,
          regenerated: true,
        });
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces permission, tenant, self, platform-admin and status rules",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedFixture(tx);
        const noPermission = await capturePermissionError(
          issueUserInvitation(
            {
              ...fixture.actor,
              permissions: new Set<string>(),
            },
            { userId: fixture.targetId },
            tx,
          ),
        );
        expect(noPermission.code).toBe("FORBIDDEN_SCOPE");

        const self = await capturePermissionError(
          issueUserInvitation(fixture.actor, { userId: fixture.actorId }, tx),
        );
        expect(self.code).toBe("FORBIDDEN_SCOPE");

        const platformTarget = await tx.user.create({
          data: {
            tenantId: fixture.tenantId,
            name: "Platform Target",
            email: `platform-target-${fixture.marker}@example.com`,
            status: "ACTIVE",
            accountType: "PLATFORM_ADMIN",
          },
        });
        const allowedPlatformIssue = await issueUserInvitation(
          fixture.actor,
          { userId: platformTarget.id },
          tx,
        );
        expect(allowedPlatformIssue.userId).toBe(platformTarget.id);

        const tenantAdmin = await seedFixture(tx, {
          actorAccountType: "TENANT_ADMIN",
        });
        const protectedTarget = await tx.user.create({
          data: {
            tenantId: tenantAdmin.tenantId,
            name: "Protected Platform Admin",
            email: `protected-platform-${fixture.marker}@example.com`,
            status: "ACTIVE",
            accountType: "PLATFORM_ADMIN",
          },
        });
        const platformDenied = await capturePermissionError(
          issueUserInvitation(
            tenantAdmin.actor,
            { userId: protectedTarget.id },
            tx,
          ),
        );
        expect(platformDenied.code).toBe("FORBIDDEN_SCOPE");

        const suspended = await tx.user.create({
          data: {
            tenantId: fixture.tenantId,
            name: "Suspended User",
            email: `suspended-${fixture.marker}@example.com`,
            status: "SUSPENDED",
            accountType: "EMPLOYEE",
          },
        });
        const notInvitable = await captureDomainError(
          issueUserInvitation(fixture.actor, { userId: suspended.id }, tx),
        );
        expect(notInvitable.code).toBe("USER_NOT_INVITABLE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "accepts an invitation, creates the credential account, revokes sessions and marks the link used",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedFixture(tx);
        await tx.session.create({
          data: {
            id: ulid(),
            userId: fixture.targetId,
            token: `session-${fixture.marker}`,
            expiresAt: new Date(Date.now() + 86_400_000),
          },
        });
        const issued = await issueUserInvitation(
          fixture.actor,
          { userId: fixture.targetId },
          tx,
        );
        const token = tokenFromUrl(issued.url);

        const accepted = await acceptInvitation(
          { token, password: "new-password-123" },
          tx,
        );
        expect(accepted).toMatchObject({
          ok: true,
          userId: fixture.targetId,
          pendingActivation: false,
        });

        const account = await tx.account.findFirst({
          where: { userId: fixture.targetId, providerId: "credential" },
        });
        expect(account).not.toBeNull();
        expect(
          await verifyPassword({
            hash: account?.password ?? "",
            password: "new-password-123",
          }),
        ).toBe(true);
        expect(
          await tx.session.count({ where: { userId: fixture.targetId } }),
        ).toBe(0);
        const row = await tx.userInvitation.findFirst({
          where: { userId: fixture.targetId },
        });
        expect(row?.usedAt).not.toBeNull();
        const audits = await tx.auditEvent.findMany({
          where: {
            tenantId: fixture.tenantId,
            action: "IDENTITY_INVITATION_ACCEPTED",
            entityId: fixture.targetId,
          },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.sensitive).toBe(true);

        const replay = await captureDomainError(
          acceptInvitation({ token, password: "another-password-123" }, tx),
        );
        expect(replay.code).toBe("INVITATION_INVALID");
        expect(await getInvitationPreview(token, tx)).toEqual({
          valid: false,
        });
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "updates an existing password, keeps pending activation unchanged and rejects invalid links",
    async () => {
      await withRollback(async (tx) => {
        const fixture = await seedFixture(tx, {
          targetStatus: "PENDING_ACTIVATION",
          withCredential: true,
        });
        const issued = await issueUserInvitation(
          fixture.actor,
          { userId: fixture.targetId },
          tx,
        );
        const token = tokenFromUrl(issued.url);
        const accepted = await acceptInvitation(
          { token, password: "replacement-password" },
          tx,
        );
        expect(accepted.pendingActivation).toBe(true);
        expect(
          (
            await tx.user.findUniqueOrThrow({
              where: { id: fixture.targetId },
              select: { status: true },
            })
          ).status,
        ).toBe("PENDING_ACTIVATION");
        const accounts = await tx.account.findMany({
          where: { userId: fixture.targetId, providerId: "credential" },
        });
        expect(accounts).toHaveLength(1);
        expect(
          await verifyPassword({
            hash: accounts[0]?.password ?? "",
            password: "replacement-password",
          }),
        ).toBe(true);

        const invalid = await captureDomainError(
          acceptInvitation(
            {
              token: generateInvitationToken(),
              password: "valid-password-123",
            },
            tx,
          ),
        );
        expect(invalid.code).toBe("INVITATION_INVALID");

        const shortPassword = await captureDomainError(
          acceptInvitation({ token, password: "short" }, tx),
        );
        expect(shortPassword.code).toBe("VALIDATION_FAILED");

        const revoked = await seedFixture(tx);
        const revokedToken = generateInvitationToken();
        await tx.userInvitation.create({
          data: {
            id: ulid(),
            tenantId: revoked.tenantId,
            userId: revoked.targetId,
            tokenHash: hashInvitationToken(revokedToken),
            expiresAt: new Date(Date.now() + 60_000),
            revokedAt: new Date(),
          },
        });
        const revokedError = await captureDomainError(
          acceptInvitation(
            { token: revokedToken, password: "valid-password-123" },
            tx,
          ),
        );
        expect(revokedError.code).toBe("INVITATION_INVALID");

        const expired = await seedFixture(tx);
        const expiredToken = generateInvitationToken();
        await tx.userInvitation.create({
          data: {
            id: ulid(),
            tenantId: expired.tenantId,
            userId: expired.targetId,
            tokenHash: hashInvitationToken(expiredToken),
            expiresAt: new Date(Date.now() - 60_000),
          },
        });
        const expiredError = await captureDomainError(
          acceptInvitation(
            { token: expiredToken, password: "valid-password-123" },
            tx,
          ),
        );
        expect(expiredError.code).toBe("INVITATION_INVALID");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
