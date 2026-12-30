import "dotenv/config";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import {
  addDocumentVersion,
  archiveDocument,
  createDocument,
  createOwnEmployeeDocument,
  getDocument,
  listDocuments,
  resolveDocumentForDownload,
  sanitizeFileName,
} from "@/lib/documents/documents";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { invalidateConfigCache, setConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const uploadDir = mkdtempSync(path.join(os.tmpdir(), "hris-documents-"));
process.env.UPLOAD_DIR = uploadDir;

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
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

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
}

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const now = new Date();
  return {
    userId: "user-docs-test",
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.config.manage",
      "hris.document.read",
      "hris.document.upload",
      "hris.document.manage",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date(now.getTime() - 60_000),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_docs_test",
    ...overrides,
  };
}

function pdfBytes(): Buffer {
  return Buffer.from("%PDF-1.4 test document");
}

async function createEmployee(
  tx: Prisma.TransactionClient,
  companyId: string,
): Promise<{ id: string; personId: string }> {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Test Person ${ulid()}` },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `EMP-${ulid()}`,
      companyId,
      statusEffectiveAt: new Date(),
    },
  });
  return { id: employee.id, personId: person.id };
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-DOC-GROUP-${runMarker}`, name: "W0.5 docs test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-DOC-TENANT-${runMarker}`,
      name: "W0.5 docs test tenant",
    },
  });
  tenantId = tenant.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `B-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
  await prisma.documentType.createMany({
    data: [
      {
        tenantId,
        code: "CONTRACT",
        name: "Contract",
        sensitive: true,
        active: true,
      },
      { tenantId, code: "CV", name: "CV", sensitive: false, active: true },
      {
        tenantId,
        code: "INACTIVE",
        name: "Inactive type",
        sensitive: false,
        active: false,
      },
      {
        tenantId,
        code: "RETENTION",
        name: "Retention type",
        sensitive: false,
        retentionDays: 30,
        active: true,
      },
    ],
  });
});

afterEach(() => {
  invalidateConfigCache();
});

afterAll(async () => {
  invalidateConfigCache();
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.documentVersion.deleteMany({ where: { tenantId } });
  await prisma.document.deleteMany({ where: { tenantId } });
  await prisma.documentType.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  rmSync(uploadDir, { recursive: true, force: true });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error(
      `Seeded audit counts changed: STC ${seededAuditBaseline.STC}->${stcAfter}, TCN ${seededAuditBaseline.TCN}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});

describe("sanitizeFileName", () => {
  it("strips path separators and unsafe characters", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("laporan cuti.pdf")).toBe("laporan_cuti.pdf");
    expect(sanitizeFileName("..")).toBe("file");
    expect(sanitizeFileName("")).toBe("file");
  });
});

