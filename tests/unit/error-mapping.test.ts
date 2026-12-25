import { afterEach, describe, expect, it, vi } from "vitest";
import { describeUnexpectedError } from "@/lib/platform/logging";
import {
  DomainError,
  ERROR_REGISTRY,
  PermissionError,
  domainError,
  moduleError,
  statusForErrorCode,
  toErrorResponse,
} from "@/lib/platform/errors";
import { PermissionError as AuthorizePermissionError } from "@/lib/identity/authorize";
import { errorResponse, mapErrorForResponse } from "@/lib/documents/http";
import { leaveErrorResponse } from "@/lib/attendance/leave-http";
import { hiringErrorResponse } from "@/lib/hiring/http";
import { payrollErrorResponse } from "@/lib/payroll/http";
import { employeeErrorResponse } from "@/lib/people/employee-http";
import { performanceErrorResponse } from "@/lib/performance/http";
import { workflowErrorResponse } from "@/lib/workflow/http";

const ROUTE_MAPPERS = [
  ["documents", errorResponse],
  ["leave", leaveErrorResponse],
  ["hiring", hiringErrorResponse],
  ["payroll", payrollErrorResponse],
  ["employee", employeeErrorResponse],
  ["performance", performanceErrorResponse],
  ["workflow", workflowErrorResponse],
] as const;

describe("error registry and construction helpers", () => {
  it("keeps PermissionError re-exported from authorize", () => {
    expect(PermissionError).toBe(AuthorizePermissionError);
  });

  it("registers consistent statuses for permission and module codes", () => {
    expect(ERROR_REGISTRY.FORBIDDEN_SCOPE.status).toBe(403);
    expect(ERROR_REGISTRY.TENANT_SCOPE_VIOLATION.status).toBe(403);
    expect(ERROR_REGISTRY.SELF_APPROVAL_FORBIDDEN.status).toBe(403);
    expect(ERROR_REGISTRY.CONFLICT_STATE.status).toBe(409);
    expect(ERROR_REGISTRY.EXPORT_EXPIRED.status).toBe(410);
    expect(ERROR_REGISTRY.ORG_CYCLE_DETECTED.status).toBe(409);
    expect(statusForErrorCode("SELF_APPROVAL_FORBIDDEN")).toBe(403);
  });

  it("constructs module errors with explicit status without mutating readonly fields", () => {
    const error = moduleError(
      "CONFLICT_STATE",
      409,
      { expectedVersion: "stale_version" },
      "Stale payroll version.",
    );
    expect(error).toBeInstanceOf(DomainError);
    expect(error.httpStatus).toBe(409);
    expect(error.fields).toEqual({ expectedVersion: "stale_version" });
    expect(error.message).toBe("Stale payroll version.");
  });
});

describe("route error mapping", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps both PermissionError codes to 403 instead of 500", async () => {
    for (const code of ["FORBIDDEN_SCOPE", "TENANT_SCOPE_VIOLATION"] as const) {
      const response = toErrorResponse(new PermissionError(code), "req_perm");
      expect(response.status).toBe(403);
      const body = await response.json();
      expect(body.error.code).toBe(code);
      expect(body.error.requestId).toBe("req_perm");
    }
  });

  it("maps DomainError codes including SELF_APPROVAL_FORBIDDEN and stale fields", async () => {
    const selfApproval = toErrorResponse(
      domainError("SELF_APPROVAL_FORBIDDEN"),
      "req_self",
    );
    expect(selfApproval.status).toBe(403);
    expect((await selfApproval.json()).error.code).toBe(
      "SELF_APPROVAL_FORBIDDEN",
    );

    const stale = toErrorResponse(
      domainError("CONFLICT_STATE", { expectedVersion: "stale_version" }),
      "req_stale",
    );
    expect(stale.status).toBe(409);
    const staleBody = await stale.json();
    expect(staleBody.error.code).toBe("CONFLICT_STATE");
    expect(staleBody.error.fields).toEqual({
      expectedVersion: "stale_version",
    });
  });

  it("maps PermissionError and DomainError consistently across module route mappers", async () => {
    for (const [name, mapper] of ROUTE_MAPPERS) {
      const permission = mapper(
        new PermissionError("TENANT_SCOPE_VIOLATION"),
        `req_${name}_p`,
      );
      expect(permission.status, name).toBe(403);
      expect((await permission.json()).error.code, name).toBe(
        "TENANT_SCOPE_VIOLATION",
      );

      const selfApproval = mapper(
        domainError("SELF_APPROVAL_FORBIDDEN"),
        `req_${name}_s`,
      );
      expect(selfApproval.status, name).toBe(403);
      expect((await selfApproval.json()).error.code, name).toBe(
        "SELF_APPROVAL_FORBIDDEN",
      );

      const stale = mapper(
        domainError("CONFLICT_STATE", { expectedVersion: "stale_version" }),
        `req_${name}_c`,
      );
      expect(stale.status, name).toBe(409);
      const body = await stale.json();
      expect(body.error.code, name).toBe("CONFLICT_STATE");
      expect(body.error.fields, name).toEqual({
        expectedVersion: "stale_version",
      });
    }
  });

  it("normalizes PermissionError through mapErrorForResponse", () => {
    const mapped = mapErrorForResponse(
      new PermissionError("FORBIDDEN_SCOPE", "Nope"),
    ) as DomainError;
    expect(mapped).toBeInstanceOf(DomainError);
    expect(mapped.code).toBe("FORBIDDEN_SCOPE");
    expect(mapped.httpStatus).toBe(403);
  });

  it("logs unexpected errors with redacted details and hides internals", async () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(
      new Error("leaked siti.personal@example.com and nik 3173010101900001"),
      { meta: { bankAccountNumber: "1234567890123456" } },
    );
    const response = toErrorResponse(error, "req_unexpected");
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("siti.personal@example.com");
    expect(logSpy).toHaveBeenCalled();
    const logged = JSON.stringify(logSpy.mock.calls);
    expect(logged).not.toContain("siti.personal@example.com");
    expect(logged).not.toContain("3173010101900001");
    expect(logged).not.toContain("1234567890123456");
    expect(includesErrorObject(logSpy.mock.calls, error)).toBe(false);
    expect(describeUnexpectedError(error)).not.toHaveProperty("message");
  });
});

function includesErrorObject(calls: unknown[][], error: unknown): boolean {
  return calls.some((args) => args.includes(error));
}
