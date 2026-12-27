import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext, ActorScope } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  completeOnboardingTask,
  generateOnboardingTasks,
  generateOnboardingTasksForEmployee,
  listOnboardingTasks,
  updateOnboardingTask,
  waiveOnboardingTask,
} from "@/lib/onboarding/tasks";
import {
  archiveOnboardingTemplate,
  getOnboardingTemplate,
  listOnboardingTemplates,
  upsertOnboardingTemplate,
} from "@/lib/onboarding/templates";
import { assertOnboardingActivationGate } from "@/lib/onboarding/activation";
import { createEmployee } from "@/lib/people/employees";
import { changeEmploymentStatus } from "@/lib/people/employment-status";
import {
  applyEmploymentEvent,
  createEmploymentEvent,
} from "@/lib/people/employment-events";
import { act } from "@/lib/workflow/engine";
import type { CreateEmployeeInput } from "@/lib/people/employee-schemas";
import { invalidateConfigCache, setConfig } from "@/lib/platform/config";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");

let groupId: string;
let tenantId: string;
let otherTenantId: string;
let companyId: string;
let orgUnitId: string;
let positionId: string;
let employmentTypeId: string;
let ownerRoleId: string;
let ownerRoleCode: string;
let ownerUserId: string;
let documentTypeId: string;

const seededAuditBaseline: { STC: number; TCN: number } = { STC: 0, TCN: 0 };

class RollbackSignal extends Error {}

async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSignal();
    });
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

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function makeScope(
  scopeType: ActorScope["scopeType"],
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}

const ALL_PERMISSIONS = [
  "hris.employee.create",
  "hris.employee.read",
  "hris.employee.update",
  "hris.event.create",
  "hris.onboarding.read",
  "hris.onboarding.manage",
  "hris.onboarding.waive",
  "hris.self.read",
  "hris.self.update",
  "hris.config.manage",
  "hris.document.upload",
];

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: "user-onboarding-hr",
    tenantId,
    companyIds: [companyId],
    permissions: new Set(ALL_PERMISSIONS),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_onboarding_test",
    ...overrides,
  };
}

function validCreate(overrides: Record<string, unknown> = {}) {
  return {
    legalName: "Ayu Lestari",
    personalEmail: `ayu-${ulid()}@example.com`,
    phone: "081200000000",
    address: { city: "Jakarta" },
    emergencyContact: { name: "Ibu", phone: "0812999999" },
    education: [{ level: "S1" }],
    dateOfBirth: "1990-04-20",
    gender: "FEMALE",
    nik: "3273010101010001",
    employmentTypeId,
    startDate: "2026-01-15",
    orgUnitId,
    positionId,
    probationEndDate: "2026-04-15",
    ...overrides,
  } as CreateEmployeeInput;
}

async function createTemplate(
  tx: Prisma.TransactionClient,
  tasks: Array<{
    code: string;
    title: string;
    ownerRole?: string | null;
    dueOffsetDays?: number | null;
    required?: boolean;
    requiresEvidence?: boolean;
  }>,
  overrides: Record<string, unknown> = {},
) {
  return upsertOnboardingTemplate(
    makeActor(),
    {
      name: `Template ${ulid()}`,
      companyId,
      tasks,
      ...overrides,
    },
    tx,
  );
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-ONB-GROUP-${runMarker}`, name: "W1.4 onboarding test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ONB-TENANT-${runMarker}`,
      name: "W1.4 onboarding tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ONB-OTHER-${runMarker}`,
      name: "W1.4 onboarding other tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  otherTenantId = otherTenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `ONB-${runMarker}`,
      name: "Onboarding Company",
    },
  });
  companyId = company.id;
  const orgUnit = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId,
      type: "DEPARTMENT",
      name: "People Ops",
      code: `ONB-ENG-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgUnitId = orgUnit.id;
  const position = await prisma.position.create({
    data: {
      tenantId,
      companyId,
      title: "Engineer",
      orgUnitId,
      status: "ACTIVE",
    },
  });
  positionId = position.id;
  const employmentType = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: `FULL_TIME_${runMarker}`,
      name: "Full Time",
      active: true,
    },
  });
  employmentTypeId = employmentType.id;
  await prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "ONB-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
  ownerRoleCode = `ONB-OWNER-${runMarker}`;
  const role = await prisma.role.create({
    data: {
      tenantId,
      code: ownerRoleCode,
      name: "Onboarding Owner",
      kind: "TENANT",
    },
  });
  ownerRoleId = role.id;
  const ownerUser = await prisma.user.create({
    data: {
      tenantId,
      name: "Onboarding Owner",
      email: `owner-${runMarker}@example.com`,
      status: "ACTIVE",
    },
  });
  ownerUserId = ownerUser.id;
  await prisma.userRole.create({
    data: {
      userId: ownerUserId,
      roleId: ownerRoleId,
      companyId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  const documentType = await prisma.documentType.create({
    data: {
      tenantId,
      code: `ONB_DOC_${runMarker}`,
      name: "Onboarding Evidence",
      active: true,
    },
  });
  documentTypeId = documentType.id;
  for (const code of [
    "onboarding.task_assigned",
    "onboarding.task_completed",
  ]) {
    await prisma.notificationTemplate.create({
      data: {
        tenantId,
        code,
        channel: "IN_APP",
        locale: "en",
        subject: `${code} subject`,
        body: `${code} {{task_title}}`,
        active: true,
      },
    });
  }
});

afterEach(() => {
  invalidateConfigCache();
});

afterAll(async () => {
  // Rollback-only fixtures should leave no audit rows in the throwaway tenant.
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only onboarding fixtures, found ${strayAuditRows} audit rows.`,
    );
  }
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.notificationTemplate.deleteMany({ where: { tenantId } });
  await prisma.onboardingTask.deleteMany({ where: { tenantId } });
  const templates = await prisma.onboardingTemplate.findMany({
    where: { tenantId },
    select: { id: true },
  });
  if (templates.length > 0) {
    await prisma.onboardingTemplateTask.deleteMany({
      where: { templateId: { in: templates.map((template) => template.id) } },
    });
  }
  await prisma.onboardingTemplate.deleteMany({ where: { tenantId } });
  await prisma.document.deleteMany({ where: { tenantId } });
  await prisma.documentType.deleteMany({ where: { tenantId } });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.employmentEvent.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.userRole.deleteMany({ where: { userId: ownerUserId } });
  await prisma.role.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, otherTenantId] } },
  });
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

