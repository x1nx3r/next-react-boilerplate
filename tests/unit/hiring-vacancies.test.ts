import "dotenv/config";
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
import * as vacanciesRoute from "@/app/api/v1/hiring/vacancies/route";
import * as vacancyRoute from "@/app/api/v1/hiring/vacancies/[vacancyId]/route";
import * as publishRoute from "@/app/api/v1/hiring/vacancies/[vacancyId]/publish/route";
import * as configRoute from "@/app/api/v1/hiring/config/route";
import * as publicVacanciesRoute from "@/app/api/v1/public/[tenantCode]/vacancies/route";
import * as publicVacancyRoute from "@/app/api/v1/public/[tenantCode]/vacancies/[vacancyId]/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { resetRateLimitStore } from "@/lib/hiring/rate-limit";
import {
  DEFAULT_HIRING_SOURCES,
  DEFAULT_PIPELINE_STAGES,
  DEFAULT_PUBLIC_STAGE_LABELS,
} from "@/lib/hiring/state";
import { getHiringConfig, updateHiringConfig } from "@/lib/hiring/config";
import {
  getPipeline,
  getPublicVacancy,
  getVacancy,
  listPublicVacancies,
  listVacancies,
} from "@/lib/hiring/vacancy-queries";
import {
  archiveVacancy,
  closeVacancy,
  createVacancy,
  holdVacancy,
  publishVacancy,
  updateVacancy,
} from "@/lib/hiring/vacancies";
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
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
let groupId: string;
let tenantId: string;
let tenantCode: string;
let companyAId: string;
let orgAId: string;
let positionAId: string;
let employmentTypeId: string;
let employeeAId: string;
let tenant2Id: string;
let tenant2Code: string;
let company2Id: string;
let org2Id: string;
let position2Id: string;
let employee2Id: string;
const seededBaseline = {
  audit: { STC: 0, TCN: 0 },
  vacancy: { STC: 0, TCN: 0 },
};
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
async function captureError(promise: Promise<unknown>): Promise<{
  code: string;
  httpStatus: number;
  fields?: Record<string, string>;
}> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) {
      return {
        code: error.code,
        httpStatus: error.httpStatus,
        fields: error.fields,
      };
    }
    if (error instanceof PermissionError) {
      return { code: error.code, httpStatus: error.status };
    }
    throw error;
  }
  throw new Error("Expected a DomainError or PermissionError");
}
function makeScope(
  scopeType: ScopeTypeValue,
  overrides: Partial<ActorScope> = {},
): ActorScope {
  return {
    scopeType,
    companyId: scopeType === "COMPANY" ? companyAId : null,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}
function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-w4a-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.hiring.vacancy.read",
      "hris.hiring.vacancy.edit",
      "hris.hiring.config.manage",
      "hris.hiring.portal.manage",
      "hris.hiring.candidate.read",
      "hris.hiring.application.manage",
    ]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_hiring_vacancy_test",
    ...overrides,
  };
}
const validScorecard = [
  { key: "fit", label: "Role fit", weight: 70, maxScore: 5 },
  { key: "comm", label: "Communication", weight: 30, maxScore: 5 },
];
function makeValidCreate(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    companyId: companyAId,
    title: `Backend Engineer ${ulid()}`,
    description: "Build and maintain APIs.",
    requirements: "TypeScript, PostgreSQL",
    positionId: positionAId,
    orgUnitId: orgAId,
    employmentTypeId,
    headcount: 2,
    ...overrides,
  };
}
async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}
async function seededVacancyCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.vacancy.count({ where: { tenant: { code } } });
}

