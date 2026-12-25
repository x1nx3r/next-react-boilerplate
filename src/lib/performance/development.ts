import type { Prisma, WorkflowInstance } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  getDirectReportEmployeeIds,
  resolveActorEmployeeId,
  employeeScopeWhere,
} from "@/lib/identity/scope";
import { notify } from "@/lib/notifications/notify";
import { domainError } from "@/lib/platform/errors";
import { REDACTED_VALUE } from "@/lib/platform/redaction";
import { toJsonValue } from "@/lib/platform/json";
import {
  closeDevelopmentPlanSchema,
  createDevelopmentPlanSchema,
  parsePerformanceInput,
  updateDevelopmentPlanSchema,
  type CloseDevelopmentPlanInput,
  type CreateDevelopmentPlanInput,
  type UpdateDevelopmentPlanInput,
} from "@/lib/performance/schemas";
import {
  assertPerformanceWritable,
  runPerformanceMutation,
  type PerformanceCommandOptions,
} from "@/lib/performance/service";
import { serializeDevelopmentPlan } from "@/lib/performance/serialize";
import { canTransitionDevelopmentPlan } from "@/lib/performance/state";
import type { CompletionHandlerContext } from "@/lib/workflow/completion";
const DEVELOPMENT_MANAGE = "hris.developmentplan.manage";
function assertItemsHaveTargetDate(
  items: ReadonlyArray<{ targetDate?: string | null }>,
) {
  if (
    !items.some(
      (item) =>
        typeof item.targetDate === "string" &&
        item.targetDate.trim().length > 0,
    )
  ) {
    throw domainError("VALIDATION_FAILED", {
      items: "at_least_one_target_date_required",
    });
  }
}
async function resolveEmployee(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
) {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (employee) return employee;
  const probe = await tx.employee.findUnique({
    where: { id: employeeId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}
async function resolvePlan(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  planId: string,
) {
  const plan = await tx.developmentPlan.findFirst({
    where: { id: planId, tenantId: actor.tenantId },
  });
  if (plan) return plan;
  const probe = await tx.developmentPlan.findUnique({
    where: { id: planId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("NOT_FOUND");
}
async function assertDevelopmentPlanAccess(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  employee: { id: string; companyId: string },
) {
  const resource = {
    tenantId: actor.tenantId,
    companyId: employee.companyId,
  };
  if (!can(actor, DEVELOPMENT_MANAGE, resource)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  const actorEmployeeId = await resolveActorEmployeeId(actor, tx as never);
  if (actorEmployeeId && actorEmployeeId === employee.id) return;
  const directReports = await getDirectReportEmployeeIds(actor, tx as never);
  if (directReports.includes(employee.id)) return;
  const scopeWhere = await employeeScopeWhere(actor, tx as never);
  const visible = await tx.employee.findFirst({
    where: { AND: [{ id: employee.id }, scopeWhere] },
    select: { id: true },
  });
  if (!visible) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Employee is outside the caller's scope.",
    );
  }
}
async function resolveUserIdForEmployee(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person?.personalEmail?.trim();
  if (!email) return null;
  const user = await tx.user.findFirst({
    where: {
      tenantId,
      status: "ACTIVE",
      email: { equals: email, mode: "insensitive" },
    },
    select: { id: true },
  });
  return user?.id ?? null;
}
async function resolveManagerUserId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const now = new Date();
  const assignment = await tx.reportingAssignment.findFirst({
    where: {
      tenantId,
      employeeId,
      type: "PRIMARY",
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    select: { managerEmployeeId: true },
  });
  if (!assignment) return null;
  return resolveUserIdForEmployee(tx, tenantId, assignment.managerEmployeeId);
}
async function assertCompetenciesExist(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  items: ReadonlyArray<{ competencyId?: string | null }>,
) {
  const competencyIds = [
    ...new Set(
      items
        .map((item) => item.competencyId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  if (competencyIds.length === 0) return;
  const found = await tx.competency.findMany({
    where: {
      tenantId: actor.tenantId,
      id: { in: competencyIds },
    },
    select: { id: true },
  });
  if (found.length !== competencyIds.length) {
    const known = new Set(found.map((row) => row.id));
    const missing = competencyIds.filter((id) => !known.has(id));
    throw domainError("VALIDATION_FAILED", {
      competencyId: `not_found:${missing.join(",")}`,
    });
  }
}
async function resolveCycleId(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  cycleId: string | undefined,
  employeeCompanyId: string,
): Promise<string | null> {
  if (!cycleId) return null;
  const cycle = await tx.performanceCycle.findFirst({
    where: { id: cycleId, tenantId: actor.tenantId },
    select: { id: true, companyId: true },
  });
  if (cycle) {
    if (
      !(actor.companyIds ?? []).includes(cycle.companyId) ||
      cycle.companyId !== employeeCompanyId
    ) {
      throw domainError("FORBIDDEN_SCOPE");
    }
    return cycle.id;
  }
  const probe = await tx.performanceCycle.findUnique({
    where: { id: cycleId },
    select: { tenantId: true },
  });
  if (probe && probe.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  throw domainError("VALIDATION_FAILED", { cycleId: "not_found" });
}
async function submitPlanInTx(
  tx: Prisma.TransactionClient,
  actor: ActorContext,
  plan: Awaited<ReturnType<typeof resolvePlan>>,
) {
  const employee = await resolveEmployee(tx, actor, plan.employeeId);
  await assertDevelopmentPlanAccess(tx, actor, employee);
  if (plan.status !== "DRAFT") {
    throw domainError(
      "CONFLICT_STATE",
      { status: plan.status },
      "Only DRAFT development plans can be submitted.",
    );
  }
  if (plan.workflowInstanceId) {
    const existing = await tx.workflowInstance.findFirst({
      where: { id: plan.workflowInstanceId, tenantId: actor.tenantId },
      select: { id: true, status: true },
    });
    const resubmittable =
      existing?.status === "REJECTED" || existing?.status === "CANCELLED";
    if (!resubmittable) {
      throw domainError("CONFLICT_STATE", {
        workflowInstanceId: "already_submitted",
      });
    }
  }
  const { startWorkflow } = await import("@/lib/workflow/engine");
  const instance = await startWorkflow(
    actor,
    {
      type: "DEVELOPMENT_PLAN",
      entityType: "DevelopmentPlan",
      entityId: plan.id,
      companyId: employee.companyId,
      payload: {
        planId: plan.id,
        employeeId: plan.employeeId,
        companyId: employee.companyId,
      },
    },
    { tx },
  );
  const updated = await tx.developmentPlan.update({
    where: { id: plan.id },
    data: { workflowInstanceId: instance.id },
  });
  await writeAudit(tx, {
    ctx: actor,
    companyId: employee.companyId,
    action: "DEVELOPMENT_PLAN_SUBMITTED",
    entityType: "DevelopmentPlan",
    entityId: plan.id,
    before: {
      status: plan.status,
      workflowInstanceId: plan.workflowInstanceId,
    },
    after: {
      status: updated.status,
      workflowInstanceId: updated.workflowInstanceId,
      workflowStatus: instance.status,
    },
  });
  const employeeUserId = await resolveUserIdForEmployee(
    tx,
    actor.tenantId,
    plan.employeeId,
  );
  const managerUserId = await resolveManagerUserId(
    tx,
    actor.tenantId,
    plan.employeeId,
  );
  const userIds = [managerUserId, employeeUserId].filter((id): id is string =>
    Boolean(id),
  );
  await notify(
    {
      tenantId: actor.tenantId,
      userIds,
      templateCode: "development.plan.submitted",
      channels: ["IN_APP"],
      variables: {
        employee_id: plan.employeeId,
        plan_id: plan.id,
        workflow_instance_id: instance.id,
      },
    },
    tx,
  );
  const serializedPlan = serializeDevelopmentPlan(updated);
  return {
    ...serializedPlan,
    plan: serializedPlan,
    workflowInstance: instance,
  };
}
export async function createDevelopmentPlan(
  actor: ActorContext,
  input: CreateDevelopmentPlanInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(createDevelopmentPlanSchema, input);
  return runPerformanceMutation(
    actor,
    "POST /api/v1/performance/development-plans",
    input,
    rawOptions,
    201,
    async (tx) => {
      const employeeId =
        parsed.employeeId ?? (await resolveActorEmployeeId(actor, tx as never));
      if (!employeeId) {
        throw domainError("VALIDATION_FAILED", {
          employeeId: "validation.required",
        });
      }
      const employee = await resolveEmployee(tx, actor, employeeId);
      await assertDevelopmentPlanAccess(tx, actor, employee);
      assertItemsHaveTargetDate(parsed.items);
      await assertCompetenciesExist(tx, actor, parsed.items);
      const cycleId = await resolveCycleId(
        tx,
        actor,
        parsed.cycleId,
        employee.companyId,
      );
      const plan = await tx.developmentPlan.create({
        data: {
          tenantId: actor.tenantId,
          employeeId: employee.id,
          cycleId,
          items: toJsonValue(parsed.items),
          status: "DRAFT",
        },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: employee.companyId,
        action: "DEVELOPMENT_PLAN_CREATED",
        entityType: "DevelopmentPlan",
        entityId: plan.id,
        after: serializeDevelopmentPlan(plan),
      });
      if (parsed.submit) {
        const submitted = await submitPlanInTx(tx, actor, plan);
        return submitted.plan;
      }
      return serializeDevelopmentPlan(plan);
    },
  );
}
export async function updateDevelopmentPlan(
  actor: ActorContext,
  planId: string,
  input: UpdateDevelopmentPlanInput,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(updateDevelopmentPlanSchema, input);
  return runPerformanceMutation(
    actor,
    `PATCH /api/v1/performance/development-plans/${planId}`,
    { planId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    async (tx) => {
      const plan = await resolvePlan(tx, actor, planId);
      const employee = await resolveEmployee(tx, actor, plan.employeeId);
      await assertDevelopmentPlanAccess(tx, actor, employee);
      if (plan.status === "COMPLETED" || plan.status === "CLOSED") {
        throw domainError("CONFLICT_STATE", { status: plan.status });
      }
      const items = parsed.items ?? [];
      if (parsed.items) {
        assertItemsHaveTargetDate(parsed.items);
        await assertCompetenciesExist(tx, actor, parsed.items);
      }
      const updated = await tx.developmentPlan.update({
        where: { id: plan.id },
        data: parsed.items ? { items: toJsonValue(parsed.items) } : {},
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: employee.companyId,
        action: "DEVELOPMENT_PLAN_UPDATED",
        entityType: "DevelopmentPlan",
        entityId: plan.id,
        before: serializeDevelopmentPlan(plan),
        after: {
          ...serializeDevelopmentPlan(updated),
          itemCount: items.length || undefined,
        },
      });
      return serializeDevelopmentPlan(updated);
    },
  );
}
export async function submitDevelopmentPlan(
  actor: ActorContext,
  planId: string,
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/development-plans/${planId}/submit`,
    { planId },
    rawOptions,
    200,
    async (tx) => {
      const plan = await resolvePlan(tx, actor, planId);
      return submitPlanInTx(tx, actor, plan);
    },
  );
}
export async function closeDevelopmentPlan(
  actor: ActorContext,
  planId: string,
  input: CloseDevelopmentPlanInput = {},
  rawOptions?: Prisma.TransactionClient | PerformanceCommandOptions,
) {
  requirePermission(actor, DEVELOPMENT_MANAGE, {
    tenantId: actor?.tenantId ?? undefined,
  });
  assertPerformanceWritable(actor);
  const parsed = parsePerformanceInput(closeDevelopmentPlanSchema, input);
  return runPerformanceMutation(
    actor,
    `POST /api/v1/performance/development-plans/${planId}/close`,
    { planId, ...(input as Record<string, unknown>) },
    rawOptions,
    200,
    async (tx) => {
      const plan = await resolvePlan(tx, actor, planId);
      const employee = await resolveEmployee(tx, actor, plan.employeeId);
      await assertDevelopmentPlanAccess(tx, actor, employee);
      const closable =
        (plan.status === "ACTIVE" &&
          canTransitionDevelopmentPlan("ACTIVE", "COMPLETED") &&
          canTransitionDevelopmentPlan("COMPLETED", "CLOSED")) ||
        (plan.status === "COMPLETED" &&
          canTransitionDevelopmentPlan("COMPLETED", "CLOSED"));
      if (!closable) {
        throw domainError(
          "CONFLICT_STATE",
          { status: plan.status },
          "Only ACTIVE or COMPLETED development plans can be closed.",
        );
      }
      const completed =
        plan.status === "ACTIVE"
          ? await tx.developmentPlan.update({
              where: { id: plan.id },
              data: { status: "COMPLETED" },
            })
          : plan;
      const closed = await tx.developmentPlan.update({
        where: { id: plan.id },
        data: { status: "CLOSED" },
      });
      await writeAudit(tx, {
        ctx: actor,
        companyId: employee.companyId,
        action: "DEVELOPMENT_PLAN_CLOSED",
        entityType: "DevelopmentPlan",
        entityId: plan.id,
        before: { status: plan.status },
        after: {
          status: closed.status,
          intermediateStatus: completed.status,
          evaluationNote: parsed.evaluationNote ?? null,
        },
        reason: parsed.evaluationNote ? REDACTED_VALUE : null,
      });
      const employeeUserId = await resolveUserIdForEmployee(
        tx,
        actor.tenantId,
        plan.employeeId,
      );
      if (employeeUserId) {
        await notify(
          {
            tenantId: actor.tenantId,
            userIds: [employeeUserId],
            templateCode: "development.plan.closed",
            channels: ["IN_APP"],
            variables: {
              employee_id: plan.employeeId,
              plan_id: plan.id,
            },
          },
          tx,
        );
      }
      return serializeDevelopmentPlan(closed);
    },
  );
}
type SyncDevelopmentPlanWorkflowOutcomeInput = {
  instance: Pick<
    WorkflowInstance,
    "id" | "tenantId" | "companyId" | "type" | "entityType" | "entityId"
  >;
  actor: ActorContext;
  outcome: "REJECTED" | "CANCELLED";
  reason?: string | null;
};
/**
 * Projects a rejected or cancelled DEVELOPMENT_PLAN workflow back onto its
 * DRAFT plan: clears the stale workflow link so the plan can be resubmitted.
 */
export async function syncDevelopmentPlanWorkflowOutcome(
  tx: Prisma.TransactionClient,
  input: SyncDevelopmentPlanWorkflowOutcomeInput,
): Promise<void> {
  const instance = input.instance;
  if (instance.type !== "DEVELOPMENT_PLAN") return;
  if (instance.entityType !== "DevelopmentPlan") return;
  const plan = await tx.developmentPlan.findFirst({
    where: { id: instance.entityId, tenantId: instance.tenantId },
  });
  if (!plan) return;
  if (plan.workflowInstanceId !== instance.id) return;
  if (plan.status !== "DRAFT") return;
  await tx.developmentPlan.update({
    where: { id: plan.id },
    data: { workflowInstanceId: null },
  });
  const cancelled = input.outcome === "CANCELLED";
  await writeAudit(tx, {
    ctx: input.actor,
    tenantId: plan.tenantId,
    companyId: instance.companyId,
    action: cancelled
      ? "DEVELOPMENT_PLAN_CANCELLED"
      : "DEVELOPMENT_PLAN_REJECTED",
    entityType: "DevelopmentPlan",
    entityId: plan.id,
    before: {
      status: plan.status,
      workflowInstanceId: plan.workflowInstanceId,
    },
    after: {
      status: plan.status,
      workflowInstanceId: null,
      workflowStatus: input.outcome,
    },
    reason:
      input.reason ?? (cancelled ? "workflow_cancelled" : "workflow_rejected"),
  });
}
/**
 * Workflow completion handler for DEVELOPMENT_PLAN: approval activates the
 * plan. Idempotent when the completion retry job runs more than once.
 */
export async function applyDevelopmentPlanFromCompletion(
  tx: Prisma.TransactionClient,
  context: CompletionHandlerContext,
): Promise<void> {
  const payload = (context.payload ?? {}) as Record<string, unknown>;
  const planId =
    context.instance.entityType === "DevelopmentPlan"
      ? context.instance.entityId
      : typeof payload.planId === "string"
        ? payload.planId
        : context.instance.entityId;
  const plan = await tx.developmentPlan.findFirst({
    where: { id: planId, tenantId: context.tenantId },
  });
  if (!plan) {
    throw domainError("NOT_FOUND");
  }
  if (plan.status === "ACTIVE") return;
  if (plan.status !== "DRAFT") {
    throw domainError("CONFLICT_STATE", { status: plan.status });
  }
  const updated = await tx.developmentPlan.update({
    where: { id: plan.id },
    data: { status: "ACTIVE", approvedAt: context.completedAt },
  });
  await writeAudit(tx, {
    ctx: context.actor,
    tenantId: context.tenantId,
    companyId: context.companyId,
    action: "DEVELOPMENT_PLAN_APPROVED",
    entityType: "DevelopmentPlan",
    entityId: plan.id,
    before: { status: plan.status },
    after: {
      status: updated.status,
      approvedAt: updated.approvedAt ? updated.approvedAt.toISOString() : null,
      workflowInstanceId: context.instance.id,
    },
  });
  const employee = await tx.employee.findFirst({
    where: { id: plan.employeeId, tenantId: context.tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person?.personalEmail?.trim();
  if (email) {
    const user = await tx.user.findFirst({
      where: {
        tenantId: context.tenantId,
        status: "ACTIVE",
        email: { equals: email, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (user) {
      await notify(
        {
          tenantId: context.tenantId,
          userIds: [user.id],
          templateCode: "development.plan.approved",
          channels: ["IN_APP"],
          variables: {
            employee_id: plan.employeeId,
            plan_id: plan.id,
          },
        },
        tx,
      );
    }
  }
}
