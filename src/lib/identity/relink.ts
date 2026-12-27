import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  getAllowedTenantIds,
  type ScopeDb,
} from "@/lib/identity/scope";
import {
  relinkIdentityLinkSchema,
  type RelinkIdentityLinkInput,
} from "@/lib/identity/schemas";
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
      "Read-only impersonation cannot relink identities.",
    );
  }
}

export type RelinkIdentityLinkResult = {
  ok: true;
  linkId: string;
  userId: string;
  employeeId: string;
  personId: string;
  emailSnapshot: string;
  provider: string;
  created: boolean;
};

/**
 * Manual IdentityLink relink (HRIS-AC-144). Updates the stable PASSWORD (or
 * requested provider) link for a user to point at the selected employee's
 * Person/Employee, clears any revocation, refreshes emailSnapshot from the
 * account email, and leaves the account email itself unchanged. Tenant,
 * employee scope and platform-admin targeting checks match identity admin.
 */
export async function relinkIdentityLink(
  actor: ActorContext,
  input: RelinkIdentityLinkInput,
  tx?: Prisma.TransactionClient,
): Promise<RelinkIdentityLinkResult> {
  assertWritable(actor);
  requirePermission(actor, "hris.identity.link.manage");
  const parsed = relinkIdentityLinkSchema.safeParse(input);
  if (!parsed.success) {
    throw domainError("VALIDATION_FAILED", zodFields(parsed.error.issues));
  }
  const provider = parsed.data.provider ?? "PASSWORD";
  const reason = parsed.data.reason.trim();

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<RelinkIdentityLinkResult> => {
    const target = await db.user.findUnique({
      where: { id: parsed.data.userId },
      select: {
        id: true,
        email: true,
        tenantId: true,
        accountType: true,
      },
    });
    if (!target) throw domainError("NOT_FOUND");
    if (!target.tenantId) {
      throw new PermissionError("FORBIDDEN_SCOPE", "Target has no tenant");
    }
    const allowedTenants = await getAllowedTenantIds(
      actor,
      db as unknown as ScopeDb,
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
          "Only platform administrators can relink a platform administrator.",
        );
      }
    }

    const employee = await db.employee.findFirst({
      where: { id: parsed.data.employeeId, tenantId: target.tenantId },
      select: { id: true, personId: true, tenantId: true, companyId: true },
    });
    if (!employee) throw domainError("NOT_FOUND");
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);

    const existing = await db.identityLink.findFirst({
      where: {
        userId: target.id,
        tenantId: target.tenantId,
        provider,
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        provider: true,
        externalSubject: true,
        emailSnapshot: true,
        personId: true,
        employeeId: true,
        revokedAt: true,
      },
    });

    let linkId: string;
    let created = false;
    if (existing) {
      linkId = existing.id;
      await db.identityLink.update({
        where: { id: existing.id },
        data: {
          personId: employee.personId,
          employeeId: employee.id,
          emailSnapshot: target.email,
          revokedAt: null,
        },
      });
    } else {
      created = true;
      const link = await db.identityLink.create({
        data: {
          userId: target.id,
          tenantId: target.tenantId,
          provider,
          externalSubject: target.id,
          emailSnapshot: target.email,
          personId: employee.personId,
          employeeId: employee.id,
        },
        select: { id: true },
      });
      linkId = link.id;
    }

    await writeAudit(db, {
      tenantId: target.tenantId,
      actorUserId: actor.userId,
      action: "IDENTITY_LINK_RELINKED",
      entityType: "IdentityLink",
      entityId: linkId,
      before: existing
        ? {
            userId: target.id,
            provider: existing.provider,
            externalSubject: existing.externalSubject,
            emailSnapshot: existing.emailSnapshot,
            personId: existing.personId,
            employeeId: existing.employeeId,
            revokedAt: existing.revokedAt?.toISOString() ?? null,
          }
        : null,
      after: {
        userId: target.id,
        provider,
        externalSubject: existing?.externalSubject ?? target.id,
        emailSnapshot: target.email,
        personId: employee.personId,
        employeeId: employee.id,
        revokedAt: null,
        created,
      },
      reason,
      requestId: actor.requestId,
      sensitive: true,
    });

    return {
      ok: true,
      linkId,
      userId: target.id,
      employeeId: employee.id,
      personId: employee.personId,
      emailSnapshot: target.email,
      provider,
      created,
    };
  };

  return tx
    ? run(tx)
    : getPlatformPrisma().$transaction(run, { timeout: 20_000 });
}
