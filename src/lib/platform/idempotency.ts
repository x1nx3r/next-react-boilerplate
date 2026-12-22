import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";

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
  const result: Record<string, unknown> = {};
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

export type IdempotencyHandlerResponse<T> = {
  status: number;
  body: T;
};

export type IdempotencyHandler<T> = (
  tx: Prisma.TransactionClient,
) => Promise<IdempotencyHandlerResponse<T>> | IdempotencyHandlerResponse<T>;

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

function validateParams(params: IdempotencyParams): number {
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

export async function withIdempotency<T>(
  prismaClient: PrismaClient,
  params: IdempotencyParams,
  handler: IdempotencyHandler<T>,
): Promise<IdempotencyResult<T>> {
  const ttlHours = validateParams(params);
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
      const current = await tx.idempotencyKey.findUnique({ where });
      if (current) {
        if (current.expiresAt.getTime() > now.getTime()) {
          return resolveExisting<T>(current, params.requestHash);
        }
        await tx.idempotencyKey.delete({ where: { id: current.id } });
      }

      const response = await handler(tx);
      const status = response.status ?? 200;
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
  const result = await prisma.idempotencyKey.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  return result.count;
}
