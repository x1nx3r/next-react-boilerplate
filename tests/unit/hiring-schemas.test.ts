import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DomainError } from "@/lib/platform/errors";
import {
  MAX_PROFILE_BYTES,
  parseCursorParam,
  parseDateParam,
  parseLimitParam,
  parseWithSchema,
  validateJsonPayload,
} from "@/lib/hiring/schemas";
function captureError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError");
}
describe("hiring schema helpers", () => {
  it("parses with zod and maps issues to fields", () => {
    const schema = z.object({
      title: z.string().trim().min(1, "must_not_be_empty"),
    });
    expect(parseWithSchema(schema, { title: " Engineer " })).toEqual({
      title: "Engineer",
    });
    const failed = captureError(() => parseWithSchema(schema, { title: "" }));
    expect(failed.code).toBe("VALIDATION_FAILED");
    expect(failed.fields).toEqual({ title: "must_not_be_empty" });
    const missing = captureError(() => parseWithSchema(schema, {}));
    expect(missing.code).toBe("VALIDATION_FAILED");
    expect(missing.fields?.title).toBeTruthy();
  });
  it("validates JSON payload size and depth", () => {
    expect(validateJsonPayload({ a: 1 }, "profile")).toEqual({ a: 1 });
    expect(
      captureError(() =>
        validateJsonPayload(
          { blob: "x".repeat(MAX_PROFILE_BYTES + 1) },
          "profile",
        ),
      ).fields,
    ).toEqual({ profile: "too_large" });
    const deep: Record<string, unknown> = {};
    let cursor = deep;
    for (let i = 0; i < 12; i += 1) {
      const next: Record<string, unknown> = {};
      cursor.next = next;
      cursor = next;
    }
    expect(
      captureError(() => validateJsonPayload(deep, "profile")).fields,
    ).toEqual({ profile: "too_deep" });
  });
  it("parses limit, cursor and date query params", () => {
    expect(parseLimitParam(null, 20, 50)).toBe(20);
    expect(parseLimitParam("10", 20, 50)).toBe(10);
    expect(parseLimitParam("999", 20, 50)).toBe(50);
    expect(captureError(() => parseLimitParam("abc", 20, 50)).fields).toEqual({
      limit: "must_be_positive_integer",
    });
    expect(parseCursorParam("  ")).toBeNull();
    expect(parseCursorParam(" abc ")).toBe("abc");
    expect(
      captureError(() => parseCursorParam("x".repeat(300))).fields,
    ).toEqual({
      cursor: "invalid_cursor",
    });
    const parsed = parseDateParam("2026-01-15", "from");
    expect(parsed?.toISOString()).toBe("2026-01-15T00:00:00.000Z");
    expect(parseDateParam(undefined, "from")).toBeUndefined();
    expect(captureError(() => parseDateParam("nope", "from")).fields).toEqual({
      from: "invalid_date",
    });
  });
});
