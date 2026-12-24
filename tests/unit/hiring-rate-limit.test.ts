import { afterEach, describe, expect, it } from "vitest";
import { consumeRateLimit, resetRateLimitStore } from "@/lib/hiring/rate-limit";
import {
  canonicalizePortalTenantCode,
  enforcePublicRateLimit,
  publicPortalRateLimitScope,
  PUBLIC_READ_RATE_LIMIT,
} from "@/lib/hiring/http";
import { DomainError } from "@/lib/platform/errors";
const RATE_LIMIT_ENV = "RATE_LIMIT_TRUSTED_PROXY_HEADER";
function captureRateLimited(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected RATE_LIMITED DomainError");
}
afterEach(() => {
  resetRateLimitStore();
});
describe("hiring rate limiter", () => {
  it("allows requests up to the limit and blocks the next one", () => {
    resetRateLimitStore();
    const rule = { limit: 2, windowMs: 1000 };
    expect(consumeRateLimit("k", rule, 0)).toEqual({
      allowed: true,
      remaining: 1,
      resetAt: 1000,
    });
    expect(consumeRateLimit("k", rule, 10)).toEqual({
      allowed: true,
      remaining: 0,
      resetAt: 1000,
    });
    expect(consumeRateLimit("k", rule, 20)).toEqual({
      allowed: false,
      remaining: 0,
      resetAt: 1000,
    });
  });
  it("resets after the window and isolates keys", () => {
    resetRateLimitStore();
    const rule = { limit: 1, windowMs: 100 };
    expect(consumeRateLimit("a", rule, 0).allowed).toBe(true);
    expect(consumeRateLimit("b", rule, 0).allowed).toBe(true);
    expect(consumeRateLimit("a", rule, 50).allowed).toBe(false);
    expect(consumeRateLimit("a", rule, 100).allowed).toBe(true);
    resetRateLimitStore();
    expect(consumeRateLimit("a", rule, 110).allowed).toBe(true);
  });
  it("enforcePublicRateLimit throws RATE_LIMITED with retryAfterSeconds", () => {
    resetRateLimitStore();
    const request = new Request(
      "http://localhost/api/v1/public/STC/vacancies",
      {
        headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" },
      },
    );
    for (let i = 0; i < PUBLIC_READ_RATE_LIMIT.limit; i += 1) {
      enforcePublicRateLimit(request, "test-read", PUBLIC_READ_RATE_LIMIT);
    }
    const failed = captureRateLimited(() =>
      enforcePublicRateLimit(request, "test-read", PUBLIC_READ_RATE_LIMIT),
    );
    expect(failed.code).toBe("RATE_LIMITED");
    expect(failed.httpStatus).toBe(429);
    expect(failed.fields?.retryAfterSeconds).toBeDefined();
  });
  it("rotating client-supplied X-Forwarded-For and X-Real-IP cannot bypass the limit", () => {
    resetRateLimitStore();
    const previous = process.env[RATE_LIMIT_ENV];
    delete process.env[RATE_LIMIT_ENV];
    try {
      const rule = { limit: 30, windowMs: 60_000 };
      for (let i = 0; i < 30; i += 1) {
        const request = new Request(
          "http://localhost/api/v1/public/STC/vacancies/vac-1/apply",
          {
            method: "POST",
            headers: {
              "x-forwarded-for": `198.51.100.${i}`,
              "x-real-ip": `203.0.113.${i}`,
            },
          },
        );
        expect(
          enforcePublicRateLimit(request, "rotation-probe", rule).allowed,
        ).toBe(true);
      }
      const rotated = new Request(
        "http://localhost/api/v1/public/STC/vacancies/vac-1/apply",
        {
          method: "POST",
          headers: {
            "x-forwarded-for": "198.51.100.77",
            "x-real-ip": "203.0.113.77",
          },
        },
      );
      const failed = captureRateLimited(() =>
        enforcePublicRateLimit(rotated, "rotation-probe", rule),
      );
      expect(failed.code).toBe("RATE_LIMITED");
      expect(failed.httpStatus).toBe(429);
    } finally {
      if (previous === undefined) {
        delete process.env[RATE_LIMIT_ENV];
      } else {
        process.env[RATE_LIMIT_ENV] = previous;
      }
      resetRateLimitStore();
    }
  });
  it("uses only a server-configured trusted proxy header and its right-most hop", () => {
    resetRateLimitStore();
    const previous = process.env[RATE_LIMIT_ENV];
    process.env[RATE_LIMIT_ENV] = "x-forwarded-for";
    try {
      const rule = { limit: 1, windowMs: 60_000 };
      const first = new Request(
        "http://localhost/api/v1/public/STC/vacancies",
        {
          headers: {
            "x-forwarded-for": "198.51.100.1, 203.0.113.9",
            "x-real-ip": "203.0.113.1",
          },
        },
      );
      expect(enforcePublicRateLimit(first, "trusted-proxy", rule).allowed).toBe(
        true,
      );
      const spoofedFirstHop = new Request(
        "http://localhost/api/v1/public/STC/vacancies",
        {
          headers: {
            "x-forwarded-for": "198.51.100.2, 203.0.113.9",
            "x-real-ip": "203.0.113.2",
          },
        },
      );
      expect(
        captureRateLimited(() =>
          enforcePublicRateLimit(spoofedFirstHop, "trusted-proxy", rule),
        ).code,
      ).toBe("RATE_LIMITED");
      const newProxyHop = new Request(
        "http://localhost/api/v1/public/STC/vacancies",
        {
          headers: { "x-forwarded-for": "198.51.100.2, 203.0.113.10" },
        },
      );
      expect(
        enforcePublicRateLimit(newProxyHop, "trusted-proxy", rule).allowed,
      ).toBe(true);
    } finally {
      if (previous === undefined) {
        delete process.env[RATE_LIMIT_ENV];
      } else {
        process.env[RATE_LIMIT_ENV] = previous;
      }
      resetRateLimitStore();
    }
  });
});
describe("public portal tenant code rate-limit canonicalization", () => {
  it("trims and upper-cases tenant codes", () => {
    expect(canonicalizePortalTenantCode("  stc  ")).toBe("STC");
    expect(publicPortalRateLimitScope("vacancies", "  stc ")).toBe(
      publicPortalRateLimitScope("vacancies", "STC"),
    );
  });

  it("shares one bucket for whitespace-padded variants of the same tenant", () => {
    resetRateLimitStore();
    const rule = { limit: 2, windowMs: 60_000 };
    const clean = publicPortalRateLimitScope("vacancies", "STC");
    const padded = publicPortalRateLimitScope("vacancies", "  STC  ");
    const mixedCase = publicPortalRateLimitScope("vacancies", " stc ");
    const request = new Request("http://localhost/api/v1/public/STC/vacancies");
    expect(enforcePublicRateLimit(request, clean, rule).allowed).toBe(true);
    expect(enforcePublicRateLimit(request, padded, rule).allowed).toBe(true);
    const failed = captureRateLimited(() =>
      enforcePublicRateLimit(request, mixedCase, rule),
    );
    expect(failed.code).toBe("RATE_LIMITED");
    expect(failed.httpStatus).toBe(429);
  });

  it("keeps distinct tenants in separate buckets", () => {
    resetRateLimitStore();
    const rule = { limit: 1, windowMs: 60_000 };
    const request = new Request("http://localhost/api/v1/public/STC/vacancies");
    expect(
      enforcePublicRateLimit(
        request,
        publicPortalRateLimitScope("vacancies", "STC"),
        rule,
      ).allowed,
    ).toBe(true);
    expect(
      enforcePublicRateLimit(
        request,
        publicPortalRateLimitScope("vacancies", "TCN"),
        rule,
      ).allowed,
    ).toBe(true);
  });
});
