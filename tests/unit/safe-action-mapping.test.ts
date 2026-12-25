import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/identity/actor", () => ({ getActor: vi.fn() }));

import {
  ActionError,
  actionKeyForDomainCode,
  normalizeActionError,
  toActionError,
} from "@/lib/safe-action";
import { DomainError, PermissionError } from "@/lib/platform/errors";

describe("safe-action error mapping", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps every PermissionError code to errors.forbidden", () => {
    for (const code of ["FORBIDDEN_SCOPE", "TENANT_SCOPE_VIOLATION"] as const) {
      const mapped = normalizeActionError(new PermissionError(code));
      expect(mapped).toBeInstanceOf(ActionError);
      expect(mapped?.code).toBe("errors.forbidden");
    }
  });

  it("maps DomainError codes including SELF_APPROVAL_FORBIDDEN and keeps fields", () => {
    expect(
      normalizeActionError(new DomainError("SELF_APPROVAL_FORBIDDEN"))?.code,
    ).toBe("errors.SELF_APPROVAL_FORBIDDEN");
    expect(normalizeActionError(new DomainError("UNAUTHORIZED"))?.code).toBe(
      "errors.unauthorized",
    );
    expect(normalizeActionError(new DomainError("SESSION_REVOKED"))?.code).toBe(
      "errors.unauthorized",
    );
    expect(
      normalizeActionError(new DomainError("TENANT_SCOPE_VIOLATION"))?.code,
    ).toBe("errors.forbidden");
    expect(
      normalizeActionError(new DomainError("VALIDATION_FAILED"))?.code,
    ).toBe("errors.VALIDATION_FAILED");
    const stale = normalizeActionError(
      new DomainError("CONFLICT_STATE", { expectedVersion: "stale_version" }),
    );
    expect(stale?.code).toBe("errors.CONFLICT_STATE");
    expect(stale?.fields).toEqual({ expectedVersion: "stale_version" });
    expect(actionKeyForDomainCode("ORG_CYCLE_DETECTED")).toBe(
      "errors.ORG_CYCLE_DETECTED",
    );
    expect(actionKeyForDomainCode("FIELD_RESTRICTED")).toBe(
      "errors.FIELD_RESTRICTED",
    );
    expect(actionKeyForDomainCode("RATE_LIMITED")).toBe("errors.RATE_LIMITED");
    expect(actionKeyForDomainCode("EXPORT_EXPIRED")).toBe(
      "errors.EXPORT_EXPIRED",
    );
    expect(actionKeyForDomainCode("AUDIT_UNAVAILABLE")).toBe(
      "errors.AUDIT_UNAVAILABLE",
    );
  });

  it("leaves unknown errors for redacted logging instead of echoing internals", () => {
    const unknown = new Error("leaked siti@example.com");
    expect(normalizeActionError(unknown)).toBeNull();
    expect(() => toActionError(unknown)).toThrow(unknown);
    const existing = new ActionError("errors.forbidden");
    expect(normalizeActionError(existing)).toBe(existing);
  });
});
