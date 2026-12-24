import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";

export type PayrollMutationOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
};

function splitOptions(
  input?: Prisma.TransactionClient | PayrollMutationOptions,
): PayrollMutationOptions {
  if (!input) return {};
  const candidate = input as PayrollMutationOptions & {
    $queryRaw?: unknown;
    $executeRaw?: unknown;
  };
  if (
    typeof candidate.$queryRaw === "function" ||
    typeof candidate.$executeRaw === "function"
  ) {
    return { tx: input as Prisma.TransactionClient };
  }
  return candidate;
}

/**
 * Runs a payroll mutation inside one transaction. When a caller supplies an
 * idempotencyKey the result is wrapped by withIdempotency (required for
 * money/state-changing commands); tests pass a transaction client directly.
 */
export async function runPayrollMutation<T>(
  actor: ActorContext,
  defaultScopeKey: string,
  payload: unknown,
  rawOptions: Prisma.TransactionClient | PayrollMutationOptions | undefined,
  run: (tx: Prisma.TransactionClient) => Promise<{ status: number; body: T }>,
): Promise<{ status: number; body: T }> {
  const options = splitOptions(rawOptions);
  if (options.tx) return run(options.tx);
  const prisma = getPlatformPrisma();
  if (options.idempotencyKey !== undefined) {
    const key = options.idempotencyKey.trim();
    if (!key) {
      throw domainError("VALIDATION_FAILED", {
        idempotencyKey: "must_not_be_empty",
      });
    }
    const result = await withIdempotency(
      prisma,
      {
        tenantId: actor.tenantId,
        scopeKey: options.scopeKey ?? defaultScopeKey,
        key,
        requestHash: hashRequest(payload),
      },
      run,
    );
    return { status: result.status, body: result.body };
  }
  return prisma.$transaction(run);
}
