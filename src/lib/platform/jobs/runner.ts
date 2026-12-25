import { getPlatformPrisma } from "@/lib/platform/db";
import { toJsonValue } from "@/lib/platform/json";
import {
  getRegisteredJobs,
  type JobHandler,
} from "@/lib/platform/jobs/registry";

export type JobRunStatus = "SUCCESS" | "FAILED";

export type JobRunSummary = {
  jobType: string;
  jobRunId: string;
  status: JobRunStatus;
  startedAt: string;
  finishedAt: string;
  stats: unknown;
  error: string | null;
};

export type RunDueJobsSummary = {
  startedAt: string;
  finishedAt: string;
  jobs: JobRunSummary[];
  succeeded: number;
  failed: number;
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

async function executeJob(name: string, handler: JobHandler, now: Date) {
  const startedAt = new Date();
  let status: JobRunStatus = "SUCCESS";
  let error: string | null = null;
  let stats: unknown;
  const prisma = getPlatformPrisma();
  // Serialize execution per job name across concurrent runner invocations so
  // two internal triggers cannot run the same job at the same time. The
  // transaction-scoped advisory lock is released even if the process dies.
  await prisma.$transaction(
    async (tx) => {
      const raw = tx as unknown as { $executeRawUnsafe?: unknown };
      if (typeof raw.$executeRawUnsafe === "function") {
        await tx.$executeRawUnsafe(
          "SELECT pg_advisory_xact_lock(hashtext($1))",
          `job:${name}`,
        );
      }
      try {
        stats = await handler(now);
      } catch (caught) {
        status = "FAILED";
        error = errorMessage(caught);
      }
    },
    { maxWait: 10_000, timeout: 300_000 },
  );
  const finishedAt = new Date();
  const statsValue =
    status === "SUCCESS" && stats !== undefined
      ? toJsonValue(stats)
      : undefined;

  const run = await prisma.jobRun.create({
    data: {
      jobType: name,
      status,
      startedAt,
      finishedAt,
      ...(statsValue !== undefined ? { stats: statsValue } : {}),
      error,
    },
  });

  const summary: JobRunSummary = {
    jobType: name,
    jobRunId: run.id,
    status,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    stats: statsValue === undefined ? null : stats,
    error,
  };
  return summary;
}

/** Runs every registered job once, isolating failures per job. */
export async function runDueJobs(
  now: Date = new Date(),
): Promise<RunDueJobsSummary> {
  const startedAt = new Date();
  const jobs = getRegisteredJobs();
  const summaries: JobRunSummary[] = [];

  for (const job of jobs) {
    summaries.push(await executeJob(job.name, job.handler, now));
  }

  const finishedAt = new Date();
  const failed = summaries.filter((item) => item.status === "FAILED").length;
  return {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    jobs: summaries,
    succeeded: summaries.length - failed,
    failed,
  };
}
