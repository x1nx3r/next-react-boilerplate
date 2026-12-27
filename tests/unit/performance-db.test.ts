import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  closeCycle,
  createCycle,
  publishCycle,
  updateCycle,
} from "@/lib/performance/cycles";
import { changeGoalTarget, setGoals } from "@/lib/performance/goals";
import {
  getCycleResultsForBonus,
  getReview,
  listGoals,
  listReviews,
} from "@/lib/performance/queries";
import {
  aggregateReview,
  assignPeerReviewers,
  calibrateReview,
  submitAssessment,
} from "@/lib/performance/reviews";
import type { CreateCycleInput } from "@/lib/performance/schemas";

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";

const DB_TEST_TIMEOUT = 20_000;
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");

let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
let orgUnitAId: string;
let orgUnitBId: string;
let fullTimeId: string;
let contractorId: string;

let managerId: string;
let managerUserId: string;
let subjectId: string;
let subjectUserId: string;
let peerId: string;
let peerUserId: string;
let otherId: string;
let otherUserId: string;
let contractorEmployeeId: string;
let outsiderId: string;
let outsiderUserId: string;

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

function scope(
  scopeType: ScopeTypeValue,
  companyId: string | null = companyAId,
): ActorScope {
  return {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
  };
}

const HR_PERMISSIONS = [
  "hris.performance.cycle.read",
  "hris.performance.cycle.manage",
  "hris.performance.goal.manage",
  "hris.performance.assessment.self",
  "hris.performance.assessment.manager",
  "hris.performance.assessment.peer",
  "hris.performance.calibrate",
  "hris.employee.read",
  "hris.employee.update",
];

function hrActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `hr-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set(HR_PERMISSIONS),
    scopes: [scope("COMPANY")],
    impersonation: null,
    requestId: "req_performance_test",
    ...overrides,
  };
}

function managerActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: managerUserId,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.performance.cycle.read",
      "hris.performance.goal.manage",
      "hris.performance.assessment.manager",
      "hris.performance.assessment.self",
      "hris.performance.assessment.peer",
    ]),
    scopes: [scope("DIRECT_REPORTS")],
    impersonation: null,
    requestId: "req_performance_manager",
    ...overrides,
  };
}

function employeeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: subjectUserId,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.performance.cycle.read",
      "hris.performance.assessment.self",
      "hris.performance.assessment.peer",
    ]),
    scopes: [scope("OWN")],
    impersonation: null,
    requestId: "req_performance_employee",
    ...overrides,
  };
}

function peerActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: peerUserId,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.performance.cycle.read",
      "hris.performance.assessment.peer",
    ]),
    scopes: [scope("OWN")],
    impersonation: null,
    requestId: "req_performance_peer",
    ...overrides,
  };
}

function otherActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: otherUserId,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.performance.cycle.read",
      "hris.performance.goal.manage",
      "hris.performance.assessment.manager",
      "hris.performance.assessment.self",
    ]),
    scopes: [scope("OWN")],
    impersonation: null,
    requestId: "req_performance_other",
    ...overrides,
  };
}

function companyBActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: outsiderUserId,
    tenantId,
    companyIds: [companyBId],
    permissions: new Set(HR_PERMISSIONS),
    scopes: [scope("COMPANY", companyBId)],
    impersonation: null,
    requestId: "req_performance_company_b",
    ...overrides,
  };
}

function tenantOutsiderActor(): ActorContext {
  return {
    userId: `outsider-${runMarker}`,
    tenantId: `other-tenant-${runMarker}`,
    companyIds: [companyAId],
    permissions: new Set(HR_PERMISSIONS),
    scopes: [scope("COMPANY")],
    impersonation: null,
    requestId: "req_performance_tenant_outsider",
  };
}

function validCycleInput(
  overrides: Partial<CreateCycleInput> = {},
): CreateCycleInput {
  return {
    companyId: companyAId,
    name: "2026 Q1 Performance",
    periodStart: "2026-01-01",
    periodEnd: "2026-03-31",
    frequency: "QUARTERLY",
    weights: { kpi: 70, competency: 30 },
    population: {
      orgUnitIds: [orgUnitAId],
      employmentTypeIds: [fullTimeId],
    },
    ...overrides,
  };
}

function behavioralRef(scale = 5): Record<string, string> {
  return Object.fromEntries(
    Array.from({ length: scale }, (_, index) => [
      String(index + 1),
      `Level ${index + 1} behaviour`,
    ]),
  );
}

function goalInputs(overrides: Record<string, unknown> = {}) {
  return [
    {
      title: "Ship quarterly roadmap",
      weight: 60,
      behavioralRef: behavioralRef(),
      targetValue: 100,
      ...overrides,
    },
    {
      title: "Maintain quality bar",
      weight: 40,
      behavioralRef: behavioralRef(),
      targetValue: 90,
      ...overrides,
    },
  ];
}

async function createFixtureEmployee(input: {
  name: string;
  email: string;
  companyId: string;
  orgUnitId: string;
  employmentTypeId: string;
  code: string;
}) {
  const person = await prisma.person.create({
    data: {
      tenantId,
      legalName: input.name,
      personalEmail: input.email,
    },
  });
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: input.code,
      companyId: input.companyId,
      status: "ACTIVE",
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
    },
  });
  await prisma.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId: input.companyId,
      orgUnitId: input.orgUnitId,
      employmentTypeId: input.employmentTypeId,
      startDate: new Date("2024-01-01T00:00:00.000Z"),
      status: "ACTIVE",
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
    },
  });
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      tenantId,
      status: "ACTIVE",
    },
  });
  await linkUserToEmployeeByEmail(prisma, {
    userId: user.id,
    tenantId,
    email: input.email,
    employeeId: employee.id,
  });
  return { employeeId: employee.id, userId: user.id };
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: {
      code: `TEST-PERF-GROUP-${runMarker}`,
      name: "W5.A performance test",
    },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-PERF-TENANT-${runMarker}`,
      name: "W5.A performance tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `B-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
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
  const fullTime = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: `FULL_TIME_${runMarker}`,
      name: "Full Time",
      active: true,
    },
  });
  fullTimeId = fullTime.id;
  const contractor = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: `CONTRACTOR_${runMarker}`,
      name: "Contractor",
      active: true,
    },
  });
  contractorId = contractor.id;
  const manager = await createFixtureEmployee({
    name: "Maya Manager",
    email: `manager-${runMarker}@example.com`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    employmentTypeId: fullTimeId,
    code: `MGR-${runMarker}`,
  });
  managerId = manager.employeeId;
  managerUserId = manager.userId;
  const subject = await createFixtureEmployee({
    name: "Sari Subject",
    email: `subject-${runMarker}@example.com`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    employmentTypeId: fullTimeId,
    code: `SUB-${runMarker}`,
  });
  subjectId = subject.employeeId;
  subjectUserId = subject.userId;
  const peer = await createFixtureEmployee({
    name: "Pandi Peer",
    email: `peer-${runMarker}@example.com`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    employmentTypeId: fullTimeId,
    code: `PEER-${runMarker}`,
  });
  peerId = peer.employeeId;
  peerUserId = peer.userId;
  const other = await createFixtureEmployee({
    name: "Oki Other",
    email: `other-${runMarker}@example.com`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    employmentTypeId: fullTimeId,
    code: `OTH-${runMarker}`,
  });
  otherId = other.employeeId;
  otherUserId = other.userId;
  const contractorEmployee = await createFixtureEmployee({
    name: "Cora Contractor",
    email: `contractor-${runMarker}@example.com`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    employmentTypeId: contractorId,
    code: `CON-${runMarker}`,
  });
  contractorEmployeeId = contractorEmployee.employeeId;
  const outsider = await createFixtureEmployee({
    name: "Budi Outsider",
    email: `outsider-${runMarker}@example.com`,
    companyId: companyBId,
    orgUnitId: orgUnitBId,
    employmentTypeId: fullTimeId,
    code: `OUT-${runMarker}`,
  });
  outsiderId = outsider.employeeId;
  outsiderUserId = outsider.userId;
  await prisma.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: subjectId,
      managerEmployeeId: managerId,
      type: "PRIMARY",
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  await prisma.notificationTemplate.create({
    data: {
      tenantId,
      code: "performance.cycle.published",
      channel: "IN_APP",
      locale: "en",
      subject: "Performance cycle published",
      body: "Performance cycle {{cycle_name}} is open for {{period_start}} to {{period_end}}.",
      active: true,
    },
  });
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.performanceReview.deleteMany({ where: { tenantId } });
  await prisma.goalVersion.deleteMany({
    where: { goal: { tenantId } },
  });
  await prisma.goal.deleteMany({ where: { tenantId } });
  await prisma.performanceCycle.deleteMany({ where: { tenantId } });
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.notificationTemplate.deleteMany({ where: { tenantId } });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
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

