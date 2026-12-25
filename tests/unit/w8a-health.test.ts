import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    $queryRaw: async () => {
      throw new Error("SELECT secret_table failed at /srv/internal/db");
    },
  },
}));
vi.mock("@/lib/platform/logging", () => ({
  logUnexpectedError: vi.fn(),
}));
import * as healthRoute from "@/app/api/health/route";

describe("W8.A health route error envelope", () => {
  it("returns the standard error envelope with no internal error details", async () => {
    const response = await healthRoute.GET(
      new Request("http://localhost/api/health", {
        headers: { "x-request-id": "req_health_test" },
      }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("X-Request-Id")).toBe("req_health_test");
    const body = (await response.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error.",
        requestId: "req_health_test",
      },
    });
    expect(JSON.stringify(body)).not.toContain("secret_table");
    expect(JSON.stringify(body)).not.toContain("/srv/internal");
  });
});