describe("documents", () => {
  it(
    "creates a document with a CURRENT v1, storage object and audit row",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const bytes = pdfBytes();
        const document = await createDocument(
          actor,
          {
            documentTypeCode: "CONTRACT",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            title: "Employment contract",
            fileName: "contract.pdf",
            mimeType: "application/pdf",
            bytes,
          },
          tx,
        );
        expect(document.tenantId).toBe(tenantId);
        expect(document.companyId).toBe(companyAId);
        expect(document.currentVersionId).toBeTruthy();
        expect(document.currentVersion?.versionNumber).toBe(1);
        expect(document.currentVersion?.status).toBe("CURRENT");
        expect(document.currentVersion?.storageKey).toBe(
          `tenants/${tenantId}/documents/${document.id}/v1-contract.pdf`,
        );
        expect(document.currentVersion?.checksumSha256).toBe(
          createHash("sha256").update(bytes).digest("hex"),
        );
        const stored = await getStorage().get(
          document.currentVersion?.storageKey ?? "",
        );
        expect(Buffer.compare(stored, bytes)).toBe(0);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "DOCUMENT_UPLOADED" },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.entityId).toBe(document.id);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "lets an employee resolve and upload only their own documents",
    async () => {
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const user = await tx.user.create({
          data: {
            tenantId,
            name: "Self Employee",
            email: `self-${runMarker}-${ulid()}@example.com`,
            accountType: "EMPLOYEE",
            status: "ACTIVE",
          },
        });
        await tx.identityLink.create({
          data: {
            userId: user.id,
            tenantId,
            provider: "PASSWORD",
            externalSubject: user.id,
            emailSnapshot: user.email,
            personId: employee.personId,
            employeeId: employee.id,
          },
        });
        const selfActor = makeActor({
          userId: user.id,
          permissions: new Set(["hris.self.read", "hris.self.update"]),
          scopes: [
            {
              scopeType: "OWN",
              companyId: companyAId,
              orgUnitId: null,
              effectiveFrom: new Date(Date.now() - 60_000),
              effectiveTo: null,
            },
          ],
        });
        const hrDocument = await createDocument(
          makeActor(),
          {
            documentTypeCode: "CV",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            title: "HR uploaded CV",
            fileName: "hr-cv.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        const resolvedHr = await resolveDocumentForDownload(
          selfActor,
          hrDocument.id,
          tx,
        );
        expect(resolvedHr.id).toBe(hrDocument.id);

        const ownDocument = await createOwnEmployeeDocument(
          selfActor,
          {
            documentTypeCode: "CV",
            title: "My CV",
            fileName: "my-cv.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        expect(ownDocument.entityType).toBe("EMPLOYEE");
        expect(ownDocument.entityId).toBe(employee.id);

        const blocked = await captureError(
          createOwnEmployeeDocument(
            selfActor,
            {
              documentTypeCode: "PAYSLIP",
              fileName: "payslip.pdf",
              mimeType: "application/pdf",
              bytes: pdfBytes(),
            },
            tx,
          ),
        );
        expect(blocked).toBeInstanceOf(DomainError);
        expect((blocked as DomainError).code).toBe("DOCUMENT_TYPE_NOT_ALLOWED");

        const otherEmployee = await createEmployee(tx, companyAId);
        const otherUser = await tx.user.create({
          data: {
            tenantId,
            name: "Other Employee",
            email: `other-${runMarker}-${ulid()}@example.com`,
            accountType: "EMPLOYEE",
            status: "ACTIVE",
          },
        });
        await tx.identityLink.create({
          data: {
            userId: otherUser.id,
            tenantId,
            provider: "PASSWORD",
            externalSubject: otherUser.id,
            emailSnapshot: otherUser.email,
            personId: otherEmployee.personId,
            employeeId: otherEmployee.id,
          },
        });
        const otherActor = makeActor({
          userId: otherUser.id,
          permissions: new Set(["hris.self.read", "hris.self.update"]),
          scopes: [
            {
              scopeType: "OWN",
              companyId: companyAId,
              orgUnitId: null,
              effectiveFrom: new Date(Date.now() - 60_000),
              effectiveTo: null,
            },
          ],
        });
        const denied = await captureError(
          resolveDocumentForDownload(otherActor, ownDocument.id, tx),
        );
        expect(denied).toBeInstanceOf(DomainError);
        expect((denied as DomainError).code).toBe("NOT_FOUND");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects inactive/unknown document types with 422 and bad MIME/size",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const typeError = await captureError(
          createDocument(
            actor,
            {
              documentTypeCode: "INACTIVE",
              entityType: "EMPLOYEE",
              entityId: employee.id,
              fileName: "cv.pdf",
              mimeType: "application/pdf",
              bytes: pdfBytes(),
            },
            tx,
          ),
        );
        expect(typeError).toBeInstanceOf(DomainError);
        expect((typeError as DomainError).code).toBe(
          "DOCUMENT_TYPE_NOT_ALLOWED",
        );
        expect((typeError as DomainError).httpStatus).toBe(422);

        const mimeError = await captureError(
          createDocument(
            actor,
            {
              documentTypeCode: "CV",
              entityType: "EMPLOYEE",
              entityId: employee.id,
              fileName: "script.exe",
              mimeType: "application/x-msdownload",
              bytes: pdfBytes(),
            },
            tx,
          ),
        );
        expect((mimeError as DomainError).code).toBe("VALIDATION_FAILED");

        await setConfig(
          actor,
          { area: "DOCUMENTS", key: "max_upload_mb", value: 1 },
          tx,
        );
        const sizeError = await captureError(
          createDocument(
            actor,
            {
              documentTypeCode: "CV",
              entityType: "EMPLOYEE",
              entityId: employee.id,
              fileName: "big.pdf",
              mimeType: "application/pdf",
              bytes: Buffer.alloc(1024 * 1024 + 1, 1),
            },
            tx,
          ),
        );
        expect(sizeError).toBeInstanceOf(DomainError);
        expect((sizeError as DomainError).code).toBe("VALIDATION_FAILED");
        expect((sizeError as DomainError).fields?.file).toBe("file_too_large");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces employee scope on upload",
    async () => {
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const otherCompanyActor = makeActor({
          companyIds: [companyBId],
          scopes: [
            {
              scopeType: "COMPANY",
              companyId: companyBId,
              orgUnitId: null,
              effectiveFrom: new Date(Date.now() - 60_000),
              effectiveTo: null,
            },
          ],
        });
        const error = await captureError(
          createDocument(
            otherCompanyActor,
            {
              documentTypeCode: "CV",
              entityType: "EMPLOYEE",
              entityId: employee.id,
              fileName: "cv.pdf",
              mimeType: "application/pdf",
              bytes: pdfBytes(),
            },
            tx,
          ),
        );
        expect(error).toBeInstanceOf(PermissionError);
        expect((error as PermissionError).code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "supersedes the previous CURRENT version on addDocumentVersion",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const document = await createDocument(
          actor,
          {
            documentTypeCode: "CONTRACT",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            fileName: "contract.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
        const version = await addDocumentVersion(
          actor,
          document.id,
          {
            fileName: "contract-v2.png",
            mimeType: "image/png",
            bytes: pngBytes,
          },
          tx,
        );
        expect(version.versionNumber).toBe(2);
        expect(version.status).toBe("CURRENT");
        const versions = await tx.documentVersion.findMany({
          where: { documentId: document.id },
          orderBy: { versionNumber: "asc" },
        });
        expect(versions).toHaveLength(2);
        expect(versions[0]?.status).toBe("SUPERSEDED");
        expect(versions[0]?.supersededAt).not.toBeNull();
        expect(versions[1]?.status).toBe("CURRENT");
        const refreshed = await tx.document.findUniqueOrThrow({
          where: { id: document.id },
        });
        expect(refreshed.currentVersionId).toBe(version.id);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "DOCUMENT_VERSION_ADDED" },
        });
        expect(audits).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "archives documents while refusing legal hold and active retention",
    async () => {
      const actor = makeActor();
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);

        const held = await createDocument(
          actor,
          {
            documentTypeCode: "CONTRACT",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            fileName: "held.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        await tx.document.update({
          where: { id: held.id },
          data: { legalHold: true },
        });
        const holdError = await captureError(
          archiveDocument(actor, held.id, tx),
        );
        expect(holdError).toBeInstanceOf(DomainError);
        expect((holdError as DomainError).code).toBe("CONFLICT_STATE");
        expect((holdError as DomainError).httpStatus).toBe(409);

        const retained = await createDocument(
          actor,
          {
            documentTypeCode: "RETENTION",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            fileName: "retained.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        const retentionError = await captureError(
          archiveDocument(actor, retained.id, tx),
        );
        expect((retentionError as DomainError).code).toBe("CONFLICT_STATE");
        expect((retentionError as DomainError).httpStatus).toBe(409);

        await tx.document.update({
          where: { id: retained.id },
          data: { createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000) },
        });
        const archivedRetained = await archiveDocument(actor, retained.id, tx);
        expect(archivedRetained.archivedAt).not.toBeNull();

        const denied = await captureError(
          archiveDocument(
            makeActor({
              permissions: new Set([
                "hris.document.read",
                "hris.document.upload",
              ]),
            }),
            retained.id,
            tx,
          ),
        );
        expect(denied).toBeInstanceOf(PermissionError);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "DOCUMENT_ARCHIVED" },
        });
        expect(audits).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "scopes getDocument and listDocuments by tenant, company and employee scope",
    async () => {
      const adminActor = makeActor();
      await withRollback(async (tx) => {
        const employee = await createEmployee(tx, companyAId);
        const employeeDoc = await createDocument(
          adminActor,
          {
            documentTypeCode: "CV",
            entityType: "EMPLOYEE",
            entityId: employee.id,
            fileName: "cv.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );
        const companyDoc = await createDocument(
          adminActor,
          {
            documentTypeCode: "CV",
            entityType: "LEAVE_REQUEST",
            entityId: `leave-${ulid()}`,
            companyId: companyAId,
            fileName: "leave.pdf",
            mimeType: "application/pdf",
            bytes: pdfBytes(),
          },
          tx,
        );

        const found = await getDocument(adminActor, employeeDoc.id, tx);
        expect(found.id).toBe(employeeDoc.id);
        expect(found.versions).toHaveLength(1);

        const listed = await listDocuments(adminActor, {}, tx);
        const listedIds = listed.data.map((row) => row.id);
        expect(listedIds).toContain(employeeDoc.id);
        expect(listedIds).toContain(companyDoc.id);

        const paged = await listDocuments(adminActor, { limit: 1 }, tx);
        expect(paged.data).toHaveLength(1);
        expect(paged.nextCursor).toBeTruthy();

        const companyBActor = makeActor({
          companyIds: [companyBId],
          scopes: [
            {
              scopeType: "COMPANY",
              companyId: companyBId,
              orgUnitId: null,
              effectiveFrom: new Date(Date.now() - 60_000),
              effectiveTo: null,
            },
          ],
        });
        const scopeError = await captureError(
          getDocument(companyBActor, companyDoc.id, tx),
        );
        expect(scopeError).toBeInstanceOf(PermissionError);
        const employeeScopeError = await captureError(
          getDocument(companyBActor, employeeDoc.id, tx),
        );
        expect(employeeScopeError).toBeInstanceOf(PermissionError);
        const companyBList = await listDocuments(companyBActor, {}, tx);
        expect(companyBList.data.map((row) => row.id)).not.toContain(
          companyDoc.id,
        );
        expect(companyBList.data.map((row) => row.id)).not.toContain(
          employeeDoc.id,
        );
        const companyBLeaveList = await listDocuments(
          companyBActor,
          { entityType: "LEAVE_REQUEST" },
          tx,
        );
        expect(companyBLeaveList.data).toHaveLength(0);
        const companyALeaveList = await listDocuments(
          adminActor,
          { entityType: "LEAVE_REQUEST" },
          tx,
        );
        expect(companyALeaveList.data.map((row) => row.id)).toContain(
          companyDoc.id,
        );

        const otherTenantActor = makeActor({ tenantId: "other-tenant-id" });
        const tenantError = await captureError(
          getDocument(otherTenantActor, companyDoc.id, tx),
        );
        expect(tenantError).toBeInstanceOf(DomainError);
        expect((tenantError as DomainError).code).toBe("NOT_FOUND");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
