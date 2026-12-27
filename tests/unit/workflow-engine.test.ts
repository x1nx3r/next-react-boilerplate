import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { WorkflowType } from "@/generated/prisma/client";
import type { Prisma, User } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { getRegisteredJobNames } from "@/lib/platform/jobs";
import { resolveStepApprovers } from "@/lib/workflow/approvers";
import { registerCompletionHandler } from "@/lib/workflow/completion";
import {
  getActiveDefinition,
  upsertWorkflowDefinition,
} from "@/lib/workflow/definitions";
import { createDelegation, endDelegation } from "@/lib/workflow/delegation";
import {
  act,
  cancelWorkflow,
  forceCloseWorkflow,
  resubmit,
  startWorkflow,
} from "@/lib/workflow/engine";
import {
  getWorkflowInstance,
  listMyApprovals,
  listWorkflowDefinitions,
} from "@/lib/workflow/queries";
import { runWorkflowCompletionRetryJob } from "@/lib/workflow/completionRetryJob";
import { runWorkflowSlaJob } from "@/lib/workflow/slaJob";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const DB_TEST_TIMEOUT = 20_000;
const HOUR_MS = 60 * 60 * 1000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyId: string;
const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };
let completionCalls: string[] = [];
class RollbackSignal extends Error {}
async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new RollbackSignal();
      },
      { timeout: DB_TEST_TIMEOUT },
    );
  } catch (error) {
    if (!(error instanceof RollbackSignal)) throw error;
  }
  return result as T;
}
async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected an error to be thrown.");
}
async function captureDomainError(
  promise: Promise<unknown>,
): Promise<DomainError> {
  const error = await captureError(promise);
  if (error instanceof DomainError) return error;
  throw error;
}
async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  const error = await captureError(promise);
  if (error instanceof PermissionError) return error;
  throw error;
}
async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}
function makeActor(
  userId: string,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  const now = new Date();
  return {
    userId,
    tenantId,
    companyIds: [companyId],
    permissions: new Set([
      "hris.workflow.config",
      "hris.workflow.cancel",
      "hris.workflow.force_close",
      "hris.workflow.delegate",
      "hris.audit.read",
    ]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date(now.getTime() - 60_000),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_workflow_test",
    ...overrides,
  };
}
function plainActor(userId: string): ActorContext {
  return makeActor(userId, { permissions: new Set() });
}
function attendanceCorrectionApprover(userId: string): ActorContext {
  return makeActor(userId, {
    permissions: new Set(["hris.attendance.correction.approve"]),
  });
}
async function createUser(
  tx: Prisma.TransactionClient,
  options: {
    status?: "ACTIVE" | "PENDING_ACTIVATION" | "SUSPENDED" | "REVOKED";
    email?: string;
  } = {},
): Promise<User> {
  const suffix = ulid().toLowerCase();
  return tx.user.create({
    data: {
      name: `WF ${suffix}`,
      email: options.email ?? `wf-${suffix}@workflow.test`,
      tenantId,
      status: options.status ?? "ACTIVE",
    },
  });
}
async function createLinkedEmployee(
  tx: Prisma.TransactionClient,
  user: User,
  status: "ACTIVE" | "TERMINATED" = "ACTIVE",
) {
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: `Person ${user.name}`,
      personalEmail: user.email,
    },
  });
  return tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `WF-${ulid()}`,
      companyId,
      status,
      statusEffectiveAt: new Date(),
    },
  });
}
async function createRole(
  tx: Prisma.TransactionClient,
  code = `WF-ROLE-${ulid()}`,
) {
  return tx.role.create({
    data: { tenantId, code, name: code, kind: "TENANT" },
  });
}
async function assignRole(
  tx: Prisma.TransactionClient,
  userId: string,
  roleId: string,
  options: {
    companyId?: string | null;
    effectiveFrom?: Date;
    effectiveTo?: Date | null;
  } = {},
) {
  const now = new Date();
  return tx.userRole.create({
    data: {
      userId,
      roleId,
      companyId: options.companyId ?? null,
      effectiveFrom: options.effectiveFrom ?? new Date(now.getTime() - 60_000),
      effectiveTo: options.effectiveTo ?? null,
    },
  });
}
async function assignManager(
  tx: Prisma.TransactionClient,
  employeeId: string,
  managerEmployeeId: string,
) {
  return tx.reportingAssignment.create({
    data: {
      tenantId,
      employeeId,
      managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: new Date(Date.now() - 86_400_000),
      effectiveTo: null,
    },
  });
}
async function setupManagerChain(tx: Prisma.TransactionClient) {
  const requesterUser = await createUser(tx);
  const requesterEmployee = await createLinkedEmployee(tx, requesterUser);
  const managerUser = await createUser(tx);
  const managerEmployee = await createLinkedEmployee(tx, managerUser);
  await assignManager(tx, requesterEmployee.id, managerEmployee.id);
  return {
    requesterUser,
    requesterEmployee,
    managerUser,
    managerEmployee,
  };
}
async function defineWorkflow(
  tx: Prisma.TransactionClient,
  type: string,
  steps: unknown[],
  allowSelfApproval = false,
) {
  return upsertWorkflowDefinition(
    makeActor(`config-${ulid()}`),
    { type, config: { steps, allowSelfApproval } },
    tx,
  );
}
beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `WF-GROUP-${runMarker}`, name: "W0.4 test group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `WF-TENANT-${runMarker}`,
      name: "W0.4 test tenant",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `WF-COMPANY-${runMarker}`,
      name: "W0.4 test company",
    },
  });
  companyId = company.id;
});
beforeEach(() => {
  completionCalls = [];
  for (const type of Object.values(WorkflowType)) {
    registerCompletionHandler(type, (_tx, context) => {
      completionCalls.push(context.instance.id);
    });
  }
});
afterAll(async () => {
  const leftoverWorkflows = await prisma.workflowInstance.count({
    where: { tenantId },
  });
  if (leftoverWorkflows !== 0) {
    throw new Error(
      `Expected rollback-only workflow fixtures, found ${leftoverWorkflows} persisted instances.`,
    );
  }
  const leftoverDefinitions = await prisma.workflowDefinition.count({
    where: { tenantId },
  });
  if (leftoverDefinitions !== 0) {
    throw new Error(
      `Expected rollback-only workflow fixtures, found ${leftoverDefinitions} persisted definitions.`,
    );
  }
  await prisma.company.delete({ where: { id: companyId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (
    stcAfter !== seededAuditBaseline.STC ||
    tcnAfter !== seededAuditBaseline.TCN
  ) {
    throw new Error(
      `Seeded audit counts changed: STC ${seededAuditBaseline.STC}->${stcAfter}, TCN ${seededAuditBaseline.TCN}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});
describe("workflow definitions", () => {
  it(
    "upserts new versions, deactivates the previous active row and audits",
    async () => {
      await withRollback(async (tx) => {
        const configActor = makeActor(`config-${ulid()}`);
        const v1 = await upsertWorkflowDefinition(
          configActor,
          { type: "LEAVE_REQUEST", config: { steps: [] } },
          tx,
        );
        expect(v1.version).toBe(1);
        expect(v1.active).toBe(true);
        const active1 = await getActiveDefinition(
          "LEAVE_REQUEST",
          tenantId,
          tx,
        );
        expect(active1?.id).toBe(v1.id);
        const v2 = await upsertWorkflowDefinition(
          configActor,
          {
            type: "LEAVE_REQUEST",
            config: {
              steps: [
                {
                  key: "hrd",
                  mode: "SEQUENTIAL",
                  approverSource: "ROLE",
                  roleCode: "HRIS-ROLE-003",
                },
              ],
            },
          },
          tx,
        );
        expect(v2.version).toBe(2);
        expect(v2.active).toBe(true);
        const reloadedV1 = await tx.workflowDefinition.findUniqueOrThrow({
          where: { id: v1.id },
        });
        expect(reloadedV1.active).toBe(false);
        const active2 = await getActiveDefinition(
          "LEAVE_REQUEST",
          tenantId,
          tx,
        );
        expect(active2?.id).toBe(v2.id);
        const definitions = await listWorkflowDefinitions(configActor, tx);
        expect(definitions.map((definition) => definition.id)).toEqual([
          v2.id,
          v1.id,
        ]);
        const audits = await tx.auditEvent.count({
          where: {
            tenantId,
            action: "WORKFLOW_DEFINITION_UPDATED",
          },
        });
        expect(audits).toBe(2);
        const invalid = await captureDomainError(
          upsertWorkflowDefinition(
            configActor,
            {
              type: "LEAVE_REQUEST",
              config: {
                steps: [
                  {
                    key: "broken",
                    mode: "SEQUENTIAL",
                    approverSource: "ROLE",
                  },
                ],
              },
            },
            tx,
          ),
        );
        expect(invalid.code).toBe("VALIDATION_FAILED");
        const countAfterInvalid = await tx.workflowDefinition.count({
          where: { tenantId, type: "LEAVE_REQUEST" },
        });
        expect(countAfterInvalid).toBe(2);
        const noPermission = await capturePermissionError(
          upsertWorkflowDefinition(
            plainActor(`plain-${ulid()}`),
            { type: "LEAVE_REQUEST", config: { steps: [] } },
            tx,
          ),
        );
        expect(noPermission.code).toBe("FORBIDDEN_SCOPE");
        const listDenied = await capturePermissionError(
          listWorkflowDefinitions(plainActor(`plain-${ulid()}`), tx),
        );
        expect(listDenied.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("approver resolution", () => {
  it(
    "resolves MANAGER from the active PRIMARY reporting assignment",
    async () => {
      await withRollback(async (tx) => {
        const { requesterUser, requesterEmployee, managerUser } =
          await setupManagerChain(tx);
        const secondaryUser = await createUser(tx);
        const secondaryEmployee = await createLinkedEmployee(tx, secondaryUser);
        await tx.reportingAssignment.create({
          data: {
            tenantId,
            employeeId: requesterEmployee.id,
            managerEmployeeId: secondaryEmployee.id,
            type: "SECONDARY",
            effectiveFrom: new Date(Date.now() - 86_400_000),
            effectiveTo: null,
          },
        });
        const approvers = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: requesterUser.id,
          companyId,
          step: { approverSource: "MANAGER" },
          allowSelfApproval: false,
        });
        expect(approvers).toEqual([managerUser.id]);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "resolves ROLE assignees by company scope and effective dates",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const companyUser = await createUser(tx);
        const tenantWideUser = await createUser(tx);
        const otherCompanyUser = await createUser(tx);
        const expiredUser = await createUser(tx);
        const suspendedUser = await createUser(tx, { status: "SUSPENDED" });
        const companyB = await tx.company.create({
          data: {
            tenantId,
            groupId,
            code: `WF-COMPANY-B-${ulid()}`,
            name: "Second company",
          },
        });
        await assignRole(tx, companyUser.id, role.id, { companyId });
        await assignRole(tx, tenantWideUser.id, role.id, { companyId: null });
        await assignRole(tx, otherCompanyUser.id, role.id, {
          companyId: companyB.id,
        });
        await assignRole(tx, expiredUser.id, role.id, {
          companyId: null,
          effectiveFrom: new Date(Date.now() - 7_200_000),
          effectiveTo: new Date(Date.now() - 3_600_000),
        });
        await assignRole(tx, suspendedUser.id, role.id, { companyId: null });
        const inCompany = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: `requester-${ulid()}`,
          companyId,
          step: { approverSource: "ROLE", roleCode: role.code },
          allowSelfApproval: false,
        });
        expect(inCompany).toEqual([companyUser.id, tenantWideUser.id].sort());
        const inCompanyB = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: `requester-${ulid()}`,
          companyId: companyB.id,
          step: { approverSource: "ROLE", roleCode: role.code },
          allowSelfApproval: false,
        });
        expect(inCompanyB).toEqual(
          [tenantWideUser.id, otherCompanyUser.id].sort(),
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "resolves USER source and excludes requester unless self approval is allowed",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const requesterUser = await createUser(tx);
        const otherUser = await createUser(tx);
        const suspendedUser = await createUser(tx, { status: "SUSPENDED" });
        await assignRole(tx, requesterUser.id, role.id);
        await assignRole(tx, otherUser.id, role.id);
        const withoutSelf = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: requesterUser.id,
          companyId,
          step: { approverSource: "ROLE", roleCode: role.code },
          allowSelfApproval: false,
        });
        expect(withoutSelf).toEqual([otherUser.id]);
        const withSelf = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: requesterUser.id,
          companyId,
          step: { approverSource: "ROLE", roleCode: role.code },
          allowSelfApproval: true,
        });
        expect(withSelf).toEqual([requesterUser.id, otherUser.id].sort());
        const named = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: requesterUser.id,
          companyId,
          step: { approverSource: "USER", userId: otherUser.id },
          allowSelfApproval: false,
        });
        expect(named).toEqual([otherUser.id]);
        const namedSuspended = await resolveStepApprovers(tx, {
          tenantId,
          requesterUserId: requesterUser.id,
          companyId,
          step: { approverSource: "USER", userId: suspendedUser.id },
          allowSelfApproval: false,
        });
        expect(namedSuspended).toEqual([]);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("workflow engine", () => {
  it(
    "runs a sequential two-step approval through completion handlers",
    async () => {
      await withRollback(async (tx) => {
        const { requesterUser, managerUser } = await setupManagerChain(tx);
        const hrRole = await createRole(tx);
        const hrUser = await createUser(tx);
        await assignRole(tx, hrUser.id, hrRole.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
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
            roleCode: hrRole.code,
            slaHours: 72,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            payload: { days: 2 },
            companyId,
          },
          { tx },
        );
        expect(started.status).toBe("IN_REVIEW");
        expect(started.currentStep).toBe("manager");
        const managerTasks = await tx.workflowTask.findMany({
          where: { instanceId: started.id },
        });
        expect(managerTasks).toHaveLength(1);
        expect(managerTasks[0].assigneeUserId).toBe(managerUser.id);
        expect(managerTasks[0].stepKey).toBe("manager");
        const startedAt = new Date(started.startedAt).getTime();
        expect(managerTasks[0].dueAt?.getTime()).toBe(startedAt + 48 * HOUR_MS);
        const actionsAfterStart = await tx.approvalAction.findMany({
          where: { instanceId: started.id },
        });
        expect(actionsAfterStart.map((action) => action.action)).toEqual([
          "SUBMIT",
        ]);
        const auditCount = () =>
          tx.auditEvent.count({
            where: {
              tenantId,
              entityType: "WorkflowInstance",
              entityId: started.id,
              action: "WORKFLOW_TRANSITIONED",
            },
          });
        expect(await auditCount()).toBe(1);
        const managerResult = await act(
          plainActor(managerUser.id),
          managerTasks[0].id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(managerResult.status).toBe("IN_REVIEW");
        expect(managerResult.currentStep).toBe("hrd");
        const hrdTasks = await tx.workflowTask.findMany({
          where: { instanceId: started.id, stepKey: "hrd" },
        });
        expect(hrdTasks).toHaveLength(1);
        expect(hrdTasks[0].assigneeUserId).toBe(hrUser.id);
        expect(hrdTasks[0].assigneeRoleCode).toBe(hrRole.code);
        const completed = await act(
          plainActor(hrUser.id),
          hrdTasks[0].id,
          "APPROVE",
          "approved",
          { tx },
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completed.completedAt).toBeTruthy();
        expect(completionCalls).toEqual([started.id]);
        const actions = await tx.approvalAction.findMany({
          where: { instanceId: started.id },
        });
        expect(actions.filter((a) => a.action === "SUBMIT")).toHaveLength(1);
        expect(actions.filter((a) => a.action === "APPROVE")).toHaveLength(2);
        const completeActions = actions.filter((a) => a.action === "COMPLETE");
        expect(completeActions).toHaveLength(2);
        expect(
          completeActions.some((action) => {
            const meta = action.metadata as {
              from?: string;
              to?: string;
            } | null;
            return meta?.from === "APPROVED" && meta?.to === "COMPLETED";
          }),
        ).toBe(true);
        expect(
          actions.find((a) => a.action === "APPROVE")?.delegatedFromUserId,
        ).toBeNull();
        expect(actions.find((a) => a.comment === "approved")?.actorUserId).toBe(
          hrUser.id,
        );
        expect(await auditCount()).toBe(4);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "leaves an APPROVED instance on handler failure and retries it to COMPLETED",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "ONBOARDING_WAIVER", [
          {
            key: "s1",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        let attempts = 0;
        registerCompletionHandler("ONBOARDING_WAIVER", async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("handler failed");
        });
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "ONBOARDING_WAIVER",
            entityType: "OnboardingWaiver",
            entityId: `waiver-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const task = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: started.id, status: "PENDING" },
        });
        const result = await act(
          plainActor(approverUser.id),
          task.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(result.status).toBe("APPROVED");
        expect(result.completedAt).toBeNull();
        const reloadedInstance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: started.id },
        });
        expect(reloadedInstance.status).toBe("APPROVED");
        expect(reloadedInstance.completedAt).toBeNull();
        const reloadedTask = await tx.workflowTask.findUniqueOrThrow({
          where: { id: task.id },
        });
        expect(reloadedTask.status).toBe("COMPLETED");
        expect(reloadedTask.action).toBe("APPROVE");
        const failureAudits = await tx.auditEvent.count({
          where: {
            tenantId,
            entityType: "WorkflowInstance",
            entityId: started.id,
            action: "WORKFLOW_COMPLETION_FAILED",
          },
        });
        expect(failureAudits).toBe(1);
        const completeAction = await tx.approvalAction.count({
          where: { instanceId: started.id, action: "COMPLETE" },
        });
        expect(completeAction).toBe(1);
        expect(getRegisteredJobNames()).toContain("workflow.retryCompletions");
        const retry = await runWorkflowCompletionRetryJob(new Date(), {
          tx,
          tenantId,
        });
        expect(retry.checked).toBe(1);
        expect(retry.completed).toBe(1);
        expect(retry.failed).toBe(0);
        expect(attempts).toBe(2);
        const completed = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: started.id },
        });
        expect(completed.status).toBe("COMPLETED");
        expect(completed.completedAt).toBeTruthy();
        const secondRetry = await runWorkflowCompletionRetryJob(new Date(), {
          tx,
          tenantId,
        });
        expect(secondRetry.checked).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "does not retry a fresh APPROVED instance without a completion failure marker",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "ONBOARDING_WAIVER", [
          {
            key: "s1",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "ONBOARDING_WAIVER",
            entityType: "OnboardingWaiver",
            entityId: `waiver-fresh-${ulid()}`,
            companyId,
          },
          { tx },
        );
        await tx.workflowInstance.update({
          where: { id: started.id },
          data: { status: "APPROVED", completedAt: null },
        });
        const retry = await runWorkflowCompletionRetryJob(new Date(), {
          tx,
          tenantId,
        });
        expect(retry.checked).toBe(0);
        expect(retry.completed).toBe(0);
        const unchanged = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: started.id },
        });
        expect(unchanged.status).toBe("APPROVED");
        expect(unchanged.completedAt).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "creates one active task for a sequential role pool",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const firstUser = await createUser(tx);
        const secondUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, firstUser.id, role.id);
        await assignRole(tx, secondUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const tasks = await tx.workflowTask.findMany({
          where: { instanceId: started.id },
          orderBy: [{ assigneeUserId: "asc" }],
        });
        expect(tasks).toHaveLength(1);
        expect(tasks[0].status).toBe("PENDING");
        expect(tasks[0].assigneeUserId).toBe(
          [firstUser.id, secondUser.id].sort()[0],
        );
        const otherUser =
          tasks[0].assigneeUserId === firstUser.id ? secondUser : firstUser;
        const forbidden = await captureDomainError(
          act(plainActor(otherUser.id), tasks[0].id, "APPROVE", undefined, {
            tx,
          }),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        const completed = await act(
          plainActor(tasks[0].assigneeUserId ?? ""),
          tasks[0].id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(completed.status).toBe("COMPLETED");
        const actions = await tx.approvalAction.findMany({
          where: { instanceId: started.id },
        });
        const completionAction = actions.find((action) => {
          const meta = action.metadata as {
            from?: string;
            to?: string;
          } | null;
          return (
            action.action === "COMPLETE" &&
            meta?.from === "APPROVED" &&
            meta?.to === "COMPLETED"
          );
        });
        expect(completionAction).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "handles parallel all-approve and any-reject",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const userOne = await createUser(tx);
        const userTwo = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, userOne.id, role.id);
        await assignRole(tx, userTwo.id, role.id);
        await defineWorkflow(tx, "ATTENDANCE_CORRECTION", [
          {
            key: "par",
            mode: "PARALLEL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "ATTENDANCE_CORRECTION",
            entityType: "AttendanceCorrection",
            entityId: `corr-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const tasks = await tx.workflowTask.findMany({
          where: { instanceId: started.id },
        });
        expect(tasks).toHaveLength(2);
        expect(tasks.map((task) => task.assigneeUserId).sort()).toEqual(
          [userOne.id, userTwo.id].sort(),
        );
        const taskOne = tasks.find(
          (task) => task.assigneeUserId === userOne.id,
        );
        const taskTwo = tasks.find(
          (task) => task.assigneeUserId === userTwo.id,
        );
        if (!taskOne || !taskTwo) throw new Error("missing tasks");
        const partial = await act(
          attendanceCorrectionApprover(userOne.id),
          taskOne.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(partial.status).toBe("IN_REVIEW");
        expect(completionCalls).toEqual([]);
        const reloadedOne = await tx.workflowTask.findUniqueOrThrow({
          where: { id: taskOne.id },
        });
        expect(reloadedOne.status).toBe("COMPLETED");
        const reloadedTwo = await tx.workflowTask.findUniqueOrThrow({
          where: { id: taskTwo.id },
        });
        expect(reloadedTwo.status).toBe("PENDING");
        const final = await act(
          attendanceCorrectionApprover(userTwo.id),
          taskTwo.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(final.status).toBe("COMPLETED");
        expect(completionCalls).toEqual([started.id]);

        completionCalls = [];
        const rejectedRun = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "ATTENDANCE_CORRECTION",
            entityType: "AttendanceCorrection",
            entityId: `corr-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const rejectTasks = await tx.workflowTask.findMany({
          where: { instanceId: rejectedRun.id },
        });
        const rejectOne = rejectTasks.find(
          (task) => task.assigneeUserId === userOne.id,
        );
        const rejectTwo = rejectTasks.find(
          (task) => task.assigneeUserId === userTwo.id,
        );
        if (!rejectOne || !rejectTwo) throw new Error("missing tasks");
        const rejected = await act(
          attendanceCorrectionApprover(userOne.id),
          rejectOne.id,
          "REJECT",
          "not valid",
          { tx },
        );
        expect(rejected.status).toBe("REJECTED");
        expect(completionCalls).toEqual([]);
        const afterRejectOne = await tx.workflowTask.findUniqueOrThrow({
          where: { id: rejectOne.id },
        });
        expect(afterRejectOne.status).toBe("COMPLETED");
        expect(afterRejectOne.action).toBe("REJECT");
        const afterRejectTwo = await tx.workflowTask.findUniqueOrThrow({
          where: { id: rejectTwo.id },
        });
        expect(afterRejectTwo.status).toBe("CANCELLED");
        const rejectActions = await tx.approvalAction.findMany({
          where: { instanceId: rejectedRun.id, action: "REJECT" },
        });
        expect(rejectActions).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces no self-approval",
    async () => {
      await withRollback(async (tx) => {
        const requesterUser = await createUser(tx);
        const role = await createRole(tx);
        await assignRole(tx, requesterUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "only",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const blocked = await captureDomainError(
          startWorkflow(
            plainActor(requesterUser.id),
            {
              type: "LEAVE_REQUEST",
              entityType: "LeaveRequest",
              entityId: `leave-${ulid()}`,
              companyId,
            },
            { tx },
          ),
        );
        expect(blocked.code).toBe("VALIDATION_FAILED");
        expect(blocked.httpStatus).toBe(422);
        expect(blocked.fields?.approver).toBe("none");
        const definition = await defineWorkflow(
          tx,
          "LEAVE_REQUEST",
          [
            {
              key: "only",
              mode: "SEQUENTIAL",
              approverSource: "ROLE",
              roleCode: role.code,
            },
          ],
          true,
        );
        const selfAllowed = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const selfTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: selfAllowed.id, status: "PENDING" },
        });
        expect(selfTask.assigneeUserId).toBe(requesterUser.id);
        const selfCompleted = await act(
          plainActor(requesterUser.id),
          selfTask.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(selfCompleted.status).toBe("COMPLETED");
        const second = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const secondTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: second.id, status: "PENDING" },
        });
        await tx.workflowDefinition.update({
          where: { id: definition.id },
          data: {
            config: {
              steps: [
                {
                  key: "only",
                  mode: "SEQUENTIAL",
                  approverSource: "ROLE",
                  roleCode: role.code,
                },
              ],
              allowSelfApproval: false,
            },
          },
        });
        const forbidden = await captureDomainError(
          act(
            plainActor(requesterUser.id),
            secondTask.id,
            "APPROVE",
            undefined,
            {
              tx,
            },
          ),
        );
        expect(forbidden.code).toBe("SELF_APPROVAL_FORBIDDEN");
        expect(forbidden.httpStatus).toBe(403);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "handles reject, return and resubmit with comments",
    async () => {
      await withRollback(async (tx) => {
        const { requesterUser, managerUser } = await setupManagerChain(tx);
        const hrRole = await createRole(tx);
        const hrUser = await createUser(tx);
        await assignRole(tx, hrUser.id, hrRole.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          { key: "manager", mode: "SEQUENTIAL", approverSource: "MANAGER" },
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: hrRole.code,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            payload: { days: 2 },
            companyId,
          },
          { tx },
        );
        const firstTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: started.id, status: "PENDING" },
        });
        const manager = plainActor(managerUser.id);
        const rejectNoComment = await captureDomainError(
          act(manager, firstTask.id, "REJECT", "   ", { tx }),
        );
        expect(rejectNoComment.code).toBe("COMMENT_REQUIRED");
        expect(rejectNoComment.httpStatus).toBe(422);
        const returnNoComment = await captureDomainError(
          act(manager, firstTask.id, "RETURN", undefined, { tx }),
        );
        expect(returnNoComment.code).toBe("COMMENT_REQUIRED");
        const returned = await act(
          manager,
          firstTask.id,
          "RETURN",
          "fix dates",
          { tx },
        );
        expect(returned.status).toBe("RETURNED");
        const returnedTask = await tx.workflowTask.findUniqueOrThrow({
          where: { id: firstTask.id },
        });
        expect(returnedTask.status).toBe("COMPLETED");
        expect(returnedTask.action).toBe("RETURN");
        const pendingAfterReturn = await tx.workflowTask.count({
          where: { instanceId: started.id, status: "PENDING" },
        });
        expect(pendingAfterReturn).toBe(0);
        const nonRequester = await captureDomainError(
          resubmit(manager, started.id, { days: 9 }, { tx }),
        );
        expect(nonRequester.code).toBe("FORBIDDEN_SCOPE");
        expect(nonRequester.httpStatus).toBe(403);
        const resubmitted = await resubmit(
          plainActor(requesterUser.id),
          started.id,
          { days: 5 },
          { tx },
        );
        expect(resubmitted.status).toBe("IN_REVIEW");
        expect(resubmitted.iteration).toBe(1);
        expect(resubmitted.payload).toEqual({ days: 5 });
        expect(resubmitted.currentStep).toBe("manager");
        const recreated = await tx.workflowTask.findMany({
          where: { instanceId: started.id, status: "PENDING" },
        });
        expect(recreated).toHaveLength(1);
        expect(recreated[0].assigneeUserId).toBe(managerUser.id);
        expect(recreated[0].id).not.toBe(firstTask.id);
        const resubmitActions = await tx.approvalAction.findMany({
          where: { instanceId: started.id, action: "RESUBMIT" },
        });
        expect(resubmitActions).toHaveLength(1);
        await act(manager, recreated[0].id, "APPROVE", undefined, { tx });
        const hrdTask = await tx.workflowTask.findFirstOrThrow({
          where: {
            instanceId: started.id,
            stepKey: "hrd",
            status: "PENDING",
          },
        });
        const completed = await act(
          plainActor(hrUser.id),
          hrdTask.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completionCalls).toEqual([started.id]);

        completionCalls = [];
        const rejectedRun = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const rejectTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: rejectedRun.id, status: "PENDING" },
        });
        const rejected = await act(manager, rejectTask.id, "REJECT", "no", {
          tx,
        });
        expect(rejected.status).toBe("REJECTED");
        expect(completionCalls).toEqual([]);
        const hrdAfterReject = await tx.workflowTask.count({
          where: { instanceId: rejectedRun.id, stepKey: "hrd" },
        });
        expect(hrdAfterReject).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "cancels before completion and compensates after approval",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const task = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: started.id, status: "PENDING" },
        });
        const unrelated = await captureDomainError(
          cancelWorkflow(
            plainActor(`other-${ulid()}`),
            started.id,
            "not mine",
            { tx },
          ),
        );
        expect(unrelated.code).toBe("FORBIDDEN_SCOPE");
        const cancelled = await cancelWorkflow(
          plainActor(requesterUser.id),
          started.id,
          "no longer needed",
          { tx },
        );
        expect(cancelled.status).toBe("CANCELLED");
        expect(cancelled.cancelledAt).toBeTruthy();
        const cancelledTask = await tx.workflowTask.findUniqueOrThrow({
          where: { id: task.id },
        });
        expect(cancelledTask.status).toBe("CANCELLED");
        const cancelAction = await tx.approvalAction.findFirstOrThrow({
          where: { instanceId: started.id, action: "CANCEL" },
        });
        expect(cancelAction.comment).toBe("no longer needed");
        expect(
          (cancelAction.metadata as { compensating: boolean }).compensating,
        ).toBe(false);
        const cancelAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            entityId: started.id,
            action: "WORKFLOW_TRANSITIONED",
            reason: "no longer needed",
          },
        });
        expect(cancelAudit).toBeTruthy();

        completionCalls = [];
        const running = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const runningTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: running.id, status: "PENDING" },
        });
        const completed = await act(
          plainActor(approverUser.id),
          runningTask.id,
          "APPROVE",
          undefined,
          { tx },
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completionCalls).toEqual([running.id]);
        const requesterPost = await captureDomainError(
          cancelWorkflow(plainActor(requesterUser.id), running.id, "too late", {
            tx,
          }),
        );
        expect(requesterPost.code).toBe("FORBIDDEN_SCOPE");
        expect(requesterPost.httpStatus).toBe(403);
        const admin = makeActor(`admin-${ulid()}`);
        const missingReason = await captureDomainError(
          cancelWorkflow(admin, running.id, "  ", { tx }),
        );
        expect(missingReason.code).toBe("VALIDATION_FAILED");
        const compensated = await cancelWorkflow(
          admin,
          running.id,
          "compensating correction",
          { tx },
        );
        expect(compensated.status).toBe("CANCELLED");
        expect(compensated.cancelledAt).toBeTruthy();
        expect(compensated.completedAt).toBeTruthy();
        expect(completionCalls).toEqual([running.id]);
        const compensatingAction = await tx.approvalAction.findFirstOrThrow({
          where: {
            instanceId: running.id,
            action: "CANCEL",
          },
        });
        expect(
          (compensatingAction.metadata as { compensating: boolean })
            .compensating,
        ).toBe(true);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "force-closes a stale open workflow with permission, audit, action and idempotent guard",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const staleNow = new Date(Date.now() - 31 * 24 * HOUR_MS);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        await tx.workflowInstance.update({
          where: { id: started.id },
          data: { startedAt: staleNow },
        });
        const task = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: started.id, status: "PENDING" },
        });
        const admin = makeActor(`force-admin-${ulid()}`);
        const missingReason = await captureDomainError(
          forceCloseWorkflow(admin, started.id, "  ", { tx }),
        );
        expect(missingReason.code).toBe("VALIDATION_FAILED");
        expect(missingReason.httpStatus).toBe(422);
        const denial = await capturePermissionError(
          forceCloseWorkflow(
            plainActor(`non-admin-${ulid()}`),
            started.id,
            "stale workflow",
            { tx },
          ),
        );
        expect(denial.code).toBe("FORBIDDEN_SCOPE");
        const crossCompany = makeActor(`cross-admin-${ulid()}`, {
          companyIds: [`other-${ulid()}`],
          permissions: new Set(["hris.workflow.force_close"]),
        });
        const crossCompanyDenial = await capturePermissionError(
          forceCloseWorkflow(crossCompany, started.id, "stale", { tx }),
        );
        expect(crossCompanyDenial.code).toBe("FORBIDDEN_SCOPE");
        const readOnlyImpersonation = await captureDomainError(
          forceCloseWorkflow(
            makeActor(`impersonated-${ulid()}`, {
              impersonation: {
                actorUserId: `actor-${ulid()}`,
                mode: "READ_ONLY",
              },
            }),
            started.id,
            "stale",
            { tx },
          ),
        );
        expect(readOnlyImpersonation.code).toBe("FORBIDDEN_SCOPE");

        const closed = await forceCloseWorkflow(
          admin,
          started.id,
          "stale review cleanup",
          { tx },
        );
        expect(closed.status).toBe("CANCELLED");
        expect(closed.cancelledAt).toBeTruthy();
        const cancelledTask = await tx.workflowTask.findUniqueOrThrow({
          where: { id: task.id },
        });
        expect(cancelledTask.status).toBe("CANCELLED");
        const action = await tx.approvalAction.findFirstOrThrow({
          where: { instanceId: started.id, action: "FORCE_CLOSE" },
        });
        expect(action.actorUserId).toBe(admin.userId);
        expect(action.comment).toBe("stale review cleanup");
        const metadata = action.metadata as {
          previousStatus: string;
          forced: boolean;
          stale: boolean;
          staleAgeDays: number;
        };
        expect(metadata.previousStatus).toBe("IN_REVIEW");
        expect(metadata.forced).toBe(true);
        expect(metadata.stale).toBe(true);
        expect(metadata.staleAgeDays).toBeGreaterThanOrEqual(30);
        const audit = await tx.auditEvent.findFirstOrThrow({
          where: {
            tenantId,
            entityId: started.id,
            action: "WORKFLOW_FORCE_CLOSED",
          },
        });
        expect(audit.reason).toBe("stale review cleanup");
        expect(audit.sensitive).toBe(true);
        const auditAfter = audit.after as {
          status: string;
          forced: boolean;
          staleAgeDays: number;
        };
        expect(auditAfter.status).toBe("CANCELLED");
        expect(auditAfter.forced).toBe(true);
        expect(auditAfter.staleAgeDays).toBeGreaterThanOrEqual(30);

        const second = await captureDomainError(
          forceCloseWorkflow(admin, started.id, "again", { tx }),
        );
        expect(second.code).toBe("CONFLICT_STATE");
        const actionCount = await tx.approvalAction.count({
          where: { instanceId: started.id, action: "FORCE_CLOSE" },
        });
        expect(actionCount).toBe(1);
        const auditCount = await tx.auditEvent.count({
          where: {
            tenantId,
            entityId: started.id,
            action: "WORKFLOW_FORCE_CLOSED",
          },
        });
        expect(auditCount).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects force-closing a fresh or terminal workflow",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const fresh = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const admin = makeActor(`force-admin-${ulid()}`);
        const freshError = await captureDomainError(
          forceCloseWorkflow(admin, fresh.id, "too fresh", { tx }),
        );
        expect(freshError.code).toBe("CONFLICT_STATE");
        expect(freshError.httpStatus).toBe(409);
        const staleNow = new Date(Date.now() - 31 * 24 * HOUR_MS);
        const rejected = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        await tx.workflowInstance.update({
          where: { id: rejected.id },
          data: { startedAt: staleNow },
        });
        const rejectedTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: rejected.id, status: "PENDING" },
        });
        const acted = await act(
          plainActor(approverUser.id),
          rejectedTask.id,
          "REJECT",
          "not eligible",
          { tx },
        );
        expect(acted.status).toBe("REJECTED");
        const rejectedError = await captureDomainError(
          forceCloseWorkflow(admin, rejected.id, "stale terminal", { tx }),
        );
        expect(rejectedError.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "allows an active delegate to act and records the delegator",
    async () => {
      await withRollback(async (tx) => {
        const { requesterUser, managerUser } = await setupManagerChain(tx);
        const delegateUser = await createUser(tx);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          { key: "manager", mode: "SEQUENTIAL", approverSource: "MANAGER" },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const task = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: started.id, status: "PENDING" },
        });
        const managerAdmin = makeActor(managerUser.id);
        const now = Date.now();
        const delegation = await createDelegation(
          managerAdmin,
          {
            delegateUserId: delegateUser.id,
            startsAt: new Date(now - HOUR_MS),
            endsAt: new Date(now + 24 * HOUR_MS),
            reason: "vacation",
          },
          tx,
        );
        expect(delegation.active).toBe(true);
        const overlap = await captureDomainError(
          createDelegation(
            managerAdmin,
            {
              delegateUserId: delegateUser.id,
              startsAt: new Date(now + HOUR_MS),
              endsAt: new Date(now + 2 * HOUR_MS),
              reason: "overlap",
            },
            tx,
          ),
        );
        expect(overlap.code).toBe("DELEGATION_CONFLICT");
        expect(overlap.httpStatus).toBe(409);
        const suspended = await createUser(tx, { status: "SUSPENDED" });
        const invalidDelegate = await captureDomainError(
          createDelegation(
            managerAdmin,
            {
              delegateUserId: suspended.id,
              startsAt: new Date(now + 48 * HOUR_MS),
              endsAt: new Date(now + 72 * HOUR_MS),
              reason: "invalid",
            },
            tx,
          ),
        );
        expect(invalidDelegate.code).toBe("VALIDATION_FAILED");
        const delegate = plainActor(delegateUser.id);
        const myApprovals = await listMyApprovals(
          delegate,
          { status: "PENDING" },
          tx,
        );
        expect(myApprovals.map((item) => item.id)).toContain(task.id);
        expect(myApprovals[0]?.instance.id).toBe(started.id);
        const completed = await act(
          delegate,
          task.id,
          "APPROVE",
          "delegated approval",
          { tx },
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completionCalls).toEqual([started.id]);
        const reloadedTask = await tx.workflowTask.findUniqueOrThrow({
          where: { id: task.id },
        });
        expect(reloadedTask.completedByUserId).toBe(delegateUser.id);
        expect(reloadedTask.delegatedFromUserId).toBe(managerUser.id);
        const action = await tx.approvalAction.findFirstOrThrow({
          where: { instanceId: started.id, action: "APPROVE" },
        });
        expect(action.delegatedFromUserId).toBe(managerUser.id);
        const ended = await endDelegation(managerAdmin, delegation.id, tx);
        expect(ended.active).toBe(false);
        const endedAudit = await tx.auditEvent.count({
          where: {
            tenantId,
            action: "WORKFLOW_DELEGATION_ENDED",
            entityId: delegation.id,
          },
        });
        expect(endedAudit).toBe(1);
        const endAgain = await captureDomainError(
          endDelegation(managerAdmin, delegation.id, tx),
        );
        expect(endAgain.code).toBe("CONFLICT_STATE");
        const second = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const secondTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: second.id, status: "PENDING" },
        });
        const forbidden = await captureDomainError(
          act(delegate, secondTask.id, "APPROVE", undefined, { tx }),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "starts idempotently for the same key and rejects a different payload",
    async () => {
      await withRollback(async (tx) => {
        const role = await createRole(tx);
        const approverUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        await assignRole(tx, approverUser.id, role.id);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
          },
        ]);
        const key = `idem-${ulid()}`;
        const scopeKey = "POST /api/v1/workflows";
        const entityId = `leave-${ulid()}`;
        const input = {
          type: "LEAVE_REQUEST",
          entityType: "LeaveRequest",
          entityId,
          payload: { days: 1 },
          companyId,
        };
        const first = await startWorkflow(plainActor(requesterUser.id), input, {
          idempotencyKey: key,
          scopeKey,
          tx,
        });
        const second = await startWorkflow(
          plainActor(requesterUser.id),
          input,
          { idempotencyKey: key, scopeKey, tx },
        );
        expect(second.id).toBe(first.id);
        const instances = await tx.workflowInstance.findMany({
          where: { tenantId, entityId },
        });
        expect(instances).toHaveLength(1);
        const tasks = await tx.workflowTask.count({
          where: { instanceId: first.id },
        });
        expect(tasks).toBe(1);
        const submitActions = await tx.approvalAction.count({
          where: { instanceId: first.id, action: "SUBMIT" },
        });
        expect(submitActions).toBe(1);
        const audits = await tx.auditEvent.count({
          where: {
            tenantId,
            entityType: "WorkflowInstance",
            entityId: first.id,
            action: "WORKFLOW_TRANSITIONED",
          },
        });
        expect(audits).toBe(1);
        const idempotencyRows = await tx.idempotencyKey.findMany({
          where: { tenantId, scopeKey, key },
        });
        expect(idempotencyRows).toHaveLength(1);
        expect(idempotencyRows[0].responseStatus).toBe(201);
        const conflict = await captureDomainError(
          startWorkflow(
            plainActor(requesterUser.id),
            { ...input, payload: { days: 99 } },
            { idempotencyKey: key, scopeKey, tx },
          ),
        );
        expect(conflict.code).toBe("IDEMPOTENCY_CONFLICT");
        expect(conflict.httpStatus).toBe(409);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects undefined workflow types with 422",
    async () => {
      await withRollback(async (tx) => {
        const requesterUser = await createUser(tx);
        const entityId = `unknown-${ulid()}`;
        const validUndefined = await captureDomainError(
          startWorkflow(
            plainActor(requesterUser.id),
            {
              type: "VACANCY_PUBLISH",
              entityType: "Vacancy",
              entityId,
              companyId,
            },
            { tx },
          ),
        );
        expect(validUndefined.code).toBe("WORKFLOW_TYPE_UNDEFINED");
        expect(validUndefined.httpStatus).toBe(422);
        const unknownString = await captureDomainError(
          startWorkflow(
            plainActor(requesterUser.id),
            {
              type: "NOT_A_TYPE",
              entityType: "Vacancy",
              entityId,
              companyId,
            },
            { tx },
          ),
        );
        expect(unknownString.code).toBe("WORKFLOW_TYPE_UNDEFINED");
        expect(unknownString.httpStatus).toBe(422);
        const instances = await tx.workflowInstance.count({
          where: { tenantId, entityId },
        });
        expect(instances).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces zero-step definitions by completing immediately",
    async () => {
      await withRollback(async (tx) => {
        const requesterUser = await createUser(tx);
        await defineWorkflow(tx, "DEVELOPMENT_PLAN", []);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "DEVELOPMENT_PLAN",
            entityType: "DevelopmentPlan",
            entityId: `plan-${ulid()}`,
            payload: { title: "Plan" },
            companyId,
          },
          { tx },
        );
        expect(started.status).toBe("COMPLETED");
        expect(started.completedAt).toBeTruthy();
        expect(completionCalls).toEqual([started.id]);
        const tasks = await tx.workflowTask.count({
          where: { instanceId: started.id },
        });
        expect(tasks).toBe(0);
        const actions = await tx.approvalAction.findMany({
          where: { instanceId: started.id },
        });
        expect(actions.map((action) => action.action).sort()).toEqual([
          "COMPLETE",
          "COMPLETE",
          "SUBMIT",
        ]);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("workflow SLA job", () => {
  it(
    "reminds at 50%, audits breaches, notifies and escalates idempotently",
    async () => {
      await withRollback(async (tx) => {
        expect(getRegisteredJobNames()).toContain("workflow.sla");
        await tx.notificationTemplate.create({
          data: {
            tenantId,
            code: "workflow.sla_breach",
            channel: "IN_APP",
            locale: "en",
            subject: "Workflow approval overdue",
            body: "Approval for {{workflow_type}} is overdue.",
            active: true,
          },
        });
        const initialRole = await createRole(tx);
        const escalationRole = await createRole(tx);
        const initialUser = await createUser(tx);
        const escalationUser = await createUser(tx);
        const requesterUser = await createUser(tx);
        const effectiveFrom = new Date(Date.now() - 24 * HOUR_MS);
        await assignRole(tx, initialUser.id, initialRole.id, { effectiveFrom });
        await assignRole(tx, escalationUser.id, escalationRole.id, {
          effectiveFrom,
        });
        await assignRole(tx, requesterUser.id, escalationRole.id, {
          effectiveFrom,
        });
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: initialRole.code,
            slaHours: 1,
            escalateAfterHours: 1,
            escalationRoleCode: escalationRole.code,
          },
        ]);
        await defineWorkflow(tx, "ATTENDANCE_CORRECTION", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: initialRole.code,
            slaHours: 1,
            escalateAfterHours: 10,
            escalationRoleCode: escalationRole.code,
          },
        ]);
        await defineWorkflow(tx, "DEVELOPMENT_PLAN", [
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: initialRole.code,
            slaHours: 10,
          },
        ]);
        const pastStart = new Date(Date.now() - 3 * HOUR_MS);
        const first = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `sla-${ulid()}`,
            companyId: null,
          },
          { tx, now: pastStart },
        );
        const second = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "ATTENDANCE_CORRECTION",
            entityType: "AttendanceCorrection",
            entityId: `sla-${ulid()}`,
            companyId: null,
          },
          { tx, now: pastStart },
        );
        const halfStart = new Date(Date.now() - 6 * HOUR_MS);
        const third = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "DEVELOPMENT_PLAN",
            entityType: "DevelopmentPlan",
            entityId: `sla-${ulid()}`,
            companyId: null,
          },
          { tx, now: halfStart },
        );
        const firstTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: first.id, status: "PENDING" },
        });
        const secondTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: second.id, status: "PENDING" },
        });
        const thirdTask = await tx.workflowTask.findFirstOrThrow({
          where: { instanceId: third.id, status: "PENDING" },
        });
        expect(firstTask.assigneeUserId).toBe(initialUser.id);
        const runAt = new Date();
        const runOne = await runWorkflowSlaJob(runAt, { tx, tenantId });
        expect(runOne.tasksChecked).toBe(3);
        expect(runOne.reminders).toBe(1);
        expect(runOne.slaBreaches).toBe(2);
        expect(runOne.escalations).toBe(1);
        const reloadedFirst = await tx.workflowTask.findUniqueOrThrow({
          where: { id: firstTask.id },
        });
        expect(reloadedFirst.assigneeUserId).toBe(escalationUser.id);
        expect(reloadedFirst.assigneeRoleCode).toBe(escalationRole.code);
        const reloadedSecond = await tx.workflowTask.findUniqueOrThrow({
          where: { id: secondTask.id },
        });
        expect(reloadedSecond.assigneeUserId).toBe(initialUser.id);
        const reloadedThird = await tx.workflowTask.findUniqueOrThrow({
          where: { id: thirdTask.id },
        });
        expect(reloadedThird.assigneeUserId).toBe(initialUser.id);
        const countAudit = (action: string, entityId: string) =>
          tx.auditEvent.count({
            where: {
              tenantId,
              action,
              entityType: "WorkflowTask",
              entityId,
            },
          });
        expect(await countAudit("WORKFLOW_SLA_REMINDER", thirdTask.id)).toBe(1);
        expect(await countAudit("WORKFLOW_SLA_BREACHED", firstTask.id)).toBe(1);
        expect(await countAudit("WORKFLOW_SLA_BREACHED", secondTask.id)).toBe(
          1,
        );
        expect(await countAudit("WORKFLOW_SLA_BREACHED", thirdTask.id)).toBe(0);
        expect(await countAudit("WORKFLOW_ESCALATED", firstTask.id)).toBe(1);
        expect(await countAudit("WORKFLOW_ESCALATED", secondTask.id)).toBe(0);
        const messages = await tx.notificationMessage.findMany({
          where: { tenantId, templateCode: "workflow.sla_breach" },
        });
        const stages = messages.map(
          (message) => (message.payload as { stage?: string } | null)?.stage,
        );
        expect(messages.length).toBeGreaterThanOrEqual(3);
        expect(messages.every((message) => message.channel === "IN_APP")).toBe(
          true,
        );
        expect(messages.every((message) => message.status === "SENT")).toBe(
          true,
        );
        expect(stages).toContain("half_sla");
        expect(stages).toContain("breach");
        expect(stages).toContain("escalated");
        const messageCountBefore = messages.length;
        const runTwo = await runWorkflowSlaJob(
          new Date(runAt.getTime() + 60_000),
          { tx, tenantId },
        );
        expect(runTwo.tasksChecked).toBe(3);
        expect(runTwo.reminders).toBe(0);
        expect(runTwo.slaBreaches).toBe(0);
        expect(runTwo.escalations).toBe(0);
        expect(await countAudit("WORKFLOW_SLA_REMINDER", thirdTask.id)).toBe(1);
        expect(await countAudit("WORKFLOW_SLA_BREACHED", firstTask.id)).toBe(1);
        expect(await countAudit("WORKFLOW_ESCALATED", firstTask.id)).toBe(1);
        const messagesAfter = await tx.notificationMessage.count({
          where: { tenantId, templateCode: "workflow.sla_breach" },
        });
        expect(messagesAfter).toBe(messageCountBefore);
        const finalFirst = await tx.workflowTask.findUniqueOrThrow({
          where: { id: firstTask.id },
        });
        expect(finalFirst.assigneeUserId).toBe(escalationUser.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("workflow queries", () => {
  it(
    "scopes instance visibility, approvals and definitions to the actor",
    async () => {
      await withRollback(async (tx) => {
        const { requesterUser, managerUser } = await setupManagerChain(tx);
        const outsider = await createUser(tx);
        await defineWorkflow(tx, "LEAVE_REQUEST", [
          { key: "manager", mode: "SEQUENTIAL", approverSource: "MANAGER" },
        ]);
        const started = await startWorkflow(
          plainActor(requesterUser.id),
          {
            type: "LEAVE_REQUEST",
            entityType: "LeaveRequest",
            entityId: `leave-${ulid()}`,
            companyId,
          },
          { tx },
        );
        const requesterView = await getWorkflowInstance(
          plainActor(requesterUser.id),
          started.id,
          tx,
        );
        expect(requesterView.id).toBe(started.id);
        expect(requesterView.tasks).toHaveLength(1);
        expect(requesterView.actions.length).toBeGreaterThanOrEqual(1);
        const managerView = await getWorkflowInstance(
          plainActor(managerUser.id),
          started.id,
          tx,
        );
        expect(managerView.id).toBe(started.id);
        const outsiderView = await captureDomainError(
          getWorkflowInstance(plainActor(outsider.id), started.id, tx),
        );
        expect(outsiderView.code).toBe("FORBIDDEN_SCOPE");
        const auditorView = await getWorkflowInstance(
          makeActor(`auditor-${ulid()}`),
          started.id,
          tx,
        );
        expect(auditorView.id).toBe(started.id);
        const crossTenant = await captureDomainError(
          getWorkflowInstance(
            makeActor(`cross-${ulid()}`, { tenantId: `other-${ulid()}` }),
            started.id,
            tx,
          ),
        );
        expect(crossTenant.code).toBe("NOT_FOUND");
        const task = requesterView.tasks[0];
        const managerApprovals = await listMyApprovals(
          plainActor(managerUser.id),
          { status: "PENDING" },
          tx,
        );
        expect(managerApprovals.map((item) => item.id)).toContain(task.id);
        const requesterApprovals = await listMyApprovals(
          plainActor(requesterUser.id),
          { status: "PENDING" },
          tx,
        );
        expect(requesterApprovals).toEqual([]);
        const badStatus = await captureDomainError(
          listMyApprovals(plainActor(managerUser.id), { status: "OPEN" }, tx),
        );
        expect(badStatus.code).toBe("VALIDATION_FAILED");
        const actorWithConfig = makeActor(`config-${ulid()}`);
        const definitions = await listWorkflowDefinitions(actorWithConfig, tx);
        expect(definitions.length).toBeGreaterThanOrEqual(1);
        const definitionsDenied = await capturePermissionError(
          listWorkflowDefinitions(plainActor(outsider.id), tx),
        );
        expect(definitionsDenied.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
