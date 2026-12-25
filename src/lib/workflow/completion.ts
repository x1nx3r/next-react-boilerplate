import { WorkflowType } from "@/generated/prisma/client";
import type { Prisma, WorkflowInstance } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { handleAttendanceCorrectionCompletion } from "@/lib/attendance/correction-completion";
import { applyLeaveApproval } from "@/lib/attendance/leave-request-completion";
import { applyDevelopmentPlanFromCompletion } from "@/lib/performance/development";
import { applyPayrollAdjustmentCompletion } from "@/lib/payroll/adjustment-completion";
import { applyEmploymentEventFromCompletion } from "@/lib/people/employment-event-apply";
import { applyVacancyPublishFromCompletion } from "@/lib/hiring/workflow-completion";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
export type CompletionHandlerContext = {
  instance: WorkflowInstance;
  actor: ActorContext;
  tenantId: string;
  companyId: string | null;
  payload: unknown;
  completedAt: Date;
  /** True only for the trusted internal retry job path. */
  trustedSystem: boolean;
};
export type CompletionHandler = (
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
) => Promise<void> | void;
const handlers = new Map<WorkflowType, CompletionHandler>();
/** Registers the completion handler run when a workflow type is approved. */
export function registerCompletionHandler(
  type: WorkflowType,
  handler: CompletionHandler,
): void {
  if (typeof handler !== "function") {
    throw new Error("Completion handler must be a function.");
  }
  handlers.set(type, handler);
}
export function getCompletionHandler(
  type: WorkflowType,
): CompletionHandler | undefined {
  return handlers.get(type);
}
function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 500);
}
/**
 * Default handler registered for every workflow type at module load. It
 * records a completion audit row so the completion phase has an observable
 * domain step before downstream modules register their real handlers.
 */
async function defaultCompletionHandler(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  await writeAudit(tx, {
    ctx: context.actor,
    tenantId: context.tenantId,
    companyId: context.companyId,
    action: "WORKFLOW_COMPLETED",
    entityType: "WorkflowInstance",
    entityId: context.instance.id,
    after: {
      type: context.instance.type,
      entityType: context.instance.entityType,
      entityId: context.instance.entityId,
      status: "APPROVED",
      handler: "default",
    },
  });
}
for (const type of Object.values(WorkflowType)) {
  registerCompletionHandler(type, defaultCompletionHandler);
}
registerCompletionHandler(
  WorkflowType.EMPLOYMENT_EVENT,
  applyEmploymentEventFromCompletion,
);
registerCompletionHandler(
  WorkflowType.PAYROLL_ADJUSTMENT,
  applyPayrollAdjustmentCompletion,
);
registerCompletionHandler(
  WorkflowType.DEVELOPMENT_PLAN,
  applyDevelopmentPlanFromCompletion,
);
registerCompletionHandler(
  WorkflowType.ATTENDANCE_CORRECTION,
  handleAttendanceCorrectionCompletion,
);
registerCompletionHandler(WorkflowType.LEAVE_REQUEST, applyLeaveApproval);
registerCompletionHandler(
  WorkflowType.VACANCY_PUBLISH,
  applyVacancyPublishFromCompletion,
);

async function lockInstance(
  db: Prisma.TransactionClient,
  instanceId: string,
): Promise<void> {
  const raw = db as unknown as { $queryRawUnsafe?: unknown };
  if (typeof raw.$queryRawUnsafe !== "function") return;
  await db.$queryRawUnsafe(
    "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
    "workflow_instance",
    instanceId,
  );
}
/**
 * Serializes workflow commands for one instance. Act, cancel and completion
 * all take this transaction-scoped lock so state checks and side effects
 * cannot interleave.
 */
export async function lockWorkflowInstanceForUpdate(
  db: Prisma.TransactionClient,
  instanceId: string,
): Promise<void> {
  await lockInstance(db, instanceId);
}

