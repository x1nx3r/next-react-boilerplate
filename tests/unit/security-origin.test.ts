import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { DomainError } from "@/lib/platform/errors";
import { requireHiringIdempotencyKey } from "@/lib/hiring/http";
import {
  assertSameOriginRequest,
  isTrustedRequestOrigin,
} from "@/lib/platform/request-origin";

function headers(entries: Record<string, string>): Headers {
  return new Headers(entries);
}

function captureDomainError(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError");
}

describe("request origin validation", () => {
  it("allows requests without Origin and same-origin or configured origins", () => {
    expect(isTrustedRequestOrigin(headers({}))).toBe(true);
    expect(isTrustedRequestOrigin(headers({ origin: "null" }))).toBe(false);
    expect(
      isTrustedRequestOrigin(
        headers({ origin: "http://localhost:3000" }),
        "http://localhost:3000/api/v1/leaves",
      ),
    ).toBe(true);
    expect(
      isTrustedRequestOrigin(
        headers({
          origin: "http://localhost:3000",
          "x-forwarded-host": "localhost:3000",
        }),
        "http://127.0.0.1:3000/api/v1/leaves",
      ),
    ).toBe(true);
  });
  it("rejects cross-origin, malformed and fetch-metadata cross-site requests", () => {
    expect(
      isTrustedRequestOrigin(
        headers({ origin: "https://evil.example" }),
        "https://app.example/api/v1/leaves",
      ),
    ).toBe(false);
    expect(
      isTrustedRequestOrigin(
        headers({ origin: "javascript:alert(1)" }),
        "https://app.example/api/v1/leaves",
      ),
    ).toBe(false);
    expect(
      isTrustedRequestOrigin(
        headers({ "sec-fetch-site": "cross-site" }),
        "https://app.example/api/v1/leaves",
        { checkFetchMetadata: true },
      ),
    ).toBe(false);
    expect(
      isTrustedRequestOrigin(
        headers({ "sec-fetch-site": "same-origin" }),
        "https://app.example/api/v1/leaves",
        { checkFetchMetadata: true },
      ),
    ).toBe(true);
    // Cross-site GET navigation (no Origin) is not blocked by the default check.
    expect(
      isTrustedRequestOrigin(headers({ "sec-fetch-site": "cross-site" })),
    ).toBe(true);
  });
  it("assertSameOriginRequest throws FORBIDDEN_SCOPE for mutating cross-origin requests", () => {
    const evil = new Request("http://localhost/api/v1/leaves", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const error = captureDomainError(() => assertSameOriginRequest(evil));
    expect(error.code).toBe("FORBIDDEN_SCOPE");
    expect(error.httpStatus).toBe(403);

    const sameOrigin = new Request("http://localhost/api/v1/leaves", {
      method: "POST",
      headers: { origin: "http://localhost" },
    });
    expect(() => assertSameOriginRequest(sameOrigin)).not.toThrow();

    const crossSiteMetadata = new Request("http://localhost/api/v1/leaves", {
      method: "PATCH",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(
      captureDomainError(() => assertSameOriginRequest(crossSiteMetadata)).code,
    ).toBe("FORBIDDEN_SCOPE");
  });
  it("rejects cross-origin mutating requests before idempotency key validation", () => {
    const request = new Request("http://localhost/api/v1/leaves", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const error = captureDomainError(() =>
      requireHiringIdempotencyKey(request, {}),
    );
    expect(error.code).toBe("FORBIDDEN_SCOPE");
    expect(error.httpStatus).toBe(403);
  });
});

describe("proxy origin gate and exact path exemptions", () => {
  it("returns the 403 error envelope for cross-origin API mutations", async () => {
    const request = new NextRequest(
      "http://localhost/api/v1/public/STC/candidate/register",
      {
        method: "POST",
        headers: { origin: "https://evil.example" },
      },
    );
    const response = proxy(request);
    expect(response.status).toBe(403);
    const body = (await response.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(body.error.code).toBe("FORBIDDEN_SCOPE");
    expect(body.error.requestId).toBeTruthy();
    expect(response.headers.get("X-Request-Id")).toBe(body.error.requestId);
  });
  it("never reflects an unsafe x-request-id in the 403 envelope", async () => {
    const evilId = "<script>alert(1)</script>BAD-ID";
    const request = new NextRequest(
      "http://localhost/api/v1/public/STC/candidate/register",
      {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "x-request-id": evilId,
        },
      },
    );
    const response = proxy(request);
    expect(response.status).toBe(403);
    const body = (await response.json()) as {
      error: { code: string; requestId: string };
    };
    expect(body.error.requestId).toMatch(/^req_[0-9A-Za-z]+$/);
    expect(body.error.requestId).not.toContain("script");
    expect(response.headers.get("X-Request-Id")).toBe(body.error.requestId);
    expect(JSON.stringify(body)).not.toContain("BAD-ID");
  });
  it("lets same-origin API mutations through to the route handler", () => {
    const request = new NextRequest(
      "http://localhost/api/v1/public/STC/candidate/register",
      {
        method: "POST",
        headers: { origin: "http://localhost" },
      },
    );
    const response = proxy(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
  it("treats public route exemptions as exact paths", () => {
    for (const url of [
      "http://localhost/login/extra",
      "http://localhost/forgot-password/extra",
      "http://localhost/403/extra",
      "http://localhost//admin",
      "http://localhost/login/../admin",
    ]) {
      const response = proxy(new NextRequest(url));
      expect(response.status, url).toBe(307);
      expect(response.headers.get("location"), url).toContain("/login");
    }
    for (const url of [
      "http://localhost/login",
      "http://localhost/forgot-password",
      "http://localhost/403",
    ]) {
      const response = proxy(new NextRequest(url));
      expect(response.status, url).toBe(200);
      expect(response.headers.get("x-middleware-next"), url).toBe("1");
    }
  });
  it("rejects malformed portal path segments that previously matched wildcards", () => {
    for (const url of [
      "http://localhost/api/v1/public/STC_../vacancies",
      "http://localhost/careers/STC../jobs/vac-1",
      "http://localhost/api/v1/public/.hidden/vacancies",
    ]) {
      const response = proxy(new NextRequest(url));
      expect(response.status, url).toBe(307);
      expect(response.headers.get("location"), url).toContain("/login");
    }
  });
});
