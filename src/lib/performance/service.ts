import { logUnexpectedError } from "@/lib/platform/logging";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { dispatchEvents } from "@/lib/platform/outbox";

export type PerformanceCommandOptions = {
  tx?: Prisma.TransactionClient;
  idempotencyKey?: string;
  scopeKey?: string;
};

export function assertPerformanceWritable(actor: ActorContext): void {
  if (actor?.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify performance records.",
    );
  }
}

function splitOptions(
  input?: Prisma.TransactionClient | PerformanceCommandOptions,
): PerformanceCommandOptions {
  if (!input) return {};
  const candidate = input as PerformanceCommandOptions & {
    $queryRaw?: unknown;
    $executeRaw?: unknown;
  };
  if (
    typeof candidate.$queryRaw === "function" ||
    typeof candidate.$executeRaw === "function"
  ) {
    return { tx: input as Prisma.TransactionClient };
  }
  return input as PerformanceCommandOptions;
}

async function dispatchEventsBestEffort(): Promise<void> {
  try {
    await dispatchEvents();
  } catch (error) {
    logUnexpectedError("performance.outbox", error);
  }
}

export async function runPerformanceMutation<T>(
  actor: ActorContext,
  defaultScopeKey: string,
  payload: unknown,
  rawOptions: Prisma.TransactionClient | PerformanceCommandOptions | undefined,
  successStatus: number,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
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
      async (tx) => {
        const body = await run(tx);
        return { status: successStatus, body };
      },
    );
    await dispatchEventsBestEffort();
    return result.body;
  }
  const body = await prisma.$transaction(run);
  await dispatchEventsBestEffort();
  return body;
}
