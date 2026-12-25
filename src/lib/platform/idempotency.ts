import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { assertSameOriginRequest } from "@/lib/platform/request-origin";

/**
 * Reads Idempotency-Key header or body client_request_id for a mutating route.
 * Enforces same-origin first; a missing key is VALIDATION_FAILED.
 */
export function requireMutationIdempotencyKey(
  request: Request,
  body: Record<string, unknown>,
): string {
  assertSameOriginRequest(request);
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

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    if (typeof value === "bigint") return value.toString();
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonicalize);
  const maybeToJson = value as { toJSON?: () => unknown };
  if (typeof maybeToJson.toJSON === "function") {
    return canonicalize(maybeToJson.toJSON());
  }
  // Null-prototype avoids `__proto__` assignment mutating the prototype and
  // silently dropping that own key from the canonical request hash.
  const result = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const item = (value as Record<string, unknown>)[key];
    if (item === undefined) continue;
    result[key] = canonicalize(item);
  }
  return result;
}

/** Stable key-sorted JSON hashed with sha256 (hex). */
export function hashRequest(payload: unknown): string {
  const canonical = JSON.stringify(canonicalize(payload ?? null));
  return createHash("sha256").update(canonical).digest("hex");
}

export type IdempotencyParams = {
  tenantId: string;
  scopeKey: string;
  key: string;
  requestHash: string;
  ttlHours?: number;
};

export type IdempotencyContext = {
  tenantId: string;
  userId?: string;
  requestId?: string;
  [key: string]: unknown;
};

export type IdempotencyOptions = {
  ttlHours?: number;
};

export type IdempotencyHandlerResponse<T> = {
  status: number;
  body: T;
};

export type IdempotencyHandlerResult<T> = IdempotencyHandlerResponse<T> | T;

export type IdempotencyHandler<T> = (
  tx: Prisma.TransactionClient,
) => Promise<IdempotencyHandlerResult<T>> | IdempotencyHandlerResult<T>;

export type IdempotencyResult<T> = {
  replayed: boolean;
  status: number;
  body: T;
};

type IdempotencyRow = {
  requestHash: string;
  responseStatus: number;
  responseBody: Prisma.JsonValue;
};

const DEFAULT_TTL_HOURS = 24;

function resolveExisting<T>(
  row: IdempotencyRow,
  requestHash: string,
): IdempotencyResult<T> {
  if (row.requestHash !== requestHash) {
    throw domainError("IDEMPOTENCY_CONFLICT");
  }
  return {
    replayed: true,
    status: row.responseStatus,
    body: row.responseBody as T,
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (error as { code?: unknown }).code === "P2002";
}

function normalizeHandlerResponse<T>(
  value: IdempotencyHandlerResult<T>,
): IdempotencyHandlerResponse<T> {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { status?: unknown }).status === "number" &&
    "body" in (value as Record<string, unknown>)
  ) {
    const response = value as IdempotencyHandlerResponse<T>;
    return { status: response.status, body: response.body };
  }
  return { status: 200, body: value as T };
}

function validateParams(params: IdempotencyParams | undefined): number {
  if (!params) {
    throw domainError("VALIDATION_FAILED", { params: "must_be_an_object" });
  }
  if (!params.tenantId?.trim()) {
    throw domainError("VALIDATION_FAILED", { tenantId: "must_not_be_empty" });
  }
  if (!params.scopeKey?.trim()) {
    throw domainError("VALIDATION_FAILED", { scopeKey: "must_not_be_empty" });
  }
  if (!params.key?.trim()) {
    throw domainError("VALIDATION_FAILED", { key: "must_not_be_empty" });
  }
  if (!params.requestHash?.trim()) {
    throw domainError("VALIDATION_FAILED", {
      requestHash: "must_not_be_empty",
    });
  }
  const ttlHours = params.ttlHours ?? DEFAULT_TTL_HOURS;
  if (!Number.isFinite(ttlHours) || ttlHours <= 0) {
    throw domainError("VALIDATION_FAILED", {
      ttlHours: "must_be_positive",
    });
  }
  return ttlHours;
}

