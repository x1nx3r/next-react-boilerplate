import type { Prisma, WorkflowTaskStatus } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { getActiveDelegatorsFor } from "@/lib/workflow/delegation";
import { requireWorkflowActor, workflowError } from "@/lib/workflow/errors";
const TASK_STATUSES: readonly WorkflowTaskStatus[] = [
  "PENDING",
  "COMPLETED",
  "SKIPPED",
  "EXPIRED",
  "CANCELLED",
];
export async function getWorkflowInstance(
  actor: ActorContext,
  instanceId: string,
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  if (typeof instanceId !== "string" || instanceId.trim().length === 0) {
    throw domainError("NOT_FOUND");
  }
  const db = tx ?? getPlatformPrisma();
  const instance = await db.workflowInstance.findFirst({
    where: { id: instanceId, tenantId: actor.tenantId },
  });
  if (!instance) throw domainError("NOT_FOUND");
  const now = new Date();
  let allowed = instance.requestedBy === actor.userId;
  if (!allowed) {
    const delegators = await getActiveDelegatorsFor(db, {
      tenantId: actor.tenantId,
      delegateUserId: actor.userId,
      now,
    });
    const assigned = await db.workflowTask.findFirst({
      where: {
        instanceId: instance.id,
        assigneeUserId: { in: [actor.userId, ...delegators] },
      },
      select: { id: true },
    });
    allowed = Boolean(assigned);
  }
  if (!allowed) {
    const resource = {
      tenantId: actor.tenantId,
      companyId: instance.companyId,
    };
    allowed =
      can(actor, "hris.workflow.config", resource) ||
      can(actor, "hris.audit.read", resource);
  }
  if (!allowed) {
    throw workflowError(
      "FORBIDDEN_SCOPE",
      403,
      undefined,
      "Workflow instance is not visible to the actor.",
    );
  }
  const [tasks, actions] = await Promise.all([
    db.workflowTask.findMany({
      where: { instanceId: instance.id, tenantId: actor.tenantId },
      orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    }),
    db.approvalAction.findMany({
      where: { instanceId: instance.id, tenantId: actor.tenantId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  return { ...instance, tasks, actions };
}
export type ListMyApprovalsFilter = { status?: string };
export async function listMyApprovals(
  actor: ActorContext,
  filter: ListMyApprovalsFilter = {},
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  const status = filter.status ?? "PENDING";
  if (!(TASK_STATUSES as readonly string[]).includes(status)) {
    throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
  }
  const db = tx ?? getPlatformPrisma();
  const now = new Date();
  const delegators = await getActiveDelegatorsFor(db, {
    tenantId: actor.tenantId,
    delegateUserId: actor.userId,
    now,
  });
  const assigneeFilter =
    delegators.length > 0
      ? {
          OR: [
            { assigneeUserId: actor.userId },
            { assigneeUserId: { in: delegators } },
          ],
        }
      : { assigneeUserId: actor.userId };
  const tasks = await db.workflowTask.findMany({
    where: {
      tenantId: actor.tenantId,
      status: status as WorkflowTaskStatus,
      ...assigneeFilter,
    },
    include: {
      instance: {
        select: {
          id: true,
          type: true,
          entityType: true,
          entityId: true,
          status: true,
          currentStep: true,
          requestedBy: true,
          companyId: true,
          iteration: true,
          createdAt: true,
        },
      },
    },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return tasks;
}
export async function listWorkflowDefinitions(
  actor: ActorContext,
  tx?: Prisma.TransactionClient,
) {
  requireWorkflowActor(actor);
  requirePermission(actor, "hris.workflow.config", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  return db.workflowDefinition.findMany({
    where: { tenantId: actor.tenantId },
    orderBy: [{ type: "asc" }, { version: "desc" }],
  });
}

export async function listWorkflowDefinitionAdminOptions(actor: ActorContext) {
  requireWorkflowActor(actor);
  requirePermission(actor, "hris.workflow.config", {
    tenantId: actor.tenantId,
  });
  const db = getPlatformPrisma();
  const [companies, users, roles] = await Promise.all([
    db.company.findMany({
      where: { tenantId: actor.tenantId },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    db.user.findMany({
      where: { tenantId: actor.tenantId, status: "ACTIVE" },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
    db.role.findMany({
      where: {
        OR: [{ tenantId: null }, { tenantId: actor.tenantId }],
      },
      select: { code: true, name: true, kind: true },
      orderBy: [{ code: "asc" }],
    }),
  ]);
  return { companies, users, roles };
}
