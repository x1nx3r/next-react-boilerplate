import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { resolveDocumentForDownload } from "@/lib/documents/documents";
import { moduleError } from "@/lib/documents/http";
import {
  assertInternalAccountType,
  resolveCompanyIds,
  resolvePermissionSet,
  type ActorContext,
  type ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

const DOWNLOAD_TOKEN_TTL_SECONDS = 300;

export type DownloadTokenPayload = {
  documentVersionId: string;
  userId: string;
  tenantId: string;
  expiresAt: string;
};

export type CreateDownloadTokenResult = {
  url: string;
  expiresAt: string;
};

function getSigningSecret(): string | null {
  const secret = process.env.BETTER_AUTH_SECRET;
  return typeof secret === "string" && secret.length > 0 ? secret : null;
}

function signEncodedPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

/** Signs a download token payload with HMAC-SHA256 (base64url). */
export function signDownloadToken(payload: DownloadTokenPayload): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw domainError(
      "INTERNAL_ERROR",
      undefined,
      "BETTER_AUTH_SECRET is not configured.",
    );
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signEncodedPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

function invalidToken() {
  return moduleError(
    "UNAUTHORIZED",
    401,
    undefined,
    "Download token is invalid.",
  );
}

/** Verifies signature, shape and expiry. Invalid -> 401; expired -> 403. */
export function verifyDownloadToken(
  token: string,
  now: Date = new Date(),
): DownloadTokenPayload {
  const secret = getSigningSecret();
  if (!secret) throw invalidToken();
  if (typeof token !== "string") throw invalidToken();
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw invalidToken();
  const [encodedPayload, signature] = parts;
  const expected = signEncodedPayload(encodedPayload, secret);
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    throw invalidToken();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    throw invalidToken();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw invalidToken();
  }
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.documentVersionId !== "string" ||
    record.documentVersionId.length === 0 ||
    typeof record.userId !== "string" ||
    record.userId.length === 0 ||
    typeof record.tenantId !== "string" ||
    record.tenantId.length === 0 ||
    typeof record.expiresAt !== "string"
  ) {
    throw invalidToken();
  }
  const expiresAtMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresAtMs)) throw invalidToken();
  if (expiresAtMs <= now.getTime()) {
    throw moduleError(
      "URL_EXPIRED",
      403,
      undefined,
      "Download link has expired.",
    );
  }
  return {
    documentVersionId: record.documentVersionId,
    userId: record.userId,
    tenantId: record.tenantId,
    expiresAt: record.expiresAt,
  };
}

export async function createDownloadToken(
  actor: ActorContext,
  documentId: string,
  tx?: Prisma.TransactionClient,
): Promise<CreateDownloadTokenResult> {
  const document = await resolveDocumentForDownload(actor, documentId, tx);
  if (!document.currentVersionId || !document.currentVersion) {
    throw domainError("NOT_FOUND", { document: "no_current_version" });
  }
  const expiresAt = new Date(
    Date.now() + DOWNLOAD_TOKEN_TTL_SECONDS * 1000,
  ).toISOString();
  const token = signDownloadToken({
    documentVersionId: document.currentVersionId,
    userId: actor.userId,
    tenantId: actor.tenantId,
    expiresAt,
  });
  return { url: `/api/v1/files/${token}`, expiresAt };
}