describe("onboarding templates", () => {
  it(
    "creates, lists, updates and archives a tenant-scoped template with ordered tasks",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await upsertOnboardingTemplate(
          actor,
          {
            name: "Default onboarding",
            companyId,
            employmentTypeId,
            tasks: [
              {
                code: "SIGN_CONTRACT",
                title: "Sign contract",
                ownerRole: ownerRoleCode,
                dueOffsetDays: 1,
                required: true,
                requiresEvidence: true,
              },
              {
                code: "MEET_BUDDY",
                title: "Meet buddy",
                ownerRole: "EMPLOYEE",
                dueOffsetDays: 3,
                required: false,
                requiresEvidence: false,
              },
            ],
          },
          tx,
        );
        expect(created.companyId).toBe(companyId);
        expect(created.employmentTypeId).toBe(employmentTypeId);
        expect(created.active).toBe(true);
        expect(created.tasks.map((task) => task.code)).toEqual([
          "SIGN_CONTRACT",
          "MEET_BUDDY",
        ]);
        expect(created.tasks.map((task) => task.order)).toEqual([0, 1]);
        expect(created.tasks[0]?.required).toBe(true);
        expect(created.tasks[0]?.requiresEvidence).toBe(true);
        expect(created.tasks[1]?.required).toBe(false);

        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "ONBOARDING_TEMPLATE_UPDATED" },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.entityId).toBe(created.id);

        const listed = await listOnboardingTemplates(actor, {}, tx);
        expect(listed.map((template) => template.id)).toContain(created.id);
        const detail = await getOnboardingTemplate(actor, created.id, tx);
        expect(detail.name).toBe("Default onboarding");

        const updated = await upsertOnboardingTemplate(
          actor,
          {
            templateId: created.id,
            name: "Updated onboarding",
            tasks: [
              {
                code: "MEET_BUDDY",
                title: "Meet buddy first",
                required: true,
              },
            ],
          },
          tx,
        );
        expect(updated.name).toBe("Updated onboarding");
        expect(updated.tasks).toHaveLength(1);
        expect(updated.tasks[0]?.code).toBe("MEET_BUDDY");

        const archived = await archiveOnboardingTemplate(actor, created.id, tx);
        expect(archived.active).toBe(false);
        const archiveAudits = await tx.auditEvent.findMany({
          where: { tenantId, action: "ONBOARDING_TEMPLATE_ARCHIVED" },
        });
        expect(archiveAudits).toHaveLength(1);

        const denied = await captureError(
          upsertOnboardingTemplate(
            makeActor({ permissions: new Set() }),
            { name: "Denied", companyId, tasks: [] },
            tx,
          ),
        );
        expect(denied).toBeInstanceOf(PermissionError);
        expect((denied as PermissionError).code).toBe("FORBIDDEN_SCOPE");

        const duplicateCodes = await captureError(
          upsertOnboardingTemplate(
            actor,
            {
              name: "Duplicate codes",
              companyId,
              tasks: [
                { code: "DUP", title: "One" },
                { code: "dup", title: "Two" },
              ],
            },
            tx,
          ),
        );
        expect(duplicateCodes).toBeInstanceOf(DomainError);
        expect((duplicateCodes as DomainError).code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects cross-tenant template reads and writes",
    async () => {
      await withRollback(async (tx) => {
        const foreign = await tx.onboardingTemplate.create({
          data: { tenantId: otherTenantId, name: "Foreign template" },
        });
        const readError = await captureError(
          getOnboardingTemplate(makeActor(), foreign.id, tx),
        );
        expect(readError).toBeInstanceOf(DomainError);
        expect((readError as DomainError).code).toBe("TENANT_SCOPE_VIOLATION");
        const updateError = await captureError(
          upsertOnboardingTemplate(
            makeActor(),
            { templateId: foreign.id, name: "Hijacked" },
            tx,
          ),
        );
        expect(updateError).toBeInstanceOf(DomainError);
        expect((updateError as DomainError).code).toBe(
          "TENANT_SCOPE_VIOLATION",
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("onboarding task generation", () => {
  it(
    "generates tasks on createEmployee, idempotently on replay, with assignment notifications",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          {
            code: "SIGN_CONTRACT",
            title: "Sign contract",
            ownerRole: ownerRoleCode,
            dueOffsetDays: 2,
            required: true,
            requiresEvidence: true,
          },
          {
            code: "MEET_BUDDY",
            title: "Meet buddy",
            ownerRole: "EMPLOYEE",
            dueOffsetDays: 0,
            required: false,
          },
        ]);
        const input = validCreate();
        const created = await createEmployee(actor, input, tx);
        const tasks = await tx.onboardingTask.findMany({
          where: { tenantId, employeeId: created.employeeId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        expect(tasks.map((task) => task.taskCode)).toEqual([
          "SIGN_CONTRACT",
          "MEET_BUDDY",
        ]);
        expect(tasks[0]?.status).toBe("ASSIGNED");
        expect(tasks[0]?.ownerUserId).toBe(ownerUserId);
        expect(tasks[0]?.dueDate?.toISOString()).toBe(
          "2026-01-17T00:00:00.000Z",
        );
        expect(tasks[1]?.status).toBe("NOT_STARTED");
        expect(tasks[1]?.ownerUserId).toBeNull();
        const assignedMessages = await tx.notificationMessage.findMany({
          where: {
            tenantId,
            templateCode: "onboarding.task_assigned",
          },
        });
        expect(assignedMessages).toHaveLength(1);
        expect(assignedMessages[0]?.userId).toBe(ownerUserId);

        const regenerated = await generateOnboardingTasks(
          actor,
          created.employeeId,
          tx,
        );
        expect(regenerated.created).toBe(0);
        expect(regenerated.tasks).toHaveLength(2);
        const directReplay = await generateOnboardingTasksForEmployee(tx, {
          tenantId,
          employeeId: created.employeeId,
        });
        expect(directReplay.created).toBe(0);
        expect(
          await tx.onboardingTask.count({
            where: { tenantId, employeeId: created.employeeId },
          }),
        ).toBe(2);
        expect(
          await tx.notificationMessage.count({
            where: { tenantId, templateCode: "onboarding.task_assigned" },
          }),
        ).toBe(1);

        const listed = await listOnboardingTasks(actor, created.employeeId, tx);
        expect(listed.map((task) => task.taskCode)).toEqual([
          "SIGN_CONTRACT",
          "MEET_BUDDY",
        ]);
        expect(listed[0]?.required).toBe(true);
        expect(listed[1]?.required).toBe(false);

        const selfUser = await tx.user.create({
          data: {
            tenantId,
            name: "Self Employee",
            email: input.personalEmail ?? `self-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: selfUser.id,
          tenantId,
          email: selfUser.email,
          employeeId: created.employeeId,
        });
        const selfActor = makeActor({
          userId: selfUser.id,
          permissions: new Set(),
          scopes: [makeScope("OWN", { companyId: null })],
        });
        const selfTasks = await listOnboardingTasks(
          selfActor,
          created.employeeId,
          tx,
        );
        expect(selfTasks).toHaveLength(2);

        const denied = await captureError(
          listOnboardingTasks(
            makeActor({ permissions: new Set(), userId: "other-user" }),
            created.employeeId,
            tx,
          ),
        );
        expect(denied).toBeInstanceOf(PermissionError);
        expect((denied as PermissionError).code).toBe("FORBIDDEN_SCOPE");

        const crossTenant = await captureError(
          listOnboardingTasks(
            makeActor({ tenantId: otherTenantId }),
            created.employeeId,
            tx,
          ),
        );
        expect(crossTenant).toBeInstanceOf(DomainError);
        expect((crossTenant as DomainError).code).toBe(
          "TENANT_SCOPE_VIOLATION",
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("onboarding task completion and waiver", () => {
  it(
    "enforces evidence, permissions, transitions, audit and completion notification",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          {
            code: "EVIDENCE_TASK",
            title: "Upload KTP",
            required: true,
            requiresEvidence: true,
          },
          {
            code: "OWNED_TASK",
            title: "Sign policy",
            ownerRole: ownerRoleCode,
            required: true,
          },
          {
            code: "WAIVE_ME",
            title: "Optional form",
            required: false,
          },
          {
            code: "SELF_TASK",
            title: "Complete personal details",
            ownerRole: "EMPLOYEE",
            required: false,
          },
          {
            code: "UNOWNED_TASK",
            title: "Unowned task",
            ownerRole: "NO_SUCH_ROLE",
            required: false,
          },
        ]);
        const input = validCreate();
        const created = await createEmployee(actor, input, tx);
        const tasks = await tx.onboardingTask.findMany({
          where: { tenantId, employeeId: created.employeeId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        const [evidenceTask, ownedTask, waiveTask] = tasks;
        const selfTask = tasks.find((task) => task.taskCode === "SELF_TASK");
        const unownedTask = tasks.find(
          (task) => task.taskCode === "UNOWNED_TASK",
        );
        if (
          !evidenceTask ||
          !ownedTask ||
          !waiveTask ||
          !selfTask ||
          !unownedTask
        ) {
          throw new Error("Expected onboarding tasks to be generated.");
        }
        expect(unownedTask.ownerUserId).toBeNull();
        expect(selfTask.ownerUserId).toBeNull();
        const selfUser = await tx.user.create({
          data: {
            tenantId,
            name: "Self Employee",
            email: input.personalEmail ?? `self-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: selfUser.id,
          tenantId,
          email: selfUser.email,
          employeeId: created.employeeId,
        });
        const replay = await generateOnboardingTasks(
          actor,
          created.employeeId,
          tx,
        );
        expect(replay.created).toBe(0);
        const backfilledSelfTask = await tx.onboardingTask.findUniqueOrThrow({
          where: { id: selfTask.id },
        });
        expect(backfilledSelfTask.ownerUserId).toBe(selfUser.id);
        expect(backfilledSelfTask.status).toBe("ASSIGNED");

        const missingEvidence = await captureError(
          completeOnboardingTask(
            actor,
            created.employeeId,
            evidenceTask.id,
            {},
            tx,
          ),
        );
        expect(missingEvidence).toBeInstanceOf(DomainError);
        expect((missingEvidence as DomainError).code).toBe("VALIDATION_FAILED");
        expect(
          (missingEvidence as DomainError).fields?.evidenceDocumentId,
        ).toBe("required");

        const badDocument = await captureError(
          completeOnboardingTask(
            actor,
            created.employeeId,
            evidenceTask.id,
            { evidenceDocumentId: "missing-document" },
            tx,
          ),
        );
        expect(badDocument).toBeInstanceOf(DomainError);
        expect((badDocument as DomainError).code).toBe("VALIDATION_FAILED");
        expect((badDocument as DomainError).fields?.evidenceDocumentId).toBe(
          "not_found",
        );

        const document = await tx.document.create({
          data: {
            tenantId,
            companyId,
            documentTypeId,
            entityType: "EMPLOYEE",
            entityId: created.employeeId,
            title: "KTP scan",
            createdBy: actor.userId,
          },
        });
        const completed = await completeOnboardingTask(
          actor,
          created.employeeId,
          evidenceTask.id,
          { evidenceDocumentId: document.id },
          tx,
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completed.evidenceDocumentId).toBe(document.id);
        expect(completed.completedAt).not.toBeNull();

        const clearedEvidence = await captureError(
          updateOnboardingTask(
            actor,
            created.employeeId,
            evidenceTask.id,
            { evidenceDocumentId: null },
            tx,
          ),
        );
        expect(clearedEvidence).toBeInstanceOf(DomainError);
        expect((clearedEvidence as DomainError).code).toBe("VALIDATION_FAILED");
        expect(
          (clearedEvidence as DomainError).fields?.evidenceDocumentId,
        ).toBe("required");
        const persistedEvidenceTask = await tx.onboardingTask.findUniqueOrThrow(
          {
            where: { id: evidenceTask.id },
          },
        );
        expect(persistedEvidenceTask.evidenceDocumentId).toBe(document.id);

        const updatedOwned = await updateOnboardingTask(
          actor,
          created.employeeId,
          ownedTask.id,
          { status: "IN_PROGRESS" },
          tx,
        );
        expect(updatedOwned.status).toBe("IN_PROGRESS");
        await completeOnboardingTask(
          actor,
          created.employeeId,
          ownedTask.id,
          {},
          tx,
        );
        const completionMessages = await tx.notificationMessage.findMany({
          where: { tenantId, templateCode: "onboarding.task_completed" },
        });
        expect(completionMessages).toHaveLength(2);
        expect(
          completionMessages.every((message) => message.userId === selfUser.id),
        ).toBe(true);

        const noWaiveActor = makeActor({
          permissions: new Set(
            ALL_PERMISSIONS.filter((perm) => perm !== "hris.onboarding.waive"),
          ),
        });
        const waiverDenied = await captureError(
          waiveOnboardingTask(
            noWaiveActor,
            created.employeeId,
            waiveTask.id,
            { reason: "Not applicable" },
            tx,
          ),
        );
        expect(waiverDenied).toBeInstanceOf(DomainError);
        expect((waiverDenied as DomainError).code).toBe("APPROVAL_REQUIRED");
        expect((waiverDenied as DomainError).httpStatus).toBe(409);

        const missingReason = await captureError(
          waiveOnboardingTask(
            actor,
            created.employeeId,
            waiveTask.id,
            { reason: "" },
            tx,
          ),
        );
        expect(missingReason).toBeInstanceOf(DomainError);
        expect((missingReason as DomainError).code).toBe("VALIDATION_FAILED");

        const waived = await waiveOnboardingTask(
          actor,
          created.employeeId,
          waiveTask.id,
          { reason: "Not applicable" },
          tx,
        );
        expect(waived.status).toBe("WAIVED");
        expect(waived.waiverReason).toBe("Not applicable");
        expect(waived.completedAt).toBeNull();

        const terminalTransition = await captureError(
          updateOnboardingTask(
            actor,
            created.employeeId,
            waiveTask.id,
            { status: "COMPLETED" },
            tx,
          ),
        );
        expect(terminalTransition).toBeInstanceOf(DomainError);
        expect((terminalTransition as DomainError).code).toBe("CONFLICT_STATE");

        const deniedUpdate = await captureError(
          updateOnboardingTask(
            makeActor({ permissions: new Set(), userId: "someone-else" }),
            created.employeeId,
            waiveTask.id,
            { status: "IN_PROGRESS" },
            tx,
          ),
        );
        expect(deniedUpdate).toBeInstanceOf(PermissionError);
        expect((deniedUpdate as PermissionError).code).toBe("FORBIDDEN_SCOPE");
        const selfActor = makeActor({
          userId: selfUser.id,
          permissions: new Set(["hris.self.update"]),
        });
        const selfCompleted = await completeOnboardingTask(
          selfActor,
          created.employeeId,
          selfTask.id,
          {},
          tx,
        );
        expect(selfCompleted.status).toBe("COMPLETED");
        const selfUnownedDenied = await captureError(
          completeOnboardingTask(
            selfActor,
            created.employeeId,
            unownedTask.id,
            {},
            tx,
          ),
        );
        expect(selfUnownedDenied).toBeInstanceOf(PermissionError);
        expect((selfUnownedDenied as PermissionError).code).toBe(
          "FORBIDDEN_SCOPE",
        );
        const selfOtherOwnerDenied = await captureError(
          completeOnboardingTask(
            selfActor,
            created.employeeId,
            ownedTask.id,
            {},
            tx,
          ),
        );
        expect(selfOtherOwnerDenied).toBeInstanceOf(PermissionError);
        expect((selfOtherOwnerDenied as PermissionError).code).toBe(
          "FORBIDDEN_SCOPE",
        );
        const unownedTaskStillOpen = await tx.onboardingTask.findUniqueOrThrow({
          where: { id: unownedTask.id },
        });
        expect(unownedTaskStillOpen.status).toBe("NOT_STARTED");
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "ONBOARDING_TASK_UPDATED" },
        });
        expect(audits.length).toBeGreaterThanOrEqual(4);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("onboarding activation gate", () => {
  it(
    "blocks PREBOARDING -> ACTIVE with ONBOARDING_INCOMPLETE until required tasks finish and allows optional tasks open",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "REQUIRED_TASK", title: "Required", required: true },
          { code: "OPTIONAL_TASK", title: "Optional", required: false },
        ]);
        const created = await createEmployee(actor, validCreate(), tx);
        const tasks = await tx.onboardingTask.findMany({
          where: { tenantId, employeeId: created.employeeId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });
        const requiredTask = tasks.find(
          (task) => task.taskCode === "REQUIRED_TASK",
        );
        if (!requiredTask) throw new Error("Missing required task.");

        await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const blocked = await captureError(
          changeEmploymentStatus(
            actor,
            created.employeeId,
            { status: "ACTIVE" },
            tx,
          ),
        );
        expect(blocked).toBeInstanceOf(DomainError);
        expect((blocked as DomainError).code).toBe("ONBOARDING_INCOMPLETE");
        expect((blocked as DomainError).httpStatus).toBe(409);
        expect((blocked as DomainError).fields?.openTasks).toBe(
          "REQUIRED_TASK",
        );

        const directGate = await captureError(
          assertOnboardingActivationGate(tx, {
            tenantId,
            employeeId: created.employeeId,
            fromStatus: "PREBOARDING",
            toStatus: "ACTIVE",
          }),
        );
        expect(directGate).toBeInstanceOf(DomainError);
        expect((directGate as DomainError).code).toBe("ONBOARDING_INCOMPLETE");

        await completeOnboardingTask(
          actor,
          created.employeeId,
          requiredTask.id,
          {},
          tx,
        );
        const activated = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "ACTIVE", reason: "Onboarding complete" },
          tx,
        );
        expect(activated.status).toBe("ACTIVE");
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { employment: true },
        });
        expect(employee.status).toBe("ACTIVE");
        expect(employee.employment?.status).toBe("ACTIVE");
        const events = await tx.employmentEvent.findMany({
          where: { tenantId, employeeId: created.employeeId },
        });
        expect(
          events.some(
            (event) =>
              event.eventType === "STATUS_CHANGE" && event.status === "APPLIED",
          ),
        ).toBe(true);
        const appliedAudits = await tx.auditEvent.findMany({
          where: { tenantId, action: "EMPLOYMENT_EVENT_APPLIED" },
        });
        expect(appliedAudits).toHaveLength(1);
        const outbox = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "employment.status.changed" },
        });
        expect(outbox).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the gate at command time for future-dated and workflow-configured paths",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "COMMAND_GATE_TASK", title: "Required", required: true },
        ]);
        const approver = await tx.user.create({
          data: {
            tenantId,
            name: "Gate Approver",
            email: `gate-approver-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "EMPLOYMENT_EVENT",
            version: 1,
            active: true,
            config: {
              steps: [
                {
                  key: "hrd",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: approver.id,
                  assigneeStrategy: "ANY",
                },
              ],
              allowSelfApproval: false,
            },
          },
        });
        const created = await createEmployee(actor, validCreate(), tx);
        await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const futureBlocked = await captureError(
          changeEmploymentStatus(
            actor,
            created.employeeId,
            { status: "ACTIVE", effectiveDate: "2099-01-01" },
            tx,
          ),
        );
        expect(futureBlocked).toBeInstanceOf(DomainError);
        expect((futureBlocked as DomainError).code).toBe(
          "ONBOARDING_INCOMPLETE",
        );
        expect((futureBlocked as DomainError).httpStatus).toBe(409);
        const workflowBlocked = await captureError(
          changeEmploymentStatus(
            actor,
            created.employeeId,
            { status: "ACTIVE", reason: "Workflow gate probe" },
            tx,
          ),
        );
        expect(workflowBlocked).toBeInstanceOf(DomainError);
        expect((workflowBlocked as DomainError).code).toBe(
          "ONBOARDING_INCOMPLETE",
        );
        expect(
          await tx.workflowInstance.count({
            where: { tenantId, type: "EMPLOYMENT_EVENT" },
          }),
        ).toBe(0);
        expect(
          await tx.employmentEvent.count({
            where: {
              tenantId,
              employeeId: created.employeeId,
              eventType: { in: ["STATUS_CHANGE", "PROBATION_CONFIRM"] },
            },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "fails closed when only an unrelated company template matches an open required task",
    async () => {
      await withRollback(async (tx) => {
        const companyB = await tx.company.create({
          data: {
            tenantId,
            groupId,
            code: `ONB-B-${ulid()}`,
            name: "Company B",
          },
        });
        const bothActor = makeActor({
          companyIds: [companyId, companyB.id],
        });
        const templateA = await upsertOnboardingTemplate(
          bothActor,
          {
            name: "Company A template",
            companyId,
            tasks: [
              { code: "CROSS_CODE", title: "Required on A", required: true },
            ],
          },
          tx,
        );
        await upsertOnboardingTemplate(
          bothActor,
          {
            name: "Company B template",
            companyId: companyB.id,
            tasks: [
              {
                code: "CROSS_CODE",
                title: "Optional on B",
                required: false,
              },
            ],
          },
          tx,
        );
        const created = await createEmployee(makeActor(), validCreate(), tx);
        await upsertOnboardingTemplate(
          bothActor,
          { templateId: templateA.id, tasks: [] },
          tx,
        );
        await setConfig(
          makeActor(),
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const blocked = await captureError(
          changeEmploymentStatus(
            makeActor(),
            created.employeeId,
            { status: "ACTIVE" },
            tx,
          ),
        );
        expect(blocked).toBeInstanceOf(DomainError);
        expect((blocked as DomainError).code).toBe("ONBOARDING_INCOMPLETE");
        expect((blocked as DomainError).httpStatus).toBe(409);
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
        });
        expect(employee.status).toBe("PREBOARDING");
        const task = await tx.onboardingTask.findFirstOrThrow({
          where: {
            tenantId,
            employeeId: created.employeeId,
            taskCode: "CROSS_CODE",
          },
        });
        expect(task.status).toBe("NOT_STARTED");
        expect(
          await tx.employmentEvent.count({
            where: {
              tenantId,
              employeeId: created.employeeId,
              eventType: { in: ["STATUS_CHANGE", "PROBATION_CONFIRM"] },
            },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the gate for direct createEmploymentEvent future and workflow STATUS_CHANGE",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "DIRECT_GATE_TASK", title: "Required", required: true },
        ]);
        const created = await createEmployee(actor, validCreate(), tx);
        await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const now = new Date();
        const futureBlocked = await captureError(
          createEmploymentEvent(
            actor,
            created.employeeId,
            {
              eventType: "STATUS_CHANGE",
              effectiveDate: "2099-01-01",
              reason: "Future activation",
              status: "ACTIVE",
            },
            { tx, now },
          ),
        );
        expect(futureBlocked).toBeInstanceOf(DomainError);
        expect((futureBlocked as DomainError).code).toBe(
          "ONBOARDING_INCOMPLETE",
        );
        expect((futureBlocked as DomainError).httpStatus).toBe(409);

        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "EMPLOYMENT_EVENT",
            version: 1,
            active: true,
            config: {
              steps: [
                {
                  key: "hrd",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: `approver-${runMarker}`,
                  assigneeStrategy: "ANY",
                },
              ],
              allowSelfApproval: false,
            },
          },
        });
        const workflowBlocked = await captureError(
          createEmploymentEvent(
            actor,
            created.employeeId,
            {
              eventType: "STATUS_CHANGE",
              effectiveDate: now.toISOString().slice(0, 10),
              reason: "Workflow activation",
              status: "ACTIVE",
            },
            { tx, now },
          ),
        );
        expect(workflowBlocked).toBeInstanceOf(DomainError);
        expect((workflowBlocked as DomainError).code).toBe(
          "ONBOARDING_INCOMPLETE",
        );
        expect((workflowBlocked as DomainError).httpStatus).toBe(409);
        expect(
          await tx.employmentEvent.count({
            where: {
              tenantId,
              employeeId: created.employeeId,
              eventType: { in: ["STATUS_CHANGE", "PROBATION_CONFIRM"] },
            },
          }),
        ).toBe(0);
        expect(
          await tx.workflowInstance.count({
            where: { tenantId, type: "EMPLOYMENT_EVENT" },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "does not block activation when the gate config is disabled by default",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "OPEN_TASK", title: "Open", required: true },
        ]);
        const created = await createEmployee(actor, validCreate(), tx);
        const activated = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "PROBATION" },
          tx,
        );
        expect(activated.status).toBe("PROBATION");
        const open = await tx.onboardingTask.count({
          where: {
            tenantId,
            employeeId: created.employeeId,
            status: { in: ["NOT_STARTED", "ASSIGNED", "IN_PROGRESS"] },
          },
        });
        expect(open).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employee-owned task ownership resolution", () => {
  it(
    "lets the employee complete an EMPLOYEE-owned task generated before the user existed",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          {
            code: "LATE_USER_TASK",
            title: "Complete personal details",
            ownerRole: "EMPLOYEE",
            required: false,
          },
        ]);
        const input = validCreate();
        const created = await createEmployee(actor, input, tx);
        const task = await tx.onboardingTask.findFirstOrThrow({
          where: {
            tenantId,
            employeeId: created.employeeId,
            taskCode: "LATE_USER_TASK",
          },
        });
        expect(task.ownerUserId).toBeNull();
        const selfUser = await tx.user.create({
          data: {
            tenantId,
            name: "Late Self Employee",
            email: input.personalEmail ?? `late-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: selfUser.id,
          tenantId,
          email: selfUser.email,
          employeeId: created.employeeId,
        });
        const selfActor = makeActor({
          userId: selfUser.id,
          permissions: new Set(["hris.self.update"]),
        });
        const completed = await completeOnboardingTask(
          selfActor,
          created.employeeId,
          task.id,
          {},
          tx,
        );
        expect(completed.status).toBe("COMPLETED");
        expect(completed.ownerUserId).toBe(selfUser.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employment status workflow and scheduling semantics", () => {
  it(
    "keeps future-dated transitions PREBOARDING and SCHEDULED until the apply job",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await createEmployee(actor, validCreate(), tx);
        const result = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "ACTIVE", effectiveDate: "2099-01-01" },
          tx,
        );
        expect(result.eventStatus).toBe("SCHEDULED");
        expect(result.workflowInstanceId).toBeNull();
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { employment: true },
        });
        expect(employee.status).toBe("PREBOARDING");
        expect(employee.employment?.status).toBe("PREBOARDING");
        const event = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: result.eventId },
        });
        expect(event.status).toBe("SCHEDULED");
        expect(event.appliedAt).toBeNull();
        expect(event.effectiveDate.toISOString()).toBe(
          "2099-01-01T00:00:00.000Z",
        );
        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "EMPLOYMENT_EVENT_APPLIED" },
          }),
        ).toBe(0);
        expect(
          await tx.domainEvent.count({
            where: { tenantId, eventType: "employment.status.changed" },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "starts the EMPLOYMENT_EVENT workflow and applies the event after approval",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const approver = await tx.user.create({
          data: {
            tenantId,
            name: "HR Approver",
            email: `approver-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "EMPLOYMENT_EVENT",
            version: 1,
            active: true,
            config: {
              steps: [
                {
                  key: "hrd",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: approver.id,
                  assigneeStrategy: "ANY",
                },
              ],
              allowSelfApproval: false,
            },
          },
        });
        const created = await createEmployee(actor, validCreate(), tx);
        const result = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "ACTIVE", reason: "Approved join" },
          tx,
        );
        expect(result.eventStatus).toBe("PENDING_APPROVAL");
        expect(result.workflowInstanceId).toBeTruthy();
        const pendingEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { employment: true },
        });
        expect(pendingEmployee.status).toBe("PREBOARDING");
        expect(pendingEmployee.employment?.status).toBe("PREBOARDING");
        const instances = await tx.workflowInstance.findMany({
          where: { tenantId, type: "EMPLOYMENT_EVENT" },
          include: { tasks: true },
        });
        expect(instances).toHaveLength(1);
        expect(instances[0]?.entityId).toBe(result.eventId);
        expect(instances[0]?.status).toBe("IN_REVIEW");
        expect(instances[0]?.tasks).toHaveLength(1);
        const pendingEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: result.eventId },
        });
        expect(pendingEvent.status).toBe("PENDING_APPROVAL");
        expect(pendingEvent.workflowInstanceId).toBe(instances[0]?.id);

        const taskId = instances[0]?.tasks[0]?.id;
        if (!taskId) throw new Error("Expected a workflow task.");
        const acted = await act(
          makeActor({ userId: approver.id }),
          taskId,
          "APPROVE",
          "Approved",
          { tx },
        );
        expect(acted.status).toBe("COMPLETED");
        const appliedEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { employment: true },
        });
        expect(appliedEmployee.status).toBe("ACTIVE");
        expect(appliedEmployee.employment?.status).toBe("ACTIVE");
        const appliedEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: result.eventId },
        });
        expect(appliedEvent.status).toBe("APPLIED");
        expect(appliedEvent.appliedAt).not.toBeNull();
        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "EMPLOYMENT_EVENT_APPLIED" },
          }),
        ).toBe(1);
        expect(
          await tx.domainEvent.count({
            where: { tenantId, eventType: "employment.status.changed" },
          }),
        ).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the activation gate when a scheduled event is applied",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "GATE_TASK", title: "Required task", required: true },
        ]);
        const created = await createEmployee(actor, validCreate(), tx);
        const scheduled = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "ACTIVE", effectiveDate: "2099-01-01" },
          tx,
        );
        expect(scheduled.eventStatus).toBe("SCHEDULED");
        await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const applyDate = new Date("2099-01-02T00:00:00.000Z");
        const scheduledEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: scheduled.eventId },
        });
        const blocked = await captureError(
          applyEmploymentEvent(tx, {
            event: scheduledEvent,
            actor,
            appliedAt: applyDate,
          }),
        );
        expect(blocked).toBeInstanceOf(DomainError);
        expect((blocked as DomainError).code).toBe("ONBOARDING_INCOMPLETE");
        expect((blocked as DomainError).httpStatus).toBe(409);
        const stillEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
        });
        expect(stillEmployee.status).toBe("PREBOARDING");
        const stillEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: scheduled.eventId },
        });
        expect(stillEvent.status).toBe("SCHEDULED");
        const requiredTask = await tx.onboardingTask.findFirstOrThrow({
          where: {
            tenantId,
            employeeId: created.employeeId,
            taskCode: "GATE_TASK",
          },
        });
        await completeOnboardingTask(
          actor,
          created.employeeId,
          requiredTask.id,
          {},
          tx,
        );
        const freshScheduledEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: scheduled.eventId },
        });
        const applied = await applyEmploymentEvent(tx, {
          event: freshScheduledEvent,
          actor,
          appliedAt: applyDate,
        });
        expect(applied.status).toBe("APPLIED");
        const activeEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
        });
        expect(activeEmployee.status).toBe("ACTIVE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the activation gate on the workflow-approved apply path",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        await createTemplate(tx, [
          { code: "FLOW_GATE_TASK", title: "Required task", required: true },
        ]);
        const approver = await tx.user.create({
          data: {
            tenantId,
            name: "HR Approver Gate",
            email: `approver-gate-${ulid()}@example.com`,
            status: "ACTIVE",
          },
        });
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "EMPLOYMENT_EVENT",
            version: 1,
            active: true,
            config: {
              steps: [
                {
                  key: "hrd",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: approver.id,
                  assigneeStrategy: "ANY",
                },
              ],
              allowSelfApproval: false,
            },
          },
        });
        const created = await createEmployee(actor, validCreate(), tx);
        const pending = await changeEmploymentStatus(
          actor,
          created.employeeId,
          { status: "ACTIVE", reason: "Gate workflow probe" },
          tx,
        );
        expect(pending.eventStatus).toBe("PENDING_APPROVAL");
        await setConfig(
          actor,
          {
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            companyId,
          },
          tx,
        );
        const instance = await tx.workflowInstance.findFirstOrThrow({
          where: { tenantId, type: "EMPLOYMENT_EVENT" },
          include: { tasks: true },
        });
        const taskId = instance.tasks[0]?.id;
        if (!taskId) throw new Error("Expected a workflow task.");
        const acted = await act(
          makeActor({ userId: approver.id }),
          taskId,
          "APPROVE",
          "Approved with pending gate",
          { tx },
        );
        expect(acted.status).toBe("APPROVED");
        const event = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: pending.eventId },
        });
        expect(event.status).toBe("PENDING_APPROVAL");
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
        });
        expect(employee.status).toBe("PREBOARDING");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
