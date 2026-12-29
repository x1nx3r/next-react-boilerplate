import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import {
  documentUploadAuditSnapshot,
  sanitizeFileName,
} from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  CORRECTION_PHOTO_MAX_UPLOAD_MB,
  CORRECTION_PHOTO_MIME_TYPES,
  validateCorrectionPhotoFile,
  type CorrectionPhotoFileInput,
} from "./correction-photo-file";
import {
  assertActorWritable,
  attendanceError,
  requireActorIdentity,
} from "./schemas";

const CORRECTION_PHOTO_MIME_SET = new Set<string>(CORRECTION_PHOTO_MIME_TYPES);
const PREFERRED_DOCUMENT_TYPES = ["ATTENDANCE_PHOTO", "OTHER"] as const;
const DEFAULT_MAX_UPLOAD_MB = CORRECTION_PHOTO_MAX_UPLOAD_MB;

export type CorrectionPhotoUploadResult = {
  documentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type CorrectionAttachmentContent = {
  bytes: Buffer;
  mimeType: string;
  fileName: string;
};

function normalizeActorId(actor: ActorContext): void {
  requireActorIdentity(actor);
  assertActorWritable(actor);
}

async function resolveMaxUploadMb(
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
  const value =
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
      ? configured
      : DEFAULT_MAX_UPLOAD_MB;
  return Math.max(
    1,
    Math.min(Math.floor(value), CORRECTION_PHOTO_MAX_UPLOAD_MB),
  );
}

export async function resolveCorrectionPhotoMaxMb(
  actor: ActorContext,
  companyId: string | null,
): Promise<number> {
  const db = getPlatformPrisma() as unknown as Prisma.TransactionClient;
  return resolveMaxUploadMb(actor, companyId, db);
}

async function pickDocumentType(
  db: Prisma.TransactionClient,
  tenantId: string,
): Promise<{ id: string; code: string; retentionDays: number | null } | null> {
  const types = await db.documentType.findMany({
    where: {
      tenantId,
      active: true,
      code: { in: [...PREFERRED_DOCUMENT_TYPES] },
    },
    select: { id: true, code: true, retentionDays: true },
  });
  for (const code of PREFERRED_DOCUMENT_TYPES) {
    const match = types.find((type) => type.code === code);
    if (match) return match;
  }
  return null;
}

/**
 * Stores an employee's own correction evidence photo as a Document under
 * ATTENDANCE_PHOTO (falling back to OTHER when a tenant lacks that type).
 * The returned document id is what createCorrection validates as
 * attachmentDocumentId.
 */
export async function uploadOwnCorrectionPhoto(
  actor: ActorContext,
  input: CorrectionPhotoFileInput,
  tx?: Prisma.TransactionClient,
): Promise<CorrectionPhotoUploadResult> {
  normalizeActorId(actor);
  const run = async (
    db: Prisma.TransactionClient,
  ): Promise<CorrectionPhotoUploadResult> => {
    const employeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    if (!employeeId) {
      throw attendanceError("FORBIDDEN_SCOPE", 403, {
        employeeId: "not_linked",
      });
    }
    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId: actor.tenantId },
      select: { id: true, companyId: true },
    });
    if (!employee) {
      throw attendanceError("FORBIDDEN_SCOPE", 403, {
        employeeId: "not_linked",
      });
    }
    const maxMb = await resolveMaxUploadMb(actor, employee.companyId, db);
    const file = validateCorrectionPhotoFile(
      input,
      Math.floor(maxMb * 1024 * 1024),
    );
    const documentType = await pickDocumentType(db, actor.tenantId);
    if (!documentType) {
      throw attendanceError("DOCUMENT_TYPE_NOT_ALLOWED", 422, {
        documentTypeCode: "ATTENDANCE_PHOTO",
      });
    }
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
          title: "Attendance correction photo",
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
          hasTitle: true,
          versionNumber: 1,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
        }),
      });
      return {
        documentId,
        fileName: file.fileName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      };
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