async function resolveTokenActor(
  payload: DownloadTokenPayload,
  requestId: string,
  db: Prisma.TransactionClient,
  now: Date,
): Promise<ActorContext> {
  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, tenantId: true, status: true, accountType: true },
  });
  if (!user || user.status !== "ACTIVE" || user.tenantId !== payload.tenantId) {
    throw moduleError(
      "UNAUTHORIZED",
      401,
      undefined,
      "Download token principal is not active.",
    );
  }
  assertInternalAccountType(user.accountType);
  const [userRoles, scopeRows, tenant] = await Promise.all([
    db.userRole.findMany({
      where: { userId: user.id },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    }),
    db.accessScope.findMany({
      where: {
        userId: user.id,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { effectiveFrom: "desc" },
    }),
    db.tenant.findUnique({
      where: { id: payload.tenantId },
      select: { groupId: true, companies: { select: { id: true } } },
    }),
  ]);
  const tenantCompanyIds = tenant?.companies.map((company) => company.id) ?? [];
  let groupCompanyIds: string[] | undefined;
  if (tenant && scopeRows.some((scope) => scope.scopeType === "GROUP")) {
    const groupCompanies = await db.company.findMany({
      where: { groupId: tenant.groupId },
      select: { id: true },
    });
    groupCompanyIds = groupCompanies.map((company) => company.id);
  }
  const permissions = resolvePermissionSet({
    userTenantId: user.tenantId,
    assignments: userRoles.map((assignment) => ({
      effectiveFrom: assignment.effectiveFrom,
      effectiveTo: assignment.effectiveTo,
      companyId: assignment.companyId,
      role: {
        code: assignment.role.code,
        tenantId: assignment.role.tenantId,
        permissions: assignment.role.permissions.map(({ permission }) => ({
          permission: { key: permission.key },
        })),
      },
    })),
    now,
  });
  const scopes = scopeRows.map((scope) => ({
    id: scope.id,
    scopeType: scope.scopeType as ScopeTypeValue,
    companyId: scope.companyId,
    orgUnitId: scope.orgUnitId,
    effectiveFrom: scope.effectiveFrom,
    effectiveTo: scope.effectiveTo,
  }));
  const companyIds = resolveCompanyIds({
    scopes,
    tenantCompanyIds,
    groupCompanyIds,
    now,
  });
  return {
    userId: user.id,
    tenantId: payload.tenantId,
    companyIds,
    permissions,
    scopes,
    impersonation: null,
    requestId,
  };
}

/**
 * Verifies the token, re-checks tenant + permission + scope for the current
 * database state, and audits sensitive document access.
 */
export async function authorizeDownloadFile(
  token: string,
  requestId: string,
  now: Date = new Date(),
) {
  const payload = verifyDownloadToken(token, now);
  const db = getPlatformPrisma();
  const version = await db.documentVersion.findFirst({
    where: { id: payload.documentVersionId, tenantId: payload.tenantId },
    include: { document: { include: { documentType: true } } },
  });
  if (!version) {
    throw domainError("NOT_FOUND", { token: "document_not_found" });
  }
  const document = version.document;
  if (document.tenantId !== payload.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  const actor = await resolveTokenActor(payload, requestId, db, now);
  const canReadAllDocuments = can(actor, "hris.document.read", {
    tenantId: document.tenantId,
  });
  if (!canReadAllDocuments) {
    const ownEmployeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    if (
      !ownEmployeeId ||
      document.entityType !== "EMPLOYEE" ||
      document.entityId !== ownEmployeeId
    ) {
      requirePermission(actor, "hris.document.read", {
        tenantId: document.tenantId,
      });
    }
    requirePermission(actor, "hris.self.read", {
      tenantId: document.tenantId,
    });
  } else if (document.entityType === "EMPLOYEE") {
    await assertEmployeeInScope(
      actor,
      document.entityId,
      db as unknown as ScopeDb,
    );
  } else {
    requirePermission(actor, "hris.document.read", {
      tenantId: document.tenantId,
      companyId: document.companyId,
    });
  }
  if (document.documentType.sensitive) {
    await db.$transaction(async (tx) => {
      await writeAudit(tx, {
        ctx: actor,
        tenantId: document.tenantId,
        companyId: document.companyId,
        action: "DOCUMENT_ACCESSED",
        entityType: "Document",
        entityId: document.id,
        after: {
          documentVersionId: version.id,
          documentTypeCode: document.documentType.code,
        },
        sensitive: true,
      });
    });
  }
  return { payload, version, document };
}
