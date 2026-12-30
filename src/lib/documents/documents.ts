import { createHash } from "node:crypto";
import { ulid } from "ulid";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { moduleError } from "@/lib/documents/http";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  can,
  PermissionError,
  requirePermission,
} from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  employeeScopeWhere,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { requireConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

const ALLOWED_MIME_TYPES = new Set<string>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const DEFAULT_MAX_UPLOAD_MB = 10;

export type DocumentFileInput = {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array | Buffer;
};

export type CreateDocumentInput = DocumentFileInput & {
  documentTypeCode: string;
  entityType: string;
  entityId: string;
  title?: string | null;
  companyId?: string | null;
};

export type ListDocumentsFilter = {
  entityType?: string;
  entityId?: string;
  companyId?: string | null;
  documentTypeCode?: string;
  includeArchived?: boolean;
  limit?: number;
  cursor?: string;
};

export function sanitizeFileName(fileName: string): string {
  const base = String(fileName ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop();
  const cleaned = (base ?? "")
    .normalize("NFKC")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 180);
  return cleaned.length > 0 ? cleaned : "file";
}

export type DocumentAuditSnapshotInput = {
  documentTypeCode: string;
  entityType: string;
  entityId: string;
  hasTitle: boolean;
  versionNumber?: number;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
};

/** Shared document audit snapshot; never includes title, fileName or storageKey. */
export function documentUploadAuditSnapshot(
  input: DocumentAuditSnapshotInput,
): Record<string, unknown> {
  return {
    documentTypeCode: input.documentTypeCode,
    entityType: input.entityType,
    entityId: input.entityId,
    hasTitle: input.hasTitle,
    versionNumber: input.versionNumber ?? 1,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    checksumSha256: input.checksumSha256,
  };
}

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify documents.",
    );
  }
}

function requireActorIdentity(actor: ActorContext): void {
  if (!actor || typeof actor.userId !== "string" || !actor.tenantId) {
    throw domainError("UNAUTHORIZED");
  }
}

function normalizeMime(mimeType: string): string {
  return typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
}

function validateFileBasics(file: DocumentFileInput): {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  sizeBytes: number;
  checksumSha256: string;
} {
  const fileName = sanitizeFileName(file.fileName ?? "");
  if (!file.fileName || typeof file.fileName !== "string") {
    throw domainError("VALIDATION_FAILED", { fileName: "must_not_be_empty" });
  }
  const mimeType = normalizeMime(file.mimeType);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw domainError("VALIDATION_FAILED", { mimeType: "not_allowed" });
  }
  if (!(file.bytes instanceof Uint8Array) && !Buffer.isBuffer(file.bytes)) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const bytes = Buffer.isBuffer(file.bytes)
    ? new Uint8Array(file.bytes)
    : file.bytes;
  if (bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
  return {
    fileName,
    mimeType,
    bytes,
    sizeBytes: bytes.byteLength,
    checksumSha256,
  };
}

async function validateUploadSize(
  actor: ActorContext,
  companyId: string | null,
  sizeBytes: number,
  db: Prisma.TransactionClient,
): Promise<void> {
  const configured = (await requireConfig(
    actor.tenantId,
    companyId,
    "DOCUMENTS",
    "max_upload_mb",
    db,
  )) as number;
  const limitMb =
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
      ? configured
      : DEFAULT_MAX_UPLOAD_MB;
  const limitBytes = Math.floor(limitMb * 1024 * 1024);
  if (sizeBytes > limitBytes) {
    throw domainError("VALIDATION_FAILED", { file: "file_too_large" });
  }
}

async function assertEmployeeDocumentScope(
  actor: ActorContext,
  employeeId: string,
  db: Prisma.TransactionClient,
): Promise<string> {
  await assertEmployeeInScope(actor, employeeId, db as unknown as ScopeDb);
  const employee = await db.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { companyId: true },
  });
  if (!employee) {
    throw new PermissionError("FORBIDDEN_SCOPE", "Employee is outside scope");
  }
  return employee.companyId;
}

