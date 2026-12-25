import type { Prisma, WorkflowInstance } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  finalizeApprovedInstanceInNewTransaction,
  finalizeApprovedInstanceInTransaction,
} from "@/lib/workflow/completion";
export type WorkflowCompletionRetryOptions = {
  tx?: Prisma.TransactionClient;
  tenantId?: string;
};
export type WorkflowCompletionRetryStats = {
  checked: number;
  completed: number;
  failed: number;
};
function retryActor(instance: WorkflowInstance): ActorContext {
  return {
    userId: instance.requestedBy,
    tenantId: instance.tenantId,
    companyIds: instance.companyId ? [instance.companyId] : [],
    permissions: new Set(),
    scopes: [],
    impersonation: null,
    requestId: "workflow.retryCompletions",
  };
}
/**
 * Retries completion handlers for instances left APPROVED without completedAt
 * after a handler failure. Success moves them to COMPLETED + completedAt.
 */
export async function runWorkflowCompletionRetryJob(
  now: Date = new Date(),
  options: WorkflowCompletionRetryOptions = {},
): Promise<WorkflowCompletionRetryStats> {
  const db: Prisma.TransactionClient = options.tx ?? getPlatformPrisma();
  const candidates = await db.workflowInstance.findMany({
    where: {
      status: "APPROVED",
      completedAt: null,
      ...(options.tenantId ? { tenantId: options.tenantId } : {}),
    },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
  });
  // Only retry instances whose completion handler actually failed. An
  // APPROVED row without a failure marker may be mid-flight between the
  // approval commit and its completion transaction; retrying it would race
  // and duplicate completion side effects/audit rows.
  const instances =
    candidates.length === 0
      ? []
      : await (async () => {
          const failures = await db.auditEvent.findMany({
            where: {
              entityType: "WorkflowInstance",
              action: "WORKFLOW_COMPLETION_FAILED",
              entityId: { in: candidates.map((candidate) => candidate.id) },
              ...(options.tenantId ? { tenantId: options.tenantId } : {}),
            },
            select: { entityId: true },
            distinct: ["entityId"],
          });
          const failedIds = new Set(
            failures.map((failure) => failure.entityId),
          );
          return candidates.filter((candidate) => failedIds.has(candidate.id));
        })();
  const stats: WorkflowCompletionRetryStats = {
    checked: instances.length,
    completed: 0,
    failed: 0,
  };
  for (const instance of instances) {
    const actor = retryActor(instance);
    const result = options.tx
      ? await finalizeApprovedInstanceInTransaction(options.tx, {
          instance,
          actor,
          completedAt: now,
          trustedSystem: true,
        })
      : await finalizeApprovedInstanceInNewTransaction(
          actor,
          instance,
          now,
          true,
        );
    if (result.status === "COMPLETED") stats.completed += 1;
    else stats.failed += 1;
  }
  return stats;
}