describe("performance cycles", () => {
  it(
    "validates weights, windows and rating scale on create",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        expect(created.status).toBe("DRAFT");
        expect(created.ratingScale).toBe(5);
        expect(created.weights).toEqual({ kpi: 70, competency: 30 });
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "PERFORMANCE_CYCLE_CREATED",
            entityId: created.id,
          },
        });
        expect(audit).not.toBeNull();

        const badWeights = await captureDomainError(
          createCycle(
            hrActor(),
            validCycleInput({ weights: { kpi: 70, competency: 20 } }),
            tx,
          ),
        );
        expect(badWeights.code).toBe("WEIGHT_CONFIG_INVALID");

        const badWindow = await captureDomainError(
          createCycle(
            hrActor(),
            validCycleInput({ periodEnd: "2025-12-01" }),
            tx,
          ),
        );
        expect(badWindow.code).toBe("VALIDATION_FAILED");

        const tenPointDenied = await captureDomainError(
          createCycle(hrActor(), validCycleInput({ ratingScale: 10 }), tx),
        );
        expect(tenPointDenied.code).toBe("VALIDATION_FAILED");

        await tx.configEntry.create({
          data: {
            tenantId,
            companyId: null,
            area: "PERFORMANCE",
            key: "allow_ten_point_scale",
            value: true,
            effectiveFrom: PAST,
            createdBy: hrActor().userId,
          },
        });
        const tenPoint = await createCycle(
          hrActor(),
          validCycleInput({ ratingScale: 10, name: "Ten point cycle" }),
          tx,
        );
        expect(tenPoint.ratingScale).toBe(10);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "reconfigures only DRAFT cycles and enforces company/tenant scope",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        const updated = await updateCycle(
          hrActor(),
          created.id,
          { name: "Renamed cycle" },
          tx,
        );
        expect(updated.name).toBe("Renamed cycle");

        const companyErr = await capturePermissionError(
          updateCycle(companyBActor(), created.id, { name: "Nope" }, tx),
        );
        expect(companyErr.code).toBe("FORBIDDEN_SCOPE");

        const tenantErr = await captureDomainError(
          updateCycle(tenantOutsiderActor(), created.id, { name: "Nope" }, tx),
        );
        expect(tenantErr.code).toBe("TENANT_SCOPE_VIOLATION");

        await publishCycle(hrActor(), created.id, tx);
        const conflict = await captureDomainError(
          updateCycle(hrActor(), created.id, { name: "After publish" }, tx),
        );
        expect(conflict.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "publishes a participant snapshot, outbox event, notifications and audit",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        const published = await publishCycle(hrActor(), created.id, tx);
        expect(published.cycle.status).toBe("PUBLISHED");
        expect(published.cycle.publishedAt).not.toBeNull();
        expect(published.participantEmployeeIds).toEqual(
          expect.arrayContaining([managerId, subjectId, peerId, otherId]),
        );
        expect(published.participantEmployeeIds).not.toContain(outsiderId);
        expect(published.participantEmployeeIds).not.toContain(
          contractorEmployeeId,
        );

        const event = await tx.domainEvent.findFirst({
          where: {
            tenantId,
            eventType: "performance.cycle.published",
            aggregateId: created.id,
          },
        });
        expect(event).not.toBeNull();
        const payload = event?.payload as Record<string, unknown>;
        expect(payload.participantEmployeeIds).toEqual(
          expect.arrayContaining([subjectId]),
        );
        expect(payload.participantCount).toBe(
          published.participantEmployeeIds.length,
        );

        expect(published.notificationSummary.created).toBeGreaterThan(0);
        const messages = await tx.notificationMessage.findMany({
          where: { tenantId, templateCode: "performance.cycle.published" },
        });
        expect(messages.length).toBeGreaterThan(0);
        expect(messages.every((message) => message.status === "SENT")).toBe(
          true,
        );

        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "PERFORMANCE_CYCLE_PUBLISHED",
            entityId: created.id,
          },
        });
        expect(audit).not.toBeNull();

        const republish = await captureDomainError(
          publishCycle(hrActor(), created.id, tx),
        );
        expect(republish.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "denies population company selections outside the actor scope",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(
          hrActor(),
          validCycleInput({
            population: { companyIds: [companyAId, companyBId] },
          }),
          tx,
        );
        const denied = await capturePermissionError(
          publishCycle(hrActor(), created.id, tx),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");
        const cycleRow = await tx.performanceCycle.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(cycleRow.status).toBe("DRAFT");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("performance goals", () => {
  it(
    "sets weighted goals with behavioral refs, opens the cycle and audits",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const result = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        expect(result.goals).toHaveLength(2);
        expect(
          result.goals.every(
            (goal) => goal.status === "ACTIVE" && goal.versions.length === 1,
          ),
        ).toBe(true);
        expect(result.goals[0].versions[0].effectiveFrom).toBe("2026-01-01");
        const cycle = await tx.performanceCycle.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(cycle.status).toBe("IN_PROGRESS");
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "PERFORMANCE_GOALS_SET",
            entityId: created.id,
          },
        });
        expect(audit).not.toBeNull();

        const noPermission = await capturePermissionError(
          setGoals(
            employeeActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              goals: goalInputs(),
            },
            tx,
          ),
        );
        expect(noPermission.code).toBe("FORBIDDEN_SCOPE");

        const notManager = await captureDomainError(
          setGoals(
            otherActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              goals: goalInputs(),
            },
            tx,
          ),
        );
        expect(notManager.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects weights not summing to 100 and incomplete behavioral refs",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const badWeight = await captureDomainError(
          setGoals(
            managerActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              goals: [
                { ...goalInputs()[0], weight: 70 },
                { ...goalInputs()[1], weight: 20 },
              ],
            },
            tx,
          ),
        );
        expect(badWeight.code).toBe("WEIGHT_CONFIG_INVALID");

        const badRef = await captureDomainError(
          setGoals(
            managerActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              goals: [
                {
                  ...goalInputs()[0],
                  behavioralRef: { "1": "Only one level" },
                },
                goalInputs()[1],
              ],
            },
            tx,
          ),
        );
        expect(badRef.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "appends goal versions on target change and recalculates existing reviews",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1, goal2] = goalsResult.goals;
        const managerReview = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [
              { criterionId: goal1.id, score: 4, weight: 50 },
              { criterionId: goal2.id, score: 2, weight: 50 },
            ],
          },
          tx,
        );
        expect(managerReview.review.weightedScore).toBeNull();
        const rawBefore = await tx.performanceReview.findUniqueOrThrow({
          where: { id: managerReview.review.id },
        });
        const rawScoresBefore = JSON.stringify(rawBefore.scores);
        const changed = await changeGoalTarget(
          managerActor(),
          goal1.id,
          {
            targetValue: 120,
            effectiveFrom: "2026-02-15",
            reason: "scope expanded",
          },
          tx,
        );
        expect(changed.goal.versions).toHaveLength(2);
        expect(changed.goal.versions[0].targetValue).toBe(100);
        expect(changed.goal.versions[1].targetValue).toBe(120);
        expect(changed.goal.status).toBe("CHANGED");
        expect(changed.effectiveWeight).toBeCloseTo(60, 4);
        expect(changed.recalculatedReviewIds).toContain(
          managerReview.review.id,
        );

        const reviewRow = await tx.performanceReview.findUniqueOrThrow({
          where: { id: managerReview.review.id },
        });
        expect(Number(reviewRow.weightedScore)).toBeCloseTo(3.2, 4);
        expect(Number(reviewRow.overallRating)).toBeCloseTo(3.2, 4);
        expect(JSON.stringify(reviewRow.scores)).toBe(rawScoresBefore);
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "GOAL_TARGET_CHANGED",
            entityId: goal1.id,
          },
        });
        expect(audit).not.toBeNull();

        const missingReason = await captureDomainError(
          changeGoalTarget(
            managerActor(),
            goal1.id,
            {
              targetValue: 130,
              effectiveFrom: "2026-02-20",
            } as never,
            tx,
          ),
        );
        expect(missingReason.code).toBe("VALIDATION_FAILED");

        const closed = await closeCycle(
          hrActor(),
          created.id,
          {
            waivers: [
              { reviewId: managerReview.review.id, reason: "close waived" },
            ],
          },
          tx,
        );
        expect(closed.status).toBe("CLOSED");
        const finalReview = await tx.performanceReview.findUniqueOrThrow({
          where: { id: managerReview.review.id },
        });
        expect(finalReview.status).toBe("FINAL");
        expect(Number(finalReview.weightedScore)).toBeCloseTo(3.2, 4);
        expect(Number(finalReview.overallRating)).toBeCloseTo(3.2, 4);
        expect(JSON.stringify(finalReview.scores)).toBe(rawScoresBefore);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "allows goal version weight changes and keeps versions",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1, goal2] = goalsResult.goals;
        const changed = await changeGoalTarget(
          managerActor(),
          goal1.id,
          {
            targetValue: 120,
            weight: 70,
            effectiveFrom: "2026-01-16",
            reason: "rebalance",
          },
          tx,
        );
        expect(changed.goal.versions).toHaveLength(2);
        expect(changed.goal.versions[0].weight).toBe(60);
        expect(changed.goal.versions[1].weight).toBe(70);
        expect(changed.goal.weight).toBe(70);
        expect(changed.effectiveWeight).toBeCloseTo(
          (60 * 15 + 70 * 74) / 89,
          3,
        );
        expect(changed.rebalancedGoalIds).toContain(goal2.id);
        const otherGoal = await tx.goal.findUniqueOrThrow({
          where: { id: goal2.id },
          include: {
            versions: {
              orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }],
            },
          },
        });
        expect(Number(otherGoal.weight)).toBe(30);
        expect(otherGoal.versions).toHaveLength(2);
        expect(Number(otherGoal.versions[1].weight)).toBe(30);
        const allGoals = await tx.goal.findMany({
          where: {
            tenantId,
            cycleId: created.id,
            employeeId: subjectId,
          },
          select: { weight: true },
        });
        const totalWeight = allGoals.reduce(
          (sum, entry) => sum + Number(entry.weight),
          0,
        );
        expect(totalWeight).toBeCloseTo(100, 4);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects goal weight changes that cannot keep the 100-sum invariant",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: [
              {
                title: "Only goal",
                weight: 100,
                behavioralRef: behavioralRef(),
                targetValue: 100,
              },
            ],
          },
          tx,
        );
        const [onlyGoal] = goalsResult.goals;
        const err = await captureDomainError(
          changeGoalTarget(
            managerActor(),
            onlyGoal.id,
            {
              targetValue: 120,
              weight: 70,
              effectiveFrom: "2026-02-15",
              reason: "invalid sum",
            },
            tx,
          ),
        );
        expect(err.code).toBe("WEIGHT_CONFIG_INVALID");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "excludes zero-weight criteria from review aggregation and close",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1, goal2] = goalsResult.goals;
        const manager = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [
              { criterionId: goal1.id, score: 5, weight: 0 },
              { criterionId: goal2.id, score: 2 },
            ],
          },
          tx,
        );
        expect(manager.review.status).toBe("SUBMITTED");
        const aggregated = await aggregateReview(
          hrActor(),
          manager.review.id,
          tx,
        );
        expect(aggregated.weightedScore).toBeCloseTo(2, 4);
        expect(aggregated.overallRating).toBeCloseTo(2, 4);
        const closed = await closeCycle(
          hrActor(),
          created.id,
          {
            waivers: [{ reviewId: manager.review.id, reason: "close waived" }],
          },
          tx,
        );
        expect(closed.status).toBe("CLOSED");
        const finalRow = await tx.performanceReview.findUniqueOrThrow({
          where: { id: manager.review.id },
        });
        expect(Number(finalRow.weightedScore)).toBeCloseTo(2, 4);
        expect(Number(finalRow.overallRating)).toBeCloseTo(2, 4);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("performance assessments", () => {
  it(
    "enforces self, primary manager and assigned peer rules with idempotent resubmit",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1, goal2] = goalsResult.goals;
        const selfScores = [
          { criterionId: goal1.id, score: 4 },
          {
            criterionId: "competency:1",
            score: 3,
            category: "COMPETENCY" as const,
          },
        ];
        const self = await submitAssessment(
          employeeActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "SELF",
            scores: selfScores,
          },
          tx,
        );
        expect(self.replayed).toBe(false);
        expect(self.review.status).toBe("SUBMITTED");
        expect(self.review.reviewerEmployeeId).toBe(subjectId);

        const replay = await submitAssessment(
          employeeActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "SELF",
            scores: selfScores,
          },
          tx,
        );
        expect(replay.replayed).toBe(true);
        expect(replay.review.id).toBe(self.review.id);

        const conflict = await captureDomainError(
          submitAssessment(
            employeeActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "SELF",
              scores: [{ criterionId: goal1.id, score: 5 }],
            },
            tx,
          ),
        );
        expect(conflict.code).toBe("CONFLICT_STATE");

        const outOfRange = await captureDomainError(
          submitAssessment(
            employeeActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "SELF",
              scores: [{ criterionId: goal1.id, score: 6 }],
            },
            tx,
          ),
        );
        expect(outOfRange.code).toBe("SCORE_OUT_OF_RANGE");

        const manager = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [
              { criterionId: goal1.id, score: 5 },
              { criterionId: goal2.id, score: 4 },
            ],
          },
          tx,
        );
        expect(manager.review.status).toBe("IN_REVIEW");
        const selfRow = await tx.performanceReview.findUniqueOrThrow({
          where: { id: self.review.id },
        });
        expect(selfRow.status).toBe("IN_REVIEW");
        for (const action of [
          "SELF_ASSESSMENT_SUBMITTED",
          "MANAGER_ASSESSMENT_SUBMITTED",
          "RATING_AGGREGATED",
        ]) {
          const audit = await tx.auditEvent.findFirst({
            where: { tenantId, action },
          });
          expect(audit, action).not.toBeNull();
        }

        const wrongManager = await captureDomainError(
          submitAssessment(
            otherActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "MANAGER",
              scores: [{ criterionId: goal1.id, score: 3 }],
            },
            tx,
          ),
        );
        expect(wrongManager.code).toBe("FORBIDDEN_SCOPE");

        const peerDenied = await captureDomainError(
          submitAssessment(
            peerActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "PEER",
              scores: [{ criterionId: goal1.id, score: 4 }],
            },
            tx,
          ),
        );
        expect(peerDenied.code).toBe("FORBIDDEN_SCOPE");

        const assigned = await assignPeerReviewers(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewerEmployeeIds: [peerId],
          },
          tx,
        );
        expect(assigned.reviews).toHaveLength(1);
        expect(assigned.reviews[0].status).toBe("DRAFT");

        const peerSubmit = await submitAssessment(
          peerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "PEER",
            scores: [
              { criterionId: goal1.id, score: 4 },
              { criterionId: goal2.id, score: 4 },
            ],
          },
          tx,
        );
        expect(peerSubmit.review.status).toBe("IN_REVIEW");
        const peerAudit = await tx.auditEvent.findFirst({
          where: { tenantId, action: "REVIEW_360_SUBMITTED" },
        });
        expect(peerAudit).not.toBeNull();

        const draft = await createCycle(
          hrActor(),
          validCycleInput({ name: "Draft window cycle" }),
          tx,
        );
        const windowClosed = await captureDomainError(
          submitAssessment(
            employeeActor(),
            {
              cycleId: draft.id,
              employeeId: subjectId,
              reviewType: "SELF",
              scores: [{ criterionId: goal1.id, score: 4 }],
            },
            tx,
          ),
        );
        expect(windowClosed.code).toBe("ASSESSMENT_WINDOW_CLOSED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "aggregates 360 reviewers and reports missing submissions without counting zero",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(
          hrActor(),
          validCycleInput({ enable360: true }),
          tx,
        );
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1] = goalsResult.goals;
        const assigned = await assignPeerReviewers(
          hrActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewerEmployeeIds: [peerId],
          },
          tx,
        );
        const peerReviewId = assigned.reviews[0].id;
        const self = await submitAssessment(
          employeeActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "SELF",
            scores: [{ criterionId: goal1.id, score: 4 }],
          },
          tx,
        );
        const manager = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [{ criterionId: goal1.id, score: 2 }],
          },
          tx,
        );
        expect(manager.review.status).toBe("SUBMITTED");

        const aggregated = await aggregateReview(
          hrActor(),
          manager.review.id,
          tx,
        );
        expect(aggregated.status).toBe("IN_REVIEW");
        expect(aggregated.overallRating).toBeCloseTo(3, 4);
        expect(aggregated.missingReviewers).toEqual([peerReviewId]);
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "RATING_AGGREGATED",
            entityId: manager.review.id,
          },
        });
        const after = audit?.after as Record<string, unknown>;
        expect(Array.isArray(after.missingReviewers)).toBe(true);
        expect((after.missingReviewers as unknown[]).length).toBe(1);
        expect(after.overallRating).toBe("[REDACTED]");

        const aggregatedSelf = await aggregateReview(
          hrActor(),
          self.review.id,
          tx,
        );
        expect(aggregatedSelf.status).toBe("IN_REVIEW");
        expect(aggregatedSelf.overallRating).toBeCloseTo(3, 4);

        const closed = await closeCycle(
          hrActor(),
          created.id,
          {
            waivers: [
              { reviewId: peerReviewId, reason: "not assessed this cycle" },
            ],
          },
          tx,
        );
        expect(closed.status).toBe("CLOSED");
        const managerFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: manager.review.id },
        });
        const selfFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: self.review.id },
        });
        expect(managerFinal.status).toBe("FINAL");
        expect(Number(managerFinal.overallRating)).toBeCloseTo(3, 4);
        expect(selfFinal.status).toBe("FINAL");
        expect(Number(selfFinal.overallRating)).toBeCloseTo(3, 4);
        const peerFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: peerReviewId },
        });
        expect(peerFinal.status).toBe("FINAL");
        expect(peerFinal.overallRating).toBeNull();
        expect(peerFinal.weightedScore).toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects peer reviewers from another company in the same tenant",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const err = await captureDomainError(
          assignPeerReviewers(
            hrActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewerEmployeeIds: [outsiderId],
            },
            tx,
          ),
        );
        expect(err.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects draft assessments when the assessment window is closed",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const err = await captureDomainError(
          submitAssessment(
            employeeActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "SELF",
              scores: [{ criterionId: "goal-draft", score: 4 }],
              comments: "draft during published window",
              draft: true,
            },
            tx,
          ),
        );
        expect(err.code).toBe("ASSESSMENT_WINDOW_CLOSED");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "enforces review visibility, peer anonymity and assessment masking",
    async () => {
      await withRollback(async (tx) => {
        const created = await createCycle(hrActor(), validCycleInput(), tx);
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1] = goalsResult.goals;
        const self = await submitAssessment(
          employeeActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "SELF",
            scores: [{ criterionId: goal1.id, score: 4 }],
          },
          tx,
        );
        const manager = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [{ criterionId: goal1.id, score: 4 }],
          },
          tx,
        );
        await assignPeerReviewers(
          hrActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewerEmployeeIds: [peerId],
          },
          tx,
        );
        const peer = await submitAssessment(
          peerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "PEER",
            scores: [{ criterionId: goal1.id, score: 4 }],
            comments: "anonymous praise",
          },
          tx,
        );

        const ownSelf = await getReview(employeeActor(), self.review.id, tx);
        expect(ownSelf.scores).not.toBeNull();
        const ownManager = await getReview(
          employeeActor(),
          manager.review.id,
          tx,
        );
        expect(ownManager.scores).toBeNull();
        expect(ownManager.maskedFields).toContain("scores");
        const ownPeer = await getReview(employeeActor(), peer.review.id, tx);
        expect(ownPeer.reviewerEmployeeId).toBeNull();
        expect(ownPeer.maskedFields).toContain("reviewerEmployeeId");
        expect(ownPeer.comments).toBe("anonymous praise");

        await tx.configEntry.create({
          data: {
            tenantId,
            companyId: null,
            area: "PERFORMANCE",
            key: "peer_anonymous",
            value: false,
            effectiveFrom: PAST,
            createdBy: hrActor().userId,
          },
        });
        const identified = await getReview(employeeActor(), peer.review.id, tx);
        expect(identified.reviewerEmployeeId).toBe(peerId);

        const otherSelf = await submitAssessment(
          otherActor(),
          {
            cycleId: created.id,
            employeeId: otherId,
            reviewType: "SELF",
            scores: [{ criterionId: goal1.id, score: 3 }],
          },
          tx,
        );
        const employeeDenied = await captureDomainError(
          getReview(employeeActor(), otherSelf.review.id, tx),
        );
        expect(employeeDenied.code).toBe("FORBIDDEN_SCOPE");
        const managerDenied = await captureDomainError(
          getReview(managerActor(), otherSelf.review.id, tx),
        );
        expect(managerDenied.code).toBe("FORBIDDEN_SCOPE");

        const employeeList = await listReviews(
          employeeActor(),
          { cycleId: created.id },
          tx,
        );
        expect(
          employeeList.data.every((review) => review.employeeId === subjectId),
        ).toBe(true);

        const ownScopeManager: ActorContext = {
          ...managerActor(),
          permissions: new Set([
            "hris.performance.cycle.read",
            "hris.performance.assessment.self",
          ]),
          scopes: [scope("OWN")],
        };
        const scopedList = await listReviews(
          ownScopeManager,
          { cycleId: created.id },
          tx,
        );
        expect(scopedList.data).toHaveLength(0);
        expect(
          scopedList.data.every((review) => review.employeeId === managerId),
        ).toBe(true);
        const ownManagerDenied = await captureDomainError(
          getReview(ownScopeManager, self.review.id, tx),
        );
        expect(ownManagerDenied.code).toBe("FORBIDDEN_SCOPE");
        const ownGoalsDenied = await captureDomainError(
          listGoals(
            ownScopeManager,
            { cycleId: created.id, employeeId: subjectId },
            tx,
          ),
        );
        expect(ownGoalsDenied.code).toBe("FORBIDDEN_SCOPE");
        const ownGoals = await listGoals(
          ownScopeManager,
          { cycleId: created.id },
          tx,
        );
        expect(ownGoals.data).toHaveLength(0);

        const managerView = await getReview(managerActor(), self.review.id, tx);
        expect(managerView.id).toBe(self.review.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("calibration, cycle close and bonus feed", () => {
  it(
    "guards calibration flag, locks raw scores, waives outstanding reviews and finalizes",
    async () => {
      await withRollback(async (tx) => {
        const disabled = await createCycle(
          hrActor(),
          validCycleInput({ name: "No calibration", enableCalibration: false }),
          tx,
        );
        await publishCycle(hrActor(), disabled.id, tx);
        const disabledGoals = await setGoals(
          managerActor(),
          {
            cycleId: disabled.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const disabledReview = await submitAssessment(
          managerActor(),
          {
            cycleId: disabled.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [{ criterionId: disabledGoals.goals[0].id, score: 4 }],
          },
          tx,
        );
        const notEnabled = await captureDomainError(
          calibrateReview(
            hrActor(),
            disabledReview.review.id,
            { calibratedRating: 4, calibrationNotes: "x" },
            tx,
          ),
        );
        expect(notEnabled.code).toBe("CALIBRATION_NOT_ENABLED");

        const created = await createCycle(
          hrActor(),
          validCycleInput({ name: "Calibrated", enableCalibration: true }),
          tx,
        );
        await publishCycle(hrActor(), created.id, tx);
        const goalsResult = await setGoals(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            goals: goalInputs(),
          },
          tx,
        );
        const [goal1, goal2] = goalsResult.goals;
        const assigned = await assignPeerReviewers(
          hrActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewerEmployeeIds: [peerId],
          },
          tx,
        );
        const peerReviewId = assigned.reviews[0].id;
        const self = await submitAssessment(
          employeeActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "SELF",
            scores: [
              { criterionId: goal1.id, score: 4 },
              { criterionId: goal2.id, score: 3 },
            ],
          },
          tx,
        );
        const otherSelf = await submitAssessment(
          otherActor(),
          {
            cycleId: created.id,
            employeeId: otherId,
            reviewType: "SELF",
            scores: [{ criterionId: goal1.id, score: 3 }],
          },
          tx,
        );
        const manager = await submitAssessment(
          managerActor(),
          {
            cycleId: created.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            scores: [
              { criterionId: goal1.id, score: 4 },
              { criterionId: goal2.id, score: 2 },
            ],
          },
          tx,
        );
        const beforeManager = await tx.performanceReview.findUniqueOrThrow({
          where: { id: manager.review.id },
        });
        const rawScoresBefore = JSON.stringify(beforeManager.scores);
        expect(Number(beforeManager.overallRating)).toBeCloseTo(3.2, 4);

        const calibrated = await calibrateReview(
          hrActor(),
          manager.review.id,
          { calibratedRating: 4.5, calibrationNotes: "calibrated up" },
          tx,
        );
        expect(calibrated.status).toBe("CALIBRATED");
        expect(calibrated.calibratedRating).toBe(4.5);
        expect(calibrated.calibrationNotes).toBe("calibrated up");
        const afterCalibrate = await tx.performanceCycle.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(afterCalibrate.status).toBe("CALIBRATION");
        const afterManager = await tx.performanceReview.findUniqueOrThrow({
          where: { id: manager.review.id },
        });
        expect(JSON.stringify(afterManager.scores)).toBe(rawScoresBefore);
        expect(Number(afterManager.overallRating)).toBeCloseTo(3.2, 4);
        const calibAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "CALIBRATION_APPLIED",
            entityId: manager.review.id,
          },
        });
        expect(calibAudit).not.toBeNull();

        const employeeView = await getReview(
          employeeActor(),
          manager.review.id,
          tx,
        );
        expect(employeeView.calibrationNotes).toBeNull();
        expect(employeeView.maskedFields).toContain("calibrationNotes");
        const hrView = await getReview(hrActor(), manager.review.id, tx);
        expect(hrView.calibrationNotes).toBe("calibrated up");

        const conflict = await captureDomainError(
          closeCycle(hrActor(), created.id, {}, tx),
        );
        expect(conflict.code).toBe("CONFLICT_STATE");
        expect(conflict.fields?.outstandingReviews).toContain(peerReviewId);
        expect(conflict.fields?.outstandingReviews).toContain(
          otherSelf.review.id,
        );

        const closed = await closeCycle(
          hrActor(),
          created.id,
          {
            waivers: [
              { reviewId: peerReviewId, reason: "not assessed this cycle" },
              { reviewId: otherSelf.review.id, reason: "self only" },
            ],
          },
          tx,
        );
        expect(closed.status).toBe("CLOSED");
        expect(closed.closedAt).not.toBeNull();
        const managerFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: manager.review.id },
        });
        expect(managerFinal.status).toBe("FINAL");
        expect(Number(managerFinal.overallRating)).toBe(4.5);
        expect(JSON.stringify(managerFinal.scores)).toBe(rawScoresBefore);
        const selfFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: self.review.id },
        });
        expect(selfFinal.status).toBe("FINAL");
        expect(Number(selfFinal.overallRating)).toBeCloseTo(3.6, 4);
        const peerFinal = await tx.performanceReview.findUniqueOrThrow({
          where: { id: peerReviewId },
        });
        expect(peerFinal.status).toBe("FINAL");
        expect(peerFinal.overallRating).toBeNull();
        const goalsFinal = await tx.goal.findMany({
          where: { cycleId: created.id, employeeId: subjectId },
        });
        expect(goalsFinal.every((goal) => goal.status === "CLOSED")).toBe(true);
        const closeAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "PERFORMANCE_CYCLE_CLOSED",
            entityId: created.id,
          },
        });
        expect(closeAudit).not.toBeNull();

        const ownReaderDenied = await captureDomainError(
          getCycleResultsForBonus(employeeActor(), created.id, tx),
        );
        expect(ownReaderDenied.code).toBe("FORBIDDEN_SCOPE");
        const managerReaderDenied = await captureDomainError(
          getCycleResultsForBonus(managerActor(), created.id, tx),
        );
        expect(managerReaderDenied.code).toBe("FORBIDDEN_SCOPE");
        const payrollActor: ActorContext = {
          ...hrActor(),
          userId: `payroll-${runMarker}`,
          permissions: new Set(["hris.payroll.run.read"]),
          scopes: [scope("COMPANY")],
        };
        const results = await getCycleResultsForBonus(
          payrollActor,
          created.id,
          tx,
        );
        const subjectResult = results.results.find(
          (result) => result.employeeId === subjectId,
        );
        expect(subjectResult?.rating).toBe(4.5);
        expect(subjectResult?.band).toBe("OUTSTANDING");
        expect(results.distribution).toHaveLength(5);
        expect(
          results.results.map((result) => result.employeeId).sort(),
        ).toEqual([otherId, subjectId].sort());
        const ownPayrollActor: ActorContext = {
          ...payrollActor,
          userId: subjectUserId,
          scopes: [scope("OWN")],
        };
        const ownResults = await getCycleResultsForBonus(
          ownPayrollActor,
          created.id,
          tx,
        );
        expect(ownResults.results.map((result) => result.employeeId)).toEqual([
          subjectId,
        ]);

        const notClosed = await captureDomainError(
          getCycleResultsForBonus(payrollActor, disabled.id, tx),
        );
        expect(notClosed.code).toBe("CONFLICT_STATE");

        const closedAssessment = await captureDomainError(
          submitAssessment(
            employeeActor(),
            {
              cycleId: created.id,
              employeeId: subjectId,
              reviewType: "SELF",
              scores: [{ criterionId: goal1.id, score: 4 }],
            },
            tx,
          ),
        );
        expect(closedAssessment.code).toBe("ASSESSMENT_WINDOW_CLOSED");
        const closedGoalChange = await captureDomainError(
          changeGoalTarget(
            managerActor(),
            goal1.id,
            {
              targetValue: 150,
              effectiveFrom: "2026-02-01",
              reason: "too late",
            },
            tx,
          ),
        );
        expect(closedGoalChange.code).toBe("CONFLICT_STATE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
