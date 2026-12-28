import "server-only";
import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { documentUploadAuditSnapshot } from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { resolveSelfServiceFields } from "@/lib/people/employee-schemas";
import {
  validateProfilePhotoFile,
  type ProfilePhotoFileInput,
} from "@/lib/people/profile-photo-file";
import {
  profilePhotoUrl,
  PROFILE_PHOTO_DOCUMENT_TYPE_CODE,
  PROFILE_PHOTO_MAX_UPLOAD_MB,
} from "@/lib/people/profile-photo-url";

export type ProfilePhotoUploadResult = {
  employeeId: string;
  documentId: string;
  photoUrl: string;
};

export type ProfilePhotoContent = {
  bytes: Buffer;
  mimeType: string;
  fileName: string;
};

const UUID_SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify profile photos.",
    );
  }
}

function requireActorIdentity(actor: ActorContext): void {
  if (!actor || typeof actor.userId !== "string" || !actor.tenantId) {
    throw domainError("UNAUTHORIZED");
  }
}

function normalizedEmployeeId(employeeId: string): string {
  const trimmed = typeof employeeId === "string" ? employeeId.trim() : "";
  if (!trimmed || !UUID_SAFE_ID.test(trimmed)) {
    throw domainError("VALIDATION_FAILED", {
      employeeId: "must_not_be_empty",
    });
  }
  return trimmed;
}

async function resolveMaxUploadBytes(
  actor: ActorContext,
  companyId: string | null,
  db: Prisma.TransactionClient,
): Promise<number> {
  const configured = await getConfig<number>(
    actor.tenantId,
    companyId,
    "DOCUMENTS",
    "max_upload_mb",
    db,
  );
  const maxMb =
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
      ? configured
      : PROFILE_PHOTO_MAX_UPLOAD_MB;
  return Math.floor(maxMb * 1024 * 1024);
}

async function assertSelfPhotoAllowed(
  actor: ActorContext,
  companyId: string | null,
  db: Prisma.TransactionClient,
): Promise<void> {
  requirePermission(actor, "hris.self.update", {
    tenantId: actor.tenantId,
  });
  const configured = await getConfig<unknown>(
    actor.tenantId,
    companyId,
    "EMPLOYMENT",
    "self_service_fields",
    db,
  );
  const allowed = resolveSelfServiceFields(configured);
  if (!allowed.includes("photoDocumentId")) {
    throw domainError(
      "FIELD_RESTRICTED",
      { photoDocumentId: "field_restricted" },
      "Profile photo is not enabled for self-service.",
    );
  }
}

