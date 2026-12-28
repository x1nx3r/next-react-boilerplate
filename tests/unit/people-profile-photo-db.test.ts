import "dotenv/config";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import type { Prisma } from "@/generated/prisma/client";
import { getStorage } from "@/lib/documents/storage";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  resolveProfilePhotoContent,
  updateProfilePhoto,
} from "@/lib/people/profile-photo";
import { PROFILE_PHOTO_DOCUMENT_TYPE_CODE } from "@/lib/people/profile-photo-url";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const uploadDir = mkdtempSync(path.join(os.tmpdir(), "hris-profile-photo-"));
process.env.UPLOAD_DIR = uploadDir;

const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId = "";
let tenantId = "";
let companyId = "";
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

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

async function captureError(
  promise: Promise<unknown>,
): Promise<PermissionError | DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError || error instanceof DomainError) {
      return error;
    }
    throw error;
  }
  throw new Error("Expected an error");
}

async function seedActorEmployee(
  tx: Prisma.TransactionClient,
  email: string,
): Promise<{ userId: string; employeeId: string; personId: string }> {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Photo Person ${ulid()}` },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `PHOTO-${ulid()}`,
      companyId,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
    },
  });
  const user = await tx.user.create({
    data: {
      name: "Photo User",
      email,
      emailVerified: true,
      tenantId,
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
      emailSnapshot: email,
      personId: person.id,
      employeeId: employee.id,
    },
  });
  return { userId: user.id, employeeId: employee.id, personId: person.id };
}

function actor(
  userId: string,
  permissions: string[],
  scopes: ActorContext["scopes"] = [
    {
      scopeType: "OWN",
      companyId,
      orgUnitId: null,
      effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
      effectiveTo: null,
    },
  ],
): ActorContext {
  return {
    userId,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(permissions),
    scopes,
    impersonation: null,
    requestId: "req-profile-photo-test",
  };
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `PHOTO-GROUP-${runMarker}`, name: "Profile photo test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `PHOTO-TENANT-${runMarker}`,
      name: "Profile photo test tenant",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: { tenantId, groupId, code: `PHOTO-${runMarker}`, name: "Photo Co" },
  });
  companyId = company.id;
});

afterAll(async () => {
  await prisma.documentVersion.deleteMany({ where: { tenantId } });
  await prisma.document.deleteMany({ where: { tenantId } });
  await prisma.documentType.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  rmSync(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("profile photo service", () => {
  it("lets an employee upload, replace and read their own photo with audits", async () => {
    await withRollback(async (tx) => {
      const email = `photo-${ulid()}@example.com`;
      const seeded = await seedActorEmployee(tx, email);
      const self = actor(seeded.userId, ["hris.self.read", "hris.self.update"]);

      const first = await updateProfilePhoto(
        self,
        seeded.employeeId,
        { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
        tx,
      );
      expect(first.photoUrl).toContain(
        `/api/v1/employees/${seeded.employeeId}/photo`,
      );
      const personAfterFirst = await tx.person.findUniqueOrThrow({
        where: { id: seeded.personId },
      });
      expect(personAfterFirst.photoDocumentId).toBe(first.documentId);
      const firstDoc = await tx.document.findUniqueOrThrow({
        where: { id: first.documentId },
        include: { documentType: true, currentVersion: true },
      });
      expect(firstDoc.documentType.code).toBe(PROFILE_PHOTO_DOCUMENT_TYPE_CODE);
      expect(firstDoc.currentVersion?.mimeType).toBe("image/png");
      const stored = await getStorage().get(
        firstDoc.currentVersion?.storageKey ?? "",
      );
      expect(Buffer.compare(stored, Buffer.from(PNG_BYTES))).toBe(0);
      const content = await resolveProfilePhotoContent(
        self,
        seeded.employeeId,
        tx,
      );
      expect(content.mimeType).toBe("image/png");
      expect(Buffer.compare(content.bytes, Buffer.from(PNG_BYTES))).toBe(0);

      const second = await updateProfilePhoto(
        self,
        seeded.employeeId,
        { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
        tx,
      );
      expect(second.documentId).not.toBe(first.documentId);
      const archivedFirst = await tx.document.findUniqueOrThrow({
        where: { id: first.documentId },
      });
      expect(archivedFirst.archivedAt).not.toBeNull();
      const personAfterSecond = await tx.person.findUniqueOrThrow({
        where: { id: seeded.personId },
      });
      expect(personAfterSecond.photoDocumentId).toBe(second.documentId);
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          action: {
            in: ["EMPLOYEE_UPDATED", "DOCUMENT_UPLOADED", "DOCUMENT_ARCHIVED"],
          },
        },
      });
      expect(
        audits.filter(
          (audit) =>
            audit.action === "EMPLOYEE_UPDATED" &&
            audit.entityId === seeded.employeeId,
        ).length,
      ).toBe(2);
      expect(
        audits.filter((audit) => audit.action === "DOCUMENT_UPLOADED").length,
      ).toBe(2);
      expect(
        audits.filter((audit) => audit.action === "DOCUMENT_ARCHIVED").length,
      ).toBe(1);
    });
  });

  it("enforces self, HR scope and cross-tenant authorization", async () => {
    await withRollback(async (tx) => {
      const selfSeeded = await seedActorEmployee(
        tx,
        `photo-self-${ulid()}@example.com`,
      );
      const otherSeeded = await seedActorEmployee(
        tx,
        `photo-other-${ulid()}@example.com`,
      );
      const self = actor(selfSeeded.userId, [
        "hris.self.read",
        "hris.self.update",
      ]);

      const otherDenied = await captureError(
        updateProfilePhoto(
          self,
          otherSeeded.employeeId,
          { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
          tx,
        ),
      );
      expect(otherDenied).toBeInstanceOf(PermissionError);

      const upload = await updateProfilePhoto(
        self,
        selfSeeded.employeeId,
        { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
        tx,
      );
      const readOther = await captureError(
        resolveProfilePhotoContent(self, otherSeeded.employeeId, tx),
      );
      expect(readOther).toBeInstanceOf(PermissionError);

      const hr = actor(
        `${selfSeeded.userId}-hr`,
        ["hris.employee.read", "hris.employee.update"],
        [
          {
            scopeType: "COMPANY",
            companyId,
            orgUnitId: null,
            effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
            effectiveTo: null,
          },
        ],
      );
      const hrRead = await resolveProfilePhotoContent(
        hr,
        selfSeeded.employeeId,
        tx,
      );
      expect(hrRead.bytes.byteLength).toBe(PNG_BYTES.byteLength);
      const hrUpload = await updateProfilePhoto(
        hr,
        otherSeeded.employeeId,
        { fileName: "hr.png", mimeType: "image/png", bytes: PNG_BYTES },
        tx,
      );
      expect(hrUpload.employeeId).toBe(otherSeeded.employeeId);

      const noPermission = actor(selfSeeded.userId, ["hris.self.read"]);
      const deniedUpload = await captureError(
        updateProfilePhoto(
          noPermission,
          selfSeeded.employeeId,
          { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
          tx,
        ),
      );
      expect(deniedUpload).toBeInstanceOf(PermissionError);

      const missing = await captureError(
        updateProfilePhoto(
          self,
          "missing-employee",
          { fileName: "avatar.png", mimeType: "image/png", bytes: PNG_BYTES },
          tx,
        ),
      );
      expect(missing).toBeInstanceOf(DomainError);
      expect((missing as DomainError).code).toBe("NOT_FOUND");
      expect(upload.documentId).not.toBe("");
    });
  });
});
