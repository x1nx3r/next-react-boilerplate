import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import * as eventsRoute from "@/app/api/v1/employees/[employeeId]/events/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { getRegisteredJobNames } from "@/lib/platform/jobs";
import { act, cancelWorkflow } from "@/lib/workflow/engine";
import {
  getEmployeeTimeline,
  listEmploymentEvents,
} from "@/lib/people/employment-event-queries";
import {
  cancelEmploymentEvent,
  createEmploymentEvent,
  runApplyScheduledEventsJob,
} from "@/lib/people/employment-events";

const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  tx: null as unknown,
  idempotencyCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));

vi.mock("@/lib/platform/idempotency", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/platform/idempotency")>();
  return {
    ...actual,
    withIdempotency: async (
      _client: unknown,
      params: Record<string, unknown>,
      handler: (tx: Prisma.TransactionClient) => Promise<unknown>,
    ) => {
      routeState.idempotencyCalls.push(params);
      if (!routeState.tx) throw new Error("route test tx is not set");
      const result = await handler(routeState.tx as Prisma.TransactionClient);
      if (
        result &&
        typeof result === "object" &&
        "body" in (result as Record<string, unknown>)
      ) {
        const wrapped = result as { status?: number; body: unknown };
        return {
          replayed: false,
          status: wrapped.status ?? 200,
          body: wrapped.body,
        };
      }
      return { replayed: false, status: 200, body: result };
    },
  };
});

vi.mock("@/lib/platform/outbox", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform/outbox")>();
  return {
    ...actual,
    dispatchEvents: async () => ({ processed: 0, delivered: 0, failed: 0 }),
  };
});

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
const NOW = new Date("2026-06-15T10:00:00.000Z");
const TODAY = "2026-06-15";
const FUTURE = "2026-06-25";

let groupId: string;
let tenantId: string;
let otherTenantId: string;
let companyAId: string;
let companyBId: string;
let companyCId: string;
let orgUnitAId: string;
let orgUnitA2Id: string;
let orgUnitBId: string;
let orgUnitCId: string;
let positionAId: string;
let positionA2Id: string;
let positionBId: string;
let positionCId: string;
let fullTimeId: string;
let otherFullTimeId: string;
let levelId: string;
let gradeId: string;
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

async function captureDomainError(
  promise: Promise<unknown>,
): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("Expected a DomainError to be thrown.");
}

async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected a PermissionError to be thrown.");
}

async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}

function makeScope(
  scopeType: ScopeTypeValue,
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId: null,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}

function hrActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-${runMarker}`,
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.event.create",
      "hris.timeline.read",
      "hris.employee.read",
    ]),
    scopes: [makeScope("TENANT")],
    impersonation: null,
    requestId: "req_employment_events_test",
    ...overrides,
  };
}

async function seedEmployee(
  tx: Prisma.TransactionClient,
  options: {
    code?: string;
    companyId?: string;
    orgUnitId?: string;
    positionId?: string;
    status?:
      | "PREBOARDING"
      | "PROBATION"
      | "ACTIVE"
      | "NOTICE_PERIOD"
      | "TERMINATED"
      | "ARCHIVED";
    legalName?: string;
    personalEmail?: string;
    employment?: Partial<Prisma.EmploymentUncheckedCreateInput>;
    person?: Partial<Prisma.PersonUncheckedCreateInput>;
  } = {},
) {
  const companyId = options.companyId ?? companyAId;
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: options.legalName ?? `Event Person ${ulid()}`,
      personalEmail: options.personalEmail ?? `event-${ulid()}@example.com`,
      ...options.person,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: options.code ?? `EMP-${ulid()}`,
      companyId,
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  const employment = await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      orgUnitId: options.orgUnitId ?? orgUnitAId,
      positionId: options.positionId ?? positionAId,
      employmentTypeId: fullTimeId,
      startDate: new Date("2021-01-01T00:00:00.000Z"),
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: PAST,
      ...options.employment,
    },
  });
  return { person, employee, employment };
}

async function createDocument(
  tx: Prisma.TransactionClient,
  companyId = companyAId,
): Promise<string> {
  const documentType = await tx.documentType.create({
    data: {
      tenantId,
      code: `DT-${ulid()}`,
      name: "Contract",
      active: true,
    },
  });
  const document = await tx.document.create({
    data: {
      tenantId,
      companyId,
      documentTypeId: documentType.id,
      entityType: "Employee",
      entityId: "pending",
      title: "Supporting document",
      createdBy: `user-${runMarker}`,
    },
  });
  return document.id;
}

async function createStepWorkflow(
  tx: Prisma.TransactionClient,
  approverUserId: string,
): Promise<void> {
  await tx.workflowDefinition.updateMany({
    where: { tenantId, type: "EMPLOYMENT_EVENT", active: true },
    data: { active: false },
  });
  await tx.workflowDefinition.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_EVENT",
      version: 2,
      active: true,
      config: {
        steps: [
          {
            key: "approver",
            mode: "SEQUENTIAL",
            approverSource: "USER",
            userId: approverUserId,
          },
        ],
        allowSelfApproval: false,
      },
    },
  });
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-EVT-GROUP-${runMarker}`, name: "W1.3 events test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-EVT-TENANT-${runMarker}`,
      name: "W1.3 events tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-EVT-OTHER-${runMarker}`,
      name: "W1.3 other tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  otherTenantId = otherTenant.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `B-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
  const companyC = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Company C",
    },
  });
  companyCId = companyC.id;
  const orgUnitA = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId: companyAId,
      type: "DEPARTMENT",
      name: "Engineering",
      code: `ENG-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgUnitAId = orgUnitA.id;
  const orgUnitA2 = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId: companyAId,
      type: "TEAM",
      name: "Platform",
      code: `PLT-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgUnitA2Id = orgUnitA2.id;
  const orgUnitB = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId: companyBId,
      type: "DEPARTMENT",
      name: "Operations",
      code: `OPS-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgUnitBId = orgUnitB.id;
  const orgUnitC = await prisma.organizationUnit.create({
    data: {
      tenantId: otherTenantId,
      companyId: companyCId,
      type: "DEPARTMENT",
      name: "Other",
      code: `OTH-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgUnitCId = orgUnitC.id;
  const level = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "LEVEL",
      code: "L3",
      name: "Level 3",
      active: true,
    },
  });
  levelId = level.id;
  const grade = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "GRADE",
      code: "G5",
      name: "Grade 5",
      active: true,
    },
  });
  gradeId = grade.id;
  const fullTime = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      active: true,
    },
  });
  fullTimeId = fullTime.id;
  const positionA = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyAId,
      title: "Software Engineer",
      orgUnitId: orgUnitAId,
      status: "ACTIVE",
    },
  });
  positionAId = positionA.id;
  const positionA2 = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyAId,
      title: "Senior Software Engineer",
      orgUnitId: orgUnitAId,
      levelId,
      gradeId,
      status: "ACTIVE",
    },
  });
  positionA2Id = positionA2.id;
  const positionB = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyBId,
      title: "Operations Officer",
      orgUnitId: orgUnitBId,
      status: "ACTIVE",
    },
  });
  positionBId = positionB.id;
  const positionC = await prisma.position.create({
    data: {
      tenantId: otherTenantId,
      companyId: companyCId,
      title: "Other Role",
      orgUnitId: orgUnitCId,
      status: "ACTIVE",
    },
  });
  positionCId = positionC.id;
  const otherFullTime = await prisma.masterValue.create({
    data: {
      tenantId: otherTenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      active: true,
    },
  });
  otherFullTimeId = otherFullTime.id;
  await prisma.employeeCodeTemplate.create({
    data: {
      tenantId: otherTenantId,
      prefix: "OTH-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
  await prisma.employeeCodeTemplate.create({
    data: {
      tenantId,
      prefix: "TST-",
      sequenceLength: 5,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });
  await prisma.workflowDefinition.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_EVENT",
      version: 1,
      active: true,
      config: { steps: [], allowSelfApproval: false },
    },
  });
  const otherPerson = await prisma.person.create({
    data: {
      tenantId: otherTenantId,
      legalName: "Other Tenant Person",
      personalEmail: `other-${runMarker}@example.com`,
    },
  });
  const otherEmployee = await prisma.employee.create({
    data: {
      tenantId: otherTenantId,
      personId: otherPerson.id,
      employeeCode: `OTH-${runMarker}`,
      companyId: companyCId,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  await prisma.employment.create({
    data: {
      tenantId: otherTenantId,
      employeeId: otherEmployee.id,
      companyId: companyCId,
      orgUnitId: orgUnitCId,
      positionId: positionCId,
      startDate: new Date("2021-01-01T00:00:00.000Z"),
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
});

afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls = [];
});

afterAll(async () => {
  for (const id of [tenantId, otherTenantId]) {
    const strayAuditRows = await prisma.auditEvent.count({
      where: { tenantId: id },
    });
    if (strayAuditRows !== 0) {
      throw new Error(
        `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
      );
    }
  }
  await prisma.workflowTask.deleteMany({ where: { tenantId } });
  await prisma.approvalAction.deleteMany({ where: { tenantId } });
  await prisma.workflowInstance.deleteMany({ where: { tenantId } });
  await prisma.workflowDefinition.deleteMany({ where: { tenantId } });
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.employmentEvent.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.documentVersion.deleteMany({ where: { tenantId } });
  await prisma.document.deleteMany({ where: { tenantId } });
  await prisma.documentType.deleteMany({ where: { tenantId } });
  await prisma.onboardingTask.deleteMany({ where: { tenantId } });
  await prisma.configEntry.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.employee.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.person.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.employeeCodeTemplate.deleteMany({
    where: { tenantId: otherTenantId },
  });
  await prisma.masterValue.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.position.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.organizationUnit.deleteMany({
    where: { tenantId: otherTenantId },
  });
  await prisma.company.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.tenant.delete({ where: { id: otherTenantId } });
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

describe("employment event validation", () => {
  it(
    "requires documents for PROMOTION/TRANSFER/COMPANY_CHANGE and validates effective dates",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const { employee } = await seedEmployee(tx);
        const missingDoc = await captureDomainError(
          createEmploymentEvent(
            actor,
            employee.id,
            {
              eventType: "PROMOTION",
              effectiveDate: TODAY,
              reason: "Promotion",
              positionId: positionA2Id,
            },
            { tx, now: NOW },
          ),
        );
        expect(missingDoc.code).toBe("EVENT_DOCUMENT_REQUIRED");
        expect(missingDoc.httpStatus).toBe(422);
        expect(missingDoc.fields?.documentId).toBe("required");

        const documentId = await createDocument(tx);
        const tooOld = await captureDomainError(
          createEmploymentEvent(
            actor,
            employee.id,
            {
              eventType: "PROMOTION",
              effectiveDate: "2026-05-01",
              reason: "Promotion",
              positionId: positionA2Id,
              documentId,
            },
            { tx, now: NOW },
          ),
        );
        expect(tooOld.code).toBe("EFFECTIVE_DATE_INVALID");
        expect(tooOld.httpStatus).toBe(422);
        expect(tooOld.fields?.effectiveDate).toBe("too_old");

        const missingReason = await captureDomainError(
          createEmploymentEvent(
            actor,
            employee.id,
            {
              eventType: "TRANSFER",
              effectiveDate: TODAY,
              reason: "   ",
              orgUnitId: orgUnitA2Id,
              documentId,
            },
            { tx, now: NOW },
          ),
        );
        expect(missingReason.code).toBe("VALIDATION_FAILED");
        const whitespaceDocumentInputs = [
          { eventType: "PROMOTION", positionId: positionA2Id },
          { eventType: "TRANSFER", orgUnitId: orgUnitA2Id },
          {
            eventType: "COMPANY_CHANGE",
            companyId: companyBId,
            orgUnitId: orgUnitBId,
            positionId: positionBId,
          },
        ] as const;
        for (const input of whitespaceDocumentInputs) {
          const whitespaceDocument = await captureDomainError(
            createEmploymentEvent(
              actor,
              employee.id,
              {
                ...input,
                effectiveDate: TODAY,
                reason: "Whitespace document",
                documentId: "   ",
              },
              { tx, now: NOW },
            ),
          );
          expect(whitespaceDocument.code).toBe("EVENT_DOCUMENT_REQUIRED");
          expect(whitespaceDocument.httpStatus).toBe(422);
        }
        expect(
          await tx.employmentEvent.count({
            where: { tenantId, employeeId: employee.id },
          }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employment event application", () => {
  it(
    "applies scheduled events based on the tenant timezone calendar day",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const { employee, employment } = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: "2026-06-26",
            reason: "Timezone scheduled promotion",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("SCHEDULED");
        const notDue = await runApplyScheduledEventsJob(
          new Date("2026-06-25T16:00:00.000Z"),
          { tx, tenantId },
        );
        expect(notDue).toEqual({ checked: 0, applied: 0, failed: 0 });
        expect(
          (
            await tx.employmentEvent.findUniqueOrThrow({
              where: { id: created.eventId },
            })
          ).status,
        ).toBe("SCHEDULED");
        const due = await runApplyScheduledEventsJob(
          new Date("2026-06-25T18:00:00.000Z"),
          { tx, tenantId },
        );
        expect(due).toEqual({ checked: 1, applied: 1, failed: 0 });
        expect(
          (
            await tx.employmentEvent.findUniqueOrThrow({
              where: { id: created.eventId },
            })
          ).status,
        ).toBe("APPLIED");
        expect(
          (
            await tx.employment.findUniqueOrThrow({
              where: { id: employment.id },
            })
          ).positionId,
        ).toBe(positionA2Id);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "applies PROMOTION immediately with position projection, snapshots and outbox event",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const { employee, employment } = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: TODAY,
            reason: "Promotion to senior",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("APPLIED");
        expect(created.appliedAt).not.toBeNull();
        const updatedEmployment = await tx.employment.findUniqueOrThrow({
          where: { id: employment.id },
        });
        expect(updatedEmployment.positionId).toBe(positionA2Id);
        expect(updatedEmployment.version).toBe(employment.version + 1);
        const row = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        const before = row.beforeSnapshot as Record<string, unknown>;
        const after = row.afterSnapshot as {
          request: Record<string, unknown>;
          applied: Record<string, unknown>;
        };
        expect(before.positionId).toBe(positionAId);
        expect(after.request.positionId).toBe(positionA2Id);
        expect(after.applied.positionId).toBe(positionA2Id);
        expect(after.applied.levelId).toBe(levelId);
        expect(after.applied.gradeId).toBe(gradeId);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, entityId: created.eventId },
          orderBy: { occurredAt: "asc" },
        });
        expect(audits.map((audit) => audit.action)).toEqual([
          "EMPLOYMENT_EVENT_CREATED",
          "EMPLOYMENT_EVENT_APPLIED",
        ]);
        const outbox = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "employment.assignment.changed" },
        });
        expect(outbox).toHaveLength(1);
        expect((outbox[0]?.payload as Record<string, unknown>).positionId).toBe(
          positionA2Id,
        );
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "keeps future-dated events SCHEDULED and applies them via the scheduled job on the effective date",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const { employee, employment } = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: FUTURE,
            reason: "Scheduled promotion",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("SCHEDULED");
        const beforeJob = await tx.employment.findUniqueOrThrow({
          where: { id: employment.id },
        });
        expect(beforeJob.positionId).toBe(positionAId);
        const earlyRun = await runApplyScheduledEventsJob(
          new Date("2026-06-24T16:00:00.000Z"),
          { tx, tenantId },
        );
        expect(earlyRun.applied).toBe(0);
        const stillScheduled = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        expect(stillScheduled.status).toBe("SCHEDULED");
        const dueRun = await runApplyScheduledEventsJob(
          new Date("2026-06-25T00:00:00.000Z"),
          { tx, tenantId },
        );
        expect(dueRun.checked).toBe(1);
        expect(dueRun.applied).toBe(1);
        expect(dueRun.failed).toBe(0);
        const applied = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        expect(applied.status).toBe("APPLIED");
        expect(applied.appliedAt?.toISOString()).toBe(
          "2026-06-25T00:00:00.000Z",
        );
        const afterJob = await tx.employment.findUniqueOrThrow({
          where: { id: employment.id },
        });
        expect(afterJob.positionId).toBe(positionA2Id);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "applies TRANSFER and PROBATION_CONFIRM and enforces status transitions",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const transferTarget = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const transfer = await createEmploymentEvent(
          actor,
          transferTarget.employee.id,
          {
            eventType: "TRANSFER",
            effectiveDate: TODAY,
            reason: "Move to platform",
            orgUnitId: orgUnitA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(transfer.status).toBe("APPLIED");
        const moved = await tx.employment.findUniqueOrThrow({
          where: { id: transferTarget.employment.id },
        });
        expect(moved.orgUnitId).toBe(orgUnitA2Id);
        const transferEvents = await tx.domainEvent.findMany({
          where: {
            tenantId,
            eventType: "employment.assignment.changed",
            aggregateId: transferTarget.employee.id,
          },
        });
        expect(transferEvents).toHaveLength(1);
        expect(
          (transferEvents[0]?.payload as Record<string, unknown>).orgUnitId,
        ).toBe(orgUnitA2Id);

        const probation = await seedEmployee(tx, { status: "PROBATION" });
        const confirmed = await createEmploymentEvent(
          actor,
          probation.employee.id,
          {
            eventType: "PROBATION_CONFIRM",
            effectiveDate: TODAY,
            reason: "Probation passed",
          },
          { tx, now: NOW },
        );
        expect(confirmed.status).toBe("APPLIED");
        const confirmedEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: probation.employee.id },
        });
        const confirmedEmployment = await tx.employment.findUniqueOrThrow({
          where: { id: probation.employment.id },
        });
        expect(confirmedEmployee.status).toBe("ACTIVE");
        expect(confirmedEmployment.status).toBe("ACTIVE");
        expect(confirmedEmployment.statusEffectiveAt.toISOString()).toBe(
          "2026-06-15T00:00:00.000Z",
        );
        const confirmAgain = await captureDomainError(
          createEmploymentEvent(
            actor,
            probation.employee.id,
            {
              eventType: "PROBATION_CONFIRM",
              effectiveDate: TODAY,
              reason: "Already confirmed",
            },
            { tx, now: NOW },
          ),
        );
        expect(confirmAgain.code).toBe("CONFLICT_STATE");
        expect(confirmAgain.httpStatus).toBe(409);

        const active = await seedEmployee(tx, { status: "ACTIVE" });
        const notice = await createEmploymentEvent(
          actor,
          active.employee.id,
          {
            eventType: "STATUS_CHANGE",
            effectiveDate: TODAY,
            reason: "Resignation notice",
            status: "NOTICE_PERIOD",
          },
          { tx, now: NOW },
        );
        expect(notice.status).toBe("APPLIED");
        const noticeEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: active.employee.id },
        });
        expect(noticeEmployee.status).toBe("NOTICE_PERIOD");

        const terminated = await seedEmployee(tx, { status: "TERMINATED" });
        const invalid = await captureDomainError(
          createEmploymentEvent(
            actor,
            terminated.employee.id,
            {
              eventType: "STATUS_CHANGE",
              effectiveDate: TODAY,
              reason: "Return to active",
              status: "ACTIVE",
            },
            { tx, now: NOW },
          ),
        );
        expect(invalid.code).toBe("CONFLICT_STATE");
        expect(invalid.httpStatus).toBe(409);
        expect(invalid.fields?.status).toBe("invalid_transition");

        const leaving = await seedEmployee(tx, { status: "ACTIVE" });
        const terminatedEvent = await createEmploymentEvent(
          actor,
          leaving.employee.id,
          {
            eventType: "STATUS_CHANGE",
            effectiveDate: TODAY,
            reason: "Termination",
            status: "TERMINATED",
          },
          { tx, now: NOW },
        );
        expect(terminatedEvent.status).toBe("APPLIED");
        const leavingEvents = await tx.domainEvent.findMany({
          where: { tenantId, aggregateId: leaving.employee.id },
        });
        expect(leavingEvents.map((event) => event.eventType).sort()).toEqual([
          "employee.terminated",
          "employment.status.changed",
        ]);

        const resigning = await seedEmployee(tx, { status: "ACTIVE" });
        const resignation = await createEmploymentEvent(
          actor,
          resigning.employee.id,
          {
            eventType: "RESIGNATION",
            effectiveDate: TODAY,
            reason: "Resigning",
          },
          { tx, now: NOW },
        );
        expect(resignation.status).toBe("APPLIED");
        const resigningEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: resigning.employee.id },
        });
        expect(resigningEmployee.status).toBe("NOTICE_PERIOD");
        const badResignation = await captureDomainError(
          createEmploymentEvent(
            actor,
            active.employee.id,
            {
              eventType: "RESIGNATION",
              effectiveDate: TODAY,
              reason: "Invalid resignation",
              status: "ACTIVE",
            },
            { tx, now: NOW },
          ),
        );
        expect(badResignation.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces the onboarding activation gate for PREBOARDING status changes",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const preboarding = await seedEmployee(tx, { status: "PREBOARDING" });
        await tx.onboardingTask.create({
          data: {
            tenantId,
            employeeId: preboarding.employee.id,
            taskCode: "SIGN_CONTRACT",
            title: "Sign contract",
            status: "NOT_STARTED",
          },
        });
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId: companyAId,
            area: "EMPLOYMENT",
            key: "onboarding_gate_activation",
            value: true,
            effectiveFrom: PAST,
            createdBy: `user-${runMarker}`,
          },
        });
        const blocked = await captureDomainError(
          createEmploymentEvent(
            actor,
            preboarding.employee.id,
            {
              eventType: "STATUS_CHANGE",
              effectiveDate: TODAY,
              reason: "Activate",
              status: "ACTIVE",
            },
            { tx, now: NOW },
          ),
        );
        expect(blocked.code).toBe("ONBOARDING_INCOMPLETE");
        expect(blocked.httpStatus).toBe(409);
        await tx.onboardingTask.updateMany({
          where: { tenantId, employeeId: preboarding.employee.id },
          data: { status: "COMPLETED", completedAt: NOW },
        });
        const activated = await createEmploymentEvent(
          actor,
          preboarding.employee.id,
          {
            eventType: "STATUS_CHANGE",
            effectiveDate: TODAY,
            reason: "Activate",
            status: "ACTIVE",
          },
          { tx, now: NOW },
        );
        expect(activated.status).toBe("APPLIED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "MANAGER_CHANGE closes the previous PRIMARY assignment and creates the new PRIMARY",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const target = await seedEmployee(tx);
        const managerOne = await seedEmployee(tx, { status: "ACTIVE" });
        const managerTwo = await seedEmployee(tx, { status: "ACTIVE" });
        await tx.reportingAssignment.create({
          data: {
            tenantId,
            employeeId: target.employee.id,
            managerEmployeeId: managerOne.employee.id,
            type: "PRIMARY",
            effectiveFrom: new Date("2021-01-01T00:00:00.000Z"),
            effectiveTo: null,
          },
        });
        const event = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "MANAGER_CHANGE",
            effectiveDate: TODAY,
            reason: "New manager",
            managerEmployeeId: managerTwo.employee.id,
          },
          { tx, now: NOW },
        );
        expect(event.status).toBe("APPLIED");
        const assignments = await tx.reportingAssignment.findMany({
          where: {
            tenantId,
            employeeId: target.employee.id,
            type: "PRIMARY",
          },
          orderBy: { effectiveFrom: "asc" },
        });
        expect(assignments).toHaveLength(2);
        expect(assignments[0]?.managerEmployeeId).toBe(managerOne.employee.id);
        expect(assignments[0]?.effectiveTo?.toISOString()).toBe(
          "2026-06-14T00:00:00.000Z",
        );
        expect(assignments[1]?.managerEmployeeId).toBe(managerTwo.employee.id);
        expect(assignments[1]?.effectiveFrom.toISOString()).toBe(
          "2026-06-15T00:00:00.000Z",
        );
        expect(assignments[1]?.effectiveTo).toBeNull();
        const activePrimary = assignments.filter(
          (row) =>
            row.effectiveFrom.getTime() <= NOW.getTime() &&
            (row.effectiveTo === null ||
              row.effectiveTo.getTime() >= NOW.getTime()),
        );
        expect(activePrimary).toHaveLength(1);
        const selfError = await captureDomainError(
          createEmploymentEvent(
            actor,
            target.employee.id,
            {
              eventType: "MANAGER_CHANGE",
              effectiveDate: TODAY,
              reason: "Self manager",
              managerEmployeeId: target.employee.id,
            },
            { tx, now: NOW },
          ),
        );
        expect(selfError.code).toBe("SELF_MANAGER_INVALID");
        const inactiveManager = await seedEmployee(tx, {
          status: "TERMINATED",
        });
        const inactiveError = await captureDomainError(
          createEmploymentEvent(
            actor,
            target.employee.id,
            {
              eventType: "MANAGER_CHANGE",
              effectiveDate: TODAY,
              reason: "Inactive manager",
              managerEmployeeId: inactiveManager.employee.id,
            },
            { tx, now: NOW },
          ),
        );
        expect(inactiveError.code).toBe("MANAGER_INACTIVE");
        const changedEvents = await tx.domainEvent.findMany({
          where: {
            tenantId,
            eventType: "employment.assignment.changed",
            aggregateId: target.employee.id,
          },
        });
        expect(changedEvents).toHaveLength(1);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "CONTRACT_CHANGE updates contract dates and cancels pending contract alerts",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const target = await seedEmployee(tx, {
          status: "ACTIVE",
          employment: {
            contractEndDate: new Date("2026-07-01T00:00:00.000Z"),
          },
        });
        const user = await tx.user.create({
          data: {
            name: "HR User",
            email: `hr-${ulid()}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        const alert = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId: user.id,
            templateCode: "contract.expiry.upcoming",
            channel: "IN_APP",
            status: "QUEUED",
            payload: { employeeId: target.employee.id },
          },
        });
        const otherAlert = await tx.notificationMessage.create({
          data: {
            tenantId,
            userId: user.id,
            templateCode: "contract.expiry.upcoming",
            channel: "IN_APP",
            status: "QUEUED",
            payload: { employeeId: "someone-else" },
          },
        });
        const event = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "CONTRACT_CHANGE",
            effectiveDate: TODAY,
            reason: "Contract renewal",
            contractEndDate: "2027-01-01",
            endDate: "2026-12-31",
          },
          { tx, now: NOW },
        );
        expect(event.status).toBe("APPLIED");
        const updated = await tx.employment.findUniqueOrThrow({
          where: { id: target.employment.id },
        });
        expect(updated.contractEndDate?.toISOString()).toBe(
          "2027-01-01T00:00:00.000Z",
        );
        expect(updated.endDate?.toISOString()).toBe("2026-12-31T00:00:00.000Z");
        expect(
          await tx.notificationMessage.findUnique({ where: { id: alert.id } }),
        ).toBeNull();
        expect(
          await tx.notificationMessage.findUnique({
            where: { id: otherAlert.id },
          }),
        ).not.toBeNull();
        const row = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: event.eventId },
        });
        const after = row.afterSnapshot as {
          applied: Record<string, unknown>;
        };
        expect(after.applied.cancelledAlerts).toBe(1);
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "EMPLOYMENT_EVENT_APPLIED",
            entityId: event.eventId,
          },
        });
        expect(audit).not.toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "COMPANY_CHANGE closes the old employment and creates a new employee in the target company",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const target = await seedEmployee(tx, { status: "ACTIVE" });
        const documentId = await createDocument(tx);
        const event = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "COMPANY_CHANGE",
            effectiveDate: TODAY,
            reason: "Transfer to operations company",
            companyId: companyBId,
            orgUnitId: orgUnitBId,
            positionId: positionBId,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(event.status).toBe("APPLIED");
        const oldEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: target.employee.id },
        });
        expect(oldEmployee.status).toBe("TERMINATED");
        expect(oldEmployee.statusEffectiveAt.toISOString()).toBe(
          "2026-06-14T00:00:00.000Z",
        );
        const oldEmployment = await tx.employment.findUniqueOrThrow({
          where: { id: target.employment.id },
        });
        expect(oldEmployment.status).toBe("TERMINATED");
        expect(oldEmployment.endDate?.toISOString()).toBe(
          "2026-06-14T00:00:00.000Z",
        );
        const newEmployee = await tx.employee.findFirst({
          where: {
            tenantId,
            personId: target.person.id,
            id: { not: target.employee.id },
          },
          include: { employment: true, events: true },
        });
        expect(newEmployee).not.toBeNull();
        expect(newEmployee?.companyId).toBe(companyBId);
        expect(newEmployee?.status).toBe("PREBOARDING");
        expect(newEmployee?.employeeCode).toMatch(/^TST-/);
        expect(newEmployee?.employment?.companyId).toBe(companyBId);
        expect(newEmployee?.employment?.orgUnitId).toBe(orgUnitBId);
        expect(newEmployee?.employment?.positionId).toBe(positionBId);
        expect(newEmployee?.employment?.startDate.toISOString()).toBe(
          "2026-06-15T00:00:00.000Z",
        );
        expect(newEmployee?.employment?.status).toBe("PREBOARDING");
        expect(
          newEmployee?.events.some((row) => row.eventType === "JOIN"),
        ).toBe(true);
        const outbox = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "employment.started" },
        });
        expect(outbox).toHaveLength(1);
        expect(outbox[0]?.aggregateId).toBe(newEmployee?.id);
        const statusEvents = await tx.domainEvent.findMany({
          where: {
            tenantId,
            eventType: "employment.status.changed",
            aggregateId: target.employee.id,
          },
        });
        expect(statusEvents).toHaveLength(1);
        const row = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: event.eventId },
        });
        const after = row.afterSnapshot as {
          applied: Record<string, unknown>;
        };
        expect(after.applied.newEmployeeId).toBe(newEmployee?.id);
        const createdAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            companyId: companyBId,
            action: "EMPLOYEE_CREATED",
            entityId: newEmployee?.id ?? "",
          },
        });
        expect(createdAudit).not.toBeNull();
        const restrictedActor = hrActor({ companyIds: [companyAId] });
        const forbiddenCompany = await capturePermissionError(
          createEmploymentEvent(
            restrictedActor,
            target.employee.id,
            {
              eventType: "COMPANY_CHANGE",
              effectiveDate: TODAY,
              reason: "Out of scope company",
              companyId: companyBId,
              orgUnitId: orgUnitBId,
              positionId: positionBId,
              documentId,
            },
            { tx, now: NOW },
          ),
        );
        expect(forbiddenCompany.code).toBe("FORBIDDEN_SCOPE");
        const groupWithoutTargetCompany = hrActor({
          userId: `group-${ulid()}`,
          companyIds: [companyAId, companyBId],
          scopes: [makeScope("GROUP")],
        });
        const crossTenantDenied = await capturePermissionError(
          createEmploymentEvent(
            groupWithoutTargetCompany,
            target.employee.id,
            {
              eventType: "COMPANY_CHANGE",
              effectiveDate: TODAY,
              reason: "Cross-tenant outside company scope",
              companyId: companyCId,
              orgUnitId: orgUnitCId,
              positionId: positionCId,
              documentId,
            },
            { tx, now: NOW },
          ),
        );
        expect(crossTenantDenied.code).toBe("TENANT_SCOPE_VIOLATION");
        const otherGroup = await tx.group.create({
          data: { code: `OTHER-GRP-${ulid()}`, name: "Other group" },
        });
        const otherGroupTenant = await tx.tenant.create({
          data: {
            groupId: otherGroup.id,
            code: `OTHER-T-${ulid()}`,
            name: "Other group tenant",
            defaultTimezone: "Asia/Jakarta",
          },
        });
        const otherGroupCompany = await tx.company.create({
          data: {
            tenantId: otherGroupTenant.id,
            groupId: otherGroup.id,
            code: `OTHER-C-${ulid()}`,
            name: "Other group company",
          },
        });
        const groupWrongGroupActor = hrActor({
          userId: `group2-${ulid()}`,
          companyIds: [companyAId, companyBId, otherGroupCompany.id],
          scopes: [makeScope("GROUP")],
        });
        const crossGroupDenied = await capturePermissionError(
          createEmploymentEvent(
            groupWrongGroupActor,
            target.employee.id,
            {
              eventType: "COMPANY_CHANGE",
              effectiveDate: TODAY,
              reason: "Cross-group company change",
              companyId: otherGroupCompany.id,
              orgUnitId: orgUnitCId,
              positionId: positionCId,
              documentId,
            },
            { tx, now: NOW },
          ),
        );
        expect(crossGroupDenied.code).toBe("TENANT_SCOPE_VIOLATION");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employment event workflows and cancellation", () => {
  it(
    "starts an EMPLOYMENT_EVENT workflow, applies on approval and schedules future events",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const approver = await tx.user.create({
          data: {
            name: "Approver",
            email: `approver-${ulid()}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        await createStepWorkflow(tx, approver.id);
        const approverActor: ActorContext = {
          userId: approver.id,
          tenantId,
          companyIds: [companyAId],
          permissions: new Set(),
          scopes: [makeScope("TENANT")],
          impersonation: null,
          requestId: "req_approver",
        };
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: TODAY,
            reason: "Promotion via workflow",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("PENDING_APPROVAL");
        expect(created.workflowInstanceId).not.toBeNull();
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: created.workflowInstanceId ?? "" },
          include: { tasks: true },
        });
        expect(instance.type).toBe("EMPLOYMENT_EVENT");
        expect(instance.entityType).toBe("EmploymentEvent");
        expect(instance.entityId).toBe(created.eventId);
        expect(instance.status).toBe("IN_REVIEW");
        expect(instance.tasks).toHaveLength(1);
        const task = instance.tasks[0];
        expect(task?.assigneeUserId).toBe(approver.id);
        const completed = await act(
          approverActor,
          task?.id ?? "",
          "APPROVE",
          undefined,
          { tx, now: NOW },
        );
        expect(completed.status).toBe("COMPLETED");
        const applied = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        expect(applied.status).toBe("APPLIED");
        expect(
          (
            await tx.employment.findUniqueOrThrow({
              where: { id: target.employment.id },
            })
          ).positionId,
        ).toBe(positionA2Id);

        const futureTarget = await seedEmployee(tx);
        const futureDocument = await createDocument(tx);
        const futureCreated = await createEmploymentEvent(
          actor,
          futureTarget.employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: FUTURE,
            reason: "Future promotion via workflow",
            positionId: positionA2Id,
            documentId: futureDocument,
          },
          { tx, now: NOW },
        );
        expect(futureCreated.status).toBe("PENDING_APPROVAL");
        const futureInstance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: futureCreated.workflowInstanceId ?? "" },
          include: { tasks: true },
        });
        await act(
          approverActor,
          futureInstance.tasks[0]?.id ?? "",
          "APPROVE",
          undefined,
          { tx, now: NOW },
        );
        const scheduled = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: futureCreated.eventId },
        });
        expect(scheduled.status).toBe("SCHEDULED");
        expect(
          (
            await tx.employment.findUniqueOrThrow({
              where: { id: futureTarget.employment.id },
            })
          ).positionId,
        ).toBe(positionAId);
        await runApplyScheduledEventsJob(new Date("2026-06-25T00:00:00.000Z"), {
          tx,
          tenantId,
        });
        const appliedFuture = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: futureCreated.eventId },
        });
        expect(appliedFuture.status).toBe("APPLIED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "cancels PENDING_APPROVAL and SCHEDULED events with their workflow instance",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const approver = await tx.user.create({
          data: {
            name: "Approver",
            email: `approver-${ulid()}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        await createStepWorkflow(tx, approver.id);
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const pending = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "TRANSFER",
            effectiveDate: TODAY,
            reason: "Move team",
            orgUnitId: orgUnitA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(pending.status).toBe("PENDING_APPROVAL");
        const cancelled = await cancelEmploymentEvent(
          actor,
          target.employee.id,
          pending.eventId,
          { reason: "No longer needed" },
          { tx, now: NOW },
        );
        expect(cancelled.status).toBe("CANCELLED");
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: pending.workflowInstanceId ?? "" },
          include: { tasks: true },
        });
        expect(instance.status).toBe("CANCELLED");
        expect(
          instance.tasks.every((task) => task.status === "CANCELLED"),
        ).toBe(true);
        const cancelAction = await tx.approvalAction.findFirst({
          where: { instanceId: instance.id, action: "CANCEL" },
        });
        expect(cancelAction?.comment).toBe("No longer needed");
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "EMPLOYMENT_EVENT_CANCELLED",
            entityId: pending.eventId,
          },
        });
        expect(audit).not.toBeNull();
        const again = await captureDomainError(
          cancelEmploymentEvent(
            actor,
            target.employee.id,
            pending.eventId,
            {},
            { tx, now: NOW },
          ),
        );
        expect(again.code).toBe("CONFLICT_STATE");

        await tx.workflowDefinition.updateMany({
          where: { tenantId, type: "EMPLOYMENT_EVENT", active: true },
          data: { active: false },
        });
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "EMPLOYMENT_EVENT",
            version: 3,
            active: true,
            config: { steps: [], allowSelfApproval: false },
          },
        });
        const scheduled = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "TRANSFER",
            effectiveDate: FUTURE,
            reason: "Future move",
            orgUnitId: orgUnitA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(scheduled.status).toBe("SCHEDULED");
        const cancelledScheduled = await cancelEmploymentEvent(
          actor,
          target.employee.id,
          scheduled.eventId,
          {},
          { tx, now: NOW },
        );
        expect(cancelledScheduled.status).toBe("CANCELLED");
        const doubleCancel = await captureDomainError(
          cancelWorkflow(
            actor,
            pending.workflowInstanceId ?? "",
            "Cancel again",
            { tx, now: NOW },
          ),
        );
        expect(doubleCancel.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "projects workflow rejection onto the linked employment event",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const approver = await tx.user.create({
          data: {
            name: "Approver",
            email: `reject-${ulid()}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        await createStepWorkflow(tx, approver.id);
        const approverActor: ActorContext = {
          userId: approver.id,
          tenantId,
          companyIds: [companyAId],
          permissions: new Set(),
          scopes: [makeScope("TENANT")],
          impersonation: null,
          requestId: "req_reject_approver",
        };
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: TODAY,
            reason: "Promotion to reject",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("PENDING_APPROVAL");
        const instance = await tx.workflowInstance.findUniqueOrThrow({
          where: { id: created.workflowInstanceId ?? "" },
          include: { tasks: true },
        });
        const rejected = await act(
          approverActor,
          instance.tasks[0]?.id ?? "",
          "REJECT",
          "Not approved",
          { tx, now: NOW },
        );
        expect(rejected.status).toBe("REJECTED");
        expect(
          (
            await tx.workflowInstance.findUniqueOrThrow({
              where: { id: instance.id },
            })
          ).status,
        ).toBe("REJECTED");
        const rejectedEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        expect(rejectedEvent.status).toBe("REJECTED");
        expect(
          await tx.auditEvent.findFirst({
            where: {
              tenantId,
              action: "EMPLOYMENT_EVENT_REJECTED",
              entityId: created.eventId,
            },
          }),
        ).not.toBeNull();
        expect(
          await getEmployeeTimeline(actor, target.employee.id, tx),
        ).toHaveLength(0);
        const cancelRejected = await captureDomainError(
          cancelEmploymentEvent(
            actor,
            target.employee.id,
            created.eventId,
            {},
            { tx, now: NOW },
          ),
        );
        expect(cancelRejected.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "projects workflow cancellation onto the linked employment event",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const approver = await tx.user.create({
          data: {
            name: "Approver",
            email: `cancel-${ulid()}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        await createStepWorkflow(tx, approver.id);
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const created = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "TRANSFER",
            effectiveDate: TODAY,
            reason: "Transfer to cancel",
            orgUnitId: orgUnitA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(created.status).toBe("PENDING_APPROVAL");
        const cancelled = await cancelWorkflow(
          actor,
          created.workflowInstanceId ?? "",
          "No longer needed",
          { tx, now: NOW },
        );
        expect(cancelled.status).toBe("CANCELLED");
        const cancelledEvent = await tx.employmentEvent.findUniqueOrThrow({
          where: { id: created.eventId },
        });
        expect(cancelledEvent.status).toBe("CANCELLED");
        expect(
          await tx.auditEvent.findFirst({
            where: {
              tenantId,
              action: "EMPLOYMENT_EVENT_CANCELLED",
              entityId: created.eventId,
            },
          }),
        ).not.toBeNull();
        expect(
          await getEmployeeTimeline(actor, target.employee.id, tx),
        ).toHaveLength(0);
        const cancelAgain = await captureDomainError(
          cancelEmploymentEvent(
            actor,
            target.employee.id,
            created.eventId,
            {},
            { tx, now: NOW },
          ),
        );
        expect(cancelAgain.code).toBe("CONFLICT_STATE");
        const workflowAgain = await captureDomainError(
          cancelWorkflow(
            actor,
            created.workflowInstanceId ?? "",
            "Cancel again",
            { tx, now: NOW },
          ),
        );
        expect(workflowAgain.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employment timeline", () => {
  it(
    "returns applied and pending events ordered by effective date with RBAC and scope checks",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const applied = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "STATUS_CHANGE",
            effectiveDate: "2026-06-10",
            reason: "Notice period",
            status: "NOTICE_PERIOD",
          },
          { tx, now: NOW },
        );
        expect(applied.status).toBe("APPLIED");
        const scheduled = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "PROMOTION",
            effectiveDate: FUTURE,
            reason: "Future promotion",
            positionId: positionA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(scheduled.status).toBe("SCHEDULED");
        const cancelled = await createEmploymentEvent(
          actor,
          target.employee.id,
          {
            eventType: "TRANSFER",
            effectiveDate: "2026-06-28",
            reason: "Future transfer",
            orgUnitId: orgUnitA2Id,
            documentId,
          },
          { tx, now: NOW },
        );
        await cancelEmploymentEvent(
          actor,
          target.employee.id,
          cancelled.eventId,
          {},
          { tx, now: NOW },
        );
        const timeline = await getEmployeeTimeline(
          actor,
          target.employee.id,
          tx,
        );
        expect(timeline.map((row) => row.eventId)).toEqual([
          applied.eventId,
          scheduled.eventId,
        ]);
        expect(timeline.map((row) => row.effectiveDate)).toEqual([
          "2026-06-10",
          FUTURE,
        ]);
        const cancelledList = await listEmploymentEvents(
          actor,
          target.employee.id,
          { status: "CANCELLED", tx },
        );
        expect(cancelledList.map((row) => row.eventId)).toEqual([
          cancelled.eventId,
        ]);
        const badStatus = await captureDomainError(
          listEmploymentEvents(actor, target.employee.id, {
            status: "BOGUS",
            tx,
          }),
        );
        expect(badStatus.code).toBe("VALIDATION_FAILED");

        const noPermission = hrActor({
          userId: `noperm-${ulid()}`,
          permissions: new Set(["hris.event.create"]),
        });
        const denied = await capturePermissionError(
          getEmployeeTimeline(noPermission, target.employee.id, tx),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");

        const otherTenantActor = hrActor({
          userId: `other-${ulid()}`,
          tenantId: otherTenantId,
          companyIds: [companyCId],
          scopes: [makeScope("TENANT")],
        });
        const crossTenant = await capturePermissionError(
          getEmployeeTimeline(otherTenantActor, target.employee.id, tx),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");

        const manager = await seedEmployee(tx, {
          status: "ACTIVE",
          personalEmail: `manager-${runMarker}@example.com`,
        });
        const managerUser = await tx.user.create({
          data: {
            name: "Manager",
            email:
              manager.person.personalEmail ??
              `manager-${runMarker}@example.com`,
            tenantId,
            status: "ACTIVE",
          },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: managerUser.id,
          tenantId,
          email: managerUser.email,
          employeeId: manager.employee.id,
        });
        await tx.reportingAssignment.create({
          data: {
            tenantId,
            employeeId: target.employee.id,
            managerEmployeeId: manager.employee.id,
            type: "PRIMARY",
            effectiveFrom: PAST,
            effectiveTo: null,
          },
        });
        const managerActor: ActorContext = {
          userId: managerUser.id,
          tenantId,
          companyIds: [companyAId],
          permissions: new Set(["hris.timeline.read"]),
          scopes: [makeScope("DIRECT_REPORTS", { companyId: companyAId })],
          impersonation: null,
          requestId: "req_manager",
        };
        expect(
          (await getEmployeeTimeline(managerActor, target.employee.id, tx))
            .length,
        ).toBe(2);
        const nonReport = await seedEmployee(tx, { status: "ACTIVE" });
        const outOfScope = await capturePermissionError(
          getEmployeeTimeline(managerActor, nonReport.employee.id, tx),
        );
        expect(outOfScope.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "allows GROUP-scoped timeline reads across tenants after a COMPANY_CHANGE",
    async () => {
      await withRollback(async (tx) => {
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        const groupActor = hrActor({
          userId: `group-timeline-${ulid()}`,
          companyIds: [companyAId, companyBId, companyCId],
          scopes: [makeScope("GROUP")],
        });
        const event = await createEmploymentEvent(
          groupActor,
          target.employee.id,
          {
            eventType: "COMPANY_CHANGE",
            effectiveDate: TODAY,
            reason: "Cross-tenant move",
            companyId: companyCId,
            orgUnitId: orgUnitCId,
            positionId: positionCId,
            employmentTypeId: otherFullTimeId,
            documentId,
          },
          { tx, now: NOW },
        );
        expect(event.status).toBe("APPLIED");
        const newEmployee = await tx.employee.findFirst({
          where: {
            tenantId: otherTenantId,
            personId: target.person.id,
          },
          include: { employment: true, events: true },
        });
        expect(newEmployee).not.toBeNull();
        expect(newEmployee?.tenantId).toBe(otherTenantId);
        const timeline = await getEmployeeTimeline(
          groupActor,
          newEmployee?.id ?? "",
          tx,
        );
        expect(timeline).toHaveLength(1);
        expect(timeline[0]?.eventType).toBe("JOIN");
        expect(timeline[0]?.status).toBe("APPLIED");
        const listed = await listEmploymentEvents(
          groupActor,
          newEmployee?.id ?? "",
          { tx },
        );
        expect(listed).toHaveLength(1);
        const strictTenantActor = hrActor({
          userId: `tenant-timeline-${ulid()}`,
          companyIds: [companyAId, companyBId],
          scopes: [makeScope("TENANT")],
        });
        const denied = await capturePermissionError(
          getEmployeeTimeline(strictTenantActor, newEmployee?.id ?? "", tx),
        );
        expect(denied.code).toBe("TENANT_SCOPE_VIOLATION");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("employment event routes and job registry", () => {
  it("registers the employment.applyScheduledEvents job", () => {
    expect(getRegisteredJobNames()).toContain(
      "employment.applyScheduledEvents",
    );
  });

  it(
    "POST /api/v1/employees/[employeeId]/events returns the standard envelope with idempotency",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const target = await seedEmployee(tx);
        const documentId = await createDocument(tx);
        routeState.actor = actor;
        routeState.tx = tx;
        routeState.idempotencyCalls = [];
        const routeToday = new Date().toISOString().slice(0, 10);
        const response = await eventsRoute.POST(
          new Request(
            `http://localhost/api/v1/employees/${target.employee.id}/events`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "idempotency-key": `route-${ulid()}`,
              },
              body: JSON.stringify({
                eventType: "TRANSFER",
                effectiveDate: routeToday,
                reason: "Route transfer",
                orgUnitId: orgUnitA2Id,
                documentId,
              }),
            },
          ),
          { params: Promise.resolve({ employeeId: target.employee.id }) },
        );
        expect(response.status).toBe(201);
        const body = (await response.json()) as {
          data: { eventType: string; status: string };
        };
        expect(body.data.eventType).toBe("TRANSFER");
        expect(body.data.status).toBe("APPLIED");
        expect(routeState.idempotencyCalls).toHaveLength(1);
        expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
          `POST /api/v1/employees/${target.employee.id}/events`,
        );
        const missingKey = await eventsRoute.POST(
          new Request(
            `http://localhost/api/v1/employees/${target.employee.id}/events`,
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                eventType: "STATUS_CHANGE",
                effectiveDate: routeToday,
                reason: "No key",
                status: "NOTICE_PERIOD",
              }),
            },
          ),
          { params: Promise.resolve({ employeeId: target.employee.id }) },
        );
        expect(missingKey.status).toBe(422);
        const missingBody = (await missingKey.json()) as {
          error: { code: string };
        };
        expect(missingBody.error.code).toBe("VALIDATION_FAILED");
        const whitespaceDocument = await eventsRoute.POST(
          new Request(
            `http://localhost/api/v1/employees/${target.employee.id}/events`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "idempotency-key": `route-doc-${ulid()}`,
              },
              body: JSON.stringify({
                eventType: "PROMOTION",
                effectiveDate: routeToday,
                reason: "Whitespace doc",
                positionId: positionA2Id,
                documentId: "   ",
              }),
            },
          ),
          { params: Promise.resolve({ employeeId: target.employee.id }) },
        );
        expect(whitespaceDocument.status).toBe(422);
        const whitespaceBody = (await whitespaceDocument.json()) as {
          error: { code: string };
        };
        expect(whitespaceBody.error.code).toBe("EVENT_DOCUMENT_REQUIRED");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
