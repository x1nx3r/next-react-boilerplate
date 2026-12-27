import { beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { StorageAdapter } from "@/lib/documents/storage";
import { resolveRequesterActor } from "@/lib/people/import-actor";
import { isLiveSessionRecord } from "@/lib/identity/actor-core";
import { signExportDownloadToken } from "@/lib/reporting/download";
import {
  createExportDownloadToken,
  downloadExportArtifactByToken,
} from "@/lib/reporting/export";

const SECRET = "w8a-token-test-secret-1234567890";
const PAST = new Date("2020-01-01T00:00:00.000Z");
const NOW = new Date("2026-06-01T10:00:00.000Z");

function fakeDb(options: {
  accountType?: string;
  status?: string;
  permissions?: string[];
  companyId?: string;
}) {
  return {
    user: {
      findUnique: async () => ({
        id: "user-1",
        tenantId: "tenant-1",
        status: options.status ?? "ACTIVE",
        accountType: options.accountType ?? "HRD",
      }),
    },
    userRole: {
      findMany: async () =>
        (options.permissions ?? []).length > 0
          ? [
              {
                effectiveFrom: PAST,
                effectiveTo: null,
                companyId: "company-1",
                role: {
                  code: "TEST_ROLE",
                  tenantId: "tenant-1",
                  permissions: (options.permissions ?? []).map((key) => ({
                    permission: { key },
                  })),
                },
              },
            ]
          : [],
    },
    accessScope: {
      findMany: async () => [
        {
          id: "scope-1",
          scopeType: "COMPANY",
          companyId: options.companyId ?? "company-1",
          orgUnitId: null,
          effectiveFrom: PAST,
          effectiveTo: null,
        },
      ],
    },
    tenant: {
      findUnique: async () => ({
        groupId: "group-1",
        companies: [{ id: "company-1" }, { id: "company-2" }],
      }),
    },
    company: { findMany: async () => [] },
  } as unknown as Prisma.TransactionClient;
}

function exportToken() {
  return signExportDownloadToken({
    type: "export",
    exportJobId: "job-1",
    userId: "user-1",
    tenantId: "tenant-1",
    expiresAt: new Date(NOW.getTime() + 60_000).toISOString(),
  });
}

function exportDb(options: {
  permissions: string[];
  companyId?: string;
  filters?: Record<string, unknown>;
  requestedCompanyIds?: string[] | null;
}) {
  const base = fakeDb({
    permissions: options.permissions,
    companyId: options.companyId,
  }) as unknown as Record<string, unknown>;
  const snapshot =
    options.requestedCompanyIds === undefined
      ? ["company-1"]
      : options.requestedCompanyIds;
  const storedFilters: Record<string, unknown> = {
    ...(options.filters ?? {}),
    ...(snapshot === null ? {} : { __requestedCompanyIds: snapshot }),
  };
  base.reportExportJob = {
    findUnique: async () => ({
      id: "job-1",
      tenantId: "tenant-1",
      requestedBy: "user-1",
      reportKey: "employee.headcount",
      format: "XLSX",
      filters: storedFilters,
      origin: "REPORTING",
      status: "DONE",
      rowCount: 1,
      artifactStorageKey: "tenants/tenant-1/exports/job-1.xlsx",
      artifactExpiresAt: new Date(NOW.getTime() + 60 * 60 * 1000),
      error: null,
      createdAt: NOW,
      startedAt: NOW,
      finishedAt: NOW,
    }),
  };
  base.auditEvent = { create: async () => ({ id: "audit-1" }) };
  return base as unknown as Prisma.TransactionClient;
}

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = SECRET;
});