async function assertCompanyInTenant(
  tenantId: string,
  companyId: string,
  db: Prisma.TransactionClient,
): Promise<void> {
  const company = await db.company.findFirst({
    where: { id: companyId, tenantId },
    select: { id: true },
  });
  if (!company) {
    throw domainError("TENANT_SCOPE_VIOLATION", {
      companyId: "not_in_tenant",
    });
  }
}

async function assertDocumentAccess(
  actor: ActorContext,
  document: {
    tenantId: string;
    companyId: string | null;
    entityType: string;
    entityId: string;
  },
  permission: string,
  db: Prisma.TransactionClient,
): Promise<void> {
  requirePermission(actor, permission, { tenantId: document.tenantId });
  if (document.entityType === "EMPLOYEE") {
    await assertEmployeeInScope(
      actor,
      document.entityId,
      db as unknown as ScopeDb,
    );
    return;
  }
  requirePermission(actor, permission, {
    tenantId: document.tenantId,
    companyId: document.companyId,
  });
}

const SELF_UPLOAD_BLOCKED_DOCUMENT_TYPES = new Set<string>([
  "PAYSLIP",
  "PROFILE_PHOTO",
  "ATTENDANCE_PHOTO",
]);

/**
 * Self-service upload: employees may attach documents only to their own
 * employee record using allowed document types. HRD-uploaded documents are
 * returned by listOwnEmployeeDocuments / download tokens as well.
 */
export async function createOwnEmployeeDocument(
  actor: ActorContext,
  input: {
    fileName: string;
    mimeType: string;
    bytes: Uint8Array | Buffer;
    documentTypeCode: string;
    title?: string | null;
  },
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  requirePermission(actor, "hris.self.update", {
    tenantId: actor.tenantId,
  });
  const documentTypeCode =
    typeof input.documentTypeCode === "string"
      ? input.documentTypeCode.trim()
      : "";
  if (!documentTypeCode) {
    throw domainError("VALIDATION_FAILED", {
      documentTypeCode: "must_not_be_empty",
    });
  }
  if (SELF_UPLOAD_BLOCKED_DOCUMENT_TYPES.has(documentTypeCode)) {
    throw moduleError("DOCUMENT_TYPE_NOT_ALLOWED", 422, {
      documentTypeCode: "document_type_not_allowed",
    });
  }
  const file = validateFileBasics(input);
  const run = async (db: Prisma.TransactionClient) => {
    const employeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    if (!employeeId) {
      throw new PermissionError("FORBIDDEN_SCOPE", "Employee is not linked");
    }
    const employee = await db.employee.findFirst({
      where: { id: employeeId, tenantId: actor.tenantId },
      select: { id: true, companyId: true },
    });
    if (!employee) {
      throw new PermissionError("FORBIDDEN_SCOPE", "Employee is not linked");
    }
    const documentType = await db.documentType.findFirst({
      where: {
        tenantId: actor.tenantId,
        code: documentTypeCode,
        active: true,
      },
    });
    if (!documentType) {
      throw moduleError(
        "DOCUMENT_TYPE_NOT_ALLOWED",
        422,
        { documentTypeCode: "document_type_not_allowed" },
        "Document type is not allowed.",
      );
    }
    await validateUploadSize(actor, employee.companyId, file.sizeBytes, db);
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
          title: input.title?.trim() || null,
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
      const document = await db.document.update({
        where: { id: documentId },
        data: { currentVersionId: versionId },
        include: { documentType: true, currentVersion: true },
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
          hasTitle: Boolean(input.title?.trim()),
          versionNumber: 1,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
        }),
      });
      return document;
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

/**
 * Resolves a document for download-token issuance. Users with
 * hris.document.read keep the normal scoped path; employees may also read
 * documents attached to their own employee record.
 */
