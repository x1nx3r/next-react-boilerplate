import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/platform/errors";
import { validateCorrectionPhotoFile } from "@/lib/attendance/correction-photo-file";
import {
  getAttendanceCorrectionAttachment,
  uploadOwnCorrectionPhoto,
} from "@/lib/attendance/correction-attachments";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

const mocks = vi.hoisted(() => ({
  writeAudit: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
  storageGet: vi.fn(),
  assertEmployeeInScope: vi.fn(),
  employeeFindFirst: vi.fn(),
  documentTypeFindMany: vi.fn(),
  documentFindFirst: vi.fn(),
  documentCreate: vi.fn(),
  documentVersionCreate: vi.fn(),
  documentUpdate: vi.fn(),
  correctionFindFirst: vi.fn(),
}));

const tx = {
  employee: { findFirst: mocks.employeeFindFirst },
  documentType: { findMany: mocks.documentTypeFindMany },
  document: {
    create: mocks.documentCreate,
    update: mocks.documentUpdate,
    findFirst: mocks.documentFindFirst,
  },
  documentVersion: { create: mocks.documentVersionCreate },
};

vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    $transaction: async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    attendanceCorrection: { findFirst: mocks.correctionFindFirst },
    document: { findFirst: mocks.documentFindFirst },
  }),
}));
vi.mock("@/lib/audit/write", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/documents/storage", () => ({
  getStorage: () => ({
    put: mocks.put,
    delete: mocks.remove,
    get: mocks.storageGet,
  }),
}));
vi.mock("@/lib/identity/scope", () => ({
  resolveActorEmployeeId: async () => "emp-1",
  assertEmployeeInScope: mocks.assertEmployeeInScope,
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: async () => 10,
}));

function makeActor(
  overrides: { userId?: string; permissions?: string[] } = {},
) {
  return {
    userId: overrides.userId ?? "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(overrides.permissions ?? ["hris.attendance.read"]),
    scopes: [
      {
        scopeType: "OWN" as const,
        companyId: "company-1",
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_correction_photo_test",
  };
}

function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected DomainError");
}

async function captureAsyncError(
  promise: Promise<unknown>,
): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected DomainError");
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.employeeFindFirst.mockResolvedValue({
    id: "emp-1",
    companyId: "company-1",
  });
  mocks.documentTypeFindMany.mockResolvedValue([
    { id: "dt-photo", code: "ATTENDANCE_PHOTO", retentionDays: null },
  ]);
  mocks.documentCreate.mockResolvedValue({});
  mocks.documentVersionCreate.mockResolvedValue({});
  mocks.documentUpdate.mockResolvedValue({});
  mocks.put.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
  mocks.assertEmployeeInScope.mockResolvedValue(undefined);
});

describe("correction photo validation", () => {
  it("accepts PNG and JPEG files and hashes the bytes", () => {
    const png = validateCorrectionPhotoFile(
      {
        fileName: "../../evidence.png",
        mimeType: "image/png",
        bytes: PNG_BYTES,
      },
      1024,
    );
    expect(png).toMatchObject({
      fileName: "evidence.png",
      mimeType: "image/png",
      sizeBytes: PNG_BYTES.byteLength,
    });
    expect(png.checksumSha256).toMatch(/^[a-f0-9]{64}$/);

    const jpeg = validateCorrectionPhotoFile(
      { fileName: "photo.JPG", mimeType: "image/jpg", bytes: JPEG_BYTES },
      1024,
    );
    expect(jpeg.mimeType).toBe("image/jpeg");
    expect(jpeg.fileName).toBe("photo.JPG");
  });

  it("rejects missing, oversized, unsupported and mismatched files", () => {
    expect(
      captureError(() =>
        validateCorrectionPhotoFile(
          {
            fileName: "empty.png",
            mimeType: "image/png",
            bytes: new Uint8Array(),
          },
          1024,
        ),
      ).code,
    ).toBe("CORRECTION_PHOTO_REQUIRED");
    expect(
      captureError(() =>
        validateCorrectionPhotoFile(
          { fileName: "photo.png", mimeType: "image/png", bytes: PNG_BYTES },
          PNG_BYTES.length - 1,
        ),
      ).code,
    ).toBe("CORRECTION_PHOTO_TOO_LARGE");
    expect(
      captureError(() =>
        validateCorrectionPhotoFile(
          { fileName: "photo.gif", mimeType: "image/gif", bytes: PNG_BYTES },
          1024,
        ),
      ).code,
    ).toBe("CORRECTION_PHOTO_INVALID");
    expect(
      captureError(() =>
        validateCorrectionPhotoFile(
          { fileName: "photo.png", mimeType: "image/png", bytes: JPEG_BYTES },
          1024,
        ),
      ).code,
    ).toBe("CORRECTION_PHOTO_INVALID");
    expect(
      captureError(() =>
        validateCorrectionPhotoFile(
          {
            fileName: "photo.png",
            mimeType: "image/png",
            bytes: new Uint8Array([1, 2, 3, 4]),
          },
          1024,
        ),
      ).code,
    ).toBe("CORRECTION_PHOTO_INVALID");
  });
});