describe("W8.A token and session principal checks", () => {
  it("live signed download tokens re-check the requester's current permissions", async () => {
    const storage = {
      get: async () => Buffer.from("employeeCode\nE1\n"),
    } as unknown as StorageAdapter;
    const allowed = await downloadExportArtifactByToken(exportToken(), {
      tx: exportDb({
        permissions: ["hris.report.view", "hris.report.export"],
      }),
      now: NOW,
      storage,
    });
    expect(Buffer.from(allowed.bytes).toString("utf8")).toContain("E1");
  });
  it("rejects a token used against a different export job id", async () => {
    await expect(
      downloadExportArtifactByToken(exportToken(), {
        tx: exportDb({
          permissions: ["hris.report.view", "hris.report.export"],
        }),
        now: NOW,
        storage: {
          get: async () => Buffer.from("xlsx"),
        } as unknown as StorageAdapter,
        expectedJobId: "job-other",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("rejects a signed download token after the requester loses export permission", async () => {
    await expect(
      downloadExportArtifactByToken(exportToken(), {
        tx: exportDb({ permissions: ["hris.report.view"] }),
        now: NOW,
        storage: {
          get: async () => Buffer.from("xlsx"),
        } as unknown as StorageAdapter,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
  });
  it("allows download when the job company filter remains inside the actor scope", async () => {
    const allowed = await downloadExportArtifactByToken(exportToken(), {
      tx: exportDb({
        permissions: ["hris.report.view", "hris.report.export"],
        companyId: "company-1",
        filters: { companyId: "company-1" },
      }),
      now: NOW,
      storage: {
        get: async () => Buffer.from("employee_from_company_1"),
      } as unknown as StorageAdapter,
    });
    expect(Buffer.from(allowed.bytes).toString("utf8")).toContain(
      "employee_from_company_1",
    );
  });
  it("denies export download when the requester scope narrows away from the job company filter", async () => {
    await expect(
      downloadExportArtifactByToken(exportToken(), {
        tx: exportDb({
          permissions: ["hris.report.view", "hris.report.export"],
          companyId: "company-2",
          filters: { companyId: "company-1" },
        }),
        now: NOW,
        storage: {
          get: async () => Buffer.from("employee_from_company_1"),
        } as unknown as StorageAdapter,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
  });
  it("denies export download with no company filter when the stored company snapshot is outside current scope", async () => {
    await expect(
      downloadExportArtifactByToken(exportToken(), {
        tx: exportDb({
          permissions: ["hris.report.view", "hris.report.export"],
          companyId: "company-2",
          filters: {},
          requestedCompanyIds: ["company-1"],
        }),
        now: NOW,
        storage: {
          get: async () => Buffer.from("company1-secret"),
        } as unknown as StorageAdapter,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
  });
  it("denies a legacy null-snapshot job to a company-scoped actor", async () => {
    await expect(
      downloadExportArtifactByToken(exportToken(), {
        tx: exportDb({
          permissions: ["hris.report.view", "hris.report.export"],
          companyId: "company-1",
          filters: {},
          requestedCompanyIds: null,
        }),
        now: NOW,
        storage: {
          get: async () => Buffer.from("company1-secret"),
        } as unknown as StorageAdapter,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
  });
  it("denies export download-token issuance when the requester scope no longer covers the job company", async () => {
    const actor = await resolveRequesterActor(
      fakeDb({
        companyId: "company-2",
        permissions: ["hris.report.view", "hris.report.export"],
      }),
      { userId: "user-1", tenantId: "tenant-1", requestId: "req-1", now: NOW },
    );
    expect(actor?.companyIds).toEqual(["company-2"]);
    await expect(
      createExportDownloadToken(actor!, "job-1", {
        tx: exportDb({
          permissions: ["hris.report.view", "hris.report.export"],
          companyId: "company-2",
          filters: { companyId: "company-1" },
        }),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN_SCOPE" });
  });
  it("resolveRequesterActor refuses candidate accounts and inactive users", async () => {
    expect(
      await resolveRequesterActor(
        fakeDb({
          accountType: "CANDIDATE",
          permissions: ["hris.employee.read"],
        }),
        {
          userId: "user-1",
          tenantId: "tenant-1",
          requestId: "req-1",
          now: NOW,
        },
      ),
    ).toBeNull();
    expect(
      await resolveRequesterActor(fakeDb({ status: "SUSPENDED" }), {
        userId: "user-1",
        tenantId: "tenant-1",
        requestId: "req-1",
        now: NOW,
      }),
    ).toBeNull();
    const actor = await resolveRequesterActor(
      fakeDb({ permissions: ["hris.employee.read"] }),
      { userId: "user-1", tenantId: "tenant-1", requestId: "req-1", now: NOW },
    );
    expect(actor).not.toBeNull();
    expect(actor?.tenantId).toBe("tenant-1");
    expect(actor?.permissions.has("hris.employee.read")).toBe(true);
    expect(actor?.companyIds).toEqual(["company-1"]);
  });
  it("only accepts live session rows matching the authenticated user", () => {
    const live = {
      userId: "user-1",
      expiresAt: new Date(NOW.getTime() + 1000),
    };
    expect(isLiveSessionRecord(live, "user-1", NOW)).toBe(true);
    expect(isLiveSessionRecord(null, "user-1", NOW)).toBe(false);
    expect(isLiveSessionRecord(live, "user-2", NOW)).toBe(false);
    expect(
      isLiveSessionRecord(
        { userId: "user-1", expiresAt: new Date(NOW.getTime()) },
        "user-1",
        NOW,
      ),
    ).toBe(false);
  });
});