export async function updateProfilePhoto(
  actor: ActorContext,
  employeeIdInput: string,
  input: ProfilePhotoFileInput,
  tx?: Prisma.TransactionClient,
): Promise<ProfilePhotoUploadResult> {
  requireActorIdentity(actor);
  assertWritable(actor);
  const employeeId = normalizedEmployeeId(employeeIdInput);

  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<ProfilePhotoUploadResult> => {
    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId: actor.tenantId },
      include: { person: true },
    });
    if (!employee) throw domainError("NOT_FOUND");

    const actorEmployeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    const isSelf = actorEmployeeId === employee.id;
    if (isSelf) {
      await assertSelfPhotoAllowed(actor, employee.companyId, db);
    } else {
      requirePermission(actor, "hris.employee.update", {
        tenantId: actor.tenantId,
        companyId: employee.companyId,
      });
      await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
    }

    const maxBytes = await resolveMaxUploadBytes(actor, employee.companyId, db);
    const file = validateProfilePhotoFile(input, maxBytes);
    const previousPhotoDocumentId = employee.person.photoDocumentId ?? null;
    const previousPhotoDocument = previousPhotoDocumentId
      ? await db.document.findFirst({
          where: {
            id: previousPhotoDocumentId,
            tenantId: actor.tenantId,
            documentType: { code: PROFILE_PHOTO_DOCUMENT_TYPE_CODE },
          },
          select: { id: true, archivedAt: true, legalHold: true },
        })
      : null;

    const documentType = await db.documentType.upsert({
      where: {
        tenantId_code: {
          tenantId: actor.tenantId,
          code: PROFILE_PHOTO_DOCUMENT_TYPE_CODE,
        },
      },
      update: { active: true },
      create: {
        tenantId: actor.tenantId,
        code: PROFILE_PHOTO_DOCUMENT_TYPE_CODE,
        name: "Profile photo",
        sensitive: false,
        active: true,
      },
      select: { id: true, retentionDays: true, code: true },
    });

    const documentId = ulid();
    const versionId = ulid();
    const storageKey = `tenants/${actor.tenantId}/documents/${documentId}/v1-${file.fileName}`;
    await getStorage().put(storageKey, file.bytes);
    try {
      await db.document.create({
        data: {
          id: documentId,
          tenantId: actor.tenantId,
          companyId: employee.companyId,
          documentTypeId: documentType.id,
          entityType: "EMPLOYEE",
          entityId: employee.id,
          title: null,
          retentionDays: documentType.retentionDays ?? null,
          createdBy: actor.userId,
        },
      });
      await db.documentVersion.create({
        data: {
          id: versionId,
          tenantId: actor.tenantId,
          documentId,
          versionNumber: 1,
          storageKey,
          fileName: file.fileName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
          status: "CURRENT",
          uploadedBy: actor.userId,
        },
      });
      await db.document.update({
        where: { id: documentId },
        data: { currentVersionId: versionId },
      });
      await db.person.update({
        where: { id: employee.personId },
        data: { photoDocumentId: documentId },
      });
      if (
        previousPhotoDocument &&
        previousPhotoDocument.id !== documentId &&
        !previousPhotoDocument.archivedAt &&
        !previousPhotoDocument.legalHold
      ) {
        const archivedAt = new Date();
        await db.document.update({
          where: { id: previousPhotoDocument.id },
          data: { archivedAt },
        });
        await writeAudit(db, {
          ctx: actor,
          tenantId: actor.tenantId,
          companyId: employee.companyId,
          action: "DOCUMENT_ARCHIVED",
          entityType: "Document",
          entityId: previousPhotoDocument.id,
          before: { archivedAt: null },
          after: {
            archivedAt: archivedAt.toISOString(),
            documentTypeCode: PROFILE_PHOTO_DOCUMENT_TYPE_CODE,
            reason: "profile_photo_replaced",
          },
        });
      }
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: employee.companyId,
        action: "DOCUMENT_UPLOADED",
        entityType: "Document",
        entityId: documentId,
        after: documentUploadAuditSnapshot({
          documentTypeCode: documentType.code,
          entityType: "EMPLOYEE",
          entityId: employee.id,
          hasTitle: false,
          versionNumber: 1,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
        }),
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: employee.companyId,
        action: "EMPLOYEE_UPDATED",
        entityType: "Employee",
        entityId: employee.id,
        before: { photoDocumentId: previousPhotoDocumentId },
        after: { photoDocumentId: documentId },
      });
      const photoUrl = profilePhotoUrl(employee.id, documentId);
      if (!photoUrl) {
        throw domainError("VALIDATION_FAILED", {
          employeeId: "must_not_be_empty",
        });
      }
      return { employeeId: employee.id, documentId, photoUrl };
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };

  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

export async function resolveProfilePhotoContent(
  actor: ActorContext,
  employeeIdInput: string,
  tx?: Prisma.TransactionClient,
): Promise<ProfilePhotoContent> {
  requireActorIdentity(actor);
  const employeeId = normalizedEmployeeId(employeeIdInput);
  const db = tx ?? getPlatformPrisma();
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    include: {
      person: { select: { photoDocumentId: true } },
    },
  });
  if (!employee) throw domainError("NOT_FOUND");

  const actorEmployeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  const isSelf = actorEmployeeId === employee.id;
  if (isSelf) {
    requirePermission(actor, "hris.self.read", {
      tenantId: actor.tenantId,
    });
  } else {
    requirePermission(actor, "hris.employee.read", {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    requirePermission(actor, "hris.employee.update", {
      tenantId: actor.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
  }

  const photoDocumentId = employee.person.photoDocumentId;
  if (!photoDocumentId) throw domainError("NOT_FOUND");
  const document = await db.document.findFirst({
    where: {
      id: photoDocumentId,
      tenantId: actor.tenantId,
      archivedAt: null,
      documentType: { code: PROFILE_PHOTO_DOCUMENT_TYPE_CODE },
    },
    include: { currentVersion: true },
  });
  if (
    !document ||
    document.entityType !== "EMPLOYEE" ||
    !document.currentVersion
  ) {
    throw domainError("NOT_FOUND");
  }
  if (document.entityId !== employee.id) {
    const subject = await db.employee.findFirst({
      where: {
        id: document.entityId,
        tenantId: actor.tenantId,
        personId: employee.personId,
      },
      select: { id: true },
    });
    if (!subject) throw domainError("NOT_FOUND");
  }
  const mimeType = document.currentVersion.mimeType;
  if (mimeType !== "image/png" && mimeType !== "image/jpeg") {
    throw domainError("NOT_FOUND");
  }
  const bytes = await getStorage().get(document.currentVersion.storageKey);
  return {
    bytes,
    mimeType,
    fileName: document.currentVersion.fileName,
  };
}

export async function getActorProfilePhotoUrl(
  actor: ActorContext,
): Promise<string | null> {
  if (!actor?.tenantId || !actor.userId) return null;
  if (!can(actor, "hris.self.read")) return null;
  const db = getPlatformPrisma();
  const employeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  if (!employeeId) return null;
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { person: { select: { photoDocumentId: true } } },
  });
  return profilePhotoUrl(employeeId, employee?.person.photoDocumentId);
}
