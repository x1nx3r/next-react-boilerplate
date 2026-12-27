import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import { getAllowedTenantIds } from "@/lib/identity/scope";
import {
  resetUserMfaSchema,
  type ResetUserMfaInput,
} from "@/lib/identity/schemas";
import { requireRecentPasswordConfirmation } from "@/lib/identity/step-up";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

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

function assertWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot reset MFA factors.",
    );
  }
}

export type ResetUserMfaResult = {
  ok: true;
  userId: string;
  twoFactorsDeleted: number;
  sessionsDeleted: number;
  twoFactorEnabled: false;
};

/**
 * WF-024 step 5 / UXR/UXF-018: an authorised administrator resets a user's
 * MFA factors. Requires `hris.identity.mfa.admin` plus a recent password
 * confirmation (STEP_UP_REQUIRED, 403). Revokes all TOTP factors, clears the
 * user's two-factor flag, deletes active sessions so the next sign-in
 * re-enrolls, and writes a sensitive audit event.
 */
export async function resetUserMfa(
  actor: ActorContext,
  input: ResetUserMfaInput,
  tx?: Prisma.TransactionClient,
): Promise<ResetUserMfaResult> {
  assertWritable(actor);
  requirePermission(actor, "hris.identity.mfa.admin");
  const parsed = resetUserMfaSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError("VALIDATION_FAILED", zodFields(parsed.error.issues));
  }

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<ResetUserMfaResult> => {
    const target = await db.user.findUnique({
      where: { id: parsed.data.userId },
      select: {
        id: true,
        tenantId: true,
        accountType: true,
        status: true,
        twoFactorEnabled: true,
      },
    });
    if (!target) throw domainError("NOT_FOUND");
    if (!target.tenantId) {
      throw new PermissionError("FORBIDDEN_SCOPE", "Target has no tenant");
    }
    const allowedTenants = await getAllowedTenantIds(
      actor,
      db as unknown as Parameters<typeof getAllowedTenantIds>[1],
    );
    if (!allowedTenants.includes(target.tenantId)) {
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
          "Only platform administrators can reset a platform administrator's MFA.",
        );
      }
    }

    await requireRecentPasswordConfirmation();

    const [factorCount, sessionCount] = await Promise.all([
      db.twoFactor.count({ where: { userId: target.id } }),
      db.session.count({ where: { userId: target.id } }),
    ]);
    const factorDeletion = await db.twoFactor.deleteMany({
      where: { userId: target.id },
    });
    const sessionDeletion = await db.session.deleteMany({
      where: { userId: target.id },
    });
    await db.user.update({
      where: { id: target.id },
      data: { twoFactorEnabled: false },
    });

    await writeAudit(db, {
      tenantId: target.tenantId,
      actorUserId: actor.userId,
      action: "IDENTITY_MFA_RESET",
      entityType: "User",
      entityId: target.id,
      before: {
        twoFactorEnabled: target.twoFactorEnabled,
        factorCount,
        sessionCount,
      },
      after: {
        twoFactorEnabled: false,
        twoFactorsDeleted: factorDeletion.count,
        sessionsDeleted: sessionDeletion.count,
        reEnrollmentRequired: true,
      },
      reason: parsed.data.reason?.trim() || null,
      requestId: actor.requestId,
      sensitive: true,
    });

    return {
      ok: true,
      userId: target.id,
      twoFactorsDeleted: factorDeletion.count,
      sessionsDeleted: sessionDeletion.count,
      twoFactorEnabled: false,
    };
  };

  return tx
    ? run(tx)
    : getPlatformPrisma().$transaction(run, { timeout: 20_000 });
}