export async function resolveDocumentForDownload(
  actor: ActorContext,
  documentId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  if (can(actor, "hris.document.read")) {
    return getDocument(actor, documentId, tx);
  }
  if (typeof documentId !== "string" || documentId.length === 0) {
    throw domainError("VALIDATION_FAILED", { id: "must_not_be_empty" });
  }
  const db = tx ?? getPlatformPrisma();
  const employeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  if (!employeeId) throw domainError("NOT_FOUND");
  const document = await db.document.findFirst({
    where: {
      id: documentId,
      tenantId: actor.tenantId,
      archivedAt: null,
      entityType: "EMPLOYEE",
      entityId: employeeId,
    },
    include: {
      documentType: true,
      currentVersion: true,
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });
  if (!document) throw domainError("NOT_FOUND");
  return document;
}

export async function createDocument(
  actor: ActorContext,
  input: CreateDocumentInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  requirePermission(actor, "hris.document.upload", {
    tenantId: actor.tenantId,
  });
  if (!input || typeof input !== "object") {
    throw domainError("VALIDATION_FAILED", { body: "invalid_input" });
  }
  const documentTypeCode =
    typeof input.documentTypeCode === "string"
      ? input.documentTypeCode.trim()
      : "";
  const entityType =
    typeof input.entityType === "string" ? input.entityType.trim() : "";
  const entityId =
    typeof input.entityId === "string" ? input.entityId.trim() : "";
  if (!documentTypeCode) {
    throw domainError("VALIDATION_FAILED", {
      documentTypeCode: "must_not_be_empty",
    });
  }
  if (!entityType) {
    throw domainError("VALIDATION_FAILED", { entityType: "must_not_be_empty" });
  }
  if (!entityId) {
    throw domainError("VALIDATION_FAILED", { entityId: "must_not_be_empty" });
  }
  const file = validateFileBasics(input);

  const run = async (db: Prisma.TransactionClient) => {
    const documentType = await db.documentType.findFirst({
      where: { tenantId: actor.tenantId, code: documentTypeCode, active: true },
    });
    if (!documentType) {
      throw moduleError(
        "DOCUMENT_TYPE_NOT_ALLOWED",
        422,
        { documentTypeCode: "document_type_not_allowed" },
        "Document type is not allowed.",
      );
    }
    let companyId = input.companyId ?? null;
    if (entityType === "EMPLOYEE") {
      const employeeCompanyId = await assertEmployeeDocumentScope(
        actor,
        entityId,
        db,
      );
      if (companyId && companyId !== employeeCompanyId) {
        throw domainError("VALIDATION_FAILED", {
          companyId: "does_not_match_entity",
        });
      }
      companyId = companyId ?? employeeCompanyId;
    } else if (companyId) {
      await assertCompanyInTenant(actor.tenantId, companyId, db);
      requirePermission(actor, "hris.document.upload", {
        tenantId: actor.tenantId,
        companyId,
      });
    }
    await validateUploadSize(actor, companyId, file.sizeBytes, db);

    const documentId = ulid();
    const versionId = ulid();
    const storageKey = `tenants/${actor.tenantId}/documents/${documentId}/v1-${file.fileName}`;
    await getStorage().put(storageKey, file.bytes);
    try {
      await db.document.create({
        data: {
          id: documentId,
          tenantId: actor.tenantId,
          companyId,
          documentTypeId: documentType.id,
          entityType,
          entityId,
          title: input.title ?? null,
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
      const document = await db.document.update({
        where: { id: documentId },
        data: { currentVersionId: versionId },
        include: {
          documentType: true,
          currentVersion: true,
          versions: true,
        },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId,
        action: "DOCUMENT_UPLOADED",
        entityType: "Document",
        entityId: documentId,
        after: documentUploadAuditSnapshot({
          documentTypeCode: documentType.code,
          entityType,
          entityId,
          hasTitle: Boolean(input.title),
          versionNumber: 1,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
        }),
      });
      return document;
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };

  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

export async function addDocumentVersion(
  actor: ActorContext,
  documentId: string,
  fileInput: DocumentFileInput,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  requirePermission(actor, "hris.document.upload", {
    tenantId: actor.tenantId,
  });
  if (typeof documentId !== "string" || documentId.length === 0) {
    throw domainError("VALIDATION_FAILED", { id: "must_not_be_empty" });
  }
  const file = validateFileBasics(fileInput);

  const run = async (db: Prisma.TransactionClient) => {
    // Serialize version allocation per document so two concurrent uploads
    // cannot compute the same versionNumber (and storage key) and then
    // overwrite/delete each other's file when the unique constraint fails.
    const raw = db as unknown as { $queryRaw?: unknown };
    if (typeof raw.$queryRaw === "function") {
      await db.$queryRaw`SELECT id FROM documents WHERE id = ${documentId} AND tenant_id = ${actor.tenantId} FOR UPDATE`;
    }
    const document = await db.document.findFirst({
      where: { id: documentId, tenantId: actor.tenantId },
      include: { documentType: true, currentVersion: true },
    });
    if (!document) throw domainError("NOT_FOUND");
    if (document.archivedAt) {
      throw domainError("CONFLICT_STATE", {
        archivedAt: "document_archived",
      });
    }
    await assertDocumentAccess(actor, document, "hris.document.upload", db);
    await validateUploadSize(actor, document.companyId, file.sizeBytes, db);

    const latest = await db.documentVersion.findFirst({
      where: { documentId: document.id, tenantId: actor.tenantId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    const versionNumber = (latest?.versionNumber ?? 0) + 1;
    const versionId = ulid();
    const storageKey = `tenants/${actor.tenantId}/documents/${document.id}/v${versionNumber}-${file.fileName}`;
    await getStorage().put(storageKey, file.bytes);
    try {
      const now = new Date();
      await db.documentVersion.updateMany({
        where: {
          documentId: document.id,
          tenantId: actor.tenantId,
          status: "CURRENT",
        },
        data: { status: "SUPERSEDED", supersededAt: now },
      });
      const version = await db.documentVersion.create({
        data: {
          id: versionId,
          tenantId: actor.tenantId,
          documentId: document.id,
          versionNumber,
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
        where: { id: document.id },
        data: { currentVersionId: version.id },
      });
      await writeAudit(db, {
        ctx: actor,
        tenantId: actor.tenantId,
        companyId: document.companyId,
        action: "DOCUMENT_VERSION_ADDED",
        entityType: "Document",
        entityId: document.id,
        after: {
          versionNumber,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksumSha256: file.checksumSha256,
          previousVersionId: document.currentVersionId,
        },
      });
      return version;
    } catch (error) {
      await getStorage()
        .delete(storageKey)
        .catch(() => undefined);
      throw error;
    }
  };

  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

export async function archiveDocument(
  actor: ActorContext,
  documentId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  assertWritable(actor);
  requirePermission(actor, "hris.document.manage", {
    tenantId: actor.tenantId,
  });
  if (typeof documentId !== "string" || documentId.length === 0) {
    throw domainError("VALIDATION_FAILED", { id: "must_not_be_empty" });
  }

  const run = async (db: Prisma.TransactionClient) => {
    const document = await db.document.findFirst({
      where: { id: documentId, tenantId: actor.tenantId },
      include: { documentType: true },
    });
    if (!document) throw domainError("NOT_FOUND");
    await assertDocumentAccess(actor, document, "hris.document.manage", db);
    if (document.archivedAt) {
      throw domainError("CONFLICT_STATE", { archivedAt: "already_archived" });
    }
    if (document.legalHold) {
      throw domainError("CONFLICT_STATE", { legalHold: "legal_hold_active" });
    }
    const retentionDays =
      document.retentionDays ?? document.documentType.retentionDays;
    if (retentionDays !== null && retentionDays > 0) {
      const retentionUntil = new Date(
        document.createdAt.getTime() + retentionDays * 24 * 60 * 60 * 1000,
      );
      if (Date.now() < retentionUntil.getTime()) {
        throw domainError("CONFLICT_STATE", {
          retention: "retention_period_active",
        });
      }
    }
    const updated = await db.document.update({
      where: { id: document.id },
      data: { archivedAt: new Date() },
      include: { documentType: true, currentVersion: true },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: actor.tenantId,
      companyId: document.companyId,
      action: "DOCUMENT_ARCHIVED",
      entityType: "Document",
      entityId: document.id,
      before: { archivedAt: null },
      after: {
        archivedAt: updated.archivedAt?.toISOString() ?? null,
        documentTypeCode: document.documentType.code,
      },
    });
    return updated;
  };

  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

export async function getDocument(
  actor: ActorContext,
  documentId: string,
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.document.read", {
    tenantId: actor.tenantId,
  });
  if (typeof documentId !== "string" || documentId.length === 0) {
    throw domainError("VALIDATION_FAILED", { id: "must_not_be_empty" });
  }
  const db = tx ?? getPlatformPrisma();
  const document = await db.document.findFirst({
    where: { id: documentId, tenantId: actor.tenantId },
    include: {
      documentType: true,
      currentVersion: true,
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });
  if (!document) throw domainError("NOT_FOUND");
  await assertDocumentAccess(actor, document, "hris.document.read", db);
  return document;
}

export async function listDocuments(
  actor: ActorContext,
  filter: ListDocumentsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireActorIdentity(actor);
  requirePermission(actor, "hris.document.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 100);
  const and: Prisma.DocumentWhereInput[] = [];

  const requestedType =
    typeof filter.entityType === "string" && filter.entityType.length > 0
      ? filter.entityType
      : undefined;

  if (requestedType === "EMPLOYEE") {
    if (filter.entityId) {
      await assertEmployeeInScope(
        actor,
        filter.entityId,
        db as unknown as ScopeDb,
      );
      and.push({ entityType: "EMPLOYEE", entityId: filter.entityId });
    } else {
      const scopeWhere = await employeeScopeWhere(
        actor,
        db as unknown as ScopeDb,
      );
      const employees = await db.employee.findMany({
        where: scopeWhere,
        select: { id: true },
      });
      const employeeIds = employees.map((employee) => employee.id);
      if (employeeIds.length === 0) {
        return { data: [], nextCursor: null };
      }
      and.push({ entityType: "EMPLOYEE", entityId: { in: employeeIds } });
    }
  } else if (requestedType) {
    and.push({ entityType: requestedType });
    and.push({
      OR: [{ companyId: null }, { companyId: { in: actor.companyIds ?? [] } }],
    });
    if (filter.entityId) and.push({ entityId: filter.entityId });
  } else {
    const scopeWhere = await employeeScopeWhere(
      actor,
      db as unknown as ScopeDb,
    );
    const employees = await db.employee.findMany({
      where: scopeWhere,
      select: { id: true },
    });
    const employeeIds = employees.map((employee) => employee.id);
    const branches: Prisma.DocumentWhereInput[] = [
      {
        NOT: { entityType: "EMPLOYEE" },
        OR: [
          { companyId: null },
          { companyId: { in: actor.companyIds ?? [] } },
        ],
      },
    ];
    if (employeeIds.length > 0) {
      branches.push({
        entityType: "EMPLOYEE",
        entityId: { in: employeeIds },
      });
    }
    and.push({ OR: branches });
  }

  if (filter.companyId !== undefined) {
    if (filter.companyId !== null) {
      requirePermission(actor, "hris.document.read", {
        tenantId: actor.tenantId,
        companyId: filter.companyId,
      });
    }
    and.push({ companyId: filter.companyId });
  }
  if (filter.documentTypeCode) {
    and.push({ documentType: { code: filter.documentTypeCode } });
  }
  if (filter.includeArchived === false) {
    and.push({ archivedAt: null });
  }

  const where: Prisma.DocumentWhereInput = {
    tenantId: actor.tenantId,
    ...(and.length > 0 ? { AND: and } : {}),
  };
  const rows = await db.document.findMany({
    where,
    include: {
      documentType: true,
      currentVersion: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    data,
    nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null,
  };
}
export type GeneratedDocumentInput = {
  tenantId: string;
  companyId?: string | null;
  documentTypeCode: string;
  entityType: string;
  entityId: string;
  title?: string | null;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array | Buffer;
  uploadedBy: string;
};
/**
 * System-generated document path (e.g. payroll payslip artifacts) that has no
 * interactive actor permission token. Still tenant-scoped and versioned.
 */
export async function createGeneratedDocument(
  input: GeneratedDocumentInput,
  tx: Prisma.TransactionClient,
) {
  const documentTypeCode =
    typeof input.documentTypeCode === "string"
      ? input.documentTypeCode.trim()
      : "";
  const entityType =
    typeof input.entityType === "string" ? input.entityType.trim() : "";
  const entityId =
    typeof input.entityId === "string" ? input.entityId.trim() : "";
  if (!input.tenantId || !documentTypeCode || !entityType || !entityId) {
    throw domainError("VALIDATION_FAILED", {
      document: "missing_required_fields",
    });
  }
  const fileName = sanitizeFileName(input.fileName ?? "");
  const mimeType =
    typeof input.mimeType === "string" && input.mimeType.trim().length > 0
      ? input.mimeType.trim().toLowerCase()
      : "application/octet-stream";
  if (!(input.bytes instanceof Uint8Array) && !Buffer.isBuffer(input.bytes)) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const bytes = Buffer.isBuffer(input.bytes)
    ? new Uint8Array(input.bytes)
    : input.bytes;
  if (bytes.byteLength === 0) {
    throw domainError("VALIDATION_FAILED", { file: "file_required" });
  }
  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
  let documentType = await tx.documentType.findFirst({
    where: {
      tenantId: input.tenantId,
      code: documentTypeCode,
      active: true,
    },
    select: { id: true, retentionDays: true, code: true },
  });
  if (!documentType && documentTypeCode === "PAYSLIP") {
    documentType = await tx.documentType.upsert({
      where: {
        tenantId_code: {
          tenantId: input.tenantId,
          code: documentTypeCode,
        },
      },
      update: { active: true },
      create: {
        tenantId: input.tenantId,
        code: documentTypeCode,
        name: "Payslip",
        sensitive: true,
        active: true,
      },
      select: { id: true, retentionDays: true, code: true },
    });
  }
  if (!documentType && documentTypeCode === "OFFER_LETTER") {
    documentType = await tx.documentType.upsert({
      where: {
        tenantId_code: {
          tenantId: input.tenantId,
          code: documentTypeCode,
        },
      },
      update: { active: true },
      create: {
        tenantId: input.tenantId,
        code: documentTypeCode,
        name: "Offer Letter",
        sensitive: false,
        active: true,
      },
      select: { id: true, retentionDays: true, code: true },
    });
  }
  if (!documentType) {
    throw moduleError(
      "DOCUMENT_TYPE_NOT_ALLOWED",
      422,
      { documentTypeCode: "document_type_not_allowed" },
      "Document type is not allowed.",
    );
  }
  const documentId = ulid();
  const versionId = ulid();
  const storageKey = `tenants/${input.tenantId}/documents/${documentId}/v1-${fileName}`;
  await getStorage().put(storageKey, bytes);
  try {
    await tx.document.create({
      data: {
        id: documentId,
        tenantId: input.tenantId,
        companyId: input.companyId ?? null,
        documentTypeId: documentType.id,
        entityType,
        entityId,
        title: input.title ?? null,
        retentionDays: documentType.retentionDays ?? null,
        createdBy: input.uploadedBy,
      },
    });
    await tx.documentVersion.create({
      data: {
        id: versionId,
        tenantId: input.tenantId,
        documentId,
        versionNumber: 1,
        storageKey,
        fileName,
        mimeType,
        sizeBytes: bytes.byteLength,
        checksumSha256,
        status: "CURRENT",
        uploadedBy: input.uploadedBy,
      },
    });
    const document = await tx.document.update({
      where: { id: documentId },
      data: { currentVersionId: versionId },
      include: { documentType: true, currentVersion: true },
    });
    await writeAudit(tx, {
      tenantId: input.tenantId,
      companyId: input.companyId ?? null,
      actorUserId: input.uploadedBy,
      action: "DOCUMENT_GENERATED",
      entityType: "Document",
      entityId: documentId,
      after: documentUploadAuditSnapshot({
        documentTypeCode: documentType.code,
        entityType,
        entityId,
        hasTitle: Boolean(input.title),
        versionNumber: 1,
        mimeType,
        sizeBytes: bytes.byteLength,
        checksumSha256,
      }),
    });
    return document;
  } catch (error) {
    await getStorage()
      .delete(storageKey)
      .catch(() => undefined);
    throw error;
  }
}
export type ReuseDocumentInput = {
  tenantId: string;
  companyId?: string | null;
  sourceDocumentId: string;
  entityType: string;
  entityId: string;
  uploadedBy: string;
};

export type ReusedDocumentResult = {
  documentId: string;
  created: boolean;
};

/**
 * Links an existing candidate document to a new owning entity (for example
 * an Employee created from a hired Application) without copying file bytes.
 * A new registry row + version pointing at the same storage key is created
 * once; repeat calls for the same target and storage key return the existing
 * link so documents are never copied twice.
 */
export async function reuseDocumentForEntity(
  input: ReuseDocumentInput,
  tx: Prisma.TransactionClient,
): Promise<ReusedDocumentResult | null> {
  const tenantId =
    typeof input.tenantId === "string" ? input.tenantId.trim() : "";
  const entityType =
    typeof input.entityType === "string" ? input.entityType.trim() : "";
  const entityId =
    typeof input.entityId === "string" ? input.entityId.trim() : "";
  if (!tenantId || !entityType || !entityId || !input.sourceDocumentId) {
    throw domainError("VALIDATION_FAILED", {
      document: "missing_required_fields",
    });
  }
  const source = await tx.document.findFirst({
    where: {
      id: input.sourceDocumentId.trim(),
      tenantId,
      archivedAt: null,
    },
    include: { currentVersion: true, documentType: true },
  });
  if (!source || !source.currentVersion) return null;
  const existing = await tx.document.findFirst({
    where: {
      tenantId,
      entityType,
      entityId,
      archivedAt: null,
      currentVersion: {
        is: { storageKey: source.currentVersion.storageKey },
      },
    },
    select: { id: true },
  });
  if (existing) {
    return { documentId: existing.id, created: false };
  }
  const documentId = ulid();
  const versionId = ulid();
  const document = await tx.document.create({
    data: {
      id: documentId,
      tenantId,
      companyId: input.companyId ?? source.companyId ?? null,
      documentTypeId: source.documentTypeId,
      entityType,
      entityId,
      title: source.title,
      retentionDays: source.retentionDays,
      legalHold: source.legalHold,
      createdBy: input.uploadedBy,
    },
  });
  await tx.documentVersion.create({
    data: {
      id: versionId,
      tenantId,
      documentId: document.id,
      versionNumber: 1,
      storageKey: source.currentVersion.storageKey,
      fileName: source.currentVersion.fileName,
      mimeType: source.currentVersion.mimeType,
      sizeBytes: source.currentVersion.sizeBytes,
      checksumSha256: source.currentVersion.checksumSha256,
      status: "CURRENT",
      uploadedBy: input.uploadedBy,
      uploadedAt: new Date(),
    },
  });
  await tx.document.update({
    where: { id: document.id },
    data: { currentVersionId: versionId },
  });
  await writeAudit(tx, {
    tenantId,
    companyId: input.companyId ?? source.companyId ?? null,
    actorUserId: input.uploadedBy,
    action: "DOCUMENT_REUSED",
    entityType: "Document",
    entityId: document.id,
    after: {
      sourceDocumentId: source.id,
      documentTypeCode: source.documentType.code,
      entityType,
      entityId,
    },
  });
  return { documentId: document.id, created: true };
}
