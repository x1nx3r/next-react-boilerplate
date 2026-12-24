import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError, toErrorResponse } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { dispatchEvents } from "@/lib/platform/outbox";
import {
  consumeRateLimit,
  type RateLimitResult,
  type RateLimitRule,
} from "@/lib/hiring/rate-limit";
export const PUBLIC_READ_RATE_LIMIT: RateLimitRule = {
  limit: 120,
  windowMs: 60_000,
};
export const PUBLIC_MUTATION_RATE_LIMIT: RateLimitRule = {
  limit: 30,
  windowMs: 60_000,
};
export type HiringMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
  requestId?: string;
};
export type HiringMutationIdentity = {
  tenantId: string;
  userId: string;
  requestId?: string;
};
export function requireHiringActor(
  actor: ActorContext | null,
  requestId: string,
): ActorContext {
  if (!actor) throw domainError("UNAUTHORIZED");
  return { ...actor, requestId };
}
export function hiringErrorResponse(
  error: unknown,
  requestId: string,
): NextResponse {
  const mapped =
    error instanceof PermissionError
      ? domainError(error.code, undefined, error.message)
      : error;
  return toErrorResponse(mapped, requestId);
}
export function hiringJsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "X-Request-Id": requestId },
  });
}
export async function readHiringJsonBody(
  request: Request,
  options: { allowEmpty?: boolean } = {},
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.trim().length === 0) {
    if (options.allowEmpty) return {};
    throw domainError("VALIDATION_FAILED", { body: "required" });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw domainError("VALIDATION_FAILED", { body: "invalid_json" });
  }
  return parsed as Record<string, unknown>;
}
export function requireHiringIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  const header = request.headers.get("idempotency-key")?.trim();
  const bodyKey =
    typeof body.client_request_id === "string"
      ? body.client_request_id.trim()
      : "";
  const key = header && header.length > 0 ? header : bodyKey;
  if (!key) {
    throw domainError("VALIDATION_FAILED", {
      idempotencyKey: "required",
      client_request_id: "required",
    });
  }
  return key;
}
export function stripClientRequestId(
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!Object.prototype.hasOwnProperty.call(body, "client_request_id")) {
    return body;
  }
  const rest = { ...body };
  delete rest.client_request_id;
  return rest;
}
const TRUSTED_PROXY_IP_HEADER_ENV = "RATE_LIMIT_TRUSTED_PROXY_HEADER";
const UNATTRIBUTED_CLIENT_KEY = "unattributed";
/**
 * Canonical tenant code for public portal rate-limit scope keys. Trims
 * surrounding whitespace and upper-cases so whitespace-padded or differently
 * cased path segments cannot create fresh bucket budgets for the same tenant.
 */
export function canonicalizePortalTenantCode(tenantCode: string): string {
  return typeof tenantCode === "string" ? tenantCode.trim().toUpperCase() : "";
}
/**
 * Builds a canonical rate-limit scope key for a public portal route so every
 * route handler scopes buckets by the normalized tenant code.
 */
export function publicPortalRateLimitScope(
  routeScope: string,
  tenantCode: string,
): string {
  const normalizedScope =
    typeof routeScope === "string" ? routeScope.trim() : "";
  return `${normalizedScope}:${canonicalizePortalTenantCode(tenantCode)}`;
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
function rateLimitClientKey(request: Request): string {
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
/**
 * Applies a fixed-window rate limit to unauthenticated public portal routes.
 * The scope key should include the tenant code and route so one tenant's
 * traffic cannot exhaust another's budget.
 */
export function enforcePublicRateLimit(
  request: Request,
  scopeKey: string,
  rule: RateLimitRule = PUBLIC_READ_RATE_LIMIT,
): RateLimitResult {
  const clientKey = rateLimitClientKey(request);
  const result = consumeRateLimit(`public:${scopeKey}:${clientKey}`, rule);
  if (!result.allowed) {
    throw domainError(
      "RATE_LIMITED",
      {
        retryAfterSeconds: String(
          Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000)),
        ),
      },
      "Too many requests.",
    );
  }
  return result;
}
async function dispatchEventsBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    console.error("[hiring] outbox dispatch failed", error);
  }
}
/**
 * Runs a hiring command either inside a caller-supplied transaction (DB tests)
 * or inside withIdempotency. Mutating hiring commands require an idempotency
 * key; a missing key outside a transaction is VALIDATION_FAILED.
 */
export async function runHiringMutation<T>(
  identity: HiringMutationIdentity,
  defaultScopeKey: string,
  payload: unknown,
  options: HiringMutationOptions | undefined,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  successStatus = 200,
): Promise<T> {
  if (options?.tx) return run(options.tx);
  if (options?.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (key.length === 0) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      getPlatformPrisma(),
      {
        tenantId: identity.tenantId,
        scopeKey: options.scopeKey ?? defaultScopeKey,
        key,
        requestHash: hashRequest({ actorUserId: identity.userId, payload }),
      },
      async (tx) => ({ status: successStatus, body: await run(tx) }),
    );
    await dispatchEventsBestEffort();
    return result.body;
  }
  throw domainError("VALIDATION_FAILED", {
    idempotencyKey: "required",
    client_request_id: "required",
  });
}
