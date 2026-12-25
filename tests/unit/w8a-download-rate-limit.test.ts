import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/identity/session", () => ({ getSession: async () => null }));
vi.mock("@/lib/identity/actor", () => ({ getActor: async () => null }));
vi.mock("@/lib/documents/download", () => ({
  authorizeDownloadFile: async (token: string) => {
    if (token !== "valid-doc-token") {
      const { domainError } = await import("@/lib/platform/errors");
      throw domainError("UNAUTHORIZED");
    }
    return {
      version: {
        storageKey: `tenants/tenant-1/documents/${token}`,
        fileName: "file.txt",
        mimeType: "text/plain",
      },
    };
  },
}));
vi.mock("@/lib/documents/storage", () => ({
  getStorage: () => ({
    get: async () => Buffer.from("hello"),
  }),
}));
vi.mock("@/lib/reporting/export", () => ({
  downloadExportArtifactByToken: async (
    token: string,
    options?: { expectedJobId?: string },
  ) => {
    if (options?.expectedJobId && options.expectedJobId !== "job-1") {
      const { domainError } = await import("@/lib/platform/errors");
      throw domainError("NOT_FOUND");
    }
    return {
      jobId: "job-1",
      bytes: new Uint8Array([1, 2, 3]),
      fileName: `report-${token.slice(0, 4)}.csv`,
      contentType: "text/csv; charset=utf-8",
    };
  },
  createExportDownloadToken: async () => ({
    url: "/api/v1/files/token",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }),
  downloadExportJob: async () => ({
    jobId: "job-1",
    bytes: new Uint8Array([1]),
    fileName: "report.csv",
    contentType: "text/csv; charset=utf-8",
  }),
}));

import * as filesRoute from "@/app/api/v1/files/[token]/route";
import * as exportDownloadRoute from "@/app/api/v1/exports/[id]/download/route";
import { signExportDownloadToken } from "@/lib/reporting/download";

const SECRET = "w8a-download-test-secret-1234567890";

function validExportToken() {
  return signExportDownloadToken({
    type: "export",
    exportJobId: "job-1",
    userId: "user-1",
    tenantId: "tenant-1",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });
}

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = SECRET;
  resetRateLimitStore();
});
afterEach(() => {
  resetRateLimitStore();
});

describe("W8.A signed download rate limiting", () => {
  it("does not let 120 invalid file tokens rate-limit a valid signed document token", async () => {
    for (let i = 0; i < 120; i += 1) {
      const bad = await filesRoute.GET(
        new Request("http://localhost/api/v1/files/bad-token"),
        { params: Promise.resolve({ token: "bad-token" }) },
      );
      expect(bad.status).toBe(401);
    }
    const valid = await filesRoute.GET(
      new Request("http://localhost/api/v1/files/valid-doc-token"),
      { params: Promise.resolve({ token: "valid-doc-token" }) },
    );
    expect(valid.status).toBe(200);
    expect(await valid.text()).toBe("hello");
  });
  it("does not let 120 invalid export tokens rate-limit a valid export token", async () => {
    for (let i = 0; i < 120; i += 1) {
      const bad = await exportDownloadRoute.GET(
        new Request(
          "http://localhost/api/v1/exports/job-1/download?token=bad-token",
        ),
        { params: Promise.resolve({ id: "job-1" }) },
      );
      expect(bad.status).toBe(401);
    }
    const token = validExportToken();
    const valid = await exportDownloadRoute.GET(
      new Request(
        `http://localhost/api/v1/exports/job-1/download?token=${encodeURIComponent(token)}`,
      ),
      { params: Promise.resolve({ id: "job-1" }) },
    );
    expect(valid.status).toBe(200);
  });
  it("still rate-limits repeated valid downloads per token", async () => {
    for (let i = 0; i < 120; i += 1) {
      const response = await filesRoute.GET(
        new Request("http://localhost/api/v1/files/valid-doc-token"),
        { params: Promise.resolve({ token: "valid-doc-token" }) },
      );
      expect(response.status).toBe(200);
    }
    const limited = await filesRoute.GET(
      new Request("http://localhost/api/v1/files/valid-doc-token"),
      { params: Promise.resolve({ token: "valid-doc-token" }) },
    );
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as {
      error: { code: string; fields?: Record<string, string> };
    };
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.fields?.retryAfterSeconds).toBeTruthy();
  });
  it("rate-limits repeated export token downloads per token", async () => {
    const token = validExportToken();
    const url = `http://localhost/api/v1/exports/job-1/download?token=${encodeURIComponent(token)}`;
    for (let i = 0; i < 120; i += 1) {
      const response = await exportDownloadRoute.GET(new Request(url), {
        params: Promise.resolve({ id: "job-1" }),
      });
      expect(response.status).toBe(200);
    }
    const limited = await exportDownloadRoute.GET(new Request(url), {
      params: Promise.resolve({ id: "job-1" }),
    });
    expect(limited.status).toBe(429);
  });
});
