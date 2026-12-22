import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

describe("proxy internal routes", () => {
  it("lets token-gated internal routes bypass the login redirect", () => {
    const response = proxy(
      new NextRequest("http://localhost/api/internal/jobs/run", {
        method: "POST",
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("still redirects unauthenticated app routes to login", () => {
    const response = proxy(new NextRequest("http://localhost/dashboard"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login");
  });
});
