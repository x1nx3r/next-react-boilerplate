import { describe, expect, it } from "vitest";
import { consumeRateLimit, resetRateLimitStore } from "@/lib/hiring/rate-limit";
import {
  enforcePublicRateLimit,
  PUBLIC_READ_RATE_LIMIT,
} from "@/lib/hiring/http";
import { DomainError } from "@/lib/platform/errors";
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
    try {
      enforcePublicRateLimit(request, "test-read", PUBLIC_READ_RATE_LIMIT);
      throw new Error("Expected rate limit failure");
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      const failed = error as DomainError;
      expect(failed.code).toBe("RATE_LIMITED");
      expect(failed.httpStatus).toBe(429);
      expect(failed.fields?.retryAfterSeconds).toBeDefined();
    }
    resetRateLimitStore();
  });
});
