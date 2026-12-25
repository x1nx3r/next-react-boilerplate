import { logUnexpectedError } from "@/lib/platform/logging";
import type { OnboardingTask, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, requirePermission } from "@/lib/identity/authorize";
import {
  assertEmployeeInScope,
  resolveActorEmployeeId,
  type ScopeDb,
} from "@/lib/identity/scope";
import { notify } from "@/lib/notifications/notify";
import {
  DEFAULT_TASK_REQUIREMENT,
  loadTaskRequirements,
  type TaskRequirement,
} from "@/lib/onboarding/requirements";
import {
  completeOnboardingTaskSchema,
  parseOnboardingInput,
  updateOnboardingTaskSchema,
  waiveOnboardingTaskSchema,
  type CompleteOnboardingTaskInput,
  type UpdateOnboardingTaskInput,
  type WaiveOnboardingTaskInput,
} from "@/lib/onboarding/schemas";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { onboardingError } from "@/lib/onboarding/errors";

const STATUS_RANK: Record<string, number> = {
  NOT_STARTED: 0,
  ASSIGNED: 1,
  IN_PROGRESS: 2,
  COMPLETED: 3,
};

const TERMINAL_STATUSES = new Set(["COMPLETED", "WAIVED"]);

type GenerateOnboardingTasksForEmployeeInput = {
  tenantId: string;
  employeeId: string;
  companyId?: string | null;
  employmentTypeId?: string | null;
  startDate?: Date | string | null;
  actorUserId?: string | null;
  requestId?: string | null;
};

type GenerateOnboardingTasksResult = {
  employeeId: string;
  created: number;
  tasks: Array<ReturnType<typeof serializeTask>>;
};

function requireActor(actor: ActorContext | null | undefined): ActorContext {
  if (
    !actor ||
    typeof actor.tenantId !== "string" ||
    actor.tenantId.length === 0
  ) {
    throw domainError("UNAUTHORIZED");
  }
  return actor;
}

function assertWritable(actor: ActorContext): void {
  if (actor.impersonation?.mode === "READ_ONLY") {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Read-only impersonation cannot modify onboarding tasks.",
    );
  }
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate()),
  );
}

function toValidDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function serializeTask(task: OnboardingTask, requirement?: TaskRequirement) {
  const meta = requirement ?? DEFAULT_TASK_REQUIREMENT;
  return {
    id: task.id,
    taskId: task.id,
    tenantId: task.tenantId,
    employeeId: task.employeeId,
    taskCode: task.taskCode,
    title: task.title,
    ownerUserId: task.ownerUserId,
    dueDate: task.dueDate,
    status: task.status,
    evidenceDocumentId: task.evidenceDocumentId,
    waiverReason: task.waiverReason,
    completedAt: task.completedAt,
    required: meta.required,
    requiresEvidence: meta.requiresEvidence,
    ownerRole: meta.ownerRole,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

async function notifySafely(
  input: Parameters<typeof notify>[0],
  tx: Prisma.TransactionClient,
): Promise<void> {
  try {
    await notify(input, tx);
  } catch (error) {
    logUnexpectedError("onboarding.notification", error);
  }
}

async function findEmployeeUserId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
): Promise<string | null> {
  const employee = await tx.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { person: { select: { personalEmail: true } } },
  });
  const email = employee?.person.personalEmail?.trim();
  if (!email) return null;
  const user = await tx.user.findFirst({
    where: {
      tenantId,
      email: { equals: email, mode: "insensitive" },
      status: "ACTIVE",
    },
    select: { id: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return user?.id ?? null;
}

async function resolveOwnerUserId(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    companyId: string | null;
    employeeId: string;
    ownerRole: string | null;
  },
): Promise<string | null> {
  const roleCode = input.ownerRole?.trim();
  if (!roleCode) return null;
  const upper = roleCode.toUpperCase();
  if (upper === "EMPLOYEE" || upper === "SELF") {
    return findEmployeeUserId(tx, input.tenantId, input.employeeId);
  }
  const roles = await tx.role.findMany({
    where: {
      AND: [
        { OR: [{ tenantId: input.tenantId }, { tenantId: null }] },
        { OR: [{ code: roleCode }, { name: roleCode }] },
      ],
    },
    select: { id: true, tenantId: true },
  });
  const ordered = [...roles].sort((a, b) => {
    const aTenant = a.tenantId === input.tenantId ? 1 : 0;
    const bTenant = b.tenantId === input.tenantId ? 1 : 0;
    return bTenant - aTenant;
  });
  const now = new Date();
  for (const role of ordered) {
    const assignment = await tx.userRole.findFirst({
      where: {
        roleId: role.id,
        effectiveFrom: { lte: now },
        AND: [
          {
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          {
            OR: [
              { companyId: null },
              ...(input.companyId ? [{ companyId: input.companyId }] : []),
            ],
          },
        ],
        user: { tenantId: input.tenantId, status: "ACTIVE" },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { userId: true },
    });
    if (assignment) return assignment.userId;
  }
  return null;
}

async function tasksForEmployee(
  tx: Prisma.TransactionClient,
  tenantId: string,
  employeeId: string,
) {
  const [tasks, requirements] = await Promise.all([
    tx.onboardingTask.findMany({
      where: { tenantId, employeeId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    (async () => {
      const rows = await tx.onboardingTask.findMany({
        where: { tenantId, employeeId },
        select: { taskCode: true },
      });
      return loadTaskRequirements(tx, {
        tenantId,
        employeeId,
        taskCodes: rows.map((row) => row.taskCode),
      });
    })(),
  ]);
  return tasks.map((task) =>
    serializeTask(task, requirements.get(task.taskCode)),
  );
}

/**
 * System-side generation: creates the active template's tasks for one employee
 * idempotently per (employeeId, taskCode). Called inside createEmployee/rehire
 * and from the employee.created outbox consumer; duplicate replays create
 * nothing and never re-notify.
 */
export async function generateOnboardingTasksForEmployee(
  tx: Prisma.TransactionClient,
  input: GenerateOnboardingTasksForEmployeeInput,
): Promise<GenerateOnboardingTasksResult> {
  if (
    typeof input.tenantId !== "string" ||
    input.tenantId.trim().length === 0 ||
    typeof input.employeeId !== "string" ||
    input.employeeId.trim().length === 0
  ) {
    return { employeeId: input.employeeId ?? "", created: 0, tasks: [] };
  }
  const employee = await tx.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId },
    include: {
      employment: {
        select: {
          employmentTypeId: true,
          startDate: true,
          companyId: true,
        },
      },
      person: { select: { legalName: true, personalEmail: true } },
    },
  });
  if (!employee) {
    return { employeeId: input.employeeId, created: 0, tasks: [] };
  }
  const companyId = input.companyId ?? employee.companyId;
  const employmentTypeId =
    input.employmentTypeId ?? employee.employment?.employmentTypeId ?? null;
  const startDate =
    toValidDate(input.startDate) ??
    toValidDate(employee.employment?.startDate) ??
    toValidDate(employee.statusEffectiveAt) ??
    new Date();
  const templates = await tx.onboardingTemplate.findMany({
    where: {
      tenantId: input.tenantId,
      active: true,
      AND: [
        { OR: [{ companyId: null }, { companyId }] },
        {
          OR: [
            { employmentTypeId: null },
            ...(employmentTypeId ? [{ employmentTypeId }] : []),
          ],
        },
      ],
    },
    include: {
      tasks: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  let selected = templates[0];
  let bestScore = -1;
  for (const template of templates) {
    const score =
      (template.companyId === companyId ? 2 : 0) +
      (employmentTypeId && template.employmentTypeId === employmentTypeId
        ? 1
        : 0);
    if (score > bestScore) {
      bestScore = score;
      selected = template;
    }
  }
  if (!selected) {
    return {
      employeeId: employee.id,
      created: 0,
      tasks: await tasksForEmployee(tx, input.tenantId, employee.id),
    };
  }
  const existing = await tx.onboardingTask.findMany({
    where: { tenantId: input.tenantId, employeeId: employee.id },
    select: {
      id: true,
      taskCode: true,
      ownerUserId: true,
      status: true,
      dueDate: true,
    },
  });
  const existingByCode = new Map(
    existing.map((row) => [row.taskCode, { ...row }]),
  );
  let createdCount = 0;
  for (const templateTask of selected.tasks) {
    const existingTask = existingByCode.get(templateTask.code);
    if (existingTask) {
      if (existingTask.ownerUserId === null && templateTask.ownerRole) {
        const ownerUserId = await resolveOwnerUserId(tx, {
          tenantId: input.tenantId,
          companyId,
          employeeId: employee.id,
          ownerRole: templateTask.ownerRole,
        });
        if (ownerUserId) {
          const nextStatus =
            existingTask.status === "NOT_STARTED"
              ? "ASSIGNED"
              : existingTask.status;
          await tx.onboardingTask.update({
            where: { id: existingTask.id },
            data: { ownerUserId, status: nextStatus },
          });
          existingTask.ownerUserId = ownerUserId;
          existingTask.status = nextStatus;
          await notifySafely(
            {
              tenantId: input.tenantId,
              userIds: [ownerUserId],
              templateCode: "onboarding.task_assigned",
              variables: {
                task_title: templateTask.title,
                task_code: templateTask.code,
                employee_id: employee.id,
                employee_name: employee.person.legalName,
                due_date: existingTask.dueDate
                  ? existingTask.dueDate.toISOString().slice(0, 10)
                  : null,
              },
            },
            tx,
          );
        }
      }
      continue;
    }
    const ownerUserId = await resolveOwnerUserId(tx, {
      tenantId: input.tenantId,
      companyId,
      employeeId: employee.id,
      ownerRole: templateTask.ownerRole,
    });
    const dueDate =
      templateTask.dueOffsetDays === null
        ? null
        : addUtcDays(startDate, templateTask.dueOffsetDays);
    let task: OnboardingTask;
    try {
      task = await tx.onboardingTask.create({
        data: {
          tenantId: input.tenantId,
          employeeId: employee.id,
          taskCode: templateTask.code,
          title: templateTask.title,
          ownerUserId,
          dueDate,
          status: ownerUserId ? "ASSIGNED" : "NOT_STARTED",
        },
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: unknown }).code === "P2002"
      ) {
        continue;
      }
      throw error;
    }
    createdCount += 1;
    existingByCode.set(templateTask.code, {
      id: task.id,
      taskCode: templateTask.code,
      ownerUserId,
      status: task.status,
      dueDate: task.dueDate,
    });
    if (ownerUserId) {
      await notifySafely(
        {
          tenantId: input.tenantId,
          userIds: [ownerUserId],
          templateCode: "onboarding.task_assigned",
          variables: {
            task_title: templateTask.title,
            task_code: templateTask.code,
            employee_id: employee.id,
            employee_name: employee.person.legalName,
            due_date: dueDate ? dueDate.toISOString().slice(0, 10) : null,
          },
        },
        tx,
      );
    }
    void task;
  }
  return {
    employeeId: employee.id,
    created: createdCount,
    tasks: await tasksForEmployee(tx, input.tenantId, employee.id),
  };
}

async function resolveEmployeeForActor(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  employeeId: string,
) {
  if (typeof employeeId !== "string" || employeeId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { employeeId: "must_not_be_empty" });
  }
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      tenantId: true,
      companyId: true,
      person: { select: { legalName: true, personalEmail: true } },
    },
  });
  if (!employee) throw domainError("NOT_FOUND");
  if (employee.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  return employee;
}

/** Manual task generation command; requires hris.onboarding.manage. */
export async function generateOnboardingTasks(
  actorInput: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
): Promise<GenerateOnboardingTasksResult> {
  const actor = requireActor(actorInput);
  assertWritable(actor);
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await resolveEmployeeForActor(db, actor, employeeId);
    requirePermission(actor, "hris.onboarding.manage", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
    const result = await generateOnboardingTasksForEmployee(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      companyId: employee.companyId,
      actorUserId: actor.userId,
      requestId: actor.requestId,
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: employee.companyId,
      action: "ONBOARDING_TASKS_GENERATED",
      entityType: "Employee",
      entityId: employee.id,
      after: {
        created: result.created,
        taskCodes: result.tasks.map((task) => task.taskCode),
      },
    });
    return result;
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

/** Lists an employee's onboarding tasks (hris.onboarding.read or self). */
export async function listOnboardingTasks(
  actorInput: ActorContext,
  employeeId: string,
  tx?: Prisma.TransactionClient,
) {
  const actor = requireActor(actorInput);
  const db = tx ?? getPlatformPrisma();
  const employee = await resolveEmployeeForActor(db, actor, employeeId);
  const actorEmployeeId = await resolveActorEmployeeId(
    actor,
    db as unknown as ScopeDb,
  );
  const isSelf = actorEmployeeId === employee.id;
  if (!isSelf) {
    requirePermission(actor, "hris.onboarding.read", {
      tenantId: employee.tenantId,
      companyId: employee.companyId,
    });
    await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
  }
  const tasks = await tasksForEmployee(db, employee.tenantId, employee.id);
  return tasks;
}

function assertStatusTransition(current: string, next: string): void {
  if (current === next) return;
  if (TERMINAL_STATUSES.has(current)) {
    throw onboardingError("CONFLICT_STATE", 409, {
      status: "invalid_transition",
    });
  }
  if (next === "WAIVED") return;
  const currentRank = STATUS_RANK[current];
  const nextRank = STATUS_RANK[next];
  if (
    currentRank === undefined ||
    nextRank === undefined ||
    nextRank < currentRank
  ) {
    throw onboardingError("CONFLICT_STATE", 409, {
      status: "invalid_transition",
    });
  }
}

async function notifyTaskCompleted(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    task: OnboardingTask;
    actor: ActorContext;
    employee: {
      id: string;
      person: { legalName: string; personalEmail: string | null };
    };
  },
): Promise<void> {
  if (!input.task.ownerUserId && !input.employee.person.personalEmail) return;
  const employeeUserId = await findEmployeeUserId(
    tx,
    input.tenantId,
    input.employee.id,
  );
  let recipients: string[] = [];
  if (employeeUserId && employeeUserId !== input.actor.userId) {
    recipients = [employeeUserId];
  } else if (
    input.task.ownerUserId &&
    input.task.ownerUserId !== input.actor.userId
  ) {
    recipients = [input.task.ownerUserId];
  } else if (employeeUserId) {
    recipients = [employeeUserId];
  } else if (input.task.ownerUserId) {
    recipients = [input.task.ownerUserId];
  }
  if (recipients.length === 0) return;
  await notifySafely(
    {
      tenantId: input.tenantId,
      userIds: recipients,
      templateCode: "onboarding.task_completed",
      variables: {
        task_title: input.task.title,
        task_code: input.task.taskCode,
        employee_id: input.employee.id,
        employee_name: input.employee.person.legalName,
      },
    },
    tx,
  );
}

/**
 * Updates an onboarding task: status transitions, evidence reference and
 * waiver. Requires hris.onboarding.manage, or hris.self.update for a task
 * owned by the caller (task.ownerUserId === actor.userId) on the caller's own
 * employee record. WAIVED requires hris.onboarding.waive
 * (APPROVAL_REQUIRED otherwise) and a reason; requiresEvidence tasks require an
 * evidence documentId to complete. Writes ONBOARDING_TASK_UPDATED audit and
 * notifies on completion.
 */
export async function updateOnboardingTask(
  actorInput: ActorContext,
  employeeId: string,
  taskId: string,
  patch: UpdateOnboardingTaskInput,
  tx?: Prisma.TransactionClient,
) {
  const actor = requireActor(actorInput);
  assertWritable(actor);
  const parsed = parseOnboardingInput(updateOnboardingTaskSchema, patch);
  if (typeof taskId !== "string" || taskId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { taskId: "must_not_be_empty" });
  }
  const run = async (db: Prisma.TransactionClient) => {
    const employee = await resolveEmployeeForActor(db, actor, employeeId);
    const task = await db.onboardingTask.findFirst({
      where: {
        id: taskId,
        tenantId: employee.tenantId,
        employeeId: employee.id,
      },
    });
    if (!task) throw domainError("NOT_FOUND");
    const actorEmployeeId = await resolveActorEmployeeId(
      actor,
      db as unknown as ScopeDb,
    );
    const isSelfEmployee = actorEmployeeId === employee.id;
    const requirements = await loadTaskRequirements(db, {
      tenantId: employee.tenantId,
      employeeId: employee.id,
      taskCodes: [task.taskCode],
    });
    const requirement =
      requirements.get(task.taskCode) ?? DEFAULT_TASK_REQUIREMENT;
    let ownsTask =
      task.ownerUserId !== null && task.ownerUserId === actor.userId;
    let ownsTaskViaTemplate = false;
    if (
      !ownsTask &&
      task.ownerUserId === null &&
      isSelfEmployee &&
      requirement.ownerRole
    ) {
      const roleCode = requirement.ownerRole.trim();
      const upper = roleCode.toUpperCase();
      if (upper === "EMPLOYEE" || upper === "SELF") {
        ownsTask = true;
        ownsTaskViaTemplate = true;
      } else if (roleCode.length > 0) {
        const roles = await db.role.findMany({
          where: {
            AND: [
              { OR: [{ tenantId: actor.tenantId }, { tenantId: null }] },
              { OR: [{ code: roleCode }, { name: roleCode }] },
            ],
          },
          select: { id: true },
        });
        if (roles.length > 0) {
          const now = new Date();
          const assignment = await db.userRole.findFirst({
            where: {
              userId: actor.userId,
              roleId: { in: roles.map((role) => role.id) },
              effectiveFrom: { lte: now },
              AND: [
                { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
                {
                  OR: [{ companyId: null }, { companyId: employee.companyId }],
                },
              ],
            },
            select: { id: true },
          });
          if (assignment) {
            ownsTask = true;
            ownsTaskViaTemplate = true;
          }
        }
      }
    }
    let authorized = false;
    if (
      can(actor, "hris.onboarding.manage", {
        tenantId: employee.tenantId,
        companyId: employee.companyId,
      })
    ) {
      await assertEmployeeInScope(actor, employee.id, db as unknown as ScopeDb);
      authorized = true;
    }
    if (
      !authorized &&
      isSelfEmployee &&
      ownsTask &&
      can(actor, "hris.self.update", {
        tenantId: employee.tenantId,
        companyId: employee.companyId,
      })
    ) {
      authorized = true;
    }
    if (!authorized) {
      if (isSelfEmployee && ownsTask) {
        requirePermission(actor, "hris.self.update", {
          tenantId: employee.tenantId,
          companyId: employee.companyId,
        });
      } else {
        requirePermission(actor, "hris.onboarding.manage", {
          tenantId: employee.tenantId,
          companyId: employee.companyId,
        });
      }
    }
    const requestedStatus = parsed.status;
    if (requestedStatus === "WAIVED") {
      if (
        !can(actor, "hris.onboarding.waive", {
          tenantId: employee.tenantId,
          companyId: employee.companyId,
        })
      ) {
        throw onboardingError(
          "APPROVAL_REQUIRED",
          409,
          { status: "waiver_requires_approval" },
          "Waiving an onboarding task requires hris.onboarding.waive.",
        );
      }
    }
    if (requestedStatus !== undefined) {
      assertStatusTransition(task.status, requestedStatus);
    }
    const evidenceFieldPresent =
      parsed.evidenceDocumentId !== undefined ||
      parsed.documentId !== undefined;
    const evidenceInput =
      parsed.evidenceDocumentId !== undefined
        ? parsed.evidenceDocumentId
        : parsed.documentId;
    const evidenceProvided = evidenceFieldPresent
      ? (evidenceInput ?? null)
      : task.evidenceDocumentId;
    if (evidenceProvided) {
      const document = await db.document.findFirst({
        where: { id: evidenceProvided, tenantId: employee.tenantId },
        select: { id: true },
      });
      if (!document) {
        throw domainError("VALIDATION_FAILED", {
          evidenceDocumentId: "not_found",
        });
      }
    }
    const waiverReasonInput =
      parsed.waiverReason !== undefined
        ? parsed.waiverReason
        : (parsed.reason ?? null);
    const nextStatus = requestedStatus ?? task.status;
    if (
      nextStatus === "COMPLETED" &&
      requirement.requiresEvidence &&
      !evidenceProvided
    ) {
      throw domainError("VALIDATION_FAILED", {
        evidenceDocumentId: "required",
      });
    }
    if (requestedStatus === "WAIVED") {
      const reason = waiverReasonInput ?? task.waiverReason;
      if (!reason || reason.trim().length === 0) {
        throw domainError("VALIDATION_FAILED", {
          waiverReason: "must_not_be_empty",
        });
      }
    }
    const now = new Date();
    const data: Prisma.OnboardingTaskUncheckedUpdateInput = {};
    if (ownsTaskViaTemplate) data.ownerUserId = actor.userId;
    if (requestedStatus !== undefined) data.status = requestedStatus;
    if (evidenceFieldPresent) {
      data.evidenceDocumentId = evidenceInput ?? null;
    }
    if (requestedStatus === "WAIVED") {
      data.waiverReason = waiverReasonInput ?? task.waiverReason ?? null;
    } else if (
      waiverReasonInput !== null &&
      parsed.waiverReason !== undefined
    ) {
      data.waiverReason = waiverReasonInput;
    }
    if (nextStatus === "COMPLETED" && task.status !== "COMPLETED") {
      data.completedAt = now;
    } else if (requestedStatus === "COMPLETED" && task.completedAt === null) {
      data.completedAt = now;
    } else if (nextStatus === "WAIVED") {
      data.completedAt = null;
    }
    const updated = await db.onboardingTask.update({
      where: { id: task.id },
      data,
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: employee.companyId,
      action: "ONBOARDING_TASK_UPDATED",
      entityType: "OnboardingTask",
      entityId: task.id,
      before: serializeTask(task, requirement),
      after: serializeTask(updated, requirement),
    });
    if (requestedStatus === "COMPLETED" && task.status !== "COMPLETED") {
      await notifyTaskCompleted(db, {
        tenantId: employee.tenantId,
        task: updated,
        actor,
        employee: {
          id: employee.id,
          person: employee.person,
        },
      });
    }
    return serializeTask(updated, requirement);
  };
  return tx ? run(tx) : getPlatformPrisma().$transaction(run);
}

/** Completion command: marks an onboarding task COMPLETED with optional evidence. */
export async function completeOnboardingTask(
  actor: ActorContext,
  employeeId: string,
  taskId: string,
  input: CompleteOnboardingTaskInput = {},
  tx?: Prisma.TransactionClient,
) {
  const parsed = parseOnboardingInput(completeOnboardingTaskSchema, input);
  const patch: UpdateOnboardingTaskInput = { status: "COMPLETED" };
  if (parsed.evidenceDocumentId !== undefined) {
    patch.evidenceDocumentId = parsed.evidenceDocumentId;
  } else if (parsed.documentId !== undefined) {
    patch.evidenceDocumentId = parsed.documentId;
  }
  return updateOnboardingTask(actor, employeeId, taskId, patch, tx);
}

/** Waiver command: marks an onboarding task WAIVED with a mandatory reason. */
export async function waiveOnboardingTask(
  actor: ActorContext,
  employeeId: string,
  taskId: string,
  input: WaiveOnboardingTaskInput,
  tx?: Prisma.TransactionClient,
) {
  const parsed = parseOnboardingInput(waiveOnboardingTaskSchema, input);
  const reason = parsed.waiverReason ?? parsed.reason;
  if (reason === undefined) {
    throw domainError("VALIDATION_FAILED", {
      waiverReason: "must_not_be_empty",
    });
  }
  const patch: UpdateOnboardingTaskInput = {
    status: "WAIVED",
    waiverReason: reason,
  };
  if (parsed.evidenceDocumentId !== undefined) {
    patch.evidenceDocumentId = parsed.evidenceDocumentId;
  }
  return updateOnboardingTask(actor, employeeId, taskId, patch, tx);
}
