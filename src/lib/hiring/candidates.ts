import { hashPassword } from "better-auth/crypto";
import { ulid } from "ulid";
import type { Candidate, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import {
  runHiringMutation,
  type HiringMutationOptions,
} from "@/lib/hiring/http";
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import {
  parseWithSchema,
  registerCandidateSchema,
  updateCandidateProfileSchema,
  validateJsonPayload,
} from "@/lib/hiring/schemas";
import { resolvePublicTenant } from "@/lib/hiring/vacancy-queries";
export type CandidateView = {
  candidateId: string;
  tenantId: string;
  userId: string | null;
  email: string;
  fullName: string;
  phone: string | null;
  status: string;
  profile: Record<string, unknown> | null;
  linkedPersonId: string | null;
  createdAt: string;
  updatedAt: string;
};
function safeProfile(
  value: Prisma.JsonValue | null,
): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
export function serializeCandidate(candidate: Candidate): CandidateView {
  return {
    candidateId: candidate.id,
    tenantId: candidate.tenantId,
    userId: candidate.externalSubject,
    email: candidate.email,
    fullName: candidate.fullName,
    phone: candidate.phone,
    status: candidate.status,
    profile: safeProfile(candidate.profile),
    linkedPersonId: candidate.linkedPersonId,
    createdAt: candidate.createdAt.toISOString(),
    updatedAt: candidate.updatedAt.toISOString(),
  };
}
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2002"
  );
}
export function assertPortalTenant(
  session: PortalCandidateSession,
  tenant: { id: string },
): void {
  if (session.tenantId !== tenant.id) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      "Candidate session belongs to another tenant",
    );
  }
}
/**
 * Resolves the Candidate row for a Better Auth portal user. The schema has no
 * Candidate.userId column, so the candidate<->user link is stored in
 * Candidate.externalSubject (mirroring IdentityLink's PASSWORD subject).
 */
export async function resolveCandidateForUser(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    userId: string;
    email: string;
    name?: string | null;
  },
  options: { create?: boolean; link?: boolean } = {},
): Promise<Candidate | null> {
  const email = input.email.trim().toLowerCase();
  const linked = await tx.candidate.findFirst({
    where: { tenantId: input.tenantId, externalSubject: input.userId },
  });
  if (linked) return linked;
  const byEmail = await tx.candidate.findFirst({
    where: {
      tenantId: input.tenantId,
      email: { equals: email, mode: "insensitive" },
    },
  });
  if (byEmail) {
    if (!byEmail.externalSubject) {
      if (options.link === false) return byEmail;
      return tx.candidate.update({
        where: { id: byEmail.id },
        data: { externalSubject: input.userId },
      });
    }
    if (byEmail.externalSubject === input.userId) return byEmail;
    throw domainError("CONFLICT_STATE", {
      email: "candidate_linked_elsewhere",
    });
  }
  if (options.create === false) return null;
  return tx.candidate.create({
    data: {
      tenantId: input.tenantId,
      email,
      fullName: input.name?.trim() || email,
      externalSubject: input.userId,
      status: "ACTIVE",
    },
  });
}
export type RegisteredCandidate = {
  candidate: CandidateView;
  userId: string;
  email: string;
};
/**
 * Public candidate self-registration. Creates a Better Auth-compatible user
 * (accountType CANDIDATE, ACTIVE, no HRIS roles or scopes), a PASSWORD
 * IdentityLink, the credential Account row and the linked Candidate profile.
 */
