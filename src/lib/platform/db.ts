import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

let platformPrisma: PrismaClient | undefined;

/**
 * Prisma client for platform services (audit queries, outbox dispatcher,
 * idempotency cleanup, job runner). It intentionally does not import the
 * `server-only` guarded app client so the same modules can be exercised by
 * unit/integration tests.
 */
export function getPlatformPrisma(): PrismaClient {
  if (!platformPrisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is required for platform services.");
    }
    platformPrisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
      transactionOptions: { maxWait: 10_000, timeout: 20_000 },
    });
  }
  return platformPrisma;
}
