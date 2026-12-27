import type {
  Prisma,
  WorkflowInstance,
  WorkflowStatus,
  WorkflowType,
} from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { syncLeaveRequestWorkflowOutcome } from "@/lib/attendance/leave-request-completion";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { resolveActorEmployeeId, type ScopeDb } from "@/lib/identity/scope";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { hashRequest, withIdempotency } from "@/lib/platform/idempotency";
import { toJsonValue } from "@/lib/platform/json";
import {
  syncAttendanceCorrectionWorkflowOutcome,
  syncAttendanceCorrectionWorkflowResubmitted,
} from "@/lib/attendance/correction-workflow-sync";
import { syncPayrollAdjustmentWorkflowOutcome } from "@/lib/payroll/adjustment-completion";
import { syncDevelopmentPlanWorkflowOutcome } from "@/lib/performance/development";
import { syncEmploymentEventWorkflowOutcome } from "@/lib/people/employment-event-apply";
import { resolveStepApprovers } from "@/lib/workflow/approvers";
import {
  finalizeApprovedInstanceInNewTransaction,
  finalizeApprovedInstanceInTransaction,
  lockWorkflowInstanceForUpdate,
} from "@/lib/workflow/completion";
import {
  getActiveDefinition,
  isWorkflowType,
  parseWorkflowDefinitionConfig,
  type WorkflowDefinitionConfig,
  type WorkflowStepConfig,
} from "@/lib/workflow/definitions";
import { findActiveDelegation } from "@/lib/workflow/delegation";
import {
  assertWorkflowWritable,
  requireWorkflowActor,
  workflowError,
} from "@/lib/workflow/errors";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const IDEMPOTENCY_TTL_MS = 24 * HOUR_MS;
const FORCE_CLOSE_STALE_DAYS = 30;
export type WorkflowAction = "APPROVE" | "REJECT" | "RETURN";
export type StartWorkflowInput = {
  type: string;
  entityType: string;
  entityId: string;
  payload?: unknown;
  companyId?: string | null;
  /** Employee the workflow is about when it differs from the actor. */
  requesterEmployeeId?: string | null;
};
export type StartWorkflowOptions = {
  idempotencyKey?: string;
  scopeKey?: string;
  tx?: Prisma.TransactionClient;
  now?: Date;
  /** Enforced by HTTP routes so leave workflows cannot bypass leave gates. */
  enforceLeaveGate?: boolean;
};
export type WorkflowCommandOptions = {
  tx?: Prisma.TransactionClient;
  now?: Date;
  /** Enforced by HTTP routes so leave workflows cannot bypass leave gates. */
  enforceLeaveGate?: boolean;
};
export type ActOptions = WorkflowCommandOptions & { instanceId?: string };
export type ForceCloseWorkflowOptions = WorkflowCommandOptions & {
  /** Minimum age in days before an instance may be force-closed. */
  minStaleDays?: number;
};
export type SerializedWorkflowInstance = {
  id: string;
  tenantId: string;
  companyId: string | null;
  definitionId: string | null;
  type: WorkflowType;
  entityType: string;
  entityId: string;
  status: WorkflowStatus;
  payload: unknown;
  currentStep: string | null;
  iteration: number;
  requestedBy: string;
  startedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
};
type CompletionOutcome = {
  instance: WorkflowInstance;
  needsCompletion: boolean;
};
function payloadEmployeeId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const value = (payload as Record<string, unknown>).employeeId;
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}
function serializeInstance(row: WorkflowInstance): SerializedWorkflowInstance {
  return {
    id: row.id,
    tenantId: row.tenantId,
    companyId: row.companyId,
    definitionId: row.definitionId,
    type: row.type,
    entityType: row.entityType,
    entityId: row.entityId,
    status: row.status,
    payload: row.payload ?? null,
    currentStep: row.currentStep,
    iteration: row.iteration,
    requestedBy: row.requestedBy,
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
  };
}
async function runInTransaction<T>(
  tx: Prisma.TransactionClient | undefined,
  run: (db: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (tx) return run(tx);
  return getPlatformPrisma().$transaction(run);
}
async function auditTransition(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  instance: WorkflowInstance,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  reason?: string | null,
): Promise<void> {
  await writeAudit(db, {
    ctx: actor,
    tenantId: instance.tenantId,
    companyId: instance.companyId,
    action: "WORKFLOW_TRANSITIONED",
    entityType: "WorkflowInstance",
    entityId: instance.id,
    before,
    after,
    reason: reason ?? null,
  });
}
async function executeAndFinalizeInTransaction(
  db: Prisma.TransactionClient,
  execute: (db: Prisma.TransactionClient) => Promise<CompletionOutcome>,
  actor: ActorContext,
  completedAt: Date,
): Promise<SerializedWorkflowInstance> {
  const outcome = await execute(db);
  if (!outcome.needsCompletion) return serializeInstance(outcome.instance);
  const finalInstance = await finalizeApprovedInstanceInTransaction(db, {
    instance: outcome.instance,
    actor,
    completedAt,
  });
  return serializeInstance(finalInstance);
}
async function runWithCompletion(
  execute: (db: Prisma.TransactionClient) => Promise<CompletionOutcome>,
  options: {
    actor: ActorContext;
    now: Date;
    tx?: Prisma.TransactionClient;
  },
): Promise<SerializedWorkflowInstance> {
  if (options.tx) {
    return executeAndFinalizeInTransaction(
      options.tx,
      execute,
      options.actor,
      options.now,
    );
  }
  const outcome = await getPlatformPrisma().$transaction(execute);
  if (!outcome.needsCompletion) return serializeInstance(outcome.instance);
  const finalInstance = await finalizeApprovedInstanceInNewTransaction(
    options.actor,
    outcome.instance,
    options.now,
  );
  return serializeInstance(finalInstance);
}
async function createStepTasks(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    instanceId: string;
    step: WorkflowStepConfig;
    stepIndex: number;
    approvers: readonly string[];
    now: Date;
  },
): Promise<void> {
  const dueAt = input.step.slaHours
    ? new Date(input.now.getTime() + input.step.slaHours * HOUR_MS)
    : null;
  const assigneeRoleCode =
    input.step.approverSource === "ROLE" ? (input.step.roleCode ?? null) : null;
  const assignees =
    input.step.mode === "SEQUENTIAL"
      ? input.approvers.slice(0, 1)
      : input.approvers;
  for (const assigneeUserId of assignees) {
    await db.workflowTask.create({
      data: {
        tenantId: input.tenantId,
        instanceId: input.instanceId,
        stepKey: input.step.key,
        stepIndex: input.stepIndex,
        status: "PENDING",
        assigneeUserId,
        assigneeRoleCode,
        dueAt,
      },
    });
  }
}
async function closeRemainingTasks(
  db: Prisma.TransactionClient,
  instanceId: string,
  options: { stepKey: string; stepMode: WorkflowStepConfig["mode"] },
): Promise<void> {
  const pending = await db.workflowTask.findMany({
    where: { instanceId, status: "PENDING" },
    select: { id: true, stepKey: true },
  });
  const sameStepIds = pending
    .filter((task) => task.stepKey === options.stepKey)
    .map((task) => task.id);
  const otherIds = pending
    .filter((task) => task.stepKey !== options.stepKey)
    .map((task) => task.id);
  if (sameStepIds.length > 0) {
    await db.workflowTask.updateMany({
      where: { id: { in: sameStepIds }, status: "PENDING" },
      data: {
        status: options.stepMode === "SEQUENTIAL" ? "SKIPPED" : "CANCELLED",
      },
    });
  }
  if (otherIds.length > 0) {
    await db.workflowTask.updateMany({
      where: { id: { in: otherIds }, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
  }
}
export async function startWorkflow(
  actor: ActorContext,
  input: StartWorkflowInput,
  options: StartWorkflowOptions = {},
): Promise<SerializedWorkflowInstance> {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  if (!isWorkflowType(input?.type)) {
    throw workflowError("WORKFLOW_TYPE_UNDEFINED", 422, { type: "undefined" });
  }
  const type = input.type;
  const entityType =
    typeof input.entityType === "string" ? input.entityType.trim() : "";
  const entityId =
    typeof input.entityId === "string" ? input.entityId.trim() : "";
  const fields: Record<string, string> = {};
  if (!entityType) fields.entityType = "must_not_be_empty";
  if (!entityId) fields.entityId = "must_not_be_empty";
  if (Object.keys(fields).length > 0) {
    throw domainError("VALIDATION_FAILED", fields);
  }
  const now = options.now ?? new Date();
  const companyId = input.companyId ?? null;
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<CompletionOutcome> => {
    const definition = await getActiveDefinition(
      type,
      actor.tenantId,
      db,
      companyId,
    );
    if (!definition) {
      throw workflowError("WORKFLOW_TYPE_UNDEFINED", 422, {
        type: "undefined",
      });
    }
    if (companyId) {
      const company = await db.company.findFirst({
        where: { id: companyId, tenantId: actor.tenantId },
        select: { id: true },
      });
      if (!company) {
        throw domainError("VALIDATION_FAILED", {
          companyId: "not_found",
        });
      }
      if (!(actor.companyIds ?? []).includes(company.id)) {
        throw workflowError(
          "FORBIDDEN_SCOPE",
          403,
          { companyId: "outside_scope" },
          "Resource is outside the actor's company scope",
        );
      }
    }
    let hasLeaveRequestEntity = false;
    if (type === "LEAVE_REQUEST") {
      if (entityType !== "LeaveRequest") {
        throw domainError("VALIDATION_FAILED", {
          entityType: "invalid_for_leave_request",
        });
      }
      if (entityType === "LeaveRequest") {
        const leaveRequest = await db.leaveRequest.findUnique({
          where: { id: entityId },
          select: {
            tenantId: true,
            requestedBy: true,
            workflowInstanceId: true,
          },
        });
        if (leaveRequest) {
          hasLeaveRequestEntity = true;
          if (leaveRequest.tenantId !== actor.tenantId) {
            throw domainError("TENANT_SCOPE_VIOLATION");
          }
          if (leaveRequest.workflowInstanceId) {
            throw workflowError(
              "CONFLICT_STATE",
              409,
              { workflow: "already_started" },
              "Leave request already has a workflow instance.",
            );
          }
          const resource = { tenantId: actor.tenantId, companyId };
          const allowed =
            (leaveRequest.requestedBy === actor.userId &&
              can(actor, "hris.leave.request", { tenantId: actor.tenantId })) ||
            can(actor, "hris.leave.override", resource);
          if (!allowed) {
            throw workflowError(
              "FORBIDDEN_SCOPE",
              403,
              undefined,
              "Not allowed to start a leave workflow.",
            );
          }
        } else if (options.enforceLeaveGate) {
          const allowed =
            can(actor, "hris.leave.request", { tenantId: actor.tenantId }) ||
            can(actor, "hris.leave.override", {
              tenantId: actor.tenantId,
              companyId,
            });
          if (!allowed) {
            throw workflowError(
              "FORBIDDEN_SCOPE",
              403,
              undefined,
              "Not allowed to start a leave workflow.",
            );
          }
          throw domainError("NOT_FOUND");
        }
      } else if (options.enforceLeaveGate) {
        const allowed =
          can(actor, "hris.leave.request", { tenantId: actor.tenantId }) ||
          can(actor, "hris.leave.override", {
            tenantId: actor.tenantId,
            companyId,
          });
        if (!allowed) {
          throw workflowError(
            "FORBIDDEN_SCOPE",
            403,
            undefined,
            "Not allowed to start a leave workflow.",
          );
        }
      }
    }
    const parsedConfig = parseWorkflowDefinitionConfig(definition.config);
    const config: WorkflowDefinitionConfig =
      type === "LEAVE_REQUEST" && hasLeaveRequestEntity
        ? { ...parsedConfig, allowSelfApproval: false }
        : parsedConfig;
    const created = await db.workflowInstance.create({
      data: {
        tenantId: actor.tenantId,
        companyId,
        definitionId: definition.id,
        type,
        entityType,
        entityId,
        status: "SUBMITTED",
        payload: toJsonValue(input.payload ?? null),
        currentStep: null,
        iteration: 0,
        requestedBy: actor.userId,
        startedAt: now,
      },
    });
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: created.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "SUBMIT",
        metadata: toJsonValue({
          entityType,
          entityId,
          definitionId: definition.id,
          definitionVersion: definition.version,
        }),
      },
    });
    if (config.steps.length === 0) {
      const approved = await db.workflowInstance.update({
        where: { id: created.id },
        data: { status: "APPROVED" },
      });
      await db.approvalAction.create({
        data: {
          tenantId: actor.tenantId,
          instanceId: created.id,
          taskId: null,
          actorUserId: actor.userId,
          action: "COMPLETE",
          metadata: toJsonValue({
            from: "SUBMITTED",
            to: "APPROVED",
            auto: true,
          }),
        },
      });
      await auditTransition(
        db,
        actor,
        approved,
        { status: "SUBMITTED" },
        {
          status: "APPROVED",
          currentStep: null,
          type,
          entityType,
          entityId,
          action: "COMPLETE",
          auto: true,
        },
      );
      return { instance: approved, needsCompletion: true };
    }
    const firstStep = config.steps[0];
    const approvers = await resolveStepApprovers(db, {
      tenantId: actor.tenantId,
      requesterUserId: actor.userId,
      requesterEmployeeId:
        input.requesterEmployeeId ?? payloadEmployeeId(input.payload),
      companyId,
      step: firstStep,
      allowSelfApproval: config.allowSelfApproval,
      now,
    });
    if (approvers.length === 0) {
      throw workflowError("VALIDATION_FAILED", 422, { approver: "none" });
    }
    await createStepTasks(db, {
      tenantId: actor.tenantId,
      instanceId: created.id,
      step: firstStep,
      stepIndex: 0,
      approvers,
      now,
    });
    const current = await db.workflowInstance.update({
      where: { id: created.id },
      data: { status: "IN_REVIEW", currentStep: firstStep.key },
    });
    await auditTransition(
      db,
      actor,
      current,
      { status: "SUBMITTED" },
      {
        status: current.status,
        currentStep: current.currentStep,
        type,
        entityType,
        entityId,
      },
    );
    return { instance: current, needsCompletion: false };
  };
  const idempotencyKey = options.idempotencyKey?.trim();
  if (!idempotencyKey) {
    return runWithCompletion(execute, {
      actor,
      now,
      tx: options.tx,
    });
  }
  const scopeKey = options.scopeKey ?? "workflow.start";
  const requestHash = hashRequest({ actorUserId: actor.userId, input });
  if (options.tx) {
    const where = {
      tenantId_scopeKey_key: {
        tenantId: actor.tenantId,
        scopeKey,
        key: idempotencyKey,
      },
    };
    const tx = options.tx;
    const lockTx = tx as unknown as { $executeRawUnsafe?: unknown };
    if (typeof lockTx.$executeRawUnsafe === "function") {
      await tx.$executeRawUnsafe(
        "SELECT pg_advisory_xact_lock(hashtext($1))",
        `idempotency:${actor.tenantId}:${scopeKey}:${idempotencyKey}`,
      );
    }
    const existing = await tx.idempotencyKey.findUnique({ where });
    if (existing && existing.expiresAt.getTime() > now.getTime()) {
      if (existing.requestHash !== requestHash) {
        throw domainError("IDEMPOTENCY_CONFLICT");
      }
      return existing.responseBody as SerializedWorkflowInstance;
    }
    if (existing) {
      await tx.idempotencyKey.delete({ where: { id: existing.id } });
    }
    const started = await executeAndFinalizeInTransaction(
      tx,
      execute,
      actor,
      now,
    );
    await tx.idempotencyKey.create({
      data: {
        tenantId: actor.tenantId,
        scopeKey,
        key: idempotencyKey,
        requestHash,
        responseStatus: 201,
        responseBody: toJsonValue(started),
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
      },
    });
    return started;
  }
  const result = await withIdempotency(
    getPlatformPrisma(),
    {
      tenantId: actor.tenantId,
      scopeKey,
      key: idempotencyKey,
      requestHash,
    },
    async (tx) => ({
      status: 201,
      body: await executeAndFinalizeInTransaction(tx, execute, actor, now),
    }),
  );
  return result.body;
}
export async function act(
  actor: ActorContext,
  taskId: string,
  action: WorkflowAction,
  comment?: string,
  options: ActOptions = {},
): Promise<SerializedWorkflowInstance> {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  if (action !== "APPROVE" && action !== "REJECT" && action !== "RETURN") {
    throw domainError("VALIDATION_FAILED", { action: "invalid_action" });
  }
  const commentText =
    typeof comment === "string" && comment.trim().length > 0
      ? comment.trim()
      : null;
  if ((action === "REJECT" || action === "RETURN") && !commentText) {
    throw workflowError("COMMENT_REQUIRED", 422, {
      comment: "comment_required",
    });
  }
  const now = options.now ?? new Date();
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<CompletionOutcome> => {
    const taskRef = await db.workflowTask.findFirst({
      where: { id: taskId, tenantId: actor.tenantId },
      select: { instanceId: true },
    });
    if (!taskRef) {
      throw domainError("NOT_FOUND");
    }
    if (options.instanceId && taskRef.instanceId !== options.instanceId) {
      throw domainError("NOT_FOUND");
    }
    // Serialize decisions per workflow instance so concurrent approvals cannot
    // both act on the same PENDING task.
    await db.$queryRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))::text",
      "workflow_instance",
      taskRef.instanceId,
    );
    const task = await db.workflowTask.findFirst({
      where: { id: taskId, tenantId: actor.tenantId },
      include: { instance: true },
    });
    if (!task) {
      throw domainError("NOT_FOUND");
    }
    if (options.instanceId && task.instanceId !== options.instanceId) {
      throw domainError("NOT_FOUND");
    }
    const instance = task.instance;
    if (task.status !== "PENDING" || instance.status !== "IN_REVIEW") {
      throw domainError("CONFLICT_STATE");
    }
    if (
      instance.type === "ATTENDANCE_CORRECTION" &&
      !can(actor, "hris.attendance.correction.approve", {
        tenantId: instance.tenantId,
        companyId: instance.companyId,
      })
    ) {
      throw workflowError(
        "FORBIDDEN_SCOPE",
        403,
        undefined,
        "Missing permission: hris.attendance.correction.approve.",
      );
    }
    if (
      instance.type === "LEAVE_REQUEST" &&
      instance.entityType !== "LeaveRequest"
    ) {
      throw domainError("VALIDATION_FAILED", {
        entityType: "invalid_for_leave_request",
      });
    }
    const leaveRequestRow =
      instance.type === "LEAVE_REQUEST"
        ? await db.leaveRequest.findFirst({
            where: { id: instance.entityId, tenantId: instance.tenantId },
            select: { employeeId: true },
          })
        : null;
    const definition = instance.definitionId
      ? await db.workflowDefinition.findUnique({
          where: { id: instance.definitionId },
        })
      : null;
    const parsedConfig: WorkflowDefinitionConfig = definition
      ? parseWorkflowDefinitionConfig(definition.config)
      : { steps: [], allowSelfApproval: false };
    const config: WorkflowDefinitionConfig =
      instance.type === "LEAVE_REQUEST" && leaveRequestRow !== null
        ? { ...parsedConfig, allowSelfApproval: false }
        : parsedConfig;
    const stepConfig: WorkflowStepConfig = config.steps.find(
      (step) => step.key === task.stepKey,
    ) ?? {
      key: task.stepKey,
      mode: "SEQUENTIAL",
      approverSource: "MANAGER",
      assigneeStrategy: "ANY",
    };
    if (!task.assigneeUserId) {
      throw workflowError(
        "FORBIDDEN_SCOPE",
        403,
        undefined,
        "Task has no assignee.",
      );
    }
    let delegatedFromUserId: string | null = null;
    if (task.assigneeUserId !== actor.userId) {
      const delegationId = await findActiveDelegation(db, {
        tenantId: actor.tenantId,
        delegatorUserId: task.assigneeUserId,
        delegateUserId: actor.userId,
        now,
      });
      if (!delegationId) {
        throw workflowError(
          "FORBIDDEN_SCOPE",
          403,
          undefined,
          "Task is not assigned to the actor.",
        );
      }
      delegatedFromUserId = task.assigneeUserId;
    }
    if (actor.userId === instance.requestedBy && !config.allowSelfApproval) {
      throw workflowError("SELF_APPROVAL_FORBIDDEN", 403);
    }
    if (instance.type === "LEAVE_REQUEST") {
      const leaveRequest = leaveRequestRow;
      if (leaveRequest || options.enforceLeaveGate) {
        const resource = {
          tenantId: instance.tenantId,
          companyId: instance.companyId,
        };
        if (!can(actor, "hris.leave.approve", resource)) {
          throw workflowError(
            "FORBIDDEN_SCOPE",
            403,
            undefined,
            "Missing permission: hris.leave.approve",
          );
        }
        if (leaveRequest) {
          const actorEmployeeId = await resolveActorEmployeeId(
            actor,
            db as unknown as ScopeDb,
          );
          if (actorEmployeeId && actorEmployeeId === leaveRequest.employeeId) {
            throw workflowError("SELF_APPROVAL_FORBIDDEN", 403);
          }
          if (action === "APPROVE") {
            const previousApproval = await db.approvalAction.findFirst({
              where: {
                instanceId: instance.id,
                actorUserId: actor.userId,
                action: "APPROVE",
              },
              select: { id: true },
            });
            if (previousApproval) {
              throw workflowError(
                "CONFLICT_STATE",
                409,
                { approver: "distinct_actor_required" },
                "The same actor cannot approve two leave tiers.",
              );
            }
          }
        } else if (
          options.enforceLeaveGate &&
          instance.entityType === "LeaveRequest"
        ) {
          throw domainError("NOT_FOUND");
        }
      }
    }
    const claim = await db.workflowTask.updateMany({
      where: { id: task.id, status: "PENDING" },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completedByUserId: actor.userId,
        action,
        comment: commentText,
        delegatedFromUserId,
      },
    });
    if (claim.count !== 1) {
      throw domainError("CONFLICT_STATE");
    }
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: task.id,
        actorUserId: actor.userId,
        action,
        comment: commentText,
        delegatedFromUserId,
        metadata: toJsonValue({
          stepKey: task.stepKey,
          stepIndex: task.stepIndex,
        }),
      },
    });
    if (action === "REJECT") {
      await closeRemainingTasks(db, instance.id, {
        stepKey: task.stepKey,
        stepMode: stepConfig.mode,
      });
      const rejected = await db.workflowInstance.update({
        where: { id: instance.id },
        data: { status: "REJECTED" },
      });
      await auditTransition(
        db,
        actor,
        rejected,
        { status: instance.status, currentStep: instance.currentStep },
        {
          status: "REJECTED",
          action: "REJECT",
          taskId: task.id,
          stepKey: task.stepKey,
          delegatedFromUserId,
        },
      );
      await syncEmploymentEventWorkflowOutcome(db, {
        instance: rejected,
        actor,
        outcome: "REJECTED",
        reason: commentText,
      });
      await syncPayrollAdjustmentWorkflowOutcome(db, {
        instance: rejected,
        actor,
        outcome: "REJECTED",
        reason: commentText,
      });
      await syncDevelopmentPlanWorkflowOutcome(db, {
        instance: rejected,
        actor,
        outcome: "REJECTED",
        reason: commentText,
      });
      await syncAttendanceCorrectionWorkflowOutcome(db, {
        instance: rejected,
        actor,
        outcome: "REJECTED",
        reason: commentText,
        decidedAt: now,
      });
      await syncLeaveRequestWorkflowOutcome(db, {
        instance: rejected,
        actor,
        outcome: "REJECTED",
        reason: commentText,
      });
      return { instance: rejected, needsCompletion: false };
    }
    if (action === "RETURN") {
      await closeRemainingTasks(db, instance.id, {
        stepKey: task.stepKey,
        stepMode: stepConfig.mode,
      });
      const returned = await db.workflowInstance.update({
        where: { id: instance.id },
        data: { status: "RETURNED" },
      });
      await auditTransition(
        db,
        actor,
        returned,
        { status: instance.status, currentStep: instance.currentStep },
        {
          status: "RETURNED",
          action: "RETURN",
          taskId: task.id,
          stepKey: task.stepKey,
          delegatedFromUserId,
        },
      );
      await syncAttendanceCorrectionWorkflowOutcome(db, {
        instance: returned,
        actor,
        outcome: "RETURNED",
        reason: commentText,
        decidedAt: now,
      });
      await syncLeaveRequestWorkflowOutcome(db, {
        instance: returned,
        actor,
        outcome: "RETURNED",
        reason: commentText,
      });
      return { instance: returned, needsCompletion: false };
    }
    if (stepConfig.mode === "SEQUENTIAL") {
      await db.workflowTask.updateMany({
        where: {
          instanceId: instance.id,
          stepKey: task.stepKey,
          status: "PENDING",
        },
        data: { status: "SKIPPED" },
      });
    } else {
      const remaining = await db.workflowTask.count({
        where: {
          instanceId: instance.id,
          stepKey: task.stepKey,
          status: "PENDING",
        },
      });
      if (remaining > 0) {
        await auditTransition(
          db,
          actor,
          instance,
          { status: instance.status, currentStep: instance.currentStep },
          {
            status: instance.status,
            currentStep: instance.currentStep,
            action: "APPROVE",
            taskId: task.id,
            stepKey: task.stepKey,
            remaining,
            delegatedFromUserId,
          },
        );
        return { instance, needsCompletion: false };
      }
    }
    const stepIndexInConfig = config.steps.findIndex(
      (step) => step.key === task.stepKey,
    );
    const resolvedIndex =
      stepIndexInConfig >= 0 ? stepIndexInConfig : task.stepIndex;
    const nextStep = config.steps[resolvedIndex + 1];
    if (nextStep) {
      const approvers = await resolveStepApprovers(db, {
        tenantId: actor.tenantId,
        requesterUserId: instance.requestedBy,
        requesterEmployeeId: payloadEmployeeId(instance.payload),
        companyId: instance.companyId,
        step: nextStep,
        allowSelfApproval: config.allowSelfApproval,
        now,
      });
      if (approvers.length === 0) {
        throw workflowError("VALIDATION_FAILED", 422, { approver: "none" });
      }
      await createStepTasks(db, {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        step: nextStep,
        stepIndex: resolvedIndex + 1,
        approvers,
        now,
      });
      const advanced = await db.workflowInstance.update({
        where: { id: instance.id },
        data: { status: "IN_REVIEW", currentStep: nextStep.key },
      });
      await auditTransition(
        db,
        actor,
        advanced,
        { status: instance.status, currentStep: instance.currentStep },
        {
          status: "IN_REVIEW",
          currentStep: nextStep.key,
          action: "APPROVE",
          taskId: task.id,
          stepKey: task.stepKey,
          nextStepKey: nextStep.key,
          delegatedFromUserId,
        },
      );
      return { instance: advanced, needsCompletion: false };
    }
    const approved = await db.workflowInstance.update({
      where: { id: instance.id },
      data: { status: "APPROVED" },
    });
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "COMPLETE",
        delegatedFromUserId,
        metadata: toJsonValue({
          from: "IN_REVIEW",
          to: "APPROVED",
          stepKey: task.stepKey,
        }),
      },
    });
    await auditTransition(
      db,
      actor,
      approved,
      { status: instance.status, currentStep: instance.currentStep },
      {
        status: "APPROVED",
        currentStep: task.stepKey,
        action: "APPROVE",
        taskId: task.id,
        stepKey: task.stepKey,
        delegatedFromUserId,
      },
    );
    return { instance: approved, needsCompletion: true };
  };
  return runWithCompletion(execute, {
    actor,
    now,
    tx: options.tx,
  });
}
export async function resubmit(
  actor: ActorContext,
  instanceId: string,
  payloadRevision?: unknown,
  options: WorkflowCommandOptions = {},
): Promise<SerializedWorkflowInstance> {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  const now = options.now ?? new Date();
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<CompletionOutcome> => {
    const instance = await db.workflowInstance.findFirst({
      where: { id: instanceId, tenantId: actor.tenantId },
    });
    if (!instance) throw domainError("NOT_FOUND");
    if (instance.requestedBy !== actor.userId) {
      throw workflowError(
        "FORBIDDEN_SCOPE",
        403,
        undefined,
        "Only the requester can resubmit a returned workflow.",
      );
    }
    if (instance.status !== "RETURNED") {
      throw domainError("CONFLICT_STATE");
    }
    const definition = instance.definitionId
      ? await db.workflowDefinition.findUnique({
          where: { id: instance.definitionId },
        })
      : null;
    const activeDefinition =
      definition ??
      (await getActiveDefinition(instance.type, actor.tenantId, db));
    if (!activeDefinition) {
      throw workflowError("WORKFLOW_TYPE_UNDEFINED", 422, {
        type: "undefined",
      });
    }
    const parsedConfig = parseWorkflowDefinitionConfig(activeDefinition.config);
    const config: WorkflowDefinitionConfig =
      instance.type === "LEAVE_REQUEST"
        ? { ...parsedConfig, allowSelfApproval: false }
        : parsedConfig;
    if (
      instance.type === "LEAVE_REQUEST" &&
      instance.entityType !== "LeaveRequest"
    ) {
      throw domainError("VALIDATION_FAILED", {
        entityType: "invalid_for_leave_request",
      });
    }
    let preservesLeavePayload = false;
    if (instance.type === "LEAVE_REQUEST") {
      if (instance.entityType === "LeaveRequest") {
        const leaveRequest = await db.leaveRequest.findFirst({
          where: { id: instance.entityId, tenantId: instance.tenantId },
          select: { id: true },
        });
        preservesLeavePayload = Boolean(leaveRequest);
        if (options.enforceLeaveGate) {
          if (!leaveRequest) throw domainError("NOT_FOUND");
          const resource = {
            tenantId: actor.tenantId,
            companyId: instance.companyId,
          };
          if (
            !can(actor, "hris.leave.request", { tenantId: actor.tenantId }) &&
            !can(actor, "hris.leave.override", resource)
          ) {
            throw workflowError(
              "FORBIDDEN_SCOPE",
              403,
              undefined,
              "Not allowed to resubmit a leave workflow.",
            );
          }
        }
      } else if (options.enforceLeaveGate) {
        const resource = {
          tenantId: actor.tenantId,
          companyId: instance.companyId,
        };
        if (
          !can(actor, "hris.leave.request", { tenantId: actor.tenantId }) &&
          !can(actor, "hris.leave.override", resource)
        ) {
          throw workflowError(
            "FORBIDDEN_SCOPE",
            403,
            undefined,
            "Not allowed to resubmit a leave workflow.",
          );
        }
      }
    }
    await db.workflowTask.updateMany({
      where: { instanceId: instance.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    const firstStep = config.steps[0];
    const updated = await db.workflowInstance.update({
      where: { id: instance.id },
      data: {
        iteration: { increment: 1 },
        ...(payloadRevision !== undefined && !preservesLeavePayload
          ? { payload: toJsonValue(payloadRevision) }
          : {}),
        status: firstStep ? "IN_REVIEW" : "APPROVED",
        currentStep: firstStep ? firstStep.key : null,
        completedAt: null,
        cancelledAt: null,
      },
    });
    await syncAttendanceCorrectionWorkflowResubmitted(db, {
      instance: updated,
      actor,
      decidedAt: now,
    });
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "RESUBMIT",
        metadata: toJsonValue({
          iteration: updated.iteration,
          stepKey: firstStep?.key ?? null,
        }),
      },
    });
    await syncLeaveRequestWorkflowOutcome(db, {
      instance: updated,
      actor,
      outcome: "RESUBMITTED",
      reason: null,
    });
    if (firstStep) {
      const approvers = await resolveStepApprovers(db, {
        tenantId: actor.tenantId,
        requesterUserId: instance.requestedBy,
        requesterEmployeeId: payloadEmployeeId(updated.payload),
        companyId: instance.companyId,
        step: firstStep,
        allowSelfApproval: config.allowSelfApproval,
        now,
      });
      if (approvers.length === 0) {
        throw workflowError("VALIDATION_FAILED", 422, { approver: "none" });
      }
      await createStepTasks(db, {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        step: firstStep,
        stepIndex: 0,
        approvers,
        now,
      });
      await auditTransition(
        db,
        actor,
        updated,
        { status: instance.status, iteration: instance.iteration },
        {
          status: updated.status,
          iteration: updated.iteration,
          stepKey: firstStep.key,
          action: "RESUBMIT",
        },
      );
      return { instance: updated, needsCompletion: false };
    }
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "COMPLETE",
        metadata: toJsonValue({
          from: "RETURNED",
          to: "APPROVED",
          auto: true,
        }),
      },
    });
    await auditTransition(
      db,
      actor,
      updated,
      { status: instance.status, iteration: instance.iteration },
      {
        status: "APPROVED",
        iteration: updated.iteration,
        stepKey: null,
        action: "RESUBMIT",
        auto: true,
      },
    );
    return { instance: updated, needsCompletion: true };
  };
  return runWithCompletion(execute, {
    actor,
    now,
    tx: options.tx,
  });
}
async function syncCancelledWorkflowOutcome(
  db: Prisma.TransactionClient,
  input: {
    instance: WorkflowInstance;
    actor: ActorContext;
    reason: string;
    now: Date;
  },
): Promise<void> {
  await syncEmploymentEventWorkflowOutcome(db, {
    instance: input.instance,
    actor: input.actor,
    outcome: "CANCELLED",
    reason: input.reason,
  });
  await syncPayrollAdjustmentWorkflowOutcome(db, {
    instance: input.instance,
    actor: input.actor,
    outcome: "CANCELLED",
    reason: input.reason,
  });
  await syncDevelopmentPlanWorkflowOutcome(db, {
    instance: input.instance,
    actor: input.actor,
    outcome: "CANCELLED",
    reason: input.reason,
  });
  await syncAttendanceCorrectionWorkflowOutcome(db, {
    instance: input.instance,
    actor: input.actor,
    outcome: "CANCELLED",
    reason: input.reason,
    decidedAt: input.now,
  });
  await syncLeaveRequestWorkflowOutcome(db, {
    instance: input.instance,
    actor: input.actor,
    outcome: "CANCELLED",
    reason: input.reason,
  });
}
export async function cancelWorkflow(
  actor: ActorContext,
  instanceId: string,
  reason: string,
  options: WorkflowCommandOptions = {},
): Promise<SerializedWorkflowInstance> {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  const reasonText = typeof reason === "string" ? reason.trim() : "";
  if (!reasonText) {
    throw domainError("VALIDATION_FAILED", { reason: "must_not_be_empty" });
  }
  const now = options.now ?? new Date();
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<SerializedWorkflowInstance> => {
    await lockWorkflowInstanceForUpdate(db, instanceId);
    const instance = await db.workflowInstance.findFirst({
      where: { id: instanceId, tenantId: actor.tenantId },
    });
    if (!instance) throw domainError("NOT_FOUND");
    if (instance.status === "CANCELLED") {
      throw domainError("CONFLICT_STATE");
    }
    const isRequester = instance.requestedBy === actor.userId;
    const resource = {
      tenantId: actor.tenantId,
      companyId: instance.companyId,
    };
    if (
      instance.type === "LEAVE_REQUEST" &&
      instance.entityType !== "LeaveRequest"
    ) {
      throw domainError("VALIDATION_FAILED", {
        entityType: "invalid_for_leave_request",
      });
    }
    if (options.enforceLeaveGate && instance.type === "LEAVE_REQUEST") {
      const leaveRequest =
        instance.entityType === "LeaveRequest"
          ? await db.leaveRequest.findFirst({
              where: { id: instance.entityId, tenantId: instance.tenantId },
              select: { id: true },
            })
          : null;
      if (instance.entityType === "LeaveRequest" && !leaveRequest) {
        throw domainError("NOT_FOUND");
      }
      if (
        !can(actor, "hris.leave.request", { tenantId: actor.tenantId }) &&
        !can(actor, "hris.leave.override", resource) &&
        !can(actor, "hris.workflow.cancel", resource)
      ) {
        throw workflowError(
          "FORBIDDEN_SCOPE",
          403,
          undefined,
          "Not allowed to cancel a leave workflow.",
        );
      }
    }
    let leaveSubjectRequester = false;
    if (
      instance.type === "LEAVE_REQUEST" &&
      instance.entityType === "LeaveRequest"
    ) {
      const leaveRequest = await db.leaveRequest.findFirst({
        where: { id: instance.entityId, tenantId: instance.tenantId },
        select: { employeeId: true },
      });
      if (
        leaveRequest &&
        can(actor, "hris.leave.request", { tenantId: actor.tenantId })
      ) {
        const actorEmployeeId = await resolveActorEmployeeId(
          actor,
          db as unknown as ScopeDb,
        );
        leaveSubjectRequester =
          actorEmployeeId !== null &&
          actorEmployeeId === leaveRequest.employeeId;
      }
    }
    const hasCancelPermission =
      can(actor, "hris.workflow.cancel", resource) ||
      (instance.type === "LEAVE_REQUEST" &&
        (can(actor, "hris.leave.override", resource) || leaveSubjectRequester));
    const postApproved =
      instance.status === "COMPLETED" || instance.status === "APPROVED";
    if (postApproved) {
      if (!hasCancelPermission) {
        throw workflowError(
          "FORBIDDEN_SCOPE",
          403,
          undefined,
          "Cancel after approval requires hris.workflow.cancel.",
        );
      }
    } else if (!isRequester && !hasCancelPermission) {
      throw workflowError(
        "FORBIDDEN_SCOPE",
        403,
        undefined,
        "Not allowed to cancel this workflow.",
      );
    }
    await db.workflowTask.updateMany({
      where: { instanceId: instance.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    const cancelled = await db.workflowInstance.update({
      where: { id: instance.id },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "CANCEL",
        comment: reasonText,
        metadata: toJsonValue({
          compensating: postApproved,
          previousStatus: instance.status,
        }),
      },
    });
    await auditTransition(
      db,
      actor,
      cancelled,
      { status: instance.status },
      {
        status: "CANCELLED",
        compensating: postApproved,
        action: "CANCEL",
      },
      reasonText,
    );
    await syncCancelledWorkflowOutcome(db, {
      instance: cancelled,
      actor,
      reason: reasonText,
      now,
    });
    return serializeInstance(cancelled);
  };
  return runInTransaction(options.tx, execute);
}

/**
 * Force-closes a stale, non-terminal workflow instance. Platform/Tenant admin
 * only, reason required, and the instance must be older than the stale
 * threshold (30 days by default). Cancels pending tasks, records FORCE_CLOSE
 * action and WORKFLOW_FORCE_CLOSED audit, and runs the same terminal outcome
 * sync handlers as cancelWorkflow.
 */
export async function forceCloseWorkflow(
  actor: ActorContext,
  instanceId: string,
  reason: string,
  options: ForceCloseWorkflowOptions = {},
): Promise<SerializedWorkflowInstance> {
  requireWorkflowActor(actor);
  assertWorkflowWritable(actor);
  requirePermission(actor, "hris.workflow.force_close", {
    tenantId: actor.tenantId,
  });
  const reasonText = typeof reason === "string" ? reason.trim() : "";
  if (!reasonText) {
    throw domainError("VALIDATION_FAILED", { reason: "must_not_be_empty" });
  }
  const now = options.now ?? new Date();
  const minStaleDays = options.minStaleDays ?? FORCE_CLOSE_STALE_DAYS;
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<SerializedWorkflowInstance> => {
    await lockWorkflowInstanceForUpdate(db, instanceId);
    const instance = await db.workflowInstance.findUnique({
      where: { id: instanceId },
    });
    if (!instance) throw domainError("NOT_FOUND");
    requirePermission(actor, "hris.workflow.force_close", {
      tenantId: instance.tenantId,
      companyId: instance.companyId,
    });
    if (
      instance.status === "CANCELLED" ||
      instance.status === "COMPLETED" ||
      instance.status === "REJECTED"
    ) {
      throw domainError("CONFLICT_STATE");
    }
    const staleAgeMs = Math.max(
      0,
      now.getTime() - instance.startedAt.getTime(),
    );
    const staleAgeDays = Math.floor(staleAgeMs / DAY_MS);
    if (staleAgeMs < minStaleDays * DAY_MS) {
      throw workflowError(
        "CONFLICT_STATE",
        409,
        { workflow: "not_stale" },
        "Only stale workflow instances can be force-closed.",
      );
    }
    const postApproved = instance.status === "APPROVED";
    await db.workflowTask.updateMany({
      where: { instanceId: instance.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    const cancelled = await db.workflowInstance.update({
      where: { id: instance.id },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    await db.approvalAction.create({
      data: {
        tenantId: actor.tenantId,
        instanceId: instance.id,
        taskId: null,
        actorUserId: actor.userId,
        action: "FORCE_CLOSE",
        comment: reasonText,
        metadata: toJsonValue({
          previousStatus: instance.status,
          forced: true,
          stale: true,
          staleAgeDays,
          compensating: postApproved,
        }),
      },
    });
    await writeAudit(db, {
      ctx: actor,
      tenantId: instance.tenantId,
      companyId: instance.companyId,
      action: "WORKFLOW_FORCE_CLOSED",
      entityType: "WorkflowInstance",
      entityId: instance.id,
      before: {
        status: instance.status,
        currentStep: instance.currentStep,
      },
      after: {
        status: "CANCELLED",
        action: "FORCE_CLOSE",
        previousStatus: instance.status,
        forced: true,
        stale: true,
        staleAgeDays,
        compensating: postApproved,
      },
      reason: reasonText,
      sensitive: true,
    });
    await syncCancelledWorkflowOutcome(db, {
      instance: cancelled,
      actor,
      reason: reasonText,
      now,
    });
    return serializeInstance(cancelled);
  };
  return runInTransaction(options.tx, execute);
}
