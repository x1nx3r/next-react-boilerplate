import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/safe-next-path";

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