export async function registerCandidate(
  tenantCode: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<RegisteredCandidate> {
  const input = parseWithSchema(registerCandidateSchema, rawInput);
  if (input.profile !== undefined) {
    validateJsonPayload(input.profile, "profile");
  }
  const tenant = await resolvePublicTenant(tenantCode, options?.tx);
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const phone =
    input.phone && input.phone.trim().length > 0 ? input.phone.trim() : null;
  const passwordHash = await hashPassword(input.password);
  return runHiringMutation<RegisteredCandidate>(
    {
      tenantId: tenant.id,
      userId: `public-candidate:${email}`,
      requestId: options?.requestId,
    },
    `POST /api/v1/public/${tenant.code}/candidate/register`,
    rawInput,
    options,
    async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existingUser) {
        throw domainError("VALIDATION_FAILED", {
          email: "already_registered",
        });
      }
      const existingCandidate = await tx.candidate.findFirst({
        where: {
          tenantId: tenant.id,
          email: { equals: email, mode: "insensitive" },
        },
        select: { id: true, externalSubject: true },
      });
      if (existingCandidate?.externalSubject) {
        throw domainError("VALIDATION_FAILED", {
          email: "already_registered",
        });
      }
      let user: { id: string };
      try {
        user = await tx.user.create({
          data: {
            name: fullName,
            email,
            tenantId: tenant.id,
            accountType: "CANDIDATE",
            status: "ACTIVE",
          },
          select: { id: true },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw domainError("VALIDATION_FAILED", {
            email: "already_registered",
          });
        }
        throw error;
      }
      await tx.identityLink.create({
        data: {
          userId: user.id,
          tenantId: tenant.id,
          provider: "PASSWORD",
          externalSubject: user.id,
          emailSnapshot: email,
        },
      });
      await tx.account.create({
        data: {
          id: ulid(),
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
      const candidate = existingCandidate
        ? await tx.candidate.update({
            where: { id: existingCandidate.id },
            data: {
              externalSubject: user.id,
              fullName,
              phone,
              ...(input.profile === undefined
                ? {}
                : { profile: toJsonValue(input.profile) }),
            },
          })
        : await tx.candidate.create({
            data: {
              tenantId: tenant.id,
              email,
              fullName,
              phone,
              externalSubject: user.id,
              status: "ACTIVE",
              ...(input.profile === undefined
                ? {}
                : { profile: toJsonValue(input.profile) }),
            },
          });
      await writeAudit(tx, {
        tenantId: tenant.id,
        actorUserId: user.id,
        action: "CANDIDATE_CREATED",
        entityType: "Candidate",
        entityId: candidate.id,
        after: {
          candidateId: candidate.id,
          userId: user.id,
          email,
          fullName,
        },
        requestId: options?.requestId ?? null,
      });
      return {
        candidate: serializeCandidate(candidate),
        userId: user.id,
        email,
      };
    },
    201,
  );
}
export async function getCandidateProfile(
  session: PortalCandidateSession,
  tenantCode: string,
  tx?: Prisma.TransactionClient,
): Promise<CandidateView> {
  const tenant = await resolvePublicTenant(tenantCode, tx);
  assertPortalTenant(session, tenant);
  const db = (tx ?? getPlatformPrisma()) as Prisma.TransactionClient;
  const candidate = await resolveCandidateForUser(
    db,
    {
      tenantId: tenant.id,
      userId: session.userId,
      email: session.email,
      name: session.name,
    },
    { create: false, link: false },
  );
  if (!candidate) throw domainError("NOT_FOUND");
  return serializeCandidate(candidate);
}
export async function updateCandidateProfile(
  session: PortalCandidateSession,
  tenantCode: string,
  rawInput: unknown,
  options?: HiringMutationOptions,
): Promise<CandidateView> {
  const input = parseWithSchema(updateCandidateProfileSchema, rawInput);
  const hasFullName = input.fullName !== undefined;
  const hasPhone = input.phone !== undefined;
  const hasProfile = input.profile !== undefined;
  if (!hasFullName && !hasPhone && !hasProfile) {
    throw domainError("VALIDATION_FAILED", {
      input: "must_change_a_field",
    });
  }
  if (hasProfile) {
    validateJsonPayload(input.profile, "profile");
  }
  const tenant = await resolvePublicTenant(tenantCode, options?.tx);
  assertPortalTenant(session, tenant);
  return runHiringMutation<CandidateView>(
    {
      tenantId: tenant.id,
      userId: session.userId,
      requestId: options?.requestId,
    },
    `PATCH /api/v1/public/${tenant.code}/me/profile`,
    rawInput,
    options,
    async (tx) => {
      const candidate = await resolveCandidateForUser(
        tx,
        {
          tenantId: tenant.id,
          userId: session.userId,
          email: session.email,
          name: session.name,
        },
        { create: false, link: true },
      );
      if (!candidate) throw domainError("NOT_FOUND");
      const before = serializeCandidate(candidate);
      const updated = await tx.candidate.update({
        where: { id: candidate.id },
        data: {
          ...(hasFullName ? { fullName: input.fullName } : {}),
          ...(hasPhone ? { phone: input.phone || null } : {}),
          ...(hasProfile ? { profile: toJsonValue(input.profile) } : {}),
        },
      });
      await writeAudit(tx, {
        tenantId: tenant.id,
        actorUserId: session.userId,
        action: "CANDIDATE_UPDATED",
        entityType: "Candidate",
        entityId: updated.id,
        before: { fullName: before.fullName, phone: before.phone },
        after: { fullName: updated.fullName, phone: updated.phone },
        requestId: options?.requestId ?? null,
      });
      return serializeCandidate(updated);
    },
  );
}
