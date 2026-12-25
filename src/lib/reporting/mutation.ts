import type { Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
export type ReportingMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
  requestBody?: unknown;
};
export type ReportingMutationIdentity = {
  tenantId: string;
  userId: string;
  requestId?: string;
};
/**
 * Runs a reporting command inside a caller-supplied transaction (DB tests)
 * or with platform idempotency. Mutating reporting routes require an
 * idempotency key; a missing key outside a transaction is VALIDATION_FAILED.
 */
export async function runReportingMutation<T>(
  identity: ReportingMutationIdentity,
  defaultScopeKey: string,
  payload: unknown,
  options: ReportingMutationOptions | undefined,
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
        requestHash: hashRequest({
          actorUserId: identity.userId,
          payload,
          requestBody: options.requestBody,
        }),
      },
      async (tx) => ({ status: successStatus, body: await run(tx) }),
    );
    return result.body;
  }
  throw domainError("VALIDATION_FAILED", {
    idempotencyKey: "required",
    client_request_id: "required",
  });
}
