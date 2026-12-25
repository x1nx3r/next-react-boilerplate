import { beforeEach, describe, expect, it, vi } from "vitest";
import { uploadOwnLeaveAttachment } from "@/lib/attendance/leave-attachments";

const mocks = vi.hoisted(() => ({
  writeAudit: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
  employeeFindFirst: vi.fn(),
  documentTypeFindFirst: vi.fn(),
  documentCreate: vi.fn(),
  documentVersionCreate: vi.fn(),
  documentUpdate: vi.fn(),
}));

const tx = {
  employee: { findFirst: mocks.employeeFindFirst },
  documentType: { findFirst: mocks.documentTypeFindFirst },
  document: {
    create: mocks.documentCreate,
    update: mocks.documentUpdate,
  },
  documentVersion: { create: mocks.documentVersionCreate },
};

vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    $transaction: async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
  }),
}));
vi.mock("@/lib/audit/write", () => ({ writeAudit: mocks.writeAudit }));
vi.mock("@/lib/documents/storage", () => ({
  getStorage: () => ({ put: mocks.put, delete: mocks.remove }),
}));
vi.mock("@/lib/identity/scope", () => ({
  resolveActorEmployeeId: async () => "emp-1",
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: async () => 10,
}));

function makeActor() {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(["hris.leave.request"]),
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
    requestId: "req_attachment_audit",
  };
}

describe("leave attachment document audit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.employeeFindFirst.mockResolvedValue({
      id: "emp-1",
      companyId: "company-1",
    });
    mocks.documentTypeFindFirst.mockResolvedValue({
      id: "dt-other",
      code: "OTHER",
      retentionDays: null,
    });
    mocks.documentCreate.mockResolvedValue({});
    mocks.documentVersionCreate.mockResolvedValue({});
    mocks.documentUpdate.mockResolvedValue({});
    mocks.put.mockResolvedValue(undefined);
  });

  it("omits title, fileName and storageKey from DOCUMENT_UPLOADED audit payload", async () => {
    const result = await uploadOwnLeaveAttachment(makeActor(), {
      fileName: "qa-small.txt",
      mimeType: "text/plain",
      bytes: Buffer.from("hello"),
    });
    expect(result.documentId).toBeTruthy();
    expect(mocks.writeAudit).toHaveBeenCalledTimes(1);
    const audit = mocks.writeAudit.mock.calls[0]?.[1] as {
      action: string;
      after: Record<string, unknown>;
    };
    expect(audit.action).toBe("DOCUMENT_UPLOADED");
    const snapshot = audit.after;
    expect(snapshot).not.toHaveProperty("title");
    expect(snapshot).not.toHaveProperty("fileName");
    expect(snapshot).not.toHaveProperty("storageKey");
    expect(snapshot.hasTitle).toBe(true);
    expect(snapshot).toMatchObject({
      documentTypeCode: "OTHER",
      entityType: "EMPLOYEE",
      entityId: "emp-1",
      versionNumber: 1,
      mimeType: "text/plain",
      sizeBytes: 5,
    });
    expect(typeof snapshot.checksumSha256).toBe("string");
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain("qa-small.txt");
    expect(serialized).not.toContain("Leave attachment");
    expect(serialized).not.toContain("tenants/");
  });
});
