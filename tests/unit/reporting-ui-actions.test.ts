import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  services: {
    requestExport: vi.fn(),
    createExportDownloadToken: vi.fn(),
    createSavedView: vi.fn(),
    updateSavedView: vi.fn(),
    deleteSavedView: vi.fn(),
    runReportingMutation: vi.fn(),
  },
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("@/lib/safe-action", () => {
  class ActionError extends Error {
    constructor(
      public code: string,
      public fields?: Record<string, string>,
    ) {
      super(code);
      this.name = "ActionError";
    }
  }
  function buildClient(kind: "auth" | "permission", permission?: string) {
    return {
      inputSchema: (schema: { parse: (value: unknown) => unknown }) => ({
        action: (
          handler: (args: {
            parsedInput: unknown;
            ctx: { actor: unknown };
          }) => Promise<unknown>,
        ) => ({ kind, permission, schema, handler }),
      }),
    };
  }
  const authActionClient = buildClient("auth");
  return {
    ActionError,
    authActionClient,
    permissionActionClient: (permission: string) =>
      buildClient("permission", permission),
  };
});
vi.mock("@/lib/reporting/export", () => ({
  requestExport: mocks.services.requestExport,
  createExportDownloadToken: mocks.services.createExportDownloadToken,
}));
vi.mock("@/lib/reporting/saved-views", () => ({
  createSavedView: mocks.services.createSavedView,
  updateSavedView: mocks.services.updateSavedView,
  deleteSavedView: mocks.services.deleteSavedView,
}));
vi.mock("@/lib/reporting/mutation", () => ({
  runReportingMutation: mocks.services.runReportingMutation,
}));
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";
import { ActionError } from "@/lib/safe-action";
import {
  createExportDownloadTokenAction,
  createSavedViewAction,
  deleteSavedViewAction,
  requestExportAction,
  updateSavedViewAction,
} from "@/lib/reporting/ui-actions";
type CapturedAction = {
  kind: "auth" | "permission";
  permission?: string;
  schema: { parse: (value: unknown) => unknown };
  handler: (args: {
    parsedInput: unknown;
    ctx: { actor: unknown };
  }) => Promise<unknown>;
};
const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.report.view", "hris.report.export"]),
  scopes: [],
  impersonation: null,
  requestId: "req-reporting-ui",
};
async function runAction(action: unknown, input: unknown) {
  const captured = action as CapturedAction;
  const parsedInput = captured.schema.parse(input);
  return captured.handler({ parsedInput, ctx: { actor } });
}
beforeEach(() => {
  vi.clearAllMocks();
});
describe("reporting UI actions permission gates and idempotency", () => {
  it("gates requestExportAction on hris.report.export and forwards the report route scope", async () => {
    expect((requestExportAction as unknown as CapturedAction).permission).toBe(
      "hris.report.export",
    );
    mocks.services.requestExport.mockResolvedValue({
      id: "job-1",
      jobId: "job-1",
      status: "QUEUED",
    });
    const result = await runAction(requestExportAction, {
      reportKey: "employee.headcount",
      format: "HTML",
      filters: { status: "ACTIVE" },
      client_request_id: "req-export-1",
    });
    expect(result).toEqual({ ok: true, jobId: "job-1" });
    expect(mocks.services.requestExport).toHaveBeenCalledWith(
      actor,
      {
        reportKey: "employee.headcount",
        format: "HTML",
        filters: { status: "ACTIVE" },
        clientRequestId: "req-export-1",
      },
      {
        idempotencyKey: "req-export-1",
        scopeKey: "POST /api/v1/reports/employee.headcount/export",
        requestBody: {
          reportKey: "employee.headcount",
          format: "HTML",
          filters: { status: "ACTIVE" },
        },
      },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/exports");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/reports/employee.headcount",
    );
  });
  it("gates saved view create/update/delete on hris.report.view with distinct route scope keys", async () => {
    for (const action of [
      createSavedViewAction,
      updateSavedViewAction,
      deleteSavedViewAction,
    ]) {
      expect((action as unknown as CapturedAction).permission).toBe(
        "hris.report.view",
      );
    }
    mocks.services.createSavedView.mockResolvedValue({ id: "view-1" });
    expect(
      await runAction(createSavedViewAction, {
        reportKey: "employee.headcount",
        name: "Active",
        visibility: "SHARED",
        filters: { status: "ACTIVE" },
        client_request_id: "req-view-create",
      }),
    ).toEqual({ ok: true, viewId: "view-1" });
    expect(mocks.services.createSavedView).toHaveBeenCalledWith(
      actor,
      {
        reportKey: "employee.headcount",
        name: "Active",
        filters: { status: "ACTIVE" },
        visibility: "SHARED",
      },
      {
        idempotencyKey: "req-view-create",
        scopeKey: "POST /api/v1/reports/employee.headcount/views",
        requestBody: {
          reportKey: "employee.headcount",
          name: "Active",
          visibility: "SHARED",
          filters: { status: "ACTIVE" },
        },
      },
    );
    mocks.services.updateSavedView.mockResolvedValue({ id: "view-1" });
    expect(
      await runAction(updateSavedViewAction, {
        reportKey: "employee.headcount",
        viewId: "view-1",
        name: "Renamed",
        visibility: "PRIVATE",
        client_request_id: "req-view-update",
      }),
    ).toEqual({ ok: true });
    expect(mocks.services.updateSavedView).toHaveBeenCalledWith(
      actor,
      "view-1",
      { name: "Renamed", visibility: "PRIVATE" },
      {
        idempotencyKey: "req-view-update",
        scopeKey: "PATCH /api/v1/reports/employee.headcount/views/view-1",
        requestBody: { name: "Renamed", visibility: "PRIVATE" },
      },
    );
    mocks.services.deleteSavedView.mockResolvedValue({
      id: "view-1",
      deleted: true,
    });
    expect(
      await runAction(deleteSavedViewAction, {
        reportKey: "employee.headcount",
        viewId: "view-1",
        client_request_id: "req-view-delete",
      }),
    ).toEqual({ ok: true });
    expect(mocks.services.deleteSavedView).toHaveBeenCalledWith(
      actor,
      "view-1",
      {
        idempotencyKey: "req-view-delete",
        scopeKey: "DELETE /api/v1/reports/employee.headcount/views/view-1",
        requestBody: {},
      },
    );
  });
  it("uses the authenticated client for download tokens and wraps idempotency like the route", async () => {
    expect(
      (createExportDownloadTokenAction as unknown as CapturedAction).kind,
    ).toBe("auth");
    mocks.services.createExportDownloadToken.mockResolvedValue({
      url: "/api/v1/files/signed-token",
      expiresAt: "2026-01-01T00:05:00.000Z",
    });
    mocks.services.runReportingMutation.mockImplementation(
      async (
        _identity: unknown,
        _scope: string,
        _payload: unknown,
        _options: unknown,
        run: (tx: unknown) => Promise<unknown>,
      ) => run("tx-1"),
    );
    const result = await runAction(createExportDownloadTokenAction, {
      exportJobId: "job-1",
      client_request_id: "req-token-1",
    });
    expect(result).toEqual({
      ok: true,
      url: "/api/v1/files/signed-token",
      expiresAt: "2026-01-01T00:05:00.000Z",
    });
    expect(mocks.services.runReportingMutation).toHaveBeenCalledWith(
      {
        tenantId: "tenant-1",
        userId: "user-1",
        requestId: "req-reporting-ui",
      },
      "POST /api/v1/exports/job-1/download-token",
      { id: "job-1" },
      {
        idempotencyKey: "req-token-1",
        scopeKey: "POST /api/v1/exports/job-1/download-token",
        requestBody: {},
      },
      expect.any(Function),
    );
    expect(mocks.services.createExportDownloadToken).toHaveBeenCalledWith(
      actor,
      "job-1",
      { tx: "tx-1" },
    );
  });
});
describe("reporting UI action error mapping", () => {
  it("maps permission, shared, known and unknown domain errors", async () => {
    const cases: Array<[unknown, string]> = [
      [new PermissionError("FORBIDDEN_SCOPE"), "errors.forbidden"],
      [new DomainError("TENANT_SCOPE_VIOLATION"), "errors.forbidden"],
      [new DomainError("UNAUTHORIZED"), "errors.unauthorized"],
      [new DomainError("EXPORT_EXPIRED"), "errors.EXPORT_EXPIRED"],
      [new DomainError("REPORT_VIEW_CONFLICT"), "errors.REPORT_VIEW_CONFLICT"],
      [new DomainError("IDEMPOTENCY_CONFLICT"), "errors.IDEMPOTENCY_CONFLICT"],
      [new DomainError("FILTER_NOT_ALLOWED"), "errors.FILTER_NOT_ALLOWED"],
      [new DomainError("SOMETHING_NEW"), "errors.unexpected"],
      [new Error("boom"), "errors.unexpected"],
    ];
    for (const [error, expected] of cases) {
      mocks.services.requestExport.mockRejectedValueOnce(error);
      const caught = await runAction(requestExportAction, {
        reportKey: "employee.headcount",
        format: "XLSX",
        filters: {},
        client_request_id: "req-error",
      }).catch((caughtError: unknown) => caughtError);
      expect(caught).toBeInstanceOf(ActionError);
      expect((caught as ActionError).code).toBe(expected);
    }
  });
  it("rejects missing idempotency keys and malformed payloads before the command runs", async () => {
    await expect(
      runAction(requestExportAction, {
        reportKey: "employee.headcount",
        format: "XLSX",
        filters: {},
      }),
    ).rejects.toThrow();
    await expect(
      runAction(deleteSavedViewAction, {
        reportKey: "employee.headcount",
        viewId: "view-1",
      }),
    ).rejects.toThrow();
    for (const format of ["PDF", "CSV"]) {
      await expect(
        runAction(requestExportAction, {
          reportKey: "employee.headcount",
          format,
          filters: {},
          client_request_id: "req-1",
        }),
      ).rejects.toThrow();
    }
    expect(mocks.services.requestExport).not.toHaveBeenCalled();
    expect(mocks.services.deleteSavedView).not.toHaveBeenCalled();
  });
});