beforeAll(async () => {
  seededBaseline.audit.STC = await seededAuditCount("STC");
  seededBaseline.audit.TCN = await seededAuditCount("TCN");
  seededBaseline.vacancy.STC = await seededVacancyCount("STC");
  seededBaseline.vacancy.TCN = await seededVacancyCount("TCN");
  const group = await prisma.group.create({
    data: { code: `W4A-GROUP-${runMarker}`, name: "W4.A hiring test" },
  });
  groupId = group.id;
  tenantCode = `W4A-${runMarker}`;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: tenantCode,
      name: "W4.A hiring tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  tenant2Code = `W4B-${runMarker}`;
  const tenant2 = await prisma.tenant.create({
    data: {
      groupId,
      code: tenant2Code,
      name: "W4.A hiring tenant 2",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenant2Id = tenant2.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const company2 = await prisma.company.create({
    data: {
      tenantId: tenant2Id,
      groupId,
      code: `C2-${runMarker}`,
      name: "Company Two",
    },
  });
  company2Id = company2.id;
  const orgA = await prisma.organizationUnit.create({
    data: {
      tenantId,
      companyId: companyAId,
      type: "DEPARTMENT",
      name: "Engineering",
      code: `ENG-${runMarker}`,
      status: "ACTIVE",
    },
  });
  orgAId = orgA.id;
  const org2 = await prisma.organizationUnit.create({
    data: {
      tenantId: tenant2Id,
      companyId: company2Id,
      type: "DEPARTMENT",
      name: "Engineering Two",
      code: `ENG2-${runMarker}`,
      status: "ACTIVE",
    },
  });
  org2Id = org2.id;
  const positionA = await prisma.position.create({
    data: {
      tenantId,
      companyId: companyAId,
      title: "Backend Engineer",
      orgUnitId: orgAId,
      status: "ACTIVE",
    },
  });
  positionAId = positionA.id;
  const position2 = await prisma.position.create({
    data: {
      tenantId: tenant2Id,
      companyId: company2Id,
      title: "Backend Engineer Two",
      orgUnitId: org2Id,
      status: "ACTIVE",
    },
  });
  position2Id = position2.id;
  const master = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      active: true,
    },
  });
  employmentTypeId = master.id;
  const personA = await prisma.person.create({
    data: {
      tenantId,
      legalName: "Hiring Manager A",
      personalEmail: `hm-a-${runMarker}@example.com`,
    },
  });
  const employeeA = await prisma.employee.create({
    data: {
      tenantId,
      personId: personA.id,
      employeeCode: `E-${runMarker}`,
      companyId: companyAId,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  employeeAId = employeeA.id;
  const person2 = await prisma.person.create({
    data: {
      tenantId: tenant2Id,
      legalName: "Hiring Manager Two",
      personalEmail: `hm-2-${runMarker}@example.com`,
    },
  });
  const employee2 = await prisma.employee.create({
    data: {
      tenantId: tenant2Id,
      personId: person2.id,
      employeeCode: `E2-${runMarker}`,
      companyId: company2Id,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  employee2Id = employee2.id;
});
afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls.length = 0;
  resetRateLimitStore();
});
afterAll(async () => {
  for (const id of [tenantId, tenant2Id]) {
    const strayAudit = await prisma.auditEvent.count({
      where: { tenantId: id },
    });
    if (strayAudit !== 0) {
      throw new Error(
        `Expected rollback-only audit fixtures, found ${strayAudit} persisted rows.`,
      );
    }
  }
  await prisma.idempotencyKey.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.domainEvent.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.application.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.candidate.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.vacancy.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  for (const id of [tenantId, tenant2Id]) {
    const strayVacancies = await prisma.vacancy.count({
      where: { tenantId: id },
    });
    if (strayVacancies !== 0) {
      throw new Error(
        `Expected rollback-only vacancy fixtures, found ${strayVacancies}.`,
      );
    }
  }
  await prisma.user.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.employee.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.person.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.organizationUnit.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.company.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, tenant2Id] } },
  });
  await prisma.group.delete({ where: { id: groupId } });
  for (const code of ["STC", "TCN"] as const) {
    const auditAfter = await seededAuditCount(code);
    const vacancyAfter = await seededVacancyCount(code);
    if (
      auditAfter !== seededBaseline.audit[code] ||
      vacancyAfter !== seededBaseline.vacancy[code]
    ) {
      throw new Error(
        `Seeded ${code} data changed: audits ${seededBaseline.audit[code]}->${auditAfter}, vacancies ${seededBaseline.vacancy[code]}->${vacancyAfter}`,
      );
    }
  }
  await prisma.$disconnect();
});
describe("vacancy configuration", () => {
  it("creates a DRAFT vacancy with the default pipeline and VACANCY_CREATED audit", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(actor, makeValidCreate(), { tx });
      expect(created.status).toBe("DRAFT");
      expect(created.headcount).toBe(2);
      expect(created.createdBy).toBe(actor.userId);
      expect(created.pipelineConfig.map((stage) => stage.key)).toEqual([
        ...DEFAULT_PIPELINE_STAGES,
      ]);
      expect(created.scorecardConfig).toEqual([]);
      const row = await tx.vacancy.findUniqueOrThrow({
        where: { id: created.vacancyId },
      });
      expect(row.tenantId).toBe(tenantId);
      expect(row.companyId).toBe(companyAId);
      expect(row.publishedAt).toBeNull();
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityType: "Vacancy",
          entityId: created.vacancyId,
          action: "VACANCY_CREATED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0].after).toMatchObject({
        vacancyId: created.vacancyId,
        status: "DRAFT",
      });
    });
  });
  it("rejects cross-tenant references, invalid config and missing permissions", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const crossTenant = await captureError(
        createVacancy(actor, makeValidCreate({ positionId: position2Id }), {
          tx,
        }),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const crossOrg = await captureError(
        createVacancy(actor, makeValidCreate({ orgUnitId: org2Id }), { tx }),
      );
      expect(crossOrg.code).toBe("TENANT_SCOPE_VIOLATION");
      const crossManager = await captureError(
        createVacancy(
          actor,
          makeValidCreate({ hiringManagerEmployeeId: employee2Id }),
          { tx },
        ),
      );
      expect(crossManager.code).toBe("TENANT_SCOPE_VIOLATION");
      const validManager = await createVacancy(
        actor,
        makeValidCreate({ hiringManagerEmployeeId: employeeAId }),
        { tx },
      );
      expect(validManager.hiringManagerEmployeeId).toBe(employeeAId);
      const badPipeline = await captureError(
        createVacancy(actor, makeValidCreate({ pipelineConfig: [] }), { tx }),
      );
      expect(badPipeline.code).toBe("PIPELINE_CONFIG_INVALID");
      const badScorecard = await captureError(
        createVacancy(
          actor,
          makeValidCreate({
            scorecardConfig: [
              { key: "x", label: "X", weight: -1, maxScore: 5 },
            ],
          }),
          { tx },
        ),
      );
      expect(badScorecard.code).toBe("PIPELINE_CONFIG_INVALID");
      const noPermission = makeActor({
        permissions: new Set(["hris.hiring.vacancy.read"]),
      });
      const forbidden = await captureError(
        createVacancy(noPermission, makeValidCreate(), { tx }),
      );
      expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      const otherCompany = await captureError(
        createVacancy(actor, makeValidCreate({ companyId: company2Id }), {
          tx,
        }),
      );
      expect(otherCompany.code).toBe("FORBIDDEN_SCOPE");
    });
  });
  it("rejects a vacancy position that belongs to another org unit", async () => {
    await withRollback(async (tx) => {
      const otherOrg = await tx.organizationUnit.create({
        data: {
          tenantId,
          companyId: companyAId,
          type: "DEPARTMENT",
          name: "Finance",
          code: `FIN-${runMarker}`,
          status: "ACTIVE",
        },
      });
      const error = await captureError(
        createVacancy(
          makeActor(),
          makeValidCreate({ orgUnitId: otherOrg.id }),
          { tx },
        ),
      );
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.fields?.positionId).toBe("invalid_position");
    });
  });
  it("updates content and config, audits VACANCY_UPDATED and blocks closed edits", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(actor, makeValidCreate(), { tx });
      const updated = await updateVacancy(
        actor,
        created.vacancyId,
        {
          title: "Senior Backend Engineer",
          requirements: "5+ years",
          headcount: 3,
          pipelineConfig: ["APPLIED", "SCREENING", "HIRED"],
          scorecardConfig: validScorecard,
        },
        { tx },
      );
      expect(updated.title).toBe("Senior Backend Engineer");
      expect(updated.headcount).toBe(3);
      expect(updated.pipelineConfig.map((stage) => stage.key)).toEqual([
        "APPLIED",
        "SCREENING",
        "HIRED",
      ]);
      expect(updated.scorecardConfig).toHaveLength(2);
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityType: "Vacancy",
          entityId: created.vacancyId,
          action: "VACANCY_UPDATED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0].before).toMatchObject({ title: created.title });
      expect(audits[0].after).toMatchObject({
        title: "Senior Backend Engineer",
      });
      await publishVacancy(actor, created.vacancyId, {}, { tx });
      await closeVacancy(
        actor,
        created.vacancyId,
        { reason: "Role filled" },
        { tx },
      );
      const closedEdit = await captureError(
        updateVacancy(actor, created.vacancyId, { title: "Nope" }, { tx }),
      );
      expect(closedEdit.code).toBe("CONFLICT_STATE");
    });
  });
});
describe("vacancy lifecycle", () => {
  it("requires valid publishable config, opens the vacancy and audits VACANCY_PUBLISHED", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(actor, makeValidCreate(), { tx });
      const noScorecard = await captureError(
        publishVacancy(actor, created.vacancyId, {}, { tx }),
      );
      expect(noScorecard.code).toBe("PIPELINE_CONFIG_INVALID");
      expect(noScorecard.fields).toEqual({
        scorecardConfig: "must_not_be_empty",
      });
      const missingHired = await createVacancy(
        actor,
        makeValidCreate({
          pipelineConfig: ["APPLIED", "SCREENING"],
          scorecardConfig: validScorecard,
        }),
        { tx },
      );
      const badPipeline = await captureError(
        publishVacancy(actor, missingHired.vacancyId, {}, { tx }),
      );
      expect(badPipeline.code).toBe("PIPELINE_CONFIG_INVALID");
      expect(badPipeline.fields).toEqual({
        pipelineConfig: "requires_applied_and_hired",
      });
      await updateVacancy(
        actor,
        created.vacancyId,
        { scorecardConfig: validScorecard },
        { tx },
      );
      const published = await publishVacancy(
        actor,
        created.vacancyId,
        {},
        { tx },
      );
      expect(published.status).toBe("OPEN");
      expect(published.publishedAt).not.toBeNull();
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityType: "Vacancy",
          entityId: created.vacancyId,
          action: "VACANCY_PUBLISHED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0].after).toMatchObject({ status: "OPEN" });
      const republish = await captureError(
        publishVacancy(actor, created.vacancyId, {}, { tx }),
      );
      expect(republish.code).toBe("CONFLICT_STATE");
    });
  });
  it("follows hold -> resume -> close -> archive transitions and never deletes", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(
        actor,
        makeValidCreate({ scorecardConfig: validScorecard }),
        { tx },
      );
      const publishFromDraft = await publishVacancy(
        actor,
        created.vacancyId,
        {},
        { tx },
      );
      expect(publishFromDraft.status).toBe("OPEN");
      const firstPublishedAt = publishFromDraft.publishedAt;
      const draftForHold = await createVacancy(actor, makeValidCreate(), {
        tx,
      });
      const holdDraft = await captureError(
        holdVacancy(actor, draftForHold.vacancyId, {}, { tx }),
      );
      expect(holdDraft.code).toBe("CONFLICT_STATE");
      const held = await holdVacancy(actor, created.vacancyId, {}, { tx });
      expect(held.status).toBe("ON_HOLD");
      const heldAudit = await tx.auditEvent.count({
        where: {
          tenantId,
          entityId: created.vacancyId,
          action: "VACANCY_HELD",
        },
      });
      expect(heldAudit).toBe(1);
      const resumed = await publishVacancy(
        actor,
        created.vacancyId,
        {},
        { tx },
      );
      expect(resumed.status).toBe("OPEN");
      expect(resumed.publishedAt).toBe(firstPublishedAt);
      const archiveOpen = await captureError(
        archiveVacancy(actor, created.vacancyId, {}, { tx }),
      );
      expect(archiveOpen.code).toBe("CONFLICT_STATE");
      const missingReason = await captureError(
        closeVacancy(actor, created.vacancyId, {}, { tx }),
      );
      expect(missingReason.code).toBe("VALIDATION_FAILED");
      const closed = await closeVacancy(
        actor,
        created.vacancyId,
        { reason: "Filled", activeApplications: "HOLD" },
        { tx },
      );
      expect(closed.status).toBe("CLOSED");
      expect(closed.rejectedApplications).toBe(0);
      const closeAgain = await captureError(
        closeVacancy(actor, created.vacancyId, { reason: "x" }, { tx }),
      );
      expect(closeAgain.code).toBe("CONFLICT_STATE");
      const archived = await archiveVacancy(
        actor,
        created.vacancyId,
        {},
        { tx },
      );
      expect(archived.status).toBe("ARCHIVED");
      const publishArchived = await captureError(
        publishVacancy(actor, created.vacancyId, {}, { tx }),
      );
      expect(publishArchived.code).toBe("CONFLICT_STATE");
      const draft = await createVacancy(actor, makeValidCreate(), { tx });
      const archivedDraft = await archiveVacancy(
        actor,
        draft.vacancyId,
        {},
        { tx },
      );
      expect(archivedDraft.status).toBe("ARCHIVED");
      const row = await tx.vacancy.findUniqueOrThrow({
        where: { id: created.vacancyId },
      });
      expect(row.status).toBe("ARCHIVED");
    });
  });
  it("closeVacancy rejects or holds active applications per input with audit", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(
        actor,
        makeValidCreate({ scorecardConfig: validScorecard }),
        { tx },
      );
      await publishVacancy(actor, created.vacancyId, {}, { tx });
      const candidate = await tx.candidate.create({
        data: {
          tenantId,
          email: `close-${runMarker}-${ulid()}@example.com`,
          fullName: "Close Candidate",
          status: "ACTIVE",
        },
      });
      const activeApplication = await tx.application.create({
        data: {
          tenantId,
          vacancyId: created.vacancyId,
          candidateId: candidate.id,
          currentStage: "APPLIED",
          status: "IN_PROGRESS",
          source: "CAREER_PORTAL",
        },
      });
      const hiredApplication = await tx.application.create({
        data: {
          tenantId,
          vacancyId: created.vacancyId,
          candidateId: candidate.id,
          currentStage: "HIRED",
          status: "HIRED",
          source: "CAREER_PORTAL",
        },
      });
      const closed = await closeVacancy(
        actor,
        created.vacancyId,
        { reason: "Headcount filled", activeApplications: "REJECT" },
        { tx },
      );
      expect(closed.rejectedApplications).toBe(1);
      const rejected = await tx.application.findUniqueOrThrow({
        where: { id: activeApplication.id },
      });
      expect(rejected.status).toBe("REJECTED");
      const hired = await tx.application.findUniqueOrThrow({
        where: { id: hiredApplication.id },
      });
      expect(hired.status).toBe("HIRED");
      const appAudits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityType: "Application",
          entityId: activeApplication.id,
          action: "APPLICATION_STAGE_CHANGED",
        },
      });
      expect(appAudits).toHaveLength(1);
      expect(appAudits[0].after).toMatchObject({ status: "REJECTED" });
      expect(appAudits[0].reason).toBe("Headcount filled");
      const vacancyAudit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId,
          entityId: created.vacancyId,
          action: "VACANCY_CLOSED",
        },
      });
      expect(vacancyAudit.after).toMatchObject({
        status: "CLOSED",
        activeApplications: "REJECT",
        rejectedApplications: 1,
      });
    });
  });
});
describe("public career portal queries", () => {
  it("lists only published vacancies with public fields and no cross-tenant leak", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const open = await createVacancy(
        actor,
        makeValidCreate({
          scorecardConfig: validScorecard,
          title: `Public Engineer ${ulid()}`,
        }),
        { tx },
      );
      await publishVacancy(actor, open.vacancyId, {}, { tx });
      const draft = await createVacancy(
        actor,
        makeValidCreate({ title: "Hidden Draft" }),
        { tx },
      );
      const tenant2Actor = makeActor({
        tenantId: tenant2Id,
        companyIds: [company2Id],
        scopes: [makeScope("COMPANY", { companyId: company2Id })],
      });
      const otherTenant = await createVacancy(
        tenant2Actor,
        {
          companyId: company2Id,
          title: "Other Tenant Vacancy",
          description: "Not visible to tenant 1",
          scorecardConfig: validScorecard,
        },
        { tx },
      );
      await publishVacancy(tenant2Actor, otherTenant.vacancyId, {}, { tx });
      const listed = await listPublicVacancies(tenantCode, {}, tx);
      expect(listed.data.map((row) => row.vacancyId)).toEqual([open.vacancyId]);
      const row = listed.data[0] as unknown as Record<string, unknown>;
      expect(row.title).toBe(open.title);
      expect(row.companyName).toBe("Company A");
      expect(row.positionTitle).toBe("Backend Engineer");
      expect(row.employmentTypeName).toBe("Full Time");
      expect(row.orgUnitName).toBe("Engineering");
      expect(row).not.toHaveProperty("scorecardConfig");
      expect(row).not.toHaveProperty("pipelineConfig");
      expect(row).not.toHaveProperty("hiringManagerEmployeeId");
      expect(row).not.toHaveProperty("createdBy");
      expect(row).not.toHaveProperty("tenantId");
      const detail = await getPublicVacancy(tenantCode, open.vacancyId, tx);
      expect(detail.title).toBe(open.title);
      const hiddenDetail = await captureError(
        getPublicVacancy(tenantCode, draft.vacancyId, tx),
      );
      expect(hiddenDetail.code).toBe("NOT_FOUND");
      const crossTenantDetail = await captureError(
        getPublicVacancy(tenantCode, otherTenant.vacancyId, tx),
      );
      expect(crossTenantDetail.code).toBe("NOT_FOUND");
      const unknownTenant = await captureError(
        listPublicVacancies(`NOPE-${runMarker}`, {}, tx),
      );
      expect(unknownTenant.code).toBe("NOT_FOUND");
      const detailKeys = Object.keys(detail).sort();
      expect(detailKeys).toEqual(
        [
          "companyName",
          "description",
          "employmentTypeName",
          "headcount",
          "orgUnitName",
          "positionTitle",
          "publishedAt",
          "requirements",
          "title",
          "vacancyId",
        ].sort(),
      );
    });
  });
  it("public routes return the standard envelope, 404 for unpublished and validate input", async () => {
    const open = await prisma.vacancy.create({
      data: {
        tenantId,
        companyId: companyAId,
        title: `Public Route Role ${runMarker}`,
        description: "Public route description",
        headcount: 1,
        pipelineConfig: [...DEFAULT_PIPELINE_STAGES],
        scorecardConfig: validScorecard,
        status: "OPEN",
        publishedAt: new Date(),
        createdBy: `seed-${runMarker}`,
      },
    });
    const draft = await prisma.vacancy.create({
      data: {
        tenantId,
        companyId: companyAId,
        title: `Hidden Route Role ${runMarker}`,
        description: "Hidden route description",
        headcount: 1,
        pipelineConfig: [...DEFAULT_PIPELINE_STAGES],
        scorecardConfig: validScorecard,
        status: "DRAFT",
        createdBy: `seed-${runMarker}`,
      },
    });
    const listResponse = await publicVacanciesRoute.GET(
      new Request(
        `http://localhost/api/v1/public/${tenantCode}/vacancies?limit=5`,
      ),
      { params: Promise.resolve({ tenantCode }) },
    );
    expect(listResponse.status).toBe(200);
    expect(listResponse.headers.get("x-request-id")).toBeTruthy();
    const listBody = (await listResponse.json()) as {
      data: Array<{ vacancyId: string }>;
      nextCursor: string | null;
    };
    expect(listBody.data.map((item) => item.vacancyId)).toContain(open.id);
    expect(listBody.nextCursor).toBeNull();
    const badLimit = await publicVacanciesRoute.GET(
      new Request(
        `http://localhost/api/v1/public/${tenantCode}/vacancies?limit=abc`,
      ),
      { params: Promise.resolve({ tenantCode }) },
    );
    expect(badLimit.status).toBe(422);
    const badBody = (await badLimit.json()) as {
      error: {
        code: string;
        requestId: string;
        fields?: Record<string, string>;
      };
    };
    expect(badBody.error.code).toBe("VALIDATION_FAILED");
    expect(badBody.error.fields).toEqual({
      limit: "must_be_positive_integer",
    });
    const hiddenResponse = await publicVacancyRoute.GET(
      new Request(
        `http://localhost/api/v1/public/${tenantCode}/vacancies/${draft.id}`,
      ),
      { params: Promise.resolve({ tenantCode, vacancyId: draft.id }) },
    );
    expect(hiddenResponse.status).toBe(404);
    const hiddenBody = (await hiddenResponse.json()) as {
      error: { code: string };
    };
    expect(hiddenBody.error.code).toBe("NOT_FOUND");
    const unknownResponse = await publicVacanciesRoute.GET(
      new Request(`http://localhost/api/v1/public/NOPE-${runMarker}/vacancies`),
      { params: Promise.resolve({ tenantCode: `NOPE-${runMarker}` }) },
    );
    expect(unknownResponse.status).toBe(404);
  });
});
describe("hiring configuration", () => {
  it("reads documented defaults and updates config with audit", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const defaults = await getHiringConfig(actor, tx);
      expect(defaults.sources).toEqual([...DEFAULT_HIRING_SOURCES]);
      expect(defaults.defaultPipeline.map((stage) => stage.key)).toEqual([
        ...DEFAULT_PIPELINE_STAGES,
      ]);
      expect(defaults.publicStageLabels).toEqual(DEFAULT_PUBLIC_STAGE_LABELS);
      const updated = await updateHiringConfig(
        actor,
        {
          sources: ["CAREER_PORTAL", "EVENT"],
          defaultPipeline: ["APPLIED", "SCREENING", "HIRED"],
          publicStageLabels: { applied: "Applied", screening: "In review" },
        },
        { tx },
      );
      expect(updated.sources).toEqual(["CAREER_PORTAL", "EVENT"]);
      expect(updated.defaultPipeline.map((stage) => stage.key)).toEqual([
        "APPLIED",
        "SCREENING",
        "HIRED",
      ]);
      expect(updated.publicStageLabels.applied).toBe("Applied");
      expect(updated.publicStageLabels.rejected).toBe("Belum sesuai");
      const audits = await tx.auditEvent.findMany({
        where: { tenantId, action: "CONFIG_UPDATED" },
      });
      expect(audits).toHaveLength(3);
      const reread = await getHiringConfig(actor, tx);
      expect(reread.sources).toEqual(["CAREER_PORTAL", "EVENT"]);
    });
  });
  it("enforces config and portal permissions separately", async () => {
    await withRollback(async (tx) => {
      const portalOnly = makeActor({
        permissions: new Set([
          "hris.hiring.vacancy.read",
          "hris.hiring.portal.manage",
        ]),
      });
      const deniedSources = await captureError(
        updateHiringConfig(portalOnly, { sources: ["EVENT"] }, { tx }),
      );
      expect(deniedSources.code).toBe("FORBIDDEN_SCOPE");
      const labelsOk = await updateHiringConfig(
        portalOnly,
        { publicStageLabels: { applied: "Applied" } },
        { tx },
      );
      expect(labelsOk.publicStageLabels.applied).toBe("Applied");
      const configOnly = makeActor({
        permissions: new Set([
          "hris.hiring.vacancy.read",
          "hris.hiring.config.manage",
        ]),
      });
      const deniedLabels = await captureError(
        updateHiringConfig(
          configOnly,
          { publicStageLabels: { applied: "Applied" } },
          { tx },
        ),
      );
      expect(deniedLabels.code).toBe("FORBIDDEN_SCOPE");
      const empty = await captureError(
        updateHiringConfig(configOnly, {}, { tx }),
      );
      expect(empty.code).toBe("VALIDATION_FAILED");
      const badPipeline = await captureError(
        updateHiringConfig(
          configOnly,
          { defaultPipeline: ["APPLIED", "SCREENING"] },
          { tx },
        ),
      );
      expect(badPipeline.code).toBe("PIPELINE_CONFIG_INVALID");
    });
  });
});
describe("hiring HTTP routes", () => {
  it("creates a vacancy through the route with idempotency and standard envelope", async () => {
    await withRollback(async (tx) => {
      routeState.actor = makeActor();
      routeState.tx = tx;
      const missingKey = await vacanciesRoute.POST(
        new Request("http://localhost/api/v1/hiring/vacancies", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(makeValidCreate()),
        }),
      );
      expect(missingKey.status).toBe(422);
      const missingBody = (await missingKey.json()) as {
        error: { code: string; fields?: Record<string, string> };
      };
      expect(missingBody.error.code).toBe("VALIDATION_FAILED");
      expect(missingBody.error.fields).toMatchObject({
        idempotencyKey: "required",
      });
      const created = await vacanciesRoute.POST(
        new Request("http://localhost/api/v1/hiring/vacancies", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `create-${runMarker}`,
          },
          body: JSON.stringify(makeValidCreate()),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: { vacancyId: string; status: string };
      };
      expect(createdBody.data.status).toBe("DRAFT");
      expect(routeState.idempotencyCalls[0]).toMatchObject({
        tenantId,
        scopeKey: "POST /api/v1/hiring/vacancies",
        key: `create-${runMarker}`,
      });
      expect(routeState.idempotencyCalls[0].requestHash).toBeTruthy();
      const auditCount = await tx.auditEvent.count({
        where: {
          tenantId,
          entityId: createdBody.data.vacancyId,
          action: "VACANCY_CREATED",
        },
      });
      expect(auditCount).toBe(1);
    });
  });
  it("returns 401 UNAUTHORIZED without a session and 403 FORBIDDEN_SCOPE for empty permissions", async () => {
    routeState.actor = null;
    const unauthorized = await vacanciesRoute.GET(
      new Request("http://localhost/api/v1/hiring/vacancies"),
    );
    expect(unauthorized.status).toBe(401);
    const unauthorizedBody = (await unauthorized.json()) as {
      error: { code: string; requestId: string };
    };
    expect(unauthorizedBody.error.code).toBe("UNAUTHORIZED");
    expect(unauthorizedBody.error.requestId).toBeTruthy();
    const persisted = await prisma.vacancy.create({
      data: {
        tenantId,
        companyId: companyAId,
        title: `Route List Role ${runMarker}`,
        description: "Route list description",
        headcount: 1,
        pipelineConfig: [...DEFAULT_PIPELINE_STAGES],
        scorecardConfig: [],
        status: "DRAFT",
        createdBy: `seed-${runMarker}`,
      },
    });
    await withRollback(async (tx) => {
      const actor = makeActor();
      routeState.actor = actor;
      routeState.tx = tx;
      const listed = await vacanciesRoute.GET(
        new Request("http://localhost/api/v1/hiring/vacancies"),
      );
      expect(listed.status).toBe(200);
      const listedBody = (await listed.json()) as {
        data: Array<{ vacancyId: string }>;
        nextCursor: string | null;
      };
      expect(listedBody.data.map((item) => item.vacancyId)).toContain(
        persisted.id,
      );
      const detail = await vacancyRoute.GET(
        new Request(`http://localhost/api/v1/hiring/vacancies/${persisted.id}`),
        { params: Promise.resolve({ vacancyId: persisted.id }) },
      );
      expect(detail.status).toBe(200);
      const published = await publishRoute.POST(
        new Request(
          `http://localhost/api/v1/hiring/vacancies/${persisted.id}/publish`,
          {
            method: "POST",
            headers: { "idempotency-key": `publish-${runMarker}` },
          },
        ),
        { params: Promise.resolve({ vacancyId: persisted.id }) },
      );
      expect(published.status).toBe(422);
      const publishedBody = (await published.json()) as {
        error: { code: string };
      };
      expect(publishedBody.error.code).toBe("PIPELINE_CONFIG_INVALID");
      const configResponse = await configRoute.GET(
        new Request("http://localhost/api/v1/hiring/config"),
      );
      expect(configResponse.status).toBe(200);
      const configBody = (await configResponse.json()) as {
        data: { sources: string[] };
      };
      expect(configBody.data.sources).toEqual([...DEFAULT_HIRING_SOURCES]);
      routeState.actor = makeActor({
        userId: `candidate-${runMarker}`,
        permissions: new Set(),
        scopes: [],
        companyIds: [],
      });
      const forbidden = await vacanciesRoute.GET(
        new Request("http://localhost/api/v1/hiring/vacancies"),
      );
      expect(forbidden.status).toBe(403);
      const forbiddenBody = (await forbidden.json()) as {
        error: { code: string };
      };
      expect(forbiddenBody.error.code).toBe("FORBIDDEN_SCOPE");
    });
  });
  it("reports pipeline grouping for a vacancy", async () => {
    await withRollback(async (tx) => {
      const actor = makeActor();
      const created = await createVacancy(actor, makeValidCreate(), { tx });
      const candidate = await tx.candidate.create({
        data: {
          tenantId,
          email: `pipe-${runMarker}-${ulid()}@example.com`,
          fullName: "Pipeline Candidate",
          status: "ACTIVE",
        },
      });
      await tx.application.create({
        data: {
          tenantId,
          vacancyId: created.vacancyId,
          candidateId: candidate.id,
          currentStage: "APPLIED",
          status: "IN_PROGRESS",
          source: "CAREER_PORTAL",
        },
      });
      const pipeline = await getPipeline(actor, created.vacancyId, tx);
      expect(pipeline.vacancyId).toBe(created.vacancyId);
      expect(pipeline.stages.map((stage) => stage.key)).toEqual([
        ...DEFAULT_PIPELINE_STAGES,
      ]);
      const applied = pipeline.stages.find((stage) => stage.key === "APPLIED");
      expect(applied?.applications).toHaveLength(1);
      expect(applied?.applications[0].candidateName).toBe("Pipeline Candidate");
      expect(pipeline.totals.total).toBe(1);
      expect(pipeline.totals.inProgress).toBe(1);
      const listed = await listVacancies(actor, { status: "DRAFT" }, tx);
      expect(listed.data.map((item) => item.vacancyId)).toContain(
        created.vacancyId,
      );
      const detail = await getVacancy(actor, created.vacancyId, tx);
      expect(detail.vacancyId).toBe(created.vacancyId);
    });
  });
});