/**
 * Documented ctx-based signature (03-platform §2):
 * withIdempotency(ctx, scopeKey, key, requestHash, fn, options?).
 */
export function withIdempotency<T>(
  ctx: IdempotencyContext,
  scopeKey: string,
  key: string,
  requestHash: string,
  handler: IdempotencyHandler<T>,
  options?: IdempotencyOptions,
): Promise<IdempotencyResult<T>>;
/**
 * Explicit-client signature used by the slice prompt and tests:
 * withIdempotency(prisma, params, handler).
 */
export function withIdempotency<T>(
  prismaClient: PrismaClient,
  params: IdempotencyParams,
  handler: IdempotencyHandler<T>,
): Promise<IdempotencyResult<T>>;
export async function withIdempotency<T>(
  first: PrismaClient | IdempotencyContext,
  second: IdempotencyParams | string,
  third: IdempotencyHandler<T> | string,
  fourth?: string,
  fifth?: IdempotencyHandler<T>,
  sixth?: IdempotencyOptions,
): Promise<IdempotencyResult<T>> {
  const usingPrisma =
    typeof (first as { $transaction?: unknown }).$transaction === "function";
  let prismaClient: PrismaClient;
  let params: IdempotencyParams;
  let handler: IdempotencyHandler<T>;

  if (usingPrisma) {
    prismaClient = first as PrismaClient;
    params = second as IdempotencyParams;
    handler = third as IdempotencyHandler<T>;
  } else {
    const ctx = first as IdempotencyContext | undefined;
    prismaClient = getPlatformPrisma();
    params = {
      tenantId: ctx?.tenantId ?? "",
      scopeKey: second as string,
      key: third as string,
      requestHash: fourth ?? "",
      ttlHours: sixth?.ttlHours,
    };
    handler = fifth as IdempotencyHandler<T>;
  }

  const ttlHours = validateParams(params);
  if (typeof handler !== "function") {
    throw domainError("VALIDATION_FAILED", {
      handler: "must_be_a_function",
    });
  }
  const now = new Date();
  const where = {
    tenantId_scopeKey_key: {
      tenantId: params.tenantId,
      scopeKey: params.scopeKey,
      key: params.key,
    },
  };
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

  const existing = await prismaClient.idempotencyKey.findUnique({ where });
  if (existing && existing.expiresAt.getTime() > now.getTime()) {
    return resolveExisting<T>(existing, params.requestHash);
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const lockTx = tx as unknown as { $executeRawUnsafe?: unknown };
      if (typeof lockTx.$executeRawUnsafe === "function") {
        await tx.$executeRawUnsafe(
          "SELECT pg_advisory_xact_lock(hashtext($1))",
          `idempotency:${params.tenantId}:${params.scopeKey}:${params.key}`,
        );
      }
      const current = await tx.idempotencyKey.findUnique({ where });
      if (current) {
        if (current.expiresAt.getTime() > now.getTime()) {
          return resolveExisting<T>(current, params.requestHash);
        }
        await tx.idempotencyKey.delete({ where: { id: current.id } });
      }

      const response = normalizeHandlerResponse(await handler(tx));
      const status = Number.isFinite(response.status) ? response.status : 200;
      const body = response.body;
      await tx.idempotencyKey.create({
        data: {
          tenantId: params.tenantId,
          scopeKey: params.scopeKey,
          key: params.key,
          requestHash: params.requestHash,
          responseStatus: status,
          responseBody: toJsonValue(body),
          expiresAt,
        },
      });
      return { replayed: false, status, body };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await prismaClient.idempotencyKey.findUnique({ where });
    if (winner && winner.expiresAt.getTime() > now.getTime()) {
      return resolveExisting<T>(winner, params.requestHash);
    }
    throw error;
  }
}

export async function cleanupExpiredIdempotencyKeys(
  now: Date = new Date(),
): Promise<number> {
  const result = await getPlatformPrisma().idempotencyKey.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  return result.count;
}
