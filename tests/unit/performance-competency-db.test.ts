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
import { toJsonValue } from "@/lib/platform/json";
import {
  computeCompetencyGaps,
  upsertCompetency,
  upsertCompetencyFramework,
  upsertCompetencyMapping,
} from "@/lib/performance/competencies";
import {
  closeDevelopmentPlan,
  createDevelopmentPlan,
  submitDevelopmentPlan,
  updateDevelopmentPlan,
} from "@/lib/performance/development";
import {
  getPromotionReadiness,
  upsertCareerPath,
} from "@/lib/performance/career";
import {
  createTalentReview,
  updateTalentReview,
} from "@/lib/performance/talent";
import { createCycle } from "@/lib/performance/cycles";
import {
  getCareerPath,
  getCompetencyFramework,
  getDevelopmentPlan,
  getTalentReview,
  listCareerPaths,
  listCompetencyGaps,
  listDevelopmentPlans,
  listTalentReviews,
} from "@/lib/performance/queries";
import { act, cancelWorkflow } from "@/lib/workflow/engine";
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
let positionAId: string;
let positionBId: string;
let jobFamilyId: string;
let employmentTypeId: string;
let managerId: string;
let managerUserId: string;
let subjectId: string;
let subjectUserId: string;
let otherId: string;
let otherUserId: string;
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
  "hris.competency.framework.manage",
  "hris.competency.mapping.manage",
  "hris.competency.gap.read",
  "hris.developmentplan.manage",
  "hris.developmentplan.approve",
  "hris.careerpath.manage",
  "hris.talent.review",
];
function hrActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `hr-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set(HR_PERMISSIONS),
    scopes: [scope("COMPANY")],
    impersonation: null,
    requestId: "req_competency_test",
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
      "hris.performance.assessment.manager",
      "hris.competency.gap.read",
      "hris.developmentplan.manage",
    ]),
    scopes: [scope("DIRECT_REPORTS")],
    impersonation: null,
    requestId: "req_competency_manager",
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
      "hris.competency.gap.read",
      "hris.developmentplan.manage",
    ]),
    scopes: [scope("OWN")],
    impersonation: null,
    requestId: "req_competency_employee",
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
      "hris.performance.assessment.self",
      "hris.performance.assessment.peer",
      "hris.competency.gap.read",
      "hris.developmentplan.manage",
    ]),
    scopes: [scope("OWN")],
    impersonation: null,
    requestId: "req_competency_other",
    ...overrides,
  };
}
function outsiderActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: outsiderUserId,
    tenantId,
    companyIds: [companyBId],
    permissions: new Set(HR_PERMISSIONS),
    scopes: [scope("COMPANY", companyBId)],
    impersonation: null,
    requestId: "req_competency_outsider",
    ...overrides,
  };
}
async function createFixtureEmployee(input: {
  name: string;
  email: string;
  code: string;
  companyId: string;
  orgUnitId: string;
  positionId: string | null;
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
      positionId: input.positionId,
      employmentTypeId,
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
function validCycleInput() {
  return {
    companyId: companyAId,
    name: "W5.B Competency Cycle",
    periodStart: "2026-01-01",
    periodEnd: "2026-03-31",
    frequency: "QUARTERLY" as const,
    weights: { kpi: 70, competency: 30 },
  };
}
beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: {
      code: `TEST-COMP-GROUP-${runMarker}`,
      name: "W5.B competency test",
    },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-COMP-TENANT-${runMarker}`,
      name: "W5.B competency tenant",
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
  const jobFamily = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "JOB_FAMILY",
      code: `JF_${runMarker}`,
      name: "Engineering Family",
      active: true,
    },
  });
  jobFamilyId = jobFamily.id;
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
  const positionA = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyAId,
      title: "Software Engineer",
      orgUnitId: orgUnitAId,
      jobFamilyId,
      status: "ACTIVE",
    },
  });
  positionAId = positionA.id;
  const positionB = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyAId,
      title: "Senior Software Engineer",
      orgUnitId: orgUnitAId,
      jobFamilyId,
      status: "ACTIVE",
    },
  });
  positionBId = positionB.id;
  const manager = await createFixtureEmployee({
    name: "Maya Manager",
    email: `manager-${runMarker}@example.com`,
    code: `MGR-${runMarker}`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    positionId: positionBId,
  });
  managerId = manager.employeeId;
  managerUserId = manager.userId;
  const subject = await createFixtureEmployee({
    name: "Sari Subject",
    email: `subject-${runMarker}@example.com`,
    code: `SUB-${runMarker}`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    positionId: positionAId,
  });
  subjectId = subject.employeeId;
  subjectUserId = subject.userId;
  const other = await createFixtureEmployee({
    name: "Oki Other",
    email: `other-${runMarker}@example.com`,
    code: `OTH-${runMarker}`,
    companyId: companyAId,
    orgUnitId: orgUnitAId,
    positionId: positionAId,
  });
  otherId = other.employeeId;
  otherUserId = other.userId;
  const outsider = await createFixtureEmployee({
    name: "Budi Outsider",
    email: `outsider-${runMarker}@example.com`,
    code: `OUT-${runMarker}`,
    companyId: companyBId,
    orgUnitId: orgUnitAId,
    positionId: null,
  });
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
  const templates = [
    "competency.gap.generated",
    "development.plan.submitted",
    "development.plan.approved",
    "development.plan.closed",
  ];
  for (const code of templates) {
    await prisma.notificationTemplate.create({
      data: {
        tenantId,
        code,
        channel: "IN_APP",
        locale: "en",
        subject: code,
        body: `${code} {{employee_id}}`,
        active: true,
      },
    });
  }
});
afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.talentReview.deleteMany({ where: { tenantId } });
  await prisma.developmentPlan.deleteMany({ where: { tenantId } });
  await prisma.competencyGap.deleteMany({ where: { tenantId } });
  await prisma.competencyMapping.deleteMany({ where: { tenantId } });
  await prisma.competency.deleteMany({ where: { tenantId } });
  await prisma.competencyFramework.deleteMany({ where: { tenantId } });
  await prisma.careerPath.deleteMany({ where: { tenantId } });
  await prisma.workflowTask.deleteMany({
    where: { instance: { tenantId } },
  });
  await prisma.approvalAction.deleteMany({ where: { tenantId } });
  await prisma.workflowInstance.deleteMany({ where: { tenantId } });
  await prisma.workflowDefinition.deleteMany({ where: { tenantId } });
  await prisma.auditEvent.deleteMany({ where: { tenantId } });
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.notificationTemplate.deleteMany({ where: { tenantId } });
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.performanceReview.deleteMany({ where: { tenantId } });
  await prisma.goalVersion.deleteMany({ where: { goal: { tenantId } } });
  await prisma.goal.deleteMany({ where: { tenantId } });
  await prisma.performanceCycle.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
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
describe("competency frameworks and mappings", () => {
  it(
    "clones the SHINE template, upserts competencies and validates mappings",
    async () => {
      await withRollback(async (tx) => {
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "STC Framework", cloneTemplate: "SHINE" },
          tx,
        );
        expect(framework.id).toBeTruthy();
        expect(framework.competencies.length).toBe(5);
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "COMPETENCY_FRAMEWORK_UPDATED",
            entityId: framework.id,
          },
        });
        expect(audit).not.toBeNull();
        const updated = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "CUSTOM_LEVELED",
            name: "Communication",
            category: "BEHAVIOUR",
            levels: [
              { level: 1, label: "Basic" },
              { level: 2, label: "Proficient" },
              { level: 3, label: "Advanced" },
            ],
          },
          tx,
        );
        expect(updated.levels).toHaveLength(3);
        const renamed = await upsertCompetency(
          hrActor(),
          {
            id: updated.id,
            frameworkId: framework.id,
            code: "CUSTOM_LEVELED",
            name: "Communication Skills",
            levels: [
              { level: 1, label: "Basic" },
              { level: 2, label: "Proficient" },
              { level: 3, label: "Advanced" },
            ],
          },
          tx,
        );
        expect(renamed.name).toBe("Communication Skills");
        const mapping = await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: updated.id,
            expectedLevel: 3,
            required: true,
          },
          tx,
        );
        expect(mapping.expectedLevel).toBe(3);
        const badLevel = await captureDomainError(
          upsertCompetencyMapping(
            hrActor(),
            {
              positionId: positionAId,
              frameworkId: framework.id,
              competencyId: updated.id,
              expectedLevel: 0,
            },
            tx,
          ),
        );
        expect(badLevel.code).toBe("VALIDATION_FAILED");
        const binary = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "CUSTOM_BINARY",
            name: "Safety awareness",
          },
          tx,
        );
        const binaryWithLevel = await captureDomainError(
          upsertCompetencyMapping(
            hrActor(),
            {
              positionId: positionAId,
              frameworkId: framework.id,
              competencyId: binary.id,
              expectedLevel: 1,
            },
            tx,
          ),
        );
        expect(binaryWithLevel.code).toBe("VALIDATION_FAILED");
        const forbidden = await capturePermissionError(
          upsertCompetencyFramework(employeeActor(), { name: "Forbidden" }, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        const crossTenant = await captureDomainError(
          getCompetencyFramework(
            hrActor({
              tenantId: `other-tenant-${runMarker}`,
              companyIds: [],
              userId: `other-hr-${runMarker}`,
            }),
            framework.id,
            tx,
          ),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("competency gap computation", () => {
  it(
    "computes gaps from latest assessment scores and flags missing data",
    async () => {
      await withRollback(async (tx) => {
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Gap Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "GAP_LEVELED",
            name: "Gap Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
              { level: 3, label: "L3" },
              { level: 4, label: "L4" },
            ],
          },
          tx,
        );
        await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: competency.id,
            expectedLevel: 4,
          },
          tx,
        );
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            status: "SUBMITTED",
            scores: toJsonValue([
              {
                criterionId: `competency:${competency.id}`,
                score: 3,
                category: "COMPETENCY",
              },
            ]),
            submittedAt: new Date(),
          },
        });
        const result = await computeCompetencyGaps(
          hrActor(),
          { positionId: positionAId },
          tx,
        );
        expect(result.processedEmployees).toBe(2);
        expect(result.incompleteCount).toBe(1);
        const subjectGap = result.gaps.find(
          (gap) => gap.employeeId === subjectId,
        );
        expect(subjectGap).toMatchObject({
          expectedLevel: 4,
          currentLevel: 3,
          gap: 1,
          status: "OPEN",
        });
        const otherGap = result.gaps.find((gap) => gap.employeeId === otherId);
        expect(otherGap).toMatchObject({
          expectedLevel: 4,
          currentLevel: null,
          gap: null,
          status: "OPEN",
        });
        expect(
          (otherGap?.context as Record<string, unknown> | null)?.incomplete,
        ).toBe(true);
        const events = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "competency.gap.generated" },
        });
        expect(events.length).toBeGreaterThanOrEqual(2);
        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "COMPETENCY_GAPS_COMPUTED",
            entityId: subjectId,
          },
        });
        expect(audit).not.toBeNull();
        const secondRun = await computeCompetencyGaps(
          hrActor(),
          { employeeId: subjectId },
          tx,
        );
        expect(secondRun.gaps).toHaveLength(1);
        const gapRows = await tx.competencyGap.count({
          where: { tenantId, employeeId: subjectId },
        });
        expect(gapRows).toBe(1);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "allows managers to compute for direct reports and enforces gap read scope",
    async () => {
      await withRollback(async (tx) => {
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Manager Gap Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "MGR_GAP",
            name: "Manager Gap Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
            ],
          },
          tx,
        );
        await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: competency.id,
            expectedLevel: 2,
          },
          tx,
        );
        const managerResult = await computeCompetencyGaps(
          managerActor(),
          { employeeId: subjectId },
          tx,
        );
        expect(managerResult.processedEmployees).toBe(1);
        const emptyPermissionsDenied = await capturePermissionError(
          computeCompetencyGaps(
            managerActor({ permissions: new Set() }),
            { employeeId: subjectId },
            tx,
          ),
        );
        expect(emptyPermissionsDenied.code).toBe("FORBIDDEN_SCOPE");
        const mappingOnlyResult = await computeCompetencyGaps(
          hrActor({
            permissions: new Set(["hris.competency.mapping.manage"]),
          }),
          { employeeId: subjectId },
          tx,
        );
        expect(mappingOnlyResult.processedEmployees).toBe(1);
        const denied = await capturePermissionError(
          computeCompetencyGaps(managerActor(), { employeeId: otherId }, tx),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");
        const gap = await tx.competencyGap.findFirstOrThrow({
          where: { tenantId, employeeId: subjectId },
        });
        const ownGap = await listCompetencyGaps(
          employeeActor(),
          { employeeId: subjectId },
          tx,
        );
        expect(ownGap.data.map((row) => row.id)).toContain(gap.id);
        const forbidden = await captureDomainError(
          listCompetencyGaps(employeeActor(), { employeeId: otherId }, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        const mapDenied = await capturePermissionError(
          getCompetencyFramework(
            employeeActor({
              permissions: new Set(["hris.performance.cycle.read"]),
            }),
            framework.id,
            tx,
          ),
        );
        expect(mapDenied.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("development plans and workflow completion", () => {
  it(
    "creates, submits, approves through workflow and closes plans",
    async () => {
      await withRollback(async (tx) => {
        const items = [
          {
            action: "Complete leadership programme",
            type: "TRAINING",
            targetDate: "2026-06-30",
            successMeasure: "Certificate",
          },
        ];
        const created = await createDevelopmentPlan(
          employeeActor(),
          { items },
          tx,
        );
        expect(created.status).toBe("DRAFT");
        expect(created.employeeId).toBe(subjectId);
        const invalid = await captureDomainError(
          createDevelopmentPlan(
            employeeActor(),
            {
              items: [
                {
                  action: "No date",
                  type: "TRAINING",
                  targetDate: null,
                  successMeasure: "Done",
                },
              ],
            },
            tx,
          ),
        );
        expect(invalid.code).toBe("VALIDATION_FAILED");
        const updated = await updateDevelopmentPlan(
          employeeActor(),
          created.id,
          {
            items: [
              {
                action: "Complete leadership programme",
                type: "TRAINING",
                targetDate: "2026-07-31",
                successMeasure: "Certificate",
              },
            ],
          },
          tx,
        );
        expect(updated.items).toEqual([
          expect.objectContaining({ targetDate: "2026-07-31" }),
        ]);
        const otherForbidden = await captureDomainError(
          createDevelopmentPlan(
            otherActor(),
            { employeeId: subjectId, items },
            tx,
          ),
        );
        expect(otherForbidden.code).toBe("FORBIDDEN_SCOPE");
        const listForOther = await listDevelopmentPlans(otherActor(), {}, tx);
        expect(listForOther.data).toHaveLength(0);
        const detailForbidden = await captureDomainError(
          getDevelopmentPlan(otherActor(), created.id, tx),
        );
        expect(detailForbidden.code).toBe("FORBIDDEN_SCOPE");
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "DEVELOPMENT_PLAN",
            version: 1,
            active: true,
            config: toJsonValue({
              steps: [
                {
                  key: "manager",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: managerUserId,
                },
              ],
              allowSelfApproval: false,
            }),
          },
        });
        const submitted = await submitDevelopmentPlan(
          employeeActor(),
          created.id,
          tx,
        );
        expect(submitted.workflowInstance.status).toBe("IN_REVIEW");
        expect(submitted.plan.workflowInstanceId).toBe(
          submitted.workflowInstance.id,
        );
        const duplicateSubmit = await captureDomainError(
          submitDevelopmentPlan(employeeActor(), created.id, tx),
        );
        expect(duplicateSubmit.code).toBe("CONFLICT_STATE");
        const task = await tx.workflowTask.findFirstOrThrow({
          where: {
            tenantId,
            instanceId: submitted.workflowInstance.id,
            status: "PENDING",
          },
        });
        await act(managerActor(), task.id, "APPROVE", "Approved", { tx });
        const active = await tx.developmentPlan.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(active.status).toBe("ACTIVE");
        expect(active.approvedAt).not.toBeNull();
        const approvalAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "DEVELOPMENT_PLAN_APPROVED",
            entityId: created.id,
          },
        });
        expect(approvalAudit).not.toBeNull();
        const closed = await closeDevelopmentPlan(
          employeeActor(),
          created.id,
          { evaluationNote: "Completed all activities" },
          tx,
        );
        expect(closed.status).toBe("CLOSED");
        const closeAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "DEVELOPMENT_PLAN_CLOSED",
            entityId: created.id,
          },
        });
        expect(closeAudit).not.toBeNull();
        expect(
          (closeAudit?.after as Record<string, unknown>)?.evaluationNote,
        ).toBe("[REDACTED]");
        expect(closeAudit?.reason).toBe("[REDACTED]");
        const closedAgain = await captureDomainError(
          closeDevelopmentPlan(employeeActor(), created.id, {}, tx),
        );
        expect(closedAgain.code).toBe("CONFLICT_STATE");
        const plansForManager = await listDevelopmentPlans(
          managerActor(),
          {},
          tx,
        );
        expect(plansForManager.data.map((plan) => plan.id)).toContain(
          created.id,
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("development plan workflow retries", () => {
  it(
    "allows resubmitting a development plan after rejection and cancellation",
    async () => {
      await withRollback(async (tx) => {
        const items = [
          {
            action: "Retry leadership programme",
            type: "TRAINING",
            targetDate: "2026-06-30",
            successMeasure: "Certificate",
          },
        ];
        const created = await createDevelopmentPlan(
          employeeActor(),
          { items },
          tx,
        );
        await tx.workflowDefinition.create({
          data: {
            tenantId,
            type: "DEVELOPMENT_PLAN",
            version: 1,
            active: true,
            config: toJsonValue({
              steps: [
                {
                  key: "manager",
                  mode: "SEQUENTIAL",
                  approverSource: "USER",
                  userId: managerUserId,
                },
              ],
              allowSelfApproval: false,
            }),
          },
        });
        const first = await submitDevelopmentPlan(
          employeeActor(),
          created.id,
          tx,
        );
        const firstTask = await tx.workflowTask.findFirstOrThrow({
          where: {
            tenantId,
            instanceId: first.workflowInstance.id,
            status: "PENDING",
          },
        });
        await act(managerActor(), firstTask.id, "REJECT", "Needs changes", {
          tx,
        });
        const rejectedPlan = await tx.developmentPlan.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(rejectedPlan.status).toBe("DRAFT");
        expect(rejectedPlan.workflowInstanceId).toBeNull();
        const rejectAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "DEVELOPMENT_PLAN_REJECTED",
            entityId: created.id,
          },
        });
        expect(rejectAudit).not.toBeNull();
        const resubmitted = await submitDevelopmentPlan(
          employeeActor(),
          created.id,
          tx,
        );
        expect(resubmitted.workflowInstance.id).not.toBe(
          first.workflowInstance.id,
        );
        expect(resubmitted.plan.workflowInstanceId).toBe(
          resubmitted.workflowInstance.id,
        );
        await cancelWorkflow(
          employeeActor(),
          resubmitted.workflowInstance.id,
          "Changed mind",
          { tx },
        );
        const cancelledPlan = await tx.developmentPlan.findUniqueOrThrow({
          where: { id: created.id },
        });
        expect(cancelledPlan.status).toBe("DRAFT");
        expect(cancelledPlan.workflowInstanceId).toBeNull();
        const cancelAudit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "DEVELOPMENT_PLAN_CANCELLED",
            entityId: created.id,
          },
        });
        expect(cancelAudit).not.toBeNull();
        const resubmittedAfterCancel = await submitDevelopmentPlan(
          employeeActor(),
          created.id,
          tx,
        );
        expect(resubmittedAfterCancel.workflowInstance.id).not.toBe(
          resubmitted.workflowInstance.id,
        );
        expect(resubmittedAfterCancel.plan.workflowInstanceId).toBe(
          resubmittedAfterCancel.workflowInstance.id,
        );
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("career paths, readiness and talent reviews", () => {
  it(
    "configures career paths and computes descriptive promotion readiness",
    async () => {
      await withRollback(async (tx) => {
        const path = await upsertCareerPath(
          hrActor(),
          {
            fromPositionId: positionAId,
            nextRoles: [{ positionId: positionBId, notes: "Senior track" }],
            readinessCriteria: {
              minPerformanceRating: 3.5,
              maxCompetencyGap: 1,
              minTenureYears: 1,
              maxOpenDevelopmentPlans: 0,
            },
          },
          tx,
        );
        expect(path.fromPositionId).toBe(positionAId);
        const invalidPath = await captureDomainError(
          upsertCareerPath(
            hrActor(),
            { fromPositionId: positionAId, nextRoles: [] },
            tx,
          ),
        );
        expect(invalidPath.code).toBe("VALIDATION_FAILED");
        const forbiddenPath = await capturePermissionError(
          upsertCareerPath(
            employeeActor(),
            {
              fromPositionId: positionAId,
              nextRoles: [{ positionId: positionBId }],
            },
            tx,
          ),
        );
        expect(forbiddenPath.code).toBe("FORBIDDEN_SCOPE");
        const ownPaths = await listCareerPaths(employeeActor(), {}, tx);
        expect(ownPaths.data.map((entry) => entry.id)).toContain(path.id);
        const managerPaths = await listCareerPaths(managerActor(), {}, tx);
        expect(managerPaths.data).toHaveLength(0);
        const pathForbidden = await captureDomainError(
          getCareerPath(managerActor(), path.id, tx),
        );
        expect(pathForbidden.code).toBe("FORBIDDEN_SCOPE");
        const insufficient = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(insufficient.readiness).toBe("INSUFFICIENT_DATA");
        expect(insufficient.summary).toBe("insufficient data");
        expect(insufficient.tenureYears).toBeGreaterThan(1);
        const foreignReadiness = await capturePermissionError(
          getPromotionReadiness(otherActor(), subjectId, tx),
        );
        expect(foreignReadiness.code).toBe("FORBIDDEN_SCOPE");
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            status: "FINAL",
            overallRating: 4,
            submittedAt: new Date(),
          },
        });
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Readiness Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "READY_GAP",
            name: "Readiness Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
              { level: 3, label: "L3" },
              { level: 4, label: "L4" },
            ],
          },
          tx,
        );
        await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: competency.id,
            expectedLevel: 4,
          },
          tx,
        );
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "SELF",
            status: "SUBMITTED",
            scores: toJsonValue([
              { criterionId: competency.id, score: 3, category: "COMPETENCY" },
            ]),
            submittedAt: new Date(),
          },
        });
        await computeCompetencyGaps(hrActor(), { employeeId: subjectId }, tx);
        const ready = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(ready.performanceRating).toBe(4);
        expect(ready.readiness).toBe("READY");
        expect(ready.descriptiveOnly).toBe(true);
        await tx.developmentPlan.create({
          data: {
            tenantId,
            employeeId: subjectId,
            items: toJsonValue([
              {
                action: "Open plan",
                type: "PROJECT",
                targetDate: "2026-12-31",
                successMeasure: "Done",
              },
            ]),
            status: "ACTIVE",
          },
        });
        const notReady = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(notReady.readiness).toBe("NOT_READY");
        expect(notReady.failedCriteria).toContain("maxOpenDevelopmentPlans");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "prefers the calibrated manager rating over later self and peer rows",
    async () => {
      await withRollback(async (tx) => {
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        const managerReview = await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            status: "CALIBRATED",
            overallRating: 4,
            calibratedRating: 4,
            createdAt: new Date("2026-04-01T00:00:00.000Z"),
          },
        });
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "SELF",
            status: "FINAL",
            overallRating: 5,
            createdAt: new Date("2026-04-02T00:00:00.000Z"),
          },
        });
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "PEER",
            status: "FINAL",
            overallRating: 5,
            createdAt: new Date("2026-04-03T00:00:00.000Z"),
          },
        });
        const calibrated = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(calibrated.performanceRating).toBe(4);
        expect(calibrated.rating).toBe(4);
        expect(calibrated.performanceRatingSource).toBe("CALIBRATED");
        await tx.performanceReview.update({
          where: { id: managerReview.id },
          data: { calibratedRating: null, status: "FINAL" },
        });
        const managerOverall = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(managerOverall.performanceRating).toBe(4);
        expect(managerOverall.performanceRatingSource).toBe("OVERALL");
        await tx.performanceReview.delete({
          where: { id: managerReview.id },
        });
        const noManager = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(noManager.performanceRating).toBeNull();
        expect(noManager.performanceRatingSource).toBe("NONE");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "stubs talent review create/update endpoints with RBAC and scope",
    async () => {
      await withRollback(async (tx) => {
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        const review = await createTalentReview(
          hrActor(),
          {
            cycleId: cycle.id,
            name: "2026 Talent Review",
            placements: [{ employeeId: subjectId, box: "HIGH_HIGH" }],
          },
          tx,
        );
        expect(review.status).toBe("DRAFT");
        const updated = await updateTalentReview(
          hrActor(),
          review.id,
          {
            status: "FINALIZED",
            placements: [{ employeeId: subjectId, box: "HIGH_HIGH" }],
          },
          tx,
        );
        expect(updated.status).toBe("FINALIZED");
        const detail = await getTalentReview(hrActor(), review.id, tx);
        expect(detail.id).toBe(review.id);
        const listed = await listTalentReviews(hrActor(), {}, tx);
        expect(listed.data.map((row) => row.id)).toContain(review.id);
        const forbidden = await capturePermissionError(
          createTalentReview(employeeActor(), { name: "Nope" }, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        const scoped = await captureDomainError(
          getTalentReview(outsiderActor(), review.id, tx),
        );
        expect(scoped.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("W5.B QA regressions", () => {
  it(
    "blocks cross-company mappings, career paths and talent review updates",
    async () => {
      await withRollback(async (tx) => {
        const positionBCompany = await tx.position.create({
          data: {
            tenantId,
            companyId: companyBId,
            title: "Company B Role",
            orgUnitId: orgUnitAId,
            jobFamilyId,
            status: "ACTIVE",
          },
        });
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Scope Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "SCOPE_COMP",
            name: "Scope Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
            ],
          },
          tx,
        );
        const crossMapping = await captureDomainError(
          upsertCompetencyMapping(
            hrActor(),
            {
              positionId: positionBCompany.id,
              frameworkId: framework.id,
              competencyId: competency.id,
              expectedLevel: 2,
            },
            tx,
          ),
        );
        expect(crossMapping.code).toBe("FORBIDDEN_SCOPE");
        const crossCareer = await captureDomainError(
          upsertCareerPath(
            hrActor(),
            {
              fromPositionId: positionBCompany.id,
              nextRoles: [{ positionId: positionBCompany.id }],
            },
            tx,
          ),
        );
        expect(crossCareer.code).toBe("FORBIDDEN_SCOPE");
        const cycleB = await createCycle(
          hrActor({ companyIds: [companyBId] }),
          { ...validCycleInput(), companyId: companyBId },
          tx,
        );
        const createCross = await captureDomainError(
          createTalentReview(
            hrActor(),
            { cycleId: cycleB.id, name: "Cross create" },
            tx,
          ),
        );
        expect(createCross.code).toBe("FORBIDDEN_SCOPE");
        const reviewB = await createTalentReview(
          outsiderActor(),
          { cycleId: cycleB.id, name: "Company B review" },
          tx,
        );
        const updateCross = await captureDomainError(
          updateTalentReview(hrActor(), reviewB.id, { name: "HACKED" }, tx),
        );
        expect(updateCross.code).toBe("FORBIDDEN_SCOPE");
        const refreshed = await tx.talentReview.findUniqueOrThrow({
          where: { id: reviewB.id },
        });
        expect(refreshed.name).toBe("Company B review");
        const outsiderUpdate = await updateTalentReview(
          outsiderActor(),
          reviewB.id,
          { name: "Company B updated" },
          tx,
        );
        expect(outsiderUpdate.name).toBe("Company B updated");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects nested competency upserts targeting another framework",
    async () => {
      await withRollback(async (tx) => {
        const framework1 = await upsertCompetencyFramework(
          hrActor(),
          { name: "Framework One" },
          tx,
        );
        const competency1 = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework1.id,
            code: "F1_COMP",
            name: "Framework One Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
            ],
          },
          tx,
        );
        const framework2 = await upsertCompetencyFramework(
          hrActor(),
          { name: "Framework Two" },
          tx,
        );
        const crossFramework = await captureDomainError(
          upsertCompetencyFramework(
            hrActor(),
            {
              id: framework2.id,
              competencies: [
                {
                  id: competency1.id,
                  code: "F1_COMP",
                  name: "CrossMutated",
                },
              ],
            },
            tx,
          ),
        );
        expect(crossFramework.code).toBe("VALIDATION_FAILED");
        const refreshed = await tx.competency.findUniqueOrThrow({
          where: { id: competency1.id },
        });
        expect(refreshed.name).toBe("Framework One Competency");
        expect(refreshed.frameworkId).toBe(framework1.id);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "fails closed for talent reviews without company scope and uses promotion date for tenure",
    async () => {
      await withRollback(async (tx) => {
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        const review = await createTalentReview(
          hrActor(),
          { cycleId: cycle.id, name: "Scoped review" },
          tx,
        );
        const noCompanyActor = hrActor({ companyIds: [], scopes: [] });
        const listed = await listTalentReviews(noCompanyActor, {}, tx);
        expect(listed.data).toEqual([]);
        const deniedGet = await captureDomainError(
          getTalentReview(noCompanyActor, review.id, tx),
        );
        expect(deniedGet.code).toBe("FORBIDDEN_SCOPE");
        const deniedCreate = await captureDomainError(
          createTalentReview(noCompanyActor, { name: "No scope" }, tx),
        );
        expect(deniedCreate.code).toBe("FORBIDDEN_SCOPE");
        await tx.employment.update({
          where: { employeeId: subjectId },
          data: { startDate: new Date("2020-01-01T00:00:00.000Z") },
        });
        await tx.employmentEvent.create({
          data: {
            tenantId,
            employeeId: subjectId,
            eventType: "PROMOTION",
            effectiveDate: new Date("2025-01-01T00:00:00.000Z"),
            reason: "Promotion",
            status: "APPLIED",
            createdBy: hrActor().userId,
          },
        });
        const readiness = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(readiness.positionStartDate).toBe("2025-01-01");
        expect(readiness.tenureYears ?? 0).toBeGreaterThan(1.5);
        expect(readiness.tenureYears ?? 0).toBeLessThan(2.5);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "flags incomplete competency gaps and ignores non-applied promotions for readiness",
    async () => {
      await withRollback(async (tx) => {
        const cycle = await createCycle(hrActor(), validCycleInput(), tx);
        await tx.performanceReview.create({
          data: {
            tenantId,
            cycleId: cycle.id,
            employeeId: subjectId,
            reviewType: "MANAGER",
            status: "FINAL",
            overallRating: 4,
            submittedAt: new Date(),
          },
        });
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Incomplete Gap Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "INCOMPLETE_GAP",
            name: "Incomplete Gap Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
              { level: 3, label: "L3" },
              { level: 4, label: "L4" },
            ],
          },
          tx,
        );
        await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: competency.id,
            expectedLevel: 4,
          },
          tx,
        );
        await computeCompetencyGaps(hrActor(), { employeeId: subjectId }, tx);
        await tx.employment.update({
          where: { employeeId: subjectId },
          data: { startDate: new Date("2020-01-01T00:00:00.000Z") },
        });
        await tx.employmentEvent.create({
          data: {
            tenantId,
            employeeId: subjectId,
            eventType: "PROMOTION",
            effectiveDate: new Date("2025-01-01T00:00:00.000Z"),
            reason: "Pending promotion",
            status: "PENDING_APPROVAL",
            createdBy: hrActor().userId,
          },
        });
        const readiness = await getPromotionReadiness(
          employeeActor(),
          subjectId,
          tx,
        );
        expect(readiness.readiness).toBe("INSUFFICIENT_DATA");
        expect(readiness.sufficientData).toBe(false);
        expect(readiness.missingData).toContain("competencyGaps");
        expect(readiness.competencyGaps).toEqual([
          expect.objectContaining({ gap: null, incomplete: true }),
        ]);
        expect(readiness.positionStartDate).toBe("2020-01-01");
        expect(readiness.tenureYears ?? 0).toBeGreaterThan(6);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "fails closed on cycle-less talent reviews and cross-company development-plan cycles",
    async () => {
      await withRollback(async (tx) => {
        const cycleA = await createCycle(hrActor(), validCycleInput(), tx);
        const cycleB = await createCycle(
          hrActor({ companyIds: [companyBId] }),
          { ...validCycleInput(), companyId: companyBId },
          tx,
        );
        await tx.talentReview.create({
          data: {
            tenantId,
            cycleId: null,
            name: "Cycle-less review",
            status: "DRAFT",
            placements: [],
          },
        });
        const outsiderList = await listTalentReviews(outsiderActor(), {}, tx);
        expect(outsiderList.data.some((row) => row.cycleId === null)).toBe(
          false,
        );
        const cycleless = await tx.talentReview.findFirstOrThrow({
          where: { tenantId, cycleId: null },
        });
        const outsiderGet = await captureDomainError(
          getTalentReview(outsiderActor(), cycleless.id, tx),
        );
        expect(outsiderGet.code).toBe("FORBIDDEN_SCOPE");
        const outsiderUpdate = await captureDomainError(
          updateTalentReview(
            outsiderActor(),
            cycleless.id,
            { name: "Hacked by B" },
            tx,
          ),
        );
        expect(outsiderUpdate.code).toBe("FORBIDDEN_SCOPE");
        const noCycleCreate = await captureDomainError(
          createTalentReview(hrActor(), { name: "No cycle" }, tx),
        );
        expect(noCycleCreate.code).toBe("VALIDATION_FAILED");
        const items = [
          {
            action: "Cross-company plan",
            type: "TRAINING",
            targetDate: "2026-12-31",
            successMeasure: "Done",
          },
        ];
        const crossPlan = await captureDomainError(
          createDevelopmentPlan(
            employeeActor(),
            { cycleId: cycleB.id, items },
            tx,
          ),
        );
        expect(crossPlan.code).toBe("FORBIDDEN_SCOPE");
        const crossPlanHr = await captureDomainError(
          createDevelopmentPlan(
            hrActor(),
            { employeeId: subjectId, cycleId: cycleB.id, items },
            tx,
          ),
        );
        expect(crossPlanHr.code).toBe("FORBIDDEN_SCOPE");
        const ownPlan = await createDevelopmentPlan(
          employeeActor(),
          { cycleId: cycleA.id, items },
          tx,
        );
        expect(ownPlan.cycleId).toBe(cycleA.id);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "blocks managers from computing gaps against an out-of-company cycle",
    async () => {
      await withRollback(async (tx) => {
        const framework = await upsertCompetencyFramework(
          hrActor(),
          { name: "Cycle Scope Framework" },
          tx,
        );
        const competency = await upsertCompetency(
          hrActor(),
          {
            frameworkId: framework.id,
            code: "CYCLE_SCOPE",
            name: "Cycle Scope Competency",
            levels: [
              { level: 1, label: "L1" },
              { level: 2, label: "L2" },
            ],
          },
          tx,
        );
        await upsertCompetencyMapping(
          hrActor(),
          {
            positionId: positionAId,
            frameworkId: framework.id,
            competencyId: competency.id,
            expectedLevel: 2,
          },
          tx,
        );
        const cycleB = await createCycle(
          hrActor({ companyIds: [companyBId] }),
          { ...validCycleInput(), companyId: companyBId },
          tx,
        );
        const managerDenied = await captureDomainError(
          computeCompetencyGaps(
            managerActor(),
            { cycleId: cycleB.id, employeeId: subjectId },
            tx,
          ),
        );
        expect(managerDenied.code).toBe("FORBIDDEN_SCOPE");
        const hrDenied = await captureDomainError(
          computeCompetencyGaps(hrActor(), { cycleId: cycleB.id }, tx),
        );
        expect(hrDenied.code).toBe("FORBIDDEN_SCOPE");
        const created = await tx.competencyGap.count({
          where: { tenantId, cycleId: cycleB.id },
        });
        expect(created).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
