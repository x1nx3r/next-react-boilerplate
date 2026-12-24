import "dotenv/config";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  changeManager,
  createReportingAssignment,
  effectiveRangesOverlap,
  endReportingAssignment,
} from "@/lib/people/assignments";
import { listReportingAssignments } from "@/lib/people/org-queries";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
let seededStcBaseline: string | null = null;
let seededTcnBaseline: string | null = null;

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const now = new Date();
  return {
    userId: `user-assignment-${runMarker}`,
    tenantId,
    companyIds: [companyAId, companyBId],
    permissions: new Set([
      "hris.assignment.manage",
      "hris.employee.read",
      "hris.master.read",
      "hris.org.read",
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
    requestId: "req_people_assignments_test",
    ...overrides,
  };
}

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

async function createEmployeeFixture(
  tx: Prisma.TransactionClient,
  options: {
    companyId?: string;
    status?: "ACTIVE" | "TERMINATED" | "PROBATION";
    withEmployment?: boolean;
  } = {},
) {
  const person = await tx.person.create({
    data: { tenantId, legalName: `Person ${ulid()}` },
  });
  const companyId = options.companyId ?? companyAId;
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `EMP-${ulid()}`,
      companyId,
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: new Date(),
    },
  });
  if (options.withEmployment === false) {
    return { employee, employment: null, person };
  }
  const employment = await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      startDate: new Date("2024-01-01T00:00:00.000Z"),
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: new Date(),
    },
  });
  return { employee, employment, person };
}

async function seededCounts(code: string): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { code },
    select: { id: true },
  });
  if (!tenant) return null;
  const [
    auditEvents,
    organizationUnits,
    positions,
    masterValues,
    reportingAssignments,
    employees,
  ] = await Promise.all([
    prisma.auditEvent.count({ where: { tenantId: tenant.id } }),
    prisma.organizationUnit.count({ where: { tenantId: tenant.id } }),
    prisma.position.count({ where: { tenantId: tenant.id } }),
    prisma.masterValue.count({ where: { tenantId: tenant.id } }),
    prisma.reportingAssignment.count({ where: { tenantId: tenant.id } }),
    prisma.employee.count({ where: { tenantId: tenant.id } }),
  ]);
  return JSON.stringify({
    auditEvents,
    organizationUnits,
    positions,
    masterValues,
    reportingAssignments,
    employees,
  });
}

