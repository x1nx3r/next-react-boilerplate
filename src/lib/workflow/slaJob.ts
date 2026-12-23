import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  pickEscalationAssignee,
  resolveRoleApproverCandidates,
} from "@/lib/workflow/approvers";
import { parseWorkflowDefinitionConfig } from "@/lib/workflow/definitions";
const HOUR_MS = 60 * 60 * 1000;
export type WorkflowSlaJobOptions = {
  tx?: Prisma.TransactionClient;
  tenantId?: string;
};
export type WorkflowSlaJobStats = {
  tasksChecked: number;
  slaBreaches: number;
  escalations: number;
};
async function hasAudit(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    action: string;
    entityType: string;
    entityId: string;
  },
): Promise<boolean> {
  const row = await db.auditEvent.findFirst({
    where: {
      tenantId: input.tenantId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
    },
    select: { id: true },
  });
  return Boolean(row);
}
/**
 * Audits PENDING tasks past dueAt once per task and escalates tasks whose
 * step defines escalateAfterHours + escalationRoleCode to the first active
 * user of that role. Safe to run repeatedly.
 */
export async function runWorkflowSlaJob(
  now: Date = new Date(),
  options: WorkflowSlaJobOptions = {},
): Promise<WorkflowSlaJobStats> {
  const db: Prisma.TransactionClient = options.tx ?? getPlatformPrisma();
  const stats: WorkflowSlaJobStats = {
    tasksChecked: 0,
    slaBreaches: 0,
    escalations: 0,
  };
  const tasks = await db.workflowTask.findMany({
    where: {
      status: "PENDING",
      dueAt: { lte: now },
      ...(options.tenantId ? { tenantId: options.tenantId } : {}),
    },
    include: { instance: { include: { definition: true } } },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
  });
  for (const task of tasks) {
    stats.tasksChecked += 1;
    if (!task.dueAt) continue;
    const overdueHours = (now.getTime() - task.dueAt.getTime()) / HOUR_MS;
    const breachAudited = await hasAudit(db, {
      tenantId: task.tenantId,
      action: "WORKFLOW_SLA_BREACHED",
      entityType: "WorkflowTask",
      entityId: task.id,
    });
    if (!breachAudited) {
      await writeAudit(db, {
        ctx: {
          tenantId: task.tenantId,
          companyId: task.instance.companyId,
        },
        tenantId: task.tenantId,
        companyId: task.instance.companyId,
        action: "WORKFLOW_SLA_BREACHED",
        entityType: "WorkflowTask",
        entityId: task.id,
        after: {
          taskId: task.id,
          instanceId: task.instanceId,
          stepKey: task.stepKey,
          dueAt: task.dueAt.toISOString(),
          breachedAt: now.toISOString(),
          overdueHours: Math.round(overdueHours * 100) / 100,
        },
      });
      stats.slaBreaches += 1;
    }
    const definition = task.instance.definition;
    if (!definition) continue;
    const config = parseWorkflowDefinitionConfig(definition.config);
    const step = config.steps.find((item) => item.key === task.stepKey);
    if (!step?.escalateAfterHours || !step.escalationRoleCode) {
      continue;
    }
    const escalateAt = new Date(
      task.dueAt.getTime() + step.escalateAfterHours * HOUR_MS,
    );
    if (now.getTime() < escalateAt.getTime()) continue;
    const alreadyEscalated = await hasAudit(db, {
      tenantId: task.tenantId,
      action: "WORKFLOW_ESCALATED",
      entityType: "WorkflowTask",
      entityId: task.id,
    });
    if (alreadyEscalated) continue;
    const candidates = await resolveRoleApproverCandidates(db, {
      tenantId: task.tenantId,
      roleCode: step.escalationRoleCode,
      companyId: task.instance.companyId,
      now,
    });
    const assignee = pickEscalationAssignee(candidates, [
      task.assigneeUserId ?? "",
      task.instance.requestedBy,
    ]);
    if (!assignee) continue;
    await db.workflowTask.update({
      where: { id: task.id },
      data: {
        assigneeUserId: assignee,
        assigneeRoleCode: step.escalationRoleCode,
      },
    });
    await writeAudit(db, {
      ctx: {
        tenantId: task.tenantId,
        companyId: task.instance.companyId,
      },
      tenantId: task.tenantId,
      companyId: task.instance.companyId,
      action: "WORKFLOW_ESCALATED",
      entityType: "WorkflowTask",
      entityId: task.id,
      before: {
        assigneeUserId: task.assigneeUserId,
        assigneeRoleCode: task.assigneeRoleCode,
      },
      after: {
        assigneeUserId: assignee,
        assigneeRoleCode: step.escalationRoleCode,
        escalationRoleCode: step.escalationRoleCode,
      },
    });
    stats.escalations += 1;
  }
  return stats;
}
