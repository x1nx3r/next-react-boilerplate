import { describe, expect, it } from "vitest";
import { hashRequest } from "@/lib/platform/idempotency";

describe("hashRequest", () => {
  it("produces a stable key-sorted sha256 hex digest", () => {
    const hashA = hashRequest({ b: 2, a: 1, nested: { z: true, y: false } });
    const hashB = hashRequest({ nested: { y: false, z: true }, a: 1, b: 2 });
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[0-9a-f]{64}$/);
  });

  it("keeps array order significant and changes with payload values", () => {
    expect(hashRequest({ items: [1, 2] })).not.toBe(
      hashRequest({ items: [2, 1] }),
    );
    expect(hashRequest({ amount: 100 })).not.toBe(hashRequest({ amount: 101 }));
  });

  it("treats undefined object members like JSON serialization", () => {
    expect(hashRequest({ a: 1, b: undefined })).toBe(hashRequest({ a: 1 }));
  });

  it("handles dates, null and primitive payloads deterministically", () => {
    const date = new Date("2026-01-02T03:04:05.000Z");
    expect(hashRequest({ at: date })).toBe(hashRequest({ at: date }));
    expect(hashRequest({ at: date })).not.toBe(
      hashRequest({ at: "2026-01-02T03:04:05.001Z" }),
    );
    expect(hashRequest(null)).toBe(hashRequest(undefined));
    expect(hashRequest(null)).toBe(hashRequest(null));
  });
});
