export type RateLimitRule = { limit: number; windowMs: number };
export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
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