export async function validateCorrectionAttachment(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    employeeId: string;
    attachmentDocumentId: string | null | undefined;
  },
): Promise<{ documentId: string; mimeType: string }> {
  const documentId =
    typeof input.attachmentDocumentId === "string"
      ? input.attachmentDocumentId.trim()
      : "";
  if (!documentId) {
    throw attendanceError("CORRECTION_PHOTO_REQUIRED", 422, {
      attachmentDocumentId: "required",
    });
  }
  const document = await db.document.findFirst({
    where: {
      id: documentId,
      tenantId: input.tenantId,
      archivedAt: null,
    },
    select: {
      id: true,
      entityType: true,
      entityId: true,
      currentVersion: { select: { mimeType: true } },
    },
  });
  if (!document) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      attachmentDocumentId: "not_found",
    });
  }
  if (
    document.entityType !== "EMPLOYEE" ||
    document.entityId !== input.employeeId
  ) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      attachmentDocumentId: "invalid",
    });
  }
  const mimeType = document.currentVersion?.mimeType.trim().toLowerCase() ?? "";
  if (!CORRECTION_PHOTO_MIME_SET.has(mimeType)) {
    throw attendanceError("CORRECTION_PHOTO_INVALID", 422, {
      attachmentDocumentId: "invalid_mime_type",
    });
  }
  return { documentId: document.id, mimeType };
}

/**
 * Authorized photo bytes for a correction request. Requesters can read their
 * own evidence; approvers and admins need attendance read/approve/admin access
 * plus employee scope.
 */
export async function getAttendanceCorrectionAttachment(
  actor: ActorContext,
  correctionIdInput: string,
): Promise<CorrectionAttachmentContent> {
  requireActorIdentity(actor);
  const correctionId =
    typeof correctionIdInput === "string" ? correctionIdInput.trim() : "";
  if (correctionId.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      correctionId: "must_not_be_empty",
    });
  }
  const db = getPlatformPrisma();
  const correction = await db.attendanceCorrection.findFirst({
    where: { id: correctionId, tenantId: actor.tenantId },
    select: {
      id: true,
      employeeId: true,
      requestedBy: true,
      attachmentDocumentId: true,
    },
  });
  if (!correction) {
    throw attendanceError("NOT_FOUND", 404, { correctionId: "not_found" });
  }
  if (correction.requestedBy !== actor.userId) {
    const allowed =
      can(actor, "hris.attendance.read", { tenantId: actor.tenantId }) ||
      can(actor, "hris.attendance.correction.approve", {
        tenantId: actor.tenantId,
      }) ||
      can(actor, "hris.attendance.correction.admin", {
        tenantId: actor.tenantId,
      });
    if (!allowed) {
      throw attendanceError("FORBIDDEN_SCOPE", 403);
    }
    await assertEmployeeInScope(
      actor,
      correction.employeeId,
      db as unknown as ScopeDb,
    );
  }
  if (!correction.attachmentDocumentId) {
    throw attendanceError("NOT_FOUND", 404, {
      attachmentDocumentId: "missing",
    });
  }
  const document = await db.document.findFirst({
    where: {
      id: correction.attachmentDocumentId,
      tenantId: actor.tenantId,
      archivedAt: null,
      entityType: "EMPLOYEE",
      entityId: correction.employeeId,
    },
    select: {
      currentVersion: {
        select: { storageKey: true, mimeType: true, fileName: true },
      },
    },
  });
  const version = document?.currentVersion;
  if (!version) {
    throw attendanceError("NOT_FOUND", 404, {
      attachmentDocumentId: "missing",
    });
  }
  const mimeType = version.mimeType.trim().toLowerCase();
  if (!CORRECTION_PHOTO_MIME_SET.has(mimeType)) {
    throw attendanceError("NOT_FOUND", 404, {
      attachmentDocumentId: "missing",
    });
  }
  const bytes = await getStorage().get(version.storageKey);
  if (!bytes || bytes.byteLength === 0) {
    throw attendanceError("NOT_FOUND", 404, {
      attachmentDocumentId: "missing",
    });
  }
  return {
    bytes,
    mimeType,
    fileName: sanitizeFileName(version.fileName),
  };
}
