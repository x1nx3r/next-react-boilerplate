import { createHash } from "node:crypto";
import { ulid } from "ulid";
import { writeAudit } from "@/lib/audit/write";
import {
  documentUploadAuditSnapshot,
  sanitizeFileName,
} from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getConfig } from "@/lib/platform/config";
import type { Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { assertLeaveWritable, requireLeavePermission } from "./leave-errors";
import { assertActorWritable, requireActorIdentity } from "./schemas";

const ALLOWED_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const DEFAULT_MAX_UPLOAD_MB = 10;

export type LeaveAttachmentUpload = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array | Buffer;
};

function inferMimeType(fileName: string, provided: string): string {
  const normalized = provided.trim().toLowerCase();
  if (normalized && normalized !== "application/octet-stream") {
    return normalized;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return normalized;
}

/**
 * Stores an own leave attachment as a Document under hris.leave.request, so
 * employees without document.upload can attach evidence for SICK/other leave
 * types that require it. The returned document id is what submitLeave
 * validates as attachmentDocumentId.
 */
export async function uploadOwnLeaveAttachment(
  actor: Parameters<typeof requireActorIdentity>[0],
  input: LeaveAttachmentUpload,
  tx?: Prisma.TransactionClient,
): Promise<{ documentId: string }> {
  requireActorIdentity(actor);
  assertActorWritable(actor);
  assertLeaveWritable(actor);
  requireLeavePermission(actor, ["hris.leave.request"], {
    tenantId: actor.tenantId,
  });
  if (
    !input ||
    typeof input.fileName !== "string" ||
    input.fileName.trim().length === 0
  ) {
    throw domainError("VALIDATION_FAILED", {
      fileName: "must_not_be_empty",
    });
  }
  const fileName = sanitizeFileName(input.fileName);
  const mimeType = inferMimeType(fileName, input.mimeType ?? "");
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw domainError("VALIDATION_FAILED", { mimeType: "not_allowed" });
  }
  const bytes = Buffer.isBuffer(input.bytes)
    ? input.bytes
    : Buffer.from(input.bytes ?? new Uint8Array());
  if (bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const run = async (tx: Prisma.TransactionClient) => {
    const employeeId = await resolveActorEmployeeId(
      actor,
      tx as unknown as ScopeDb,
    );
    if (!employeeId) {
      throw domainError("FORBIDDEN_SCOPE", { employeeId: "not_linked" });
    }
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, tenantId: actor.tenantId },
      select: { id: true, companyId: true },
    });
    if (!employee) {
      throw domainError("FORBIDDEN_SCOPE", { employeeId: "not_linked" });
    }
    const configured = await getConfig<number>(
      actor.tenantId,
      employee.companyId,
      "DOCUMENTS",
      "max_upload_mb",
      tx,
    );
    const limitMb =
      typeof configured === "number" &&
      Number.isFinite(configured) &&
      configured > 0
        ? configured
        : DEFAULT_MAX_UPLOAD_MB;
    if (bytes.byteLength > Math.floor(limitMb * 1024 * 1024)) {
      throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
    }
    const documentType = await tx.documentType.findFirst({
      where: { tenantId: actor.tenantId, code: "OTHER", active: true },
      select: { id: true, code: true, retentionDays: true },
    });
    if (!documentType) {
      throw domainError("DOCUMENT_TYPE_NOT_ALLOWED", {
        documentTypeCode: "OTHER",
      });
    }
    const documentId = ulid();
    const versionId = ulid();
    const storageKey = `tenants/${actor.tenantId}/documents/${documentId}/v1-${fileName}`;
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    await getStorage().put(storageKey, new Uint8Array(bytes));
    try {
      await tx.document.create({
        data: {
          id: documentId,
          tenantId: actor.tenantId,
          companyId: employee.companyId,
          documentTypeId: documentType.id,
          entityType: "EMPLOYEE",
          entityId: employee.id,
          title: "Leave attachment",
          retentionDays: documentType.retentionDays ?? null,
          createdBy: actor.userId,
        },
      });
      await tx.documentVersion.create({
        data: {
          id: versionId,
          tenantId: actor.tenantId,
          documentId,
          versionNumber: 1,
          storageKey,
          fileName,
          mimeType,
          sizeBytes: bytes.byteLength,
          checksumSha256,
          status: "CURRENT",
          uploadedBy: actor.userId,
        },
      });
      await tx.document.update({
        where: { id: documentId },
        data: { currentVersionId: versionId },
      });
      await writeAudit(tx, {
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
          mimeType,
          sizeBytes: bytes.byteLength,
          checksumSha256,
        }),
      });
      return { documentId };
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}