async function invokeCompletionHandler(
  tx: Prisma.TransactionClient,
  instance: WorkflowInstance,
  actor: ActorContext,
  completedAt: Date,
  trustedSystem: boolean,
): Promise<boolean> {
  const handler = getCompletionHandler(instance.type);
  if (!handler) return false;
  const context: CompletionHandlerContext = {
    instance,
    actor,
    tenantId: instance.tenantId,
    companyId: instance.companyId,
    payload: instance.payload ?? null,
    completedAt,
    trustedSystem,
  };
  await handler(tx, context);
  return true;
}
async function recordCompletionFailure(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  instance: WorkflowInstance,
  error: unknown,
): Promise<void> {
  await writeAudit(db, {
    ctx: actor,
    tenantId: instance.tenantId,
    companyId: instance.companyId,
    action: "WORKFLOW_COMPLETION_FAILED",
    entityType: "WorkflowInstance",
    entityId: instance.id,
    after: {
      type: instance.type,
      status: "APPROVED",
      error: errorMessage(error),
      retryable: true,
    },
    reason: "completion_handler_failed",
  });
}
async function runCompletionAndComplete(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  instance: WorkflowInstance,
  completedAt: Date,
  trustedSystem: boolean,
): Promise<WorkflowInstance> {
  await lockInstance(db, instance.id);
  const current = await db.workflowInstance.findUnique({
    where: { id: instance.id },
  });
  if (!current) {
    throw domainError("NOT_FOUND");
  }
  // A retry or a concurrent cancel may have already finished this instance.
  // Never run the completion handler twice or overwrite a terminal state.
  if (current.status !== "APPROVED") {
    return current;
  }
  await invokeCompletionHandler(db, current, actor, completedAt, trustedSystem);
  const updated = await db.workflowInstance.updateMany({
    where: { id: current.id, status: "APPROVED" },
    data: { status: "COMPLETED", completedAt },
  });
  if (updated.count !== 1) {
    throw domainError("CONFLICT_STATE", { instanceId: "not_approved" });
  }
  const completed = await db.workflowInstance.findUniqueOrThrow({
    where: { id: current.id },
  });
  await db.approvalAction.create({
    data: {
      tenantId: completed.tenantId,
      instanceId: completed.id,
      taskId: null,
      actorUserId: actor.userId,
      action: "COMPLETE",
      metadata: toJsonValue({
        from: "APPROVED",
        to: "COMPLETED",
        type: completed.type,
      }),
    },
  });
  await writeAudit(db, {
    ctx: actor,
    tenantId: completed.tenantId,
    companyId: completed.companyId,
    action: "WORKFLOW_TRANSITIONED",
    entityType: "WorkflowInstance",
    entityId: completed.id,
    before: { status: "APPROVED" },
    after: {
      status: "COMPLETED",
      action: "COMPLETE",
      type: completed.type,
    },
  });
  return completed;
}
/**
 * Runs the completion handler and moves an APPROVED instance to COMPLETED
 * inside the caller's transaction. A handler failure rolls back to a
 * savepoint so only the failure audit remains and the instance stays APPROVED.
 */
export async function finalizeApprovedInstanceInTransaction(
  db: Prisma.TransactionClient,
  input: {
    instance: WorkflowInstance;
    actor: ActorContext;
    completedAt: Date;
    trustedSystem?: boolean;
  },
): Promise<WorkflowInstance> {
  await db.$executeRawUnsafe("SAVEPOINT workflow_completion");
  try {
    const completed = await runCompletionAndComplete(
      db,
      input.actor,
      input.instance,
      input.completedAt,
      input.trustedSystem ?? false,
    );
    await db.$executeRawUnsafe("RELEASE SAVEPOINT workflow_completion");
    return completed;
  } catch (error) {
    await db.$executeRawUnsafe("ROLLBACK TO SAVEPOINT workflow_completion");
    await recordCompletionFailure(db, input.actor, input.instance, error);
    return input.instance;
  }
}
/**
 * Runs the completion handler in its own transaction after the APPROVED
 * state committed. On failure the handler transaction is rolled back, the
 * instance stays APPROVED, and a retryable failure marker is audited.
 */
export async function finalizeApprovedInstanceInNewTransaction(
  actor: ActorContext,
  instance: WorkflowInstance,
  completedAt: Date = new Date(),
  trustedSystem = false,
): Promise<WorkflowInstance> {
  const prisma = getPlatformPrisma();
  try {
    return await prisma.$transaction(async (tx) =>
      runCompletionAndComplete(tx, actor, instance, completedAt, trustedSystem),
    );
  } catch (error) {
    await prisma.$transaction(async (tx) => {
      await recordCompletionFailure(tx, actor, instance, error);
    });
    return instance;
  }
}
