import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import { notify } from "@/lib/notifications/notify";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  pickEscalationAssignee,
  resolveRoleApproverCandidates,
} from "@/lib/workflow/approvers";
import { parseWorkflowDefinitionConfig } from "@/lib/workflow/definitions";
const HOUR_MS = 60 * 60 * 1000;
const SLA_TEMPLATE_CODE = "workflow.sla_breach";
export type WorkflowSlaJobOptions = {
  tx?: Prisma.TransactionClient;
  tenantId?: string;
};
export type WorkflowSlaJobStats = {
  tasksChecked: number;
  reminders: number;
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
async function sendSlaNotification(
  db: Prisma.TransactionClient,
  input: {
    tenantId: string;
    recipients: readonly string[];
    variables: Record<string, unknown>;
  },
): Promise<void> {
  const userIds = [
    ...new Set(
      input.recipients.filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      ),
    ),
  ];
  if (userIds.length === 0) return;
  await notify(
    {
      tenantId: input.tenantId,
      userIds,
      templateCode: SLA_TEMPLATE_CODE,
      variables: input.variables,
      channels: ["IN_APP"],
    },
    db,
  );
}
/**
 * Sends 50% SLA reminders, audits breaches once per task, notifies assignees
 * and role admins, and escalates tasks whose step defines escalateAfterHours
 * (+ escalationRoleCode). Safe to run repeatedly.
 */
export async function runWorkflowSlaJob(
  now: Date = new Date(),
  options: WorkflowSlaJobOptions = {},
): Promise<WorkflowSlaJobStats> {
  const db: Prisma.TransactionClient = options.tx ?? getPlatformPrisma();
  const stats: WorkflowSlaJobStats = {
    tasksChecked: 0,
    reminders: 0,
    slaBreaches: 0,
    escalations: 0,
  };
  const tasks = await db.workflowTask.findMany({
    where: {
      status: "PENDING",
      dueAt: { not: null },
      ...(options.tenantId ? { tenantId: options.tenantId } : {}),
    },
    include: { instance: { include: { definition: true } } },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
  });
  for (const task of tasks) {
    stats.tasksChecked += 1;
    if (!task.dueAt) continue;
    const definition = task.instance.definition;
    const config = definition
      ? parseWorkflowDefinitionConfig(definition.config)
      : null;
    const step =
      config?.steps.find((item) => item.key === task.stepKey) ?? null;
    const commonVariables: Record<string, unknown> = {
      workflow_type: task.instance.type,
      task_id: task.id,
      taskId: task.id,
      instance_id: task.instanceId,
      entity_type: task.instance.entityType,
      entity_id: task.instance.entityId,
      step_key: task.stepKey,
      due_at: task.dueAt.toISOString(),
    };
    const slaHours =
      step?.slaHours ??
      (task.dueAt.getTime() > task.createdAt.getTime()
        ? (task.dueAt.getTime() - task.createdAt.getTime()) / HOUR_MS
        : null);
    if (slaHours && slaHours > 0) {
      const halfSlaAt = new Date(
        task.dueAt.getTime() - (slaHours * HOUR_MS) / 2,
      );
      if (
        now.getTime() >= halfSlaAt.getTime() &&
        now.getTime() < task.dueAt.getTime()
      ) {
        const reminded = await hasAudit(db, {
          tenantId: task.tenantId,
          action: "WORKFLOW_SLA_REMINDER",
          entityType: "WorkflowTask",
          entityId: task.id,
        });
        if (!reminded) {
          if (task.assigneeUserId) {
            await sendSlaNotification(db, {
              tenantId: task.tenantId,
              recipients: [task.assigneeUserId],
              variables: {
                ...commonVariables,
                stage: "half_sla",
                half_sla_at: halfSlaAt.toISOString(),
                overdue_hours: 0,
              },
            });
          }
          await writeAudit(db, {
            ctx: {
              tenantId: task.tenantId,
              companyId: task.instance.companyId,
            },
            tenantId: task.tenantId,
            companyId: task.instance.companyId,
            action: "WORKFLOW_SLA_REMINDER",
            entityType: "WorkflowTask",
            entityId: task.id,
            after: {
              taskId: task.id,
              instanceId: task.instanceId,
              stepKey: task.stepKey,
              assigneeUserId: task.assigneeUserId,
              dueAt: task.dueAt.toISOString(),
              halfSlaAt: halfSlaAt.toISOString(),
              stage: "half_sla",
            },
          });
          stats.reminders += 1;
        }
      }
    }
    if (now.getTime() < task.dueAt.getTime()) continue;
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
      const breachRecipients = [
        ...new Set([
          ...(task.assigneeUserId ? [task.assigneeUserId] : []),
          ...(step?.roleCode
            ? await resolveRoleApproverCandidates(db, {
                tenantId: task.tenantId,
                roleCode: step.roleCode,
                companyId: task.instance.companyId,
                now,
              })
            : []),
        ]),
      ];
      if (breachRecipients.length > 0) {
        await sendSlaNotification(db, {
          tenantId: task.tenantId,
          recipients: breachRecipients,
          variables: {
            ...commonVariables,
            stage: "breach",
            overdue_hours: Math.round(overdueHours * 100) / 100,
          },
        });
      }
      stats.slaBreaches += 1;
    }
    if (!step?.escalateAfterHours) continue;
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
    const escalationCandidates = step.escalationRoleCode
      ? await resolveRoleApproverCandidates(db, {
          tenantId: task.tenantId,
          roleCode: step.escalationRoleCode,
          companyId: task.instance.companyId,
          now,
        })
      : [];
    const newAssignee = step.escalationRoleCode
      ? pickEscalationAssignee(escalationCandidates, [
          task.assigneeUserId ?? "",
          task.instance.requestedBy,
        ])
      : null;
    const roleAdminCandidates = step.escalationRoleCode
      ? escalationCandidates
      : step.roleCode
        ? await resolveRoleApproverCandidates(db, {
            tenantId: task.tenantId,
            roleCode: step.roleCode,
            companyId: task.instance.companyId,
            now,
          })
        : [];
    const recipients = [
      ...new Set([
        ...roleAdminCandidates,
        ...(newAssignee ? [newAssignee] : []),
      ]),
    ];
    if (!newAssignee && recipients.length === 0) continue;
    if (newAssignee) {
      await db.workflowTask.update({
        where: { id: task.id },
        data: {
          assigneeUserId: newAssignee,
          assigneeRoleCode: step.escalationRoleCode ?? null,
        },
      });
    }
    if (recipients.length > 0) {
      await sendSlaNotification(db, {
        tenantId: task.tenantId,
        recipients,
        variables: {
          ...commonVariables,
          stage: "escalated",
          escalation_role_code: step.escalationRoleCode ?? null,
          assigned_user_id: newAssignee,
          escalated_at: now.toISOString(),
          overdue_hours: Math.round(overdueHours * 100) / 100,
        },
      });
    }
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
        assigneeUserId: newAssignee ?? task.assigneeUserId,
        assigneeRoleCode: step.escalationRoleCode ?? task.assigneeRoleCode,
        escalationRoleCode: step.escalationRoleCode ?? null,
        notifiedUserIds: recipients,
      },
    });
    stats.escalations += 1;
  }
  return stats;
}
