import type { Prisma } from "../../src/generated/prisma/client";
import type { SeedContext } from "./context";
import type { TenantInfo } from "./helpers";
import { addDays, dayOnly, sid } from "./helpers";

type WorkflowTypeValue =
  | "LEAVE_REQUEST"
  | "ATTENDANCE_CORRECTION"
  | "EMPLOYMENT_EVENT"
  | "PAYROLL_ADJUSTMENT"
  | "DEVELOPMENT_PLAN"
  | "VACANCY_PUBLISH"
  | "ONBOARDING_WAIVER";

const DEFINITIONS: Array<{ type: WorkflowTypeValue; config: unknown }> = [
  {
    type: "LEAVE_REQUEST",
    config: {
      steps: [
        {
          key: "manager",
          mode: "SEQUENTIAL",
          approverSource: "MANAGER",
          slaHours: 48,
        },
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
          escalateAfterHours: 96,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "ATTENDANCE_CORRECTION",
    config: {
      steps: [
        {
          key: "manager",
          mode: "SEQUENTIAL",
          approverSource: "MANAGER",
          slaHours: 48,
        },
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "EMPLOYMENT_EVENT",
    config: {
      steps: [
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "PAYROLL_ADJUSTMENT",
    config: {
      steps: [
        {
          key: "payroll_owner",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-004",
          slaHours: 48,
        },
        {
          key: "finance",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-009",
          slaHours: 48,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "DEVELOPMENT_PLAN",
    config: {
      steps: [
        {
          key: "manager",
          mode: "SEQUENTIAL",
          approverSource: "MANAGER",
          slaHours: 48,
        },
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 72,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "VACANCY_PUBLISH",
    config: {
      steps: [
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 24,
        },
      ],
      allowSelfApproval: false,
    },
  },
  {
    type: "ONBOARDING_WAIVER",
    config: {
      steps: [
        {
          key: "hrd",
          mode: "SEQUENTIAL",
          approverSource: "ROLE",
          roleCode: "HRIS-ROLE-003",
          slaHours: 48,
        },
      ],
      allowSelfApproval: false,
    },
  },
];

export async function seedWorkflowDefinitionsExt(
  ctx: SeedContext,
): Promise<void> {
  for (const tenant of Object.values(ctx.tenants)) {
    for (const definition of DEFINITIONS) {
      await ctx.prisma.workflowDefinition.upsert({
        where: {
          tenantId_type_version: {
            tenantId: tenant.tenantId,
            type: definition.type,
            version: 1,
          },
        },
        update: { config: definition.config as object, active: true },
        create: {
          id: sid(
            `seed:workflow-definition:${tenant.code}:${definition.type}:v1`,
          ),
          tenantId: tenant.tenantId,
          type: definition.type,
          version: 1,
          config: definition.config as object,
          active: true,
        },
      });
    }
    // Historical inactive version to demonstrate version history.
    await ctx.prisma.workflowDefinition.upsert({
      where: {
        tenantId_type_version: {
          tenantId: tenant.tenantId,
          type: "LEAVE_REQUEST",
          version: 2,
        },
      },
      update: { active: false },
      create: {
        id: sid(`seed:workflow-definition:${tenant.code}:LEAVE_REQUEST:v2`),
        tenantId: tenant.tenantId,
        type: "LEAVE_REQUEST",
        version: 2,
        config: DEFINITIONS[0]!.config as object,
        active: false,
      },
    });
  }
}

export type SeedWorkflowStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RETURNED"
  | "COMPLETED"
  | "CANCELLED";

export async function seedWorkflowForEntity(
  ctx: SeedContext,
  input: {
    tenant: TenantInfo;
    type: WorkflowTypeValue;
    entityType: string;
    entityId: string;
    status: SeedWorkflowStatus;
    requestedBy: string;
    approverUserId?: string | null;
    companyId?: string | null;
    startedAt: Date;
    comment?: string;
  },
): Promise<string> {
  const id = sid(
    `seed:workflow:${input.tenant.code}:${input.type}:${input.entityType}:${input.entityId}`,
  );
  const definition = await ctx.prisma.workflowDefinition.findUnique({
    where: {
      tenantId_type_version: {
        tenantId: input.tenant.tenantId,
        type: input.type,
        version: 1,
      },
    },
    select: { id: true },
  });
  const open = !["APPROVED", "REJECTED", "COMPLETED", "CANCELLED"].includes(
    input.status,
  );
  const anchor = dayOnly(ctx.anchor);
  const effectiveStartedAt = open ? addDays(anchor, -1) : input.startedAt;
  const completedAt = open ? null : addDays(effectiveStartedAt, 2);
  const cancelledAt =
    input.status === "CANCELLED" ? addDays(effectiveStartedAt, 1) : null;
  await ctx.prisma.workflowInstance.upsert({
    where: { id },
    update: {},
    create: {
      id,
      tenantId: input.tenant.tenantId,
      companyId: input.companyId ?? input.tenant.companyId,
      definitionId: definition?.id ?? null,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      status: input.status,
      payload: {
        seeded: true,
        entityType: input.entityType,
        entityId: input.entityId,
      },
      currentStep: open ? "manager" : null,
      iteration: 0,
      requestedBy: input.requestedBy,
      startedAt: effectiveStartedAt,
      completedAt,
      cancelledAt,
      createdAt: effectiveStartedAt,
      updatedAt: completedAt ?? cancelledAt ?? effectiveStartedAt,
    },
  });

  const taskRows: Prisma.WorkflowTaskCreateManyInput[] = [];
  const actionRows: Prisma.ApprovalActionCreateManyInput[] = [];
  const approver = input.approverUserId ?? input.requestedBy;
  const managerTaskId = sid(`seed:workflow-task:${id}:manager`);
  const hrdTaskId = sid(`seed:workflow-task:${id}:hrd`);
  const hasManagerStep =
    input.type === "LEAVE_REQUEST" ||
    input.type === "ATTENDANCE_CORRECTION" ||
    input.type === "DEVELOPMENT_PLAN";
  const managerCompleted = ["APPROVED", "COMPLETED"].includes(input.status);
  const rejected = ["REJECTED", "RETURNED"].includes(input.status);
  const cancelled = input.status === "CANCELLED";
  const managerTaskStatus = cancelled
    ? "CANCELLED"
    : rejected
      ? "COMPLETED"
      : ["IN_REVIEW", "APPROVED", "COMPLETED"].includes(input.status)
        ? "COMPLETED"
        : "PENDING";
  const hrdTaskStatus = cancelled
    ? "CANCELLED"
    : managerCompleted
      ? "COMPLETED"
      : rejected
        ? "SKIPPED"
        : input.status === "SUBMITTED"
          ? "PENDING"
          : "PENDING";
  const stepIndex = hasManagerStep ? 1 : 0;
  if (hasManagerStep) {
    taskRows.push({
      id: managerTaskId,
      tenantId: input.tenant.tenantId,
      instanceId: id,
      stepKey: "manager",
      stepIndex: 0,
      status: managerTaskStatus,
      assigneeUserId: approver,
      dueAt: open ? addDays(anchor, 30) : addDays(effectiveStartedAt, 2),
      completedAt: managerTaskStatus === "COMPLETED" ? completedAt : null,
      completedByUserId: managerTaskStatus === "COMPLETED" ? approver : null,
      action:
        managerTaskStatus === "COMPLETED"
          ? rejected
            ? "REJECT"
            : "APPROVE"
          : null,
      comment: input.comment ?? null,
      createdAt: effectiveStartedAt,
      updatedAt: completedAt ?? effectiveStartedAt,
    });
  }
  taskRows.push({
    id: hasManagerStep ? hrdTaskId : managerTaskId,
    tenantId: input.tenant.tenantId,
    instanceId: id,
    stepKey: hasManagerStep
      ? "hrd"
      : input.type === "EMPLOYMENT_EVENT"
        ? "hrd"
        : "approver",
    stepIndex,
    status: hrdTaskStatus,
    assigneeUserId: approver,
    assigneeRoleCode: "HRIS-ROLE-003",
    dueAt: open ? addDays(anchor, 33) : addDays(effectiveStartedAt, 3),
    completedAt: hrdTaskStatus === "COMPLETED" ? completedAt : null,
    completedByUserId: hrdTaskStatus === "COMPLETED" ? approver : null,
    action:
      hrdTaskStatus === "COMPLETED" ? (rejected ? "REJECT" : "APPROVE") : null,
    comment: input.comment ?? null,
    createdAt: effectiveStartedAt,
    updatedAt: completedAt ?? effectiveStartedAt,
  });
  actionRows.push({
    id: sid(`seed:workflow-action:${id}:submit`),
    tenantId: input.tenant.tenantId,
    instanceId: id,
    taskId: null,
    actorUserId: input.requestedBy,
    action: "SUBMIT",
    comment: "Seeded submission",
    createdAt: effectiveStartedAt,
  });
  if (managerCompleted) {
    actionRows.push({
      id: sid(`seed:workflow-action:${id}:approve`),
      tenantId: input.tenant.tenantId,
      instanceId: id,
      taskId: hasManagerStep ? hrdTaskId : managerTaskId,
      actorUserId: approver,
      action: "APPROVE",
      comment: input.comment ?? "Seeded approval",
      createdAt: completedAt ?? addDays(input.startedAt, 2),
    });
  }
  if (rejected) {
    actionRows.push({
      id: sid(`seed:workflow-action:${id}:reject`),
      tenantId: input.tenant.tenantId,
      instanceId: id,
      taskId: managerTaskId,
      actorUserId: approver,
      action: input.status === "RETURNED" ? "RETURN" : "REJECT",
      comment: input.comment ?? "Seeded decision",
      createdAt: completedAt ?? addDays(input.startedAt, 1),
    });
  }
  if (cancelled) {
    actionRows.push({
      id: sid(`seed:workflow-action:${id}:cancel`),
      tenantId: input.tenant.tenantId,
      instanceId: id,
      taskId: null,
      actorUserId: input.requestedBy,
      action: "CANCEL",
      comment: "Seeded cancellation",
      createdAt: cancelledAt ?? input.startedAt,
    });
  }
  await ctx.prisma.workflowTask.createMany({
    data: taskRows,
    skipDuplicates: true,
  });
  for (const task of taskRows) {
    if (!task.id || task.status !== "PENDING") continue;
    await ctx.prisma.workflowTask.updateMany({
      where: { id: task.id, status: "PENDING" },
      data: {
        dueAt: task.dueAt,
        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
      },
    });
  }
  await ctx.prisma.approvalAction.createMany({
    data: actionRows,
    skipDuplicates: true,
  });
  return id;
}

export async function seedWorkflowDelegations(
  ctx: SeedContext,
  org: Record<
    TenantCodeKey,
    {
      hrdUserId: string | null;
      employees: Array<{ userId: string | null; status: string }>;
    }
  >,
): Promise<void> {
  const anchor = dayOnly(ctx.anchor);
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const delegator =
      tenantOrg.employees.find((e) => e.userId && e.status === "ACTIVE")
        ?.userId ?? tenantOrg.hrdUserId;
    const delegate =
      tenantOrg.employees.filter((e) => e.userId && e.userId !== delegator)[0]
        ?.userId ?? tenantOrg.hrdUserId;
    if (!delegator || !delegate) continue;
    const rows: Prisma.WorkflowDelegationCreateManyInput[] = [
      {
        id: sid(`seed:delegation:${tenant.code}:active`),
        tenantId: tenant.tenantId,
        delegatorUserId: delegator,
        delegateUserId: delegate,
        startsAt: addDays(anchor, -10),
        endsAt: addDays(anchor, 20),
        reason: "Annual leave coverage",
        active: true,
        createdAt: addDays(anchor, -15),
        updatedAt: addDays(anchor, -10),
      },
      {
        id: sid(`seed:delegation:${tenant.code}:expired`),
        tenantId: tenant.tenantId,
        delegatorUserId: delegator,
        delegateUserId: delegate,
        startsAt: addDays(anchor, -120),
        endsAt: addDays(anchor, -90),
        reason: "Business travel coverage",
        active: false,
        createdAt: addDays(anchor, -125),
        updatedAt: addDays(anchor, -90),
      },
      {
        id: sid(`seed:delegation:${tenant.code}:future`),
        tenantId: tenant.tenantId,
        delegatorUserId: delegator,
        delegateUserId: delegate,
        startsAt: addDays(anchor, 10),
        endsAt: addDays(anchor, 30),
        reason: "Planned training leave",
        active: true,
        createdAt: addDays(anchor, -5),
        updatedAt: addDays(anchor, -5),
      },
    ];
    await ctx.prisma.workflowDelegation.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }
}

type TenantCodeKey = "STC" | "TCN" | "TCL";
