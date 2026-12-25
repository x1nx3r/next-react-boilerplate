import { createHash } from "node:crypto";
import { domainError } from "@/lib/platform/errors";

export type RateLimitRule = { limit: number; windowMs: number };
export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const TRUSTED_PROXY_IP_HEADER_ENV = "RATE_LIMIT_TRUSTED_PROXY_HEADER";
const UNATTRIBUTED_CLIENT_KEY = "unattributed";
function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}
/**
 * Fixed-window in-memory rate limiter keyed by an opaque string. Expired
 * buckets are pruned lazily so long-running processes do not grow unbounded.
 */
export function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  now: number = Date.now(),
): RateLimitResult {
  const limit = Math.max(1, Math.trunc(rule.limit));
  const windowMs = Math.max(1, Math.trunc(rule.windowMs));
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) pruneExpired(now);
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
  }
  bucket.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.count),
    resetAt: bucket.resetAt,
  };
}
/** Clears the in-memory limiter state. Intended for tests. */
export function resetRateLimitStore(): void {
  buckets.clear();
}
/**
 * Returns a rate-limit bucket key that clients cannot rotate. App Router
 * route handlers do not expose the socket remote address, so by default all
 * unauthenticated callers share one bucket per scope and arbitrary client
 * X-Forwarded-For / X-Real-IP headers are ignored. A deployment behind a
 * trusted reverse proxy may set RATE_LIMIT_TRUSTED_PROXY_HEADER (for example
 * "x-real-ip") to that header; for x-forwarded-for only the right-most
 * (proxy-appended) hop is used.
 */
export function rateLimitClientKey(request: Request): string {
  const headerName = (process.env[TRUSTED_PROXY_IP_HEADER_ENV] ?? "")
    .trim()
    .toLowerCase();
  if (/^[a-z0-9-]{1,64}$/.test(headerName)) {
    const raw = request.headers.get(headerName)?.trim();
    if (raw && raw.length > 0) {
      const hop =
        headerName === "x-forwarded-for"
          ? (raw.split(",").pop()?.trim() ?? "")
          : raw;
      if (hop.length > 0 && hop.length <= 255) return hop;
    }
  }
  return UNATTRIBUTED_CLIENT_KEY;
}
export function enforceRateLimit(
  bucketKey: string,
  rule: RateLimitRule,
  now: number = Date.now(),
): RateLimitResult {
  const result = consumeRateLimit(bucketKey, rule, now);
  if (!result.allowed) {
    throw domainError(
      "RATE_LIMITED",
      {
        retryAfterSeconds: String(
          Math.max(1, Math.ceil((result.resetAt - now) / 1000)),
        ),
      },
      "Too many requests.",
    );
  }
  return result;
}
const SENSITIVE_READ_RATE_LIMIT: RateLimitRule = {
  limit: 120,
  windowMs: 60_000,
};
const SENSITIVE_MUTATION_RATE_LIMIT: RateLimitRule = {
  limit: 60,
  windowMs: 60_000,
};
/** Rate limit for unauthenticated endpoints keyed by the client bucket. */
export function enforceClientRateLimit(
  request: Request,
  scopeKey: string,
  rule: RateLimitRule = SENSITIVE_READ_RATE_LIMIT,
): RateLimitResult {
  return enforceRateLimit(`${scopeKey}:${rateLimitClientKey(request)}`, rule);
}
/** Rate limit for authenticated endpoints keyed by tenant + actor + scope. */
export function enforceActorRateLimit(
  actor: { tenantId: string; userId: string },
  scopeKey: string,
  rule: RateLimitRule = SENSITIVE_MUTATION_RATE_LIMIT,
): RateLimitResult {
  return enforceRateLimit(
    `actor:${actor.tenantId}:${actor.userId}:${scopeKey}`,
    rule,
  );
} /** Rate limit for verified signed download tokens keyed by token fingerprint. */
export function enforceTokenRateLimit(
  token: string,
  scopeKey: string,
  rule: RateLimitRule = SENSITIVE_READ_RATE_LIMIT,
): RateLimitResult {
  const fingerprint = createHash("sha256").update(token).digest("hex");
  return enforceRateLimit(`${scopeKey}:token:${fingerprint}`, rule);
}
