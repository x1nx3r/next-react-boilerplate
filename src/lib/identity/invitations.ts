import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { ulid } from "ulid";

import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/env";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  type AcceptInvitationInput,
  type CreateInvitationInput,
} from "@/lib/identity/schemas";
import { getAllowedTenantIds, type ScopeDb } from "@/lib/identity/scope";
import { domainError } from "@/lib/platform/errors";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const INVITATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const INVITABLE_STATUSES = new Set(["ACTIVE", "PENDING_ACTIVATION"]);

export type InvitationPreview =
  | {
      valid: true;
      userName: string;
      userEmail: string;
      pendingActivation: boolean;
      expiresAt: string;
    }
  | { valid: false };

export type IssuedInvitation = {
  ok: true;
  invitationId: string;
  userId: string;
  url: string;
  expiresAt: string;
  userName: string;
  userEmail: string;
  regenerated: boolean;
};

export type AcceptedInvitation = {
  ok: true;
  userId: string;
  name: string;
  email: string;
  pendingActivation: boolean;
};

function zodFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : "body";
    if (!fields[key]) fields[key] = issue.message || "validation.invalid";
  }
  return fields;
}

export function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function buildInvitationUrl(
  token: string,
  baseUrl: string = env.NEXT_PUBLIC_APP_URL,
): string {
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}/accept-invitation?token=${encodeURIComponent(token)}`;
}

function isValidTokenShape(token: string | null | undefined): token is string {
  return typeof token === "string" && INVITATION_TOKEN_PATTERN.test(token);
}

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Read-only impersonation cannot issue invitation links.",
    );
  }
}

async function assertCanTargetUser(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  userId: string,
) {
  const target = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      accountType: true,
      tenantId: true,
    },
  });
  if (!target) throw domainError("NOT_FOUND");
  const tenantId = target.tenantId;
  if (!tenantId) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Target has no tenant");
  }
  const allowedTenants = await getAllowedTenantIds(
    actor,
    db as unknown as ScopeDb,
  );
  if (!allowedTenants.includes(tenantId)) {
    throw new PermissionError(
      "TENANT_SCOPE_VIOLATION",
      "User belongs to another tenant",
    );
  }
  if (target.accountType === "PLATFORM_ADMIN") {
    const actorAccount = await db.user.findUnique({
      where: { id: actor.userId },
      select: { accountType: true },
    });
    if (actorAccount?.accountType !== "PLATFORM_ADMIN") {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Only platform administrators can invite a platform administrator.",
      );
    }
  }
  if (target.id === actor.userId) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "You cannot generate an invitation link for your own account.",
    );
  }
  if (!INVITABLE_STATUSES.has(target.status)) {
    throw domainError("USER_NOT_INVITABLE");
  }
  return { ...target, tenantId };
}

export async function getInvitationPreview(
  token: string | undefined | null,
  tx?: Prisma.TransactionClient,
): Promise<InvitationPreview> {
  if (!isValidTokenShape(token)) return { valid: false };
  const invitation = await (tx ?? prisma).userInvitation.findUnique({
    where: { tokenHash: hashInvitationToken(token) },
    select: {
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
      user: {
        select: { name: true, email: true, status: true },
      },
    },
  });
  if (
    !invitation ||
    invitation.usedAt ||
    invitation.revokedAt ||
    invitation.expiresAt.getTime() <= Date.now() ||
    !INVITABLE_STATUSES.has(invitation.user.status)
  ) {
    return { valid: false };
  }
  return {
    valid: true,
    userName: invitation.user.name,
    userEmail: invitation.user.email,
    pendingActivation: invitation.user.status === "PENDING_ACTIVATION",
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

/**
 * Issues a fresh single-use invitation link for a user. Any previous active
 * invitation for the same user is revoked first, so at most one link is valid.
 */
export async function issueUserInvitation(
  actor: ActorContext,
  input: CreateInvitationInput,
  tx?: Prisma.TransactionClient,
): Promise<IssuedInvitation> {
  assertWritable(actor);
  requirePermission(actor, "hris.identity.user.manage");
  const parsed = createInvitationSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError("VALIDATION_FAILED", zodFields(parsed.error.issues));
  }

  const token = generateInvitationToken();
  const tokenHash = hashInvitationToken(token);
  const now = new Date();

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<IssuedInvitation> => {
    const target = await assertCanTargetUser(db, actor, parsed.data.userId);
    const activeInvitations = await db.userInvitation.count({
      where: {
        userId: target.id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
    await db.userInvitation.updateMany({
      where: { userId: target.id, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    const invitation = await db.userInvitation.create({
      data: {
        id: ulid(),
        tenantId: target.tenantId,
        userId: target.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
      },
      select: { id: true, expiresAt: true },
    });
    await writeAudit(db, {
      tenantId: target.tenantId as string,
      actorUserId: actor.userId,
      action: "IDENTITY_INVITATION_ISSUED",
      entityType: "User",
      entityId: target.id,
      before:
        activeInvitations > 0
          ? { activeInvitationsRevoked: activeInvitations }
          : undefined,
      after: {
        userId: target.id,
        email: target.email,
        invitationId: invitation.id,
        expiresAt: invitation.expiresAt.toISOString(),
        regenerated: activeInvitations > 0,
      },
      requestId: actor.requestId,
      sensitive: true,
    });
    return {
      ok: true,
      invitationId: invitation.id,
      userId: target.id,
      url: buildInvitationUrl(token),
      expiresAt: invitation.expiresAt.toISOString(),
      userName: target.name,
      userEmail: target.email,
      regenerated: activeInvitations > 0,
    };
  };

  if (tx) return run(tx);
  return prisma.$transaction(run, { timeout: 20_000 });
}

/**
 * Consumes an invitation token, sets the user's password, revokes existing
 * sessions and invalidates every other outstanding invitation for the user.
 * It never changes User.status, so the activation gate still applies.
 */
export async function acceptInvitation(
  input: AcceptInvitationInput,
  tx?: Prisma.TransactionClient,
): Promise<AcceptedInvitation> {
  const parsed = acceptInvitationSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError("VALIDATION_FAILED", zodFields(parsed.error.issues));
  }
  const token = parsed.data.token.trim();
  if (!isValidTokenShape(token)) {
    throw domainError("INVITATION_INVALID");
  }
  const tokenHash = hashInvitationToken(token);
  const passwordHash = await hashPassword(parsed.data.password);

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<AcceptedInvitation> => {
    const now = new Date();
    const invitation = await db.userInvitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        tenantId: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
        user: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
    });
    if (
      !invitation ||
      invitation.usedAt ||
      invitation.revokedAt ||
      invitation.expiresAt.getTime() <= now.getTime() ||
      !INVITABLE_STATUSES.has(invitation.user.status)
    ) {
      throw domainError("INVITATION_INVALID");
    }
    const claimed = await db.userInvitation.updateMany({
      where: {
        id: invitation.id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw domainError("INVITATION_INVALID");

    const credential = await db.account.findFirst({
      where: { userId: invitation.userId, providerId: "credential" },
      select: { id: true },
    });
    let credentialCreated = false;
    if (credential) {
      await db.account.update({
        where: { id: credential.id },
        data: { password: passwordHash },
      });
    } else {
      credentialCreated = true;
      await db.account.create({
        data: {
          id: ulid(),
          userId: invitation.userId,
          accountId: invitation.userId,
          providerId: "credential",
          password: passwordHash,
        },
      });
    }

    const sessions = await db.session.deleteMany({
      where: { userId: invitation.userId },
    });
    const otherInvitations = await db.userInvitation.updateMany({
      where: {
        userId: invitation.userId,
        id: { not: invitation.id },
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
    await writeAudit(db, {
      tenantId: invitation.tenantId,
      actorUserId: null,
      action: "IDENTITY_INVITATION_ACCEPTED",
      entityType: "User",
      entityId: invitation.userId,
      after: {
        userId: invitation.userId,
        email: invitation.user.email,
        invitationId: invitation.id,
        credentialCreated,
        sessionsRevoked: sessions.count,
        otherInvitationsRevoked: otherInvitations.count,
      },
      sensitive: true,
    });
    return {
      ok: true,
      userId: invitation.userId,
      name: invitation.user.name,
      email: invitation.user.email,
      pendingActivation: invitation.user.status === "PENDING_ACTIVATION",
    };
  };

  if (tx) return run(tx);
  return prisma.$transaction(run, { timeout: 20_000 });
}
