import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

describe("proxy internal job runner exemption", () => {
  it("lets only the exact /api/internal/jobs/run path skip the login redirect", () => {
    const response = proxy(
      new NextRequest("http://localhost/api/internal/jobs/run", {
        method: "POST",
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("still redirects other internal paths and app routes to login", () => {
    const otherInternal = proxy(
      new NextRequest("http://localhost/api/internal/jobs/other", {
        method: "POST",
      }),
    );
    expect(otherInternal.status).toBe(307);
    expect(otherInternal.headers.get("location")).toContain("/login");

    const nested = proxy(
      new NextRequest("http://localhost/api/internal/jobs/run/extra", {
        method: "POST",
      }),
    );
    expect(nested.status).toBe(307);
    expect(nested.headers.get("location")).toContain("/login");

    const dashboard = proxy(new NextRequest("http://localhost/dashboard"));
    expect(dashboard.status).toBe(307);
    expect(dashboard.headers.get("location")).toContain("/login");
  });
});