describe("correction photo upload", () => {
  it("stores a tenant-owned employee document and audits it without filenames", async () => {
    const result = await uploadOwnCorrectionPhoto(makeActor(), {
      fileName: "evidence.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    expect(result).toMatchObject({
      fileName: "evidence.png",
      mimeType: "image/png",
      sizeBytes: PNG_BYTES.byteLength,
    });
    expect(result.documentId).toBeTruthy();
    expect(mocks.documentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: "tenant-1",
          companyId: "company-1",
          documentTypeId: "dt-photo",
          entityType: "EMPLOYEE",
          entityId: "emp-1",
        }),
      }),
    );
    expect(mocks.documentVersionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          mimeType: "image/png",
          status: "CURRENT",
          checksumSha256: expect.any(String),
        }),
      }),
    );
    expect(mocks.writeAudit).toHaveBeenCalledTimes(1);
    const audit = mocks.writeAudit.mock.calls[0]?.[1] as {
      action: string;
      after: Record<string, unknown>;
    };
    expect(audit.action).toBe("DOCUMENT_UPLOADED");
    expect(audit.after).toMatchObject({
      documentTypeCode: "ATTENDANCE_PHOTO",
      entityType: "EMPLOYEE",
      entityId: "emp-1",
      versionNumber: 1,
      mimeType: "image/png",
    });
    const serialized = JSON.stringify(audit.after);
    expect(serialized).not.toContain("evidence.png");
    expect(serialized).not.toContain("attendance-correction-photo");
    expect(serialized).not.toContain("tenants/");
  });

  it("cleans up storage when document persistence fails", async () => {
    mocks.documentCreate.mockRejectedValue(new Error("db failed"));
    await expect(
      uploadOwnCorrectionPhoto(makeActor(), {
        fileName: "evidence.png",
        mimeType: "image/png",
        bytes: PNG_BYTES,
      }),
    ).rejects.toThrow("db failed");
    expect(mocks.remove).toHaveBeenCalledTimes(1);
  });
});

describe("correction attachment retrieval", () => {
  it("lets the requester read their own evidence photo", async () => {
    mocks.correctionFindFirst.mockResolvedValue({
      id: "corr-1",
      employeeId: "emp-1",
      requestedBy: "user-1",
      attachmentDocumentId: "doc-1",
    });
    mocks.documentFindFirst.mockResolvedValue({
      currentVersion: {
        storageKey: "tenants/tenant-1/documents/doc-1/v1-photo.jpg",
        mimeType: "image/jpeg",
        fileName: "photo.jpg",
      },
    });
    mocks.storageGet.mockResolvedValue(Buffer.from(JPEG_BYTES));
    const content = await getAttendanceCorrectionAttachment(
      makeActor({ permissions: [] }),
      "corr-1",
    );
    expect(content.mimeType).toBe("image/jpeg");
    expect(content.fileName).toBe("photo.jpg");
    expect(new Uint8Array(content.bytes)).toEqual(JPEG_BYTES);
  });

  it("requires approver/read permission for non-requesters", async () => {
    mocks.correctionFindFirst.mockResolvedValue({
      id: "corr-1",
      employeeId: "emp-1",
      requestedBy: "user-1",
      attachmentDocumentId: "doc-1",
    });
    const error = await captureAsyncError(
      getAttendanceCorrectionAttachment(
        makeActor({ userId: "user-2", permissions: [] }),
        "corr-1",
      ),
    );
    expect(error.code).toBe("FORBIDDEN_SCOPE");
    expect(error.httpStatus).toBe(403);
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });

  it("returns NOT_FOUND for missing or non-image documents", async () => {
    mocks.correctionFindFirst.mockResolvedValue({
      id: "corr-1",
      employeeId: "emp-1",
      requestedBy: "user-1",
      attachmentDocumentId: "doc-1",
    });
    mocks.documentFindFirst.mockResolvedValue(null);
    expect(
      (
        await captureAsyncError(
          getAttendanceCorrectionAttachment(makeActor(), "corr-1"),
        )
      ).code,
    ).toBe("NOT_FOUND");

    mocks.documentFindFirst.mockResolvedValue({
      currentVersion: {
        storageKey: "tenants/tenant-1/documents/doc-1/v1-photo.pdf",
        mimeType: "application/pdf",
        fileName: "photo.pdf",
      },
    });
    expect(
      (
        await captureAsyncError(
          getAttendanceCorrectionAttachment(makeActor(), "corr-1"),
        )
      ).code,
    ).toBe("NOT_FOUND");
    expect(mocks.storageGet).not.toHaveBeenCalled();
  });
});
