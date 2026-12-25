import { afterEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({
    user: { id: "confirm-user-1", tenantId: "tenant-1" },
  }),
}));
vi.mock("@/lib/auth/auth", () => ({
  auth: {
    api: {
      verifyPassword: async () => ({ status: false }),
    },
  },
}));
vi.mock("@/lib/auth/confirm-password", () => ({
  setPasswordConfirmed: async () => {},
}));
import { confirmPasswordAction } from "@/lib/auth/confirm-password-actions";

afterEach(() => {
  resetRateLimitStore();
});

describe("W8.A password confirmation rate limit", () => {
  it("rate-limits repeated failed password confirmations per session user", async () => {
    for (let i = 0; i < 5; i += 1) {
      const result = await confirmPasswordAction("wrong-password");
      expect(result).toEqual({ ok: false, error: "errors.incorrectPassword" });
    }
    const limited = await confirmPasswordAction("wrong-password");
    expect(limited).toEqual({ ok: false, error: "errors.RATE_LIMITED" });
  });
});