beforeAll(async () => {
  seededStcBaseline = await seededCounts("STC");
  seededTcnBaseline = await seededCounts("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-ASG-GROUP-${runMarker}`, name: "W1.2 assignment test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-ASG-TENANT-${runMarker}`,
      name: "W1.2 assignment test tenant",
    },
  });
  tenantId = tenant.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `AA-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `AB-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({
    where: { tenantId },
  });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.eventDelivery.deleteMany({
    where: { event: { tenantId } },
  });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
  const stcAfter = await seededCounts("STC");
  const tcnAfter = await seededCounts("TCN");
  if (stcAfter !== seededStcBaseline || tcnAfter !== seededTcnBaseline) {
    throw new Error("Seeded STC/TCN row counts changed.");
  }
  await prisma.$disconnect();
});

describe("effectiveRangesOverlap", () => {
  const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

  it("treats effective dates as inclusive calendar ranges", () => {
    expect(
      effectiveRangesOverlap(
        { start: day("2026-01-01"), end: day("2026-01-31") },
        { start: day("2026-02-01"), end: day("2026-02-28") },
      ),
    ).toBe(false);
    expect(
      effectiveRangesOverlap(
        { start: day("2026-01-01"), end: day("2026-01-31") },
        { start: day("2026-01-31"), end: null },
      ),
    ).toBe(true);
    expect(
      effectiveRangesOverlap(
        { start: day("2026-01-01"), end: day("2026-01-31") },
        { start: day("2026-01-31"), end: day("2026-01-31") },
      ),
    ).toBe(true);
    expect(
      effectiveRangesOverlap(
        { start: day("2026-01-01"), end: null },
        { start: day("2027-01-01"), end: null },
      ),
    ).toBe(true);
  });
});

describe("reporting assignments", () => {
  it("creates an assignment with audit and outbox event", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const manager = await createEmployeeFixture(tx);
      const assignment = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: manager.employee.id,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
          reason: "initial manager",
        },
        tx,
      );
      expect(assignment.type).toBe("PRIMARY");
      expect(assignment.managerEmployeeId).toBe(manager.employee.id);
      const audit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          entityId: assignment.id,
          action: "REPORTING_ASSIGNMENT_CREATED",
        },
      });
      expect(audit).not.toBeNull();
      const event = await tx.domainEvent.findFirst({
        where: {
          tenantId,
          eventType: "employment.assignment.changed",
          aggregateId: assignment.id,
        },
      });
      expect(event).not.toBeNull();
      const payload = event?.payload as Record<string, unknown>;
      expect(payload.employeeId).toBe(subject.employee.id);
      expect(payload.managerEmployeeId).toBe(manager.employee.id);
      expect(payload.type).toBe("PRIMARY");
      expect(payload.effectiveFrom).toBe("2026-01-01");
      expect(payload.effectiveTo).toBeNull();
      expect(payload.reason).toBe("initial manager");
      expect(payload.producer).toBe("people");
      expect(payload.entityId).toBe(assignment.id);
    });
  });

  it("validates self manager, inactive manager and date order", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const terminated = await createEmployeeFixture(tx, {
        status: "TERMINATED",
      });
      const noEmployment = await createEmployeeFixture(tx, {
        withEmployment: false,
      });
      const selfError = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: subject.employee.id,
            managerEmployeeId: subject.employee.id,
            effectiveFrom: "2026-01-01",
          },
          tx,
        ),
      );
      expect(selfError.code).toBe("SELF_MANAGER_INVALID");
      expect(selfError.httpStatus).toBe(422);
      const inactiveError = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: subject.employee.id,
            managerEmployeeId: terminated.employee.id,
            effectiveFrom: "2026-01-01",
          },
          tx,
        ),
      );
      expect(inactiveError.code).toBe("MANAGER_INACTIVE");
      expect(inactiveError.httpStatus).toBe(409);
      const noEmploymentError = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: subject.employee.id,
            managerEmployeeId: noEmployment.employee.id,
            effectiveFrom: "2026-01-01",
          },
          tx,
        ),
      );
      expect(noEmploymentError.code).toBe("MANAGER_INACTIVE");
      const dateError = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: subject.employee.id,
            managerEmployeeId: terminated.employee.id,
            effectiveFrom: "2026-02-01",
            effectiveTo: "2026-01-31",
          },
          tx,
        ),
      );
      expect(dateError.code).toBe("VALIDATION_FAILED");
      expect(dateError.httpStatus).toBe(422);
      const missingError = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: ulid(),
            managerEmployeeId: subject.employee.id,
            effectiveFrom: "2026-01-01",
          },
          tx,
        ),
      );
      expect(missingError.code).toBe("VALIDATION_FAILED");
    });
  });

  it("rejects overlapping PRIMARY assignments and allows SECONDARY", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const manager = await createEmployeeFixture(tx);
      const secondManager = await createEmployeeFixture(tx);
      await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: manager.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2026-01-01",
          effectiveTo: "2026-06-30",
        },
        tx,
      );
      const conflict = await captureDomainError(
        createReportingAssignment(
          actor,
          {
            employeeId: subject.employee.id,
            managerEmployeeId: secondManager.employee.id,
            type: "PRIMARY",
            effectiveFrom: "2026-06-15",
            effectiveTo: null,
          },
          tx,
        ),
      );
      expect(conflict.code).toBe("ASSIGNMENT_CONFLICT");
      expect(conflict.httpStatus).toBe(409);
      const adjacent = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: secondManager.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2026-07-01",
          effectiveTo: null,
        },
        tx,
      );
      expect(adjacent.type).toBe("PRIMARY");
      const secondary = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: secondManager.employee.id,
          type: "SECONDARY",
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
        tx,
      );
      expect(secondary.type).toBe("SECONDARY");
    });
  });

  it("closes the old PRIMARY and creates the new effective-dated one on manager change", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const managerOne = await createEmployeeFixture(tx);
      const managerTwo = await createEmployeeFixture(tx);
      const initial = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: managerOne.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2025-01-01",
        },
        tx,
      );
      const stale = await captureDomainError(
        changeManager(
          actor,
          subject.employee.id,
          {
            managerEmployeeId: managerTwo.employee.id,
            effectiveDate: "2026-03-15",
            reason: "Reorg",
            expectedEffectiveFrom: "2025-02-01",
          },
          tx,
        ),
      );
      expect(stale.code).toBe("CONFLICT_STATE");
      expect(stale.httpStatus).toBe(409);
      const created = await changeManager(
        actor,
        subject.employee.id,
        {
          managerEmployeeId: managerTwo.employee.id,
          effectiveDate: "2026-03-15",
          reason: "Reorg",
          expectedEffectiveFrom: "2025-01-01",
        },
        tx,
      );
      expect(created.managerEmployeeId).toBe(managerTwo.employee.id);
      expect(created.effectiveFrom.toISOString().slice(0, 10)).toBe(
        "2026-03-15",
      );
      expect(created.effectiveTo).toBeNull();
      const closed = await tx.reportingAssignment.findUnique({
        where: { id: initial.id },
      });
      expect(closed?.effectiveTo?.toISOString().slice(0, 10)).toBe(
        "2026-03-14",
      );
      const all = await tx.reportingAssignment.findMany({
        where: {
          tenantId,
          employeeId: subject.employee.id,
          type: "PRIMARY",
        },
      });
      expect(all).toHaveLength(2);
      const activePrimary = all.filter((row) =>
        effectiveRangesOverlap(
          {
            start: new Date("2026-03-15T00:00:00.000Z"),
            end: new Date("2026-03-15T00:00:00.000Z"),
          },
          { start: row.effectiveFrom, end: row.effectiveTo },
        ),
      );
      expect(activePrimary).toHaveLength(1);
      expect(activePrimary[0]?.id).toBe(created.id);
      const updates = await tx.auditEvent.count({
        where: {
          tenantId,
          entityId: initial.id,
          action: "REPORTING_ASSIGNMENT_UPDATED",
        },
      });
      expect(updates).toBeGreaterThanOrEqual(1);
      const createdAudit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          entityId: created.id,
          action: "REPORTING_ASSIGNMENT_CREATED",
        },
      });
      expect(createdAudit).not.toBeNull();
      const event = await tx.domainEvent.findFirst({
        where: {
          tenantId,
          eventType: "employment.assignment.changed",
          aggregateId: created.id,
        },
      });
      expect(event).not.toBeNull();
      const payload = event?.payload as Record<string, unknown>;
      expect(payload.managerEmployeeId).toBe(managerTwo.employee.id);
      expect(payload.effectiveFrom).toBe("2026-03-15");
      expect(payload.reason).toBe("Reorg");
    });
  });

  it("rejects changeManager for non-PRIMARY types and keeps the old PRIMARY open", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const managerOne = await createEmployeeFixture(tx);
      const managerTwo = await createEmployeeFixture(tx);
      const initial = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: managerOne.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2025-01-01",
        },
        tx,
      );
      const error = await captureDomainError(
        changeManager(
          actor,
          subject.employee.id,
          {
            managerEmployeeId: managerTwo.employee.id,
            effectiveDate: "2025-09-01",
            reason: "Reorg",
            type: "SECONDARY",
          } as never,
          tx,
        ),
      );
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.httpStatus).toBe(422);
      const unchanged = await tx.reportingAssignment.findUnique({
        where: { id: initial.id },
      });
      expect(unchanged?.effectiveTo).toBeNull();
      const primaries = await tx.reportingAssignment.findMany({
        where: {
          tenantId,
          employeeId: subject.employee.id,
          type: "PRIMARY",
        },
      });
      expect(primaries).toHaveLength(1);
      const secondaries = await tx.reportingAssignment.count({
        where: {
          tenantId,
          employeeId: subject.employee.id,
          type: "SECONDARY",
        },
      });
      expect(secondaries).toBe(0);
    });
  });

  it("ends an assignment with audit and event", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const manager = await createEmployeeFixture(tx);
      const assignment = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: manager.employee.id,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
        tx,
      );
      const stale = await captureDomainError(
        endReportingAssignment(
          actor,
          assignment.id,
          { expectedEffectiveFrom: "2026-02-01" },
          tx,
        ),
      );
      expect(stale.code).toBe("CONFLICT_STATE");
      const ended = await endReportingAssignment(
        actor,
        assignment.id,
        { effectiveTo: "2026-05-31", reason: "done" },
        tx,
      );
      expect(ended.effectiveTo?.toISOString().slice(0, 10)).toBe("2026-05-31");
      const audit = await tx.auditEvent.findFirst({
        where: {
          tenantId,
          entityId: assignment.id,
          action: "REPORTING_ASSIGNMENT_ENDED",
        },
      });
      expect(audit).not.toBeNull();
      const events = await tx.domainEvent.findMany({
        where: {
          tenantId,
          eventType: "employment.assignment.changed",
          aggregateId: assignment.id,
        },
      });
      expect(events.length).toBeGreaterThanOrEqual(2);
      const endedEvent = events.find(
        (event) => (event.payload as Record<string, unknown>).reason === "done",
      );
      expect(endedEvent).toBeDefined();
      const payload = endedEvent?.payload as Record<string, unknown>;
      expect(payload.effectiveTo).toBe("2026-05-31");
      expect(payload.reason).toBe("done");
      const other = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: manager.employee.id,
          type: "SECONDARY",
          effectiveFrom: "2026-08-01",
        },
        tx,
      );
      const badEnd = await captureDomainError(
        endReportingAssignment(
          actor,
          other.id,
          { effectiveTo: "2026-07-31" },
          tx,
        ),
      );
      expect(badEnd.code).toBe("VALIDATION_FAILED");
    });
  });

  it("refuses to end a PRIMARY into another PRIMARY's effective range", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const managerOne = await createEmployeeFixture(tx);
      const managerTwo = await createEmployeeFixture(tx);
      const p1 = await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: managerOne.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2025-01-01",
          effectiveTo: "2025-12-31",
        },
        tx,
      );
      await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: managerTwo.employee.id,
          type: "PRIMARY",
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
        tx,
      );
      const error = await captureDomainError(
        endReportingAssignment(actor, p1.id, { effectiveTo: "2026-06-30" }, tx),
      );
      expect(error.code).toBe("ASSIGNMENT_CONFLICT");
      expect(error.httpStatus).toBe(409);
      const unchanged = await tx.reportingAssignment.findUnique({
        where: { id: p1.id },
      });
      expect(unchanged?.effectiveTo?.toISOString().slice(0, 10)).toBe(
        "2025-12-31",
      );
      const allowed = await endReportingAssignment(
        actor,
        p1.id,
        { effectiveTo: "2025-12-31" },
        tx,
      );
      expect(allowed.effectiveTo?.toISOString().slice(0, 10)).toBe(
        "2025-12-31",
      );
    });
  });

  it("lists assignments only within employee data scope", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const subject = await createEmployeeFixture(tx);
      const manager = await createEmployeeFixture(tx);
      await createReportingAssignment(
        actor,
        {
          employeeId: subject.employee.id,
          managerEmployeeId: manager.employee.id,
          effectiveFrom: "2026-01-01",
        },
        tx,
      );
      const rows = await listReportingAssignments(
        actor,
        subject.employee.id,
        tx,
      );
      expect(rows).toHaveLength(1);
      const otherCompanyActor = makeActor({ companyIds: [companyBId] });
      const forbidden = await capturePermissionError(
        listReportingAssignments(otherCompanyActor, subject.employee.id, tx),
      );
      expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      const noPermissionActor = makeActor({ permissions: new Set() });
      const denied = await capturePermissionError(
        listReportingAssignments(noPermissionActor, subject.employee.id, tx),
      );
      expect(denied.code).toBe("FORBIDDEN_SCOPE");
    });
  });
});
