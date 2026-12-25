import { describe, expect, it } from "vitest";
import {
  CONFIRM_PASSWORD_MAX_AGE_SECONDS,
  signPasswordConfirmation,
  verifyPasswordConfirmationToken,
} from "@/lib/auth/confirm-password-token";
import { safeNextPath } from "@/lib/auth/safe-next-path";

const SECRET = "test-secret-1234567890-abcdefgh";
const NOW = 1_800_000_000_000;

describe("password confirmation cookie token", () => {
  it("accepts a freshly signed timestamp", () => {
    const value = signPasswordConfirmation(NOW - 1000, SECRET);
    expect(verifyPasswordConfirmationToken(value, SECRET, NOW)).toBe(true);
  });
  it("rejects a forged bare timestamp or a token signed with another secret", () => {
    expect(verifyPasswordConfirmationToken(String(NOW), SECRET, NOW)).toBe(
      false,
    );
    const forged = signPasswordConfirmation(NOW - 1000, "other-secret");
    expect(verifyPasswordConfirmationToken(forged, SECRET, NOW)).toBe(false);
  });
  it("rejects tampered payloads, malformed values and missing secrets", () => {
    const value = signPasswordConfirmation(NOW - 1000, SECRET);
    const [payload, signature] = value.split(".");
    expect(
      verifyPasswordConfirmationToken(
        `${Number(payload) + 1}.${signature}`,
        SECRET,
        NOW,
      ),
    ).toBe(false);
    expect(verifyPasswordConfirmationToken("abc.def", SECRET, NOW)).toBe(false);
    expect(verifyPasswordConfirmationToken(value, "", NOW)).toBe(false);
    expect(verifyPasswordConfirmationToken(value, undefined, NOW)).toBe(false);
  });
  it("expires after the confirmation window and rejects future timestamps", () => {
    const expired = signPasswordConfirmation(
      NOW - CONFIRM_PASSWORD_MAX_AGE_SECONDS * 1000 - 1,
      SECRET,
    );
    expect(verifyPasswordConfirmationToken(expired, SECRET, NOW)).toBe(false);
    const future = signPasswordConfirmation(NOW + 10 * 60_000, SECRET);
    expect(verifyPasswordConfirmationToken(future, SECRET, NOW)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-origin absolute paths only", () => {
    expect(safeNextPath("/settings/profile")).toBe("/settings/profile");
    expect(safeNextPath("/admin/users?tab=roles")).toBe(
      "/admin/users?tab=roles",
    );
    for (const bad of [
      undefined,
      "",
      "https://evil.example/x",
      "//evil.example",
      "/\\evil.example",
      "/settings\nprofile",
      "/%2f%2fevil.example",
      "/%5cevil.example",
      "/%2F%5Cevil.example",
      "/%252f%252fevil.example",
      "/%252e%252e//evil.example",
      "/%25252f%25252fevil.example",
      "/\\evil.example",
      "https://evil.example",
      "https:evil.example",
      "javascript:alert(1)",
      "//evil.example",
      "%252f%252fevil.example",
    ]) {
      expect(safeNextPath(bad), String(bad)).toBe("/settings/profile");
      expect(safeNextPath(bad, "/dashboard"), String(bad)).toBe("/dashboard");
    }
  });
});
