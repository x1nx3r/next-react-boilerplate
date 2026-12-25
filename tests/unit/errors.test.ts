import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ERROR_MESSAGES,
  DomainError,
  ERROR_HTTP_STATUS,
  domainError,
  getRequestId,
  statusForErrorCode,
  toErrorResponse,
} from "@/lib/platform/errors";

describe("error status map", () => {
  it("maps every global code from the build spec", () => {
    expect(ERROR_HTTP_STATUS).toMatchObject({
      UNAUTHORIZED: 401,
      SESSION_REVOKED: 401,
      FORBIDDEN_SCOPE: 403,
      TENANT_SCOPE_VIOLATION: 403,
      FIELD_RESTRICTED: 403,
      VALIDATION_FAILED: 422,
      NOT_FOUND: 404,
      CONFLICT_STATE: 409,
      IDEMPOTENCY_CONFLICT: 409,
      RATE_LIMITED: 429,
      AUDIT_UNAVAILABLE: 503,
      INTERNAL_ERROR: 500,
    });
    for (const code of Object.keys(ERROR_HTTP_STATUS)) {
      expect(DEFAULT_ERROR_MESSAGES[code]).toBeTruthy();
    }
  });

  it("maps registered module codes and falls back to 400 for unknown codes", () => {
    expect(statusForErrorCode("EMPLOYEE_CODE_CONFLICT")).toBe(409);
    expect(statusForErrorCode("SELF_APPROVAL_FORBIDDEN")).toBe(403);
    expect(statusForErrorCode("SOMETHING_UNKNOWN")).toBe(400);
    const error = domainError("SOMETHING_UNKNOWN");
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe("SOMETHING_UNKNOWN");
    expect(error.httpStatus).toBe(400);
    expect(error.message).toBe("SOMETHING_UNKNOWN");
  });

  it("builds a DomainError with fields and message", () => {
    const error = domainError(
      "VALIDATION_FAILED",
      { nik: "identity_already_registered" },
      "Invalid employee payload",
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.httpStatus).toBe(422);
    expect(error.fields).toEqual({ nik: "identity_already_registered" });
    expect(error.message).toBe("Invalid employee payload");
    expect(error.name).toBe("DomainError");
  });
});

describe("getRequestId", () => {
  it("returns the X-Request-Id header when present", () => {
    const request = new Request("http://localhost/", {
      headers: { "X-Request-Id": "  req_header_123  " },
    });
    expect(getRequestId(request)).toBe("req_header_123");
  });

  it("generates req_<ULID> when the header is absent or blank", () => {
    const absent = getRequestId(new Request("http://localhost/"));
    const blank = getRequestId(
      new Request("http://localhost/", {
        headers: { "X-Request-Id": "   " },
      }),
    );
    const ulidPattern = /^req_[0-9A-HJKMNP-TV-Z]{26}$/;
    expect(absent).toMatch(ulidPattern);
    expect(blank).toMatch(ulidPattern);
    expect(getRequestId()).toMatch(ulidPattern);
    expect(absent).not.toBe(blank);
  });
});

describe("toErrorResponse", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps a DomainError to the single error envelope", async () => {
    const error = domainError(
      "VALIDATION_FAILED",
      { nik: "identity_already_registered" },
      "Invalid input",
    );
    const response = toErrorResponse(error, "req_test_1");
    expect(response.status).toBe(422);
    expect(response.headers.get("x-request-id")).toBe("req_test_1");
    expect(await response.json()).toEqual({
      error: {
        code: "VALIDATION_FAILED",
        message: "Invalid input",
        requestId: "req_test_1",
        fields: { nik: "identity_already_registered" },
      },
    });
  });

  it("omits fields when none are set and keeps the code's status", async () => {
    const response = toErrorResponse(
      domainError("IDEMPOTENCY_CONFLICT"),
      "req_test_2",
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "IDEMPOTENCY_CONFLICT",
        message: DEFAULT_ERROR_MESSAGES.IDEMPOTENCY_CONFLICT,
        requestId: "req_test_2",
      },
    });
  });

  it("hides internals behind INTERNAL_ERROR for unexpected errors", async () => {
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const secret = new Error("database password leaked: hunter2");
    const response = toErrorResponse(secret, "req_test_3");
    expect(response.status).toBe(500);
    expect(response.headers.get("x-request-id")).toBe("req_test_3");
    const body = await response.json();
    expect(body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: DEFAULT_ERROR_MESSAGES.INTERNAL_ERROR,
        requestId: "req_test_3",
      },
    });
    expect(JSON.stringify(body)).not.toContain("hunter2");
    expect(logSpy).toHaveBeenCalled();
  });
});
