import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { verifyPassword } from "better-auth/crypto";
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
import type { Prisma, VacancyStatus } from "@/generated/prisma/client";
import * as vacanciesRoute from "@/app/api/v1/hiring/vacancies/route";
import * as registerRoute from "@/app/api/v1/public/[tenantCode]/candidate/register/route";
import * as applyRoute from "@/app/api/v1/public/[tenantCode]/vacancies/[vacancyId]/apply/route";
import * as myApplicationsRoute from "@/app/api/v1/public/[tenantCode]/me/applications/route";
import * as profileRoute from "@/app/api/v1/public/[tenantCode]/me/profile/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { resetRateLimitStore } from "@/lib/hiring/rate-limit";
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import { DEFAULT_PIPELINE_STAGES } from "@/lib/hiring/state";
import {
  getCandidateProfile,
  registerCandidate,
  updateCandidateProfile,
} from "@/lib/hiring/candidates";
import {
  moveApplicationStage,
  submitApplication,
} from "@/lib/hiring/applications";
import {
  getApplication,
  listApplications,
  listMyApplications,
} from "@/lib/hiring/application-queries";
import { getCandidate, listCandidates } from "@/lib/hiring/candidate-queries";
import { getPipeline } from "@/lib/hiring/vacancy-queries";
const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  session: null as unknown,
  tx: null as unknown,
  idempotencyCalls: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));
vi.mock("@/lib/hiring/portal-session", () => ({
  requirePortalCandidateSession: async () => routeState.session,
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
let companyBId: string;
let hmUserId: string;
let hmEmail: string;
let hmEmployeeId: string;
let tenant2Id: string;
let tenant2Code: string;
let company2Id: string;
const seededBaseline = {
  audit: { STC: 0, TCN: 0 },
  vacancy: { STC: 0, TCN: 0 },
  candidate: { STC: 0, TCN: 0 },
  application: { STC: 0, TCN: 0 },
  user: { STC: 0, TCN: 0 },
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
  const companyId =
    overrides.companyId !== undefined
      ? overrides.companyId
      : scopeType === "COMPANY"
        ? companyAId
        : null;
  return {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}
function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-w4a2-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.hiring.vacancy.read",
      "hris.hiring.vacancy.edit",
      "hris.hiring.candidate.read",
      "hris.hiring.application.manage",
      "hris.hiring.scorecard.submit",
      "hris.hiring.offer.manage",
      "hris.hiring.convert",
    ]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_hiring_application_test",
    ...overrides,
  };
}
function recruiterActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return makeActor(overrides);
}
function hiringManagerActor(
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return makeActor({
    userId: hmUserId,
    permissions: new Set([
      "hris.hiring.vacancy.read",
      "hris.hiring.candidate.read",
      "hris.hiring.scorecard.submit",
    ]),
    ...overrides,
  });
}
async function seedCandidate(
  tx: Prisma.TransactionClient,
  options: {
    email?: string;
    name?: string;
    tenantId?: string;
  } = {},
): Promise<{
  session: PortalCandidateSession;
  candidate: { id: string; email: string; fullName: string };
  userId: string;
  email: string;
}> {
  const email = options.email ?? `cand-${runMarker}-${ulid()}@example.com`;
  const name = options.name ?? "Candidate Person";
  const targetTenant = options.tenantId ?? tenantId;
  const user = await tx.user.create({
    data: {
      name,
      email,
      tenantId: targetTenant,
      accountType: "CANDIDATE",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const candidate = await tx.candidate.create({
    data: {
      tenantId: targetTenant,
      email,
      fullName: name,
      externalSubject: user.id,
      status: "ACTIVE",
      profile: { skills: ["TypeScript"] },
    },
  });
  return {
    session: {
      userId: user.id,
      tenantId: targetTenant,
      email,
      name,
    },
    candidate: {
      id: candidate.id,
      email: candidate.email,
      fullName: candidate.fullName,
    },
    userId: user.id,
    email,
  };
}
async function seedVacancy(
  tx: Prisma.TransactionClient,
  options: {
    status?: VacancyStatus;
    companyId?: string;
    tenantId?: string;
    title?: string;
    pipelineConfig?: unknown;
    hiringManagerEmployeeId?: string | null;
  } = {},
) {
  const targetTenant = options.tenantId ?? tenantId;
  const companyId =
    options.companyId ?? (targetTenant === tenant2Id ? company2Id : companyAId);
  const status = options.status ?? "OPEN";
  return tx.vacancy.create({
    data: {
      tenantId: targetTenant,
      companyId,
      title: options.title ?? `Vacancy ${ulid()}`,
      description: "Description",
      requirements: "Requirements",
      hiringManagerEmployeeId: options.hiringManagerEmployeeId ?? null,
      pipelineConfig: toJsonValue(
        options.pipelineConfig ?? [...DEFAULT_PIPELINE_STAGES],
      ),
      scorecardConfig: toJsonValue([
        { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
      ]),
      status,
      publishedAt: status === "OPEN" ? new Date() : null,
      createdBy: "seed",
    },
  });
}
async function seededAuditCount(code: "STC" | "TCN"): Promise<number> {
  return prisma.auditEvent.count({ where: { tenant: { code } } });
}
async function seededBaselineCounts(code: "STC" | "TCN") {
  return {
    audit: await seededAuditCount(code),
    vacancy: await prisma.vacancy.count({ where: { tenant: { code } } }),
    candidate: await prisma.candidate.count({ where: { tenant: { code } } }),
    application: await prisma.application.count({
      where: { tenant: { code } },
    }),
    user: await prisma.user.count({ where: { tenant: { code } } }),
  };
}
beforeAll(async () => {
  for (const code of ["STC", "TCN"] as const) {
    const counts = await seededBaselineCounts(code);
    seededBaseline.audit[code] = counts.audit;
    seededBaseline.vacancy[code] = counts.vacancy;
    seededBaseline.candidate[code] = counts.candidate;
    seededBaseline.application[code] = counts.application;
    seededBaseline.user[code] = counts.user;
  }
  const group = await prisma.group.create({
    data: { code: `W4C-GROUP-${runMarker}`, name: "W4.A hiring app test" },
  });
  groupId = group.id;
  tenantCode = `W4C-${runMarker}`;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: tenantCode,
      name: "W4.A app tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  tenant2Code = `W4D-${runMarker}`;
  const tenant2 = await prisma.tenant.create({
    data: {
      groupId,
      code: tenant2Code,
      name: "W4.A app tenant 2",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenant2Id = tenant2.id;
  const companyA = await prisma.company.create({
    data: { tenantId, groupId, code: `A-${runMarker}`, name: "Company A" },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: { tenantId, groupId, code: `B-${runMarker}`, name: "Company B" },
  });
  companyBId = companyB.id;
  const company2 = await prisma.company.create({
    data: {
      tenantId: tenant2Id,
      groupId,
      code: `C2-${runMarker}`,
      name: "Company Two",
    },
  });
  company2Id = company2.id;
  hmEmail = `hm-${runMarker}@example.com`;
  const hmUser = await prisma.user.create({
    data: {
      name: "Hiring Manager",
      email: hmEmail,
      tenantId,
      accountType: "HIRING_MANAGER",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  hmUserId = hmUser.id;
  const hmPerson = await prisma.person.create({
    data: {
      tenantId,
      legalName: "Hiring Manager",
      personalEmail: hmEmail,
    },
  });
  const hmEmployee = await prisma.employee.create({
    data: {
      tenantId,
      personId: hmPerson.id,
      employeeCode: `HM-${runMarker}`,
      companyId: companyAId,
      status: "ACTIVE",
      statusEffectiveAt: PAST,
    },
  });
  hmEmployeeId = hmEmployee.id;
  await linkUserToEmployeeByEmail(prisma, {
    userId: hmUser.id,
    tenantId,
    email: hmEmail,
    employeeId: hmEmployee.id,
  });
});
afterEach(() => {
  routeState.actor = null;
  routeState.session = null;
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
  await prisma.notificationMessage.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.notificationTemplate.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.idempotencyKey.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.domainEvent.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.offer.deleteMany({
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
    for (const [label, count] of [
      [
        "application",
        await prisma.application.count({ where: { tenantId: id } }),
      ],
      ["vacancy", await prisma.vacancy.count({ where: { tenantId: id } })],
      ["candidate", await prisma.candidate.count({ where: { tenantId: id } })],
      ["offer", await prisma.offer.count({ where: { tenantId: id } })],
      [
        "notificationMessage",
        await prisma.notificationMessage.count({ where: { tenantId: id } }),
      ],
    ] as const) {
      if (count !== 0) {
        throw new Error(
          `Expected rollback-only ${label} fixtures, found ${count}.`,
        );
      }
    }
  }
  await prisma.identityLink.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.account.deleteMany({
    where: { user: { tenantId: { in: [tenantId, tenant2Id] } } },
  });
  await prisma.user.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
  await prisma.organizationUnit.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({
    where: { tenantId: { in: [tenantId, tenant2Id] } },
  });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, tenant2Id] } },
  });
  await prisma.group.delete({ where: { id: groupId } });
  for (const code of ["STC", "TCN"] as const) {
    const after = await seededBaselineCounts(code);
    if (
      after.audit !== seededBaseline.audit[code] ||
      after.vacancy !== seededBaseline.vacancy[code] ||
      after.candidate !== seededBaseline.candidate[code] ||
      after.application !== seededBaseline.application[code] ||
      after.user !== seededBaseline.user[code]
    ) {
      throw new Error(`Seeded ${code} row counts changed.`);
    }
  }
  await prisma.$disconnect();
});
describe("candidate identity and profile", () => {
  it("registers a CANDIDATE Better Auth user, credential account, identity link and candidate profile", async () => {
    await withRollback(async (tx) => {
      const email = `reg-${runMarker}-${ulid()}@example.com`;
      const registered = await registerCandidate(
        tenantCode,
        {
          email,
          password: "password123",
          fullName: "Budi Santoso",
          phone: "0812000000",
          profile: { skills: ["TypeScript"], city: "Jakarta" },
        },
        { tx },
      );
      expect(registered.email).toBe(email.toLowerCase());
      expect(registered.candidate.userId).toBe(registered.userId);
      const user = await tx.user.findUniqueOrThrow({
        where: { id: registered.userId },
      });
      expect(user.accountType).toBe("CANDIDATE");
      expect(user.status).toBe("ACTIVE");
      expect(user.tenantId).toBe(tenantId);
      expect(await tx.userRole.count({ where: { userId: user.id } })).toBe(0);
      expect(await tx.accessScope.count({ where: { userId: user.id } })).toBe(
        0,
      );
      const account = await tx.account.findFirstOrThrow({
        where: { userId: user.id, providerId: "credential" },
      });
      expect(account.accountId).toBe(user.id);
      expect(
        await verifyPassword({
          hash: account.password ?? "",
          password: "password123",
        }),
      ).toBe(true);
      const link = await tx.identityLink.findFirstOrThrow({
        where: { userId: user.id, tenantId },
      });
      expect(link.provider).toBe("PASSWORD");
      expect(link.externalSubject).toBe(user.id);
      const candidate = await tx.candidate.findUniqueOrThrow({
        where: { id: registered.candidate.candidateId },
      });
      expect(candidate.externalSubject).toBe(user.id);
      expect(candidate.fullName).toBe("Budi Santoso");
      expect(candidate.profile).toEqual({
        skills: ["TypeScript"],
        city: "Jakarta",
      });
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          action: "CANDIDATE_CREATED",
          entityId: candidate.id,
        },
      });
      expect(audits).toHaveLength(1);
      const duplicate = await captureError(
        registerCandidate(
          tenantCode,
          {
            email,
            password: "password123",
            fullName: "Duplicate",
          },
          { tx },
        ),
      );
      expect(duplicate.code).toBe("VALIDATION_FAILED");
      expect(duplicate.fields).toEqual({ email: "already_registered" });
      const shortPassword = await captureError(
        registerCandidate(
          tenantCode,
          {
            email: `short-${runMarker}-${ulid()}@example.com`,
            password: "short",
            fullName: "Short Password",
          },
          { tx },
        ),
      );
      expect(shortPassword.code).toBe("VALIDATION_FAILED");
      expect(shortPassword.fields?.password).toBeTruthy();
      const unknownTenant = await captureError(
        registerCandidate(
          `NOPE-${runMarker}`,
          {
            email: `nope-${runMarker}-${ulid()}@example.com`,
            password: "password123",
            fullName: "Nobody",
          },
          { tx },
        ),
      );
      expect(unknownTenant.code).toBe("NOT_FOUND");
    });
  });
  it("registration route requires idempotency and returns the standard envelope", async () => {
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const email = `route-reg-${runMarker}-${ulid()}@example.com`;
      const payload = {
        email,
        password: "password123",
        fullName: "Route Candidate",
      };
      const missingKey = await registerRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${tenantCode}/candidate/register`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          },
        ),
        { params: Promise.resolve({ tenantCode }) },
      );
      expect(missingKey.status).toBe(422);
      const created = await registerRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${tenantCode}/candidate/register`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": `reg-${runMarker}`,
            },
            body: JSON.stringify(payload),
          },
        ),
        { params: Promise.resolve({ tenantCode }) },
      );
      expect(created.status).toBe(201);
      const body = (await created.json()) as {
        data: {
          candidate: { candidateId: string; userId: string; email: string };
          userId: string;
        };
      };
      expect(body.data.candidate.email).toBe(email.toLowerCase());
      expect(body.data.candidate.userId).toBe(body.data.userId);
      expect(routeState.idempotencyCalls[0]).toMatchObject({
        tenantId,
        scopeKey: `POST /api/v1/public/${tenantCode}/candidate/register`,
        key: `reg-${runMarker}`,
      });
    });
  });
  it("reads and updates candidate profile with audit, validation and tenant isolation", async () => {
    await withRollback(async (tx) => {
      const { session, candidate } = await seedCandidate(tx, {
        name: "Profile Candidate",
        email: `profile-${runMarker}-${ulid()}@example.com`,
      });
      const profile = await getCandidateProfile(session, tenantCode, tx);
      expect(profile.candidateId).toBe(candidate.id);
      expect(profile.fullName).toBe("Profile Candidate");
      expect(profile.profile).toEqual({ skills: ["TypeScript"] });
      const updated = await updateCandidateProfile(
        session,
        tenantCode,
        {
          fullName: "Profile Updated",
          phone: "0899000000",
          profile: { summary: "Hello" },
        },
        { tx },
      );
      expect(updated.fullName).toBe("Profile Updated");
      expect(updated.phone).toBe("0899000000");
      expect(updated.profile).toEqual({ summary: "Hello" });
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          action: "CANDIDATE_UPDATED",
          entityId: candidate.id,
        },
      });
      expect(audits).toHaveLength(1);
      const empty = await captureError(
        updateCandidateProfile(session, tenantCode, {}, { tx }),
      );
      expect(empty.code).toBe("VALIDATION_FAILED");
      const tooLarge = await captureError(
        updateCandidateProfile(
          session,
          tenantCode,
          { profile: { blob: "x".repeat(16_500) } },
          { tx },
        ),
      );
      expect(tooLarge.code).toBe("VALIDATION_FAILED");
      expect(tooLarge.fields).toEqual({ profile: "too_large" });
      const wrongTenant = await captureError(
        getCandidateProfile(
          { ...session, tenantId: tenant2Id },
          tenantCode,
          tx,
        ),
      );
      expect(wrongTenant.code).toBe("FORBIDDEN_SCOPE");
      const bareUser = await tx.user.create({
        data: {
          name: "No Candidate Row",
          email: `bare-${runMarker}-${ulid()}@example.com`,
          tenantId,
          accountType: "CANDIDATE",
          status: "ACTIVE",
        },
      });
      const missing = await captureError(
        getCandidateProfile(
          {
            userId: bareUser.id,
            tenantId,
            email: bareUser.email,
            name: bareUser.name,
          },
          tenantCode,
          tx,
        ),
      );
      expect(missing.code).toBe("NOT_FOUND");
    });
  });
});
describe("applications", () => {
  it("submits an application with snapshot, source validation, duplicate guard and closed-vacancy checks", async () => {
    await withRollback(async (tx) => {
      const vacancy = await seedVacancy(tx);
      const { session, candidate } = await seedCandidate(tx);
      const application = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      expect(application.currentStage).toBe("APPLIED");
      expect(application.status).toBe("IN_PROGRESS");
      expect(application.source).toBe("CAREER_PORTAL");
      const row = await tx.application.findUniqueOrThrow({
        where: { id: application.applicationId },
      });
      expect(row.snapshot).toMatchObject({
        fullName: candidate.fullName,
        email: candidate.email,
        source: "CAREER_PORTAL",
        profile: { skills: ["TypeScript"] },
      });
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          action: "APPLICATION_CREATED",
          entityId: application.applicationId,
        },
      });
      expect(audits).toHaveLength(1);
      const duplicate = await captureError(
        submitApplication(session, tenantCode, vacancy.id, {}, { tx }),
      );
      expect(duplicate.code).toBe("DUPLICATE_APPLICATION");
      const secondCandidate = await seedCandidate(tx);
      const configuredSource = await submitApplication(
        secondCandidate.session,
        tenantCode,
        vacancy.id,
        { source: "referral", sourceDetail: "Employee referral" },
        { tx },
      );
      expect(configuredSource.source).toBe("REFERRAL");
      expect(configuredSource.sourceDetail).toBe("Employee referral");
      const unknownSource = await captureError(
        submitApplication(
          secondCandidate.session,
          tenantCode,
          (await seedVacancy(tx)).id,
          { source: "TIKTOK" },
          { tx },
        ),
      );
      expect(unknownSource.code).toBe("VALIDATION_FAILED");
      expect(unknownSource.fields).toEqual({ source: "invalid_source" });
      for (const status of ["DRAFT", "ON_HOLD", "CLOSED"] as const) {
        const closedVacancy = await seedVacancy(tx, { status });
        const closed = await captureError(
          submitApplication(session, tenantCode, closedVacancy.id, {}, { tx }),
        );
        expect(closed.code).toBe("VACANCY_CLOSED");
      }
      const missingVacancy = await captureError(
        submitApplication(
          session,
          tenantCode,
          `missing-${runMarker}`,
          {},
          { tx },
        ),
      );
      expect(missingVacancy.code).toBe("NOT_FOUND");
      const tenant2Candidate = await seedCandidate(tx, {
        tenantId: tenant2Id,
      });
      const wrongTenant = await captureError(
        submitApplication(
          tenant2Candidate.session,
          tenantCode,
          vacancy.id,
          {},
          { tx },
        ),
      );
      expect(wrongTenant.code).toBe("FORBIDDEN_SCOPE");
      await tx.application.update({
        where: { id: application.applicationId },
        data: { status: "REJECTED" },
      });
      const reapplication = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      expect(reapplication.applicationId).not.toBe(application.applicationId);
      expect(reapplication.status).toBe("IN_PROGRESS");
      expect(
        await tx.application.count({
          where: { tenantId, vacancyId: vacancy.id, candidateId: candidate.id },
        }),
      ).toBe(2);
    });
  });
  it("moves stages with validation, audit, stage history, accepted-offer guard and candidate.hired event", async () => {
    await withRollback(async (tx) => {
      const recruiter = recruiterActor();
      const vacancy = await seedVacancy(tx, { title: "Platform Engineer" });
      const { session } = await seedCandidate(tx);
      const application = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      const moved = await moveApplicationStage(
        recruiter,
        application.applicationId,
        { stage: "screening" },
        { tx },
      );
      expect(moved.currentStage).toBe("SCREENING");
      expect(moved.status).toBe("IN_PROGRESS");
      const audits = await tx.auditEvent.findMany({
        where: {
          tenantId,
          entityType: "Application",
          entityId: application.applicationId,
          action: "APPLICATION_STAGE_CHANGED",
        },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0].before).toEqual({
        stage: "APPLIED",
        status: "IN_PROGRESS",
      });
      expect(audits[0].after).toEqual({
        stage: "SCREENING",
        status: "IN_PROGRESS",
      });
      const detail = await getApplication(
        recruiter,
        application.applicationId,
        tx,
      );
      expect(detail.stageHistory).toHaveLength(1);
      expect(detail.stageHistory[0].from).toEqual({
        stage: "APPLIED",
        status: "IN_PROGRESS",
      });
      expect(detail.stageHistory[0].to).toEqual({
        stage: "SCREENING",
        status: "IN_PROGRESS",
      });
      const skip = await captureError(
        moveApplicationStage(
          recruiter,
          application.applicationId,
          { stage: "OFFER" },
          { tx },
        ),
      );
      expect(skip.code).toBe("STAGE_TRANSITION_INVALID");
      expect(skip.fields).toEqual({ stage: "skip_not_allowed" });
      const backward = await captureError(
        moveApplicationStage(
          recruiter,
          application.applicationId,
          { stage: "APPLIED" },
          { tx },
        ),
      );
      expect(backward.code).toBe("STAGE_TRANSITION_INVALID");
      expect(backward.fields).toEqual({ stage: "backward_transition" });
      const allowSkipVacancy = await seedVacancy(tx, {
        pipelineConfig: [
          "APPLIED",
          { key: "INTERVIEW", allowSkip: true },
          "HIRED",
        ],
      });
      const skipper = await seedCandidate(tx);
      const skipApplication = await submitApplication(
        skipper.session,
        tenantCode,
        allowSkipVacancy.id,
        {},
        { tx },
      );
      const skipped = await moveApplicationStage(
        recruiter,
        skipApplication.applicationId,
        { stage: "INTERVIEW" },
        { tx },
      );
      expect(skipped.currentStage).toBe("INTERVIEW");
      const noReason = await captureError(
        moveApplicationStage(
          recruiter,
          application.applicationId,
          { status: "REJECTED" },
          { tx },
        ),
      );
      expect(noReason.code).toBe("STAGE_TRANSITION_INVALID");
      expect(noReason.fields).toEqual({ reason: "required" });
      const rejected = await moveApplicationStage(
        recruiter,
        application.applicationId,
        { status: "REJECTED", reason: "Not a fit" },
        { tx },
      );
      expect(rejected.status).toBe("REJECTED");
      expect(rejected.currentStage).toBe("SCREENING");
      const afterTerminal = await captureError(
        moveApplicationStage(
          recruiter,
          application.applicationId,
          { stage: "INTERVIEW" },
          { tx },
        ),
      );
      expect(afterTerminal.code).toBe("STAGE_TRANSITION_INVALID");
      expect(afterTerminal.fields).toEqual({
        status: "application_terminal",
      });
      const offerCandidate = await seedCandidate(tx);
      const hireApplication = await submitApplication(
        offerCandidate.session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      await tx.application.update({
        where: { id: hireApplication.applicationId },
        data: { currentStage: "OFFER" },
      });
      const withoutReason = await captureError(
        moveApplicationStage(
          recruiter,
          hireApplication.applicationId,
          { stage: "HIRED" },
          { tx },
        ),
      );
      expect(withoutReason.code).toBe("STAGE_TRANSITION_INVALID");
      expect(withoutReason.fields).toEqual({ reason: "required" });
      const withoutOffer = await captureError(
        moveApplicationStage(
          recruiter,
          hireApplication.applicationId,
          { stage: "HIRED", reason: "Offer accepted" },
          { tx },
        ),
      );
      expect(withoutOffer.code).toBe("STAGE_TRANSITION_INVALID");
      expect(withoutOffer.fields).toEqual({
        stage: "accepted_offer_required",
      });
      await tx.offer.create({
        data: {
          tenantId,
          applicationId: hireApplication.applicationId,
          fields: {},
          offeredSalary: "10000000",
          proposedStartDate: new Date("2026-02-01T00:00:00.000Z"),
          expiryDate: new Date("2026-01-15T00:00:00.000Z"),
          status: "ACCEPTED",
        },
      });
      const hired = await moveApplicationStage(
        recruiter,
        hireApplication.applicationId,
        { stage: "HIRED", reason: "Offer accepted" },
        { tx },
      );
      expect(hired.status).toBe("HIRED");
      expect(hired.currentStage).toBe("HIRED");
      const events = await tx.domainEvent.findMany({
        where: {
          tenantId,
          eventType: "candidate.hired",
          aggregateId: hireApplication.applicationId,
        },
      });
      expect(events).toHaveLength(1);
      expect(events[0].payload).toMatchObject({
        applicationId: hireApplication.applicationId,
        candidateId: hireApplication.candidateId,
        vacancyId: vacancy.id,
        companyId: companyAId,
        producer: "hiring",
      });
    });
  });
  it("enforces assignment, role and tenant authorization on stage moves", async () => {
    await withRollback(async (tx) => {
      const unassignedManager = makeActor({
        permissions: new Set([
          "hris.hiring.vacancy.read",
          "hris.hiring.candidate.read",
        ]),
      });
      const vacancy = await seedVacancy(tx);
      const { session } = await seedCandidate(tx);
      const application = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      const denied = await captureError(
        moveApplicationStage(
          unassignedManager,
          application.applicationId,
          { stage: "SCREENING" },
          { tx },
        ),
      );
      expect(denied.code).toBe("FORBIDDEN_SCOPE");
      const assignedVacancy = await seedVacancy(tx, {
        hiringManagerEmployeeId: hmEmployeeId,
      });
      const hmCandidate = await seedCandidate(tx);
      const hmApplication = await submitApplication(
        hmCandidate.session,
        tenantCode,
        assignedVacancy.id,
        {},
        { tx },
      );
      const manager = hiringManagerActor();
      const movedByManager = await moveApplicationStage(
        manager,
        hmApplication.applicationId,
        { stage: "SCREENING" },
        { tx },
      );
      expect(movedByManager.currentStage).toBe("SCREENING");
      const otherCompanyRecruiter = makeActor({
        companyIds: [companyBId],
        scopes: [makeScope("COMPANY", { companyId: companyBId })],
      });
      const otherCompany = await captureError(
        moveApplicationStage(
          otherCompanyRecruiter,
          hmApplication.applicationId,
          { stage: "INTERVIEW" },
          { tx },
        ),
      );
      expect(otherCompany.code).toBe("FORBIDDEN_SCOPE");
      const tenant2Recruiter = makeActor({
        tenantId: tenant2Id,
        companyIds: [company2Id],
        scopes: [makeScope("COMPANY", { companyId: company2Id })],
      });
      const crossTenant = await captureError(
        moveApplicationStage(
          tenant2Recruiter,
          hmApplication.applicationId,
          { stage: "INTERVIEW" },
          { tx },
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
    });
  });
  it("notifies candidates through the public label template without internal notes", async () => {
    await withRollback(async (tx) => {
      await tx.notificationTemplate.create({
        data: {
          tenantId,
          code: "application.stage_changed",
          channel: "IN_APP",
          locale: "en",
          subject: "Application update",
          body: "{{vacancy_title}}: {{stage_label}}",
        },
      });
      const recruiter = recruiterActor();
      const vacancy = await seedVacancy(tx, { title: "Data Engineer" });
      const { session, userId } = await seedCandidate(tx);
      const application = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      await moveApplicationStage(
        recruiter,
        application.applicationId,
        { stage: "SCREENING" },
        { tx },
      );
      const messages = await tx.notificationMessage.findMany({
        where: {
          tenantId,
          userId,
          templateCode: "application.stage_changed",
        },
      });
      expect(messages).toHaveLength(1);
      expect(messages[0].body).toBe("Data Engineer: Sedang ditinjau");
      expect(messages[0].payload).not.toHaveProperty("notes");
      const audit = await tx.auditEvent.findFirstOrThrow({
        where: {
          tenantId,
          action: "APPLICATION_STAGE_CHANGED",
          entityId: application.applicationId,
        },
      });
      expect(audit.after).toMatchObject({ stage: "SCREENING" });
    });
  });
  it("emits the application.stage_changed message with the built-in fallback when no template exists", async () => {
    await withRollback(async (tx) => {
      const recruiter = recruiterActor();
      const vacancy = await seedVacancy(tx, { title: "Fallback Role" });
      const { session, userId } = await seedCandidate(tx);
      const application = await submitApplication(
        session,
        tenantCode,
        vacancy.id,
        {},
        { tx },
      );
      expect(
        await tx.notificationTemplate.count({
          where: { tenantId, code: "application.stage_changed" },
        }),
      ).toBe(0);
      const moved = await moveApplicationStage(
        recruiter,
        application.applicationId,
        { stage: "SCREENING" },
        { tx },
      );
      expect(moved.currentStage).toBe("SCREENING");
      const messages = await tx.notificationMessage.findMany({
        where: {
          tenantId,
          userId,
          templateCode: "application.stage_changed",
        },
      });
      expect(messages).toHaveLength(1);
      expect(messages[0].channel).toBe("IN_APP");
      expect(messages[0].status).toBe("SENT");
      expect(messages[0].body).toBe(
        "Your application for Fallback Role is now: Sedang ditinjau.",
      );
    });
  });
});
describe("candidate and recruiter queries", () => {
  it("enforces RBAC, tenant isolation, filters and public visibility mapping", async () => {
    await withRollback(async (tx) => {
      const recruiter = recruiterActor();
      const vacancyA = await seedVacancy(tx, {
        title: "Company A Role",
        hiringManagerEmployeeId: hmEmployeeId,
      });
      const vacancyB = await seedVacancy(tx, {
        companyId: companyBId,
        title: "Company B Role",
      });
      const vacancyT2 = await seedVacancy(tx, {
        tenantId: tenant2Id,
        title: "Tenant Two Role",
      });
      const candA = await seedCandidate(tx, { name: "Candidate A" });
      const candB = await seedCandidate(tx, { name: "Candidate B" });
      const candC = await seedCandidate(tx, {
        name: "Candidate C",
        tenantId: tenant2Id,
      });
      const appA = await submitApplication(
        candA.session,
        tenantCode,
        vacancyA.id,
        {},
        { tx },
      );
      const appB = await submitApplication(
        candB.session,
        tenantCode,
        vacancyB.id,
        {},
        { tx },
      );
      await submitApplication(
        candC.session,
        tenant2Code,
        vacancyT2.id,
        {},
        { tx },
      );
      const listed = await listCandidates(recruiter, {}, tx);
      expect(listed.data.map((row) => row.candidateId)).toEqual([
        candA.candidate.id,
      ]);
      expect(listed.data[0].applications).toHaveLength(1);
      const filteredByVacancy = await listCandidates(
        recruiter,
        { vacancyId: vacancyB.id },
        tx,
      );
      expect(filteredByVacancy.data).toEqual([]);
      await moveApplicationStage(
        recruiter,
        appA.applicationId,
        { stage: "SCREENING" },
        { tx },
      );
      const stageFiltered = await listCandidates(
        recruiter,
        { stage: "SCREENING" },
        tx,
      );
      expect(stageFiltered.data.map((row) => row.candidateId)).toEqual([
        candA.candidate.id,
      ]);
      const past = new Date("2020-01-01T00:00:00.000Z");
      const future = new Date("2999-01-01T00:00:00.000Z");
      expect(
        (await listCandidates(recruiter, { from: future }, tx)).data,
      ).toEqual([]);
      expect((await listCandidates(recruiter, { to: past }, tx)).data).toEqual(
        [],
      );
      expect(
        (await listCandidates(recruiter, { from: past, to: future }, tx)).data
          .length,
      ).toBe(1);
      const forbiddenCandidate = await captureError(
        getCandidate(recruiter, candB.candidate.id, tx),
      );
      expect(forbiddenCandidate.code).toBe("FORBIDDEN_SCOPE");
      const crossTenantCandidate = await captureError(
        getCandidate(recruiter, candC.candidate.id, tx),
      );
      expect(crossTenantCandidate.code).toBe("TENANT_SCOPE_VIOLATION");
      const missingCandidate = await captureError(
        getCandidate(recruiter, `missing-${runMarker}`, tx),
      );
      expect(missingCandidate.code).toBe("NOT_FOUND");
      const candidateDetail = await getCandidate(
        recruiter,
        candA.candidate.id,
        tx,
      );
      expect(candidateDetail.applications).toHaveLength(1);
      expect(candidateDetail.applications[0].vacancyTitle).toBe(
        "Company A Role",
      );
      const manager = hiringManagerActor();
      const managerCandidates = await listCandidates(manager, {}, tx);
      expect(managerCandidates.data.map((row) => row.candidateId)).toEqual([
        candA.candidate.id,
      ]);
      const managerForbidden = await captureError(
        getCandidate(manager, candB.candidate.id, tx),
      );
      expect(managerForbidden.code).toBe("FORBIDDEN_SCOPE");
      const applications = await listApplications(recruiter, {}, tx);
      expect(applications.data.map((row) => row.applicationId)).toEqual([
        appA.applicationId,
      ]);
      const inProgress = await listApplications(
        recruiter,
        { status: "IN_PROGRESS" },
        tx,
      );
      expect(inProgress.data).toHaveLength(1);
      expect(
        (
          await listApplications(
            recruiter,
            { candidateId: candB.candidate.id },
            tx,
          )
        ).data,
      ).toEqual([]);
      const detail = await getApplication(recruiter, appA.applicationId, tx);
      expect(detail.snapshot).toMatchObject({ fullName: "Candidate A" });
      expect(detail.stageHistory).toHaveLength(1);
      const crossTenantApplication = await captureError(
        getApplication(recruiter, appB.applicationId, tx),
      );
      expect(crossTenantApplication.code).toBe("FORBIDDEN_SCOPE");
      const missingApplication = await captureError(
        getApplication(recruiter, `missing-${runMarker}`, tx),
      );
      expect(missingApplication.code).toBe("NOT_FOUND");
      const pipeline = await getPipeline(recruiter, vacancyA.id, tx);
      const screening = pipeline.stages.find(
        (stage) => stage.key === "SCREENING",
      );
      expect(screening?.applications).toHaveLength(1);
      expect(pipeline.totals.total).toBe(1);
      expect(pipeline.totals.inProgress).toBe(1);
      const mine = await listMyApplications(candA.session, tenantCode, {}, tx);
      expect(mine.data).toHaveLength(1);
      expect(mine.data[0].applicationId).toBe(appA.applicationId);
      expect(mine.data[0].stageLabel).toBe("Sedang ditinjau");
      const mineB = await listMyApplications(candB.session, tenantCode, {}, tx);
      expect(mineB.data).toHaveLength(1);
      expect(mineB.data[0].stageLabel).toBe("Diterima");
      const wrongTenantListing = await captureError(
        listMyApplications(candA.session, tenant2Code, {}, tx),
      );
      expect(wrongTenantListing.code).toBe("FORBIDDEN_SCOPE");
      await moveApplicationStage(
        recruiter,
        appA.applicationId,
        { status: "REJECTED", reason: "Not a fit" },
        { tx },
      );
      const rejectedMine = await listMyApplications(
        candA.session,
        tenantCode,
        {},
        tx,
      );
      expect(rejectedMine.data[0].stageLabel).toBe("Belum sesuai");
    });
  });
});
describe("hiring routes auth boundaries", () => {
  it("rejects portal sessions on internal /api/v1/hiring endpoints with FORBIDDEN_SCOPE", async () => {
    await withRollback(async (tx) => {
      const candidate = await seedCandidate(tx);
      routeState.tx = tx;
      routeState.actor = {
        userId: candidate.userId,
        tenantId,
        companyIds: [],
        permissions: new Set(),
        scopes: [],
        impersonation: null,
        requestId: "req_portal_internal",
      } satisfies ActorContext;
      const forbidden = await vacanciesRoute.GET(
        new Request("http://localhost/api/v1/hiring/vacancies"),
      );
      expect(forbidden.status).toBe(403);
      const body = (await forbidden.json()) as { error: { code: string } };
      expect(body.error.code).toBe("FORBIDDEN_SCOPE");
      routeState.actor = null;
      const unauthorized = await vacanciesRoute.GET(
        new Request("http://localhost/api/v1/hiring/vacancies"),
      );
      expect(unauthorized.status).toBe(401);
    });
  });
  it("serves public apply, profile and my-applications routes with the standard envelope", async () => {
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const vacancy = await seedVacancy(tx);
      const { session } = await seedCandidate(tx, { name: "Route Applicant" });
      routeState.session = session;
      const applyUrl = `http://localhost/api/v1/public/${tenantCode}/vacancies/${vacancy.id}/apply`;
      const missingKey = await applyRoute.POST(
        new Request(applyUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ tenantCode, vacancyId: vacancy.id }) },
      );
      expect(missingKey.status).toBe(422);
      const applied = await applyRoute.POST(
        new Request(applyUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": `apply-${runMarker}`,
          },
          body: JSON.stringify({ source: "CAREER_PORTAL" }),
        }),
        { params: Promise.resolve({ tenantCode, vacancyId: vacancy.id }) },
      );
      expect(applied.status).toBe(201);
      const appliedBody = (await applied.json()) as {
        data: { applicationId: string; currentStage: string };
      };
      expect(appliedBody.data.currentStage).toBe("APPLIED");
      const closedVacancy = await seedVacancy(tx, { status: "DRAFT" });
      const closed = await applyRoute.POST(
        new Request(
          `http://localhost/api/v1/public/${tenantCode}/vacancies/${closedVacancy.id}/apply`,
          {
            method: "POST",
            headers: { "idempotency-key": `apply-closed-${runMarker}` },
          },
        ),
        {
          params: Promise.resolve({
            tenantCode,
            vacancyId: closedVacancy.id,
          }),
        },
      );
      expect(closed.status).toBe(409);
      const closedBody = (await closed.json()) as {
        error: { code: string };
      };
      expect(closedBody.error.code).toBe("VACANCY_CLOSED");
    });
    routeState.tx = null;
    const email = `persisted-route-${runMarker}-${ulid()}@example.com`;
    const persistedUser = await prisma.user.create({
      data: {
        name: "Persisted Applicant",
        email,
        tenantId,
        accountType: "CANDIDATE",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const persistedCandidate = await prisma.candidate.create({
      data: {
        tenantId,
        email,
        fullName: "Persisted Applicant",
        externalSubject: persistedUser.id,
        status: "ACTIVE",
      },
    });
    const persistedVacancy = await prisma.vacancy.create({
      data: {
        tenantId,
        companyId: companyAId,
        title: `Persisted Route Role ${runMarker}`,
        description: "Persisted route description",
        headcount: 1,
        pipelineConfig: [...DEFAULT_PIPELINE_STAGES],
        scorecardConfig: [
          { key: "fit", label: "Fit", weight: 100, maxScore: 5 },
        ],
        status: "OPEN",
        publishedAt: new Date(),
        createdBy: `seed-${runMarker}`,
      },
    });
    const persistedApplication = await prisma.application.create({
      data: {
        tenantId,
        vacancyId: persistedVacancy.id,
        candidateId: persistedCandidate.id,
        currentStage: "APPLIED",
        status: "IN_PROGRESS",
        source: "CAREER_PORTAL",
      },
    });
    routeState.session = {
      userId: persistedUser.id,
      tenantId,
      email,
      name: "Persisted Applicant",
    } satisfies PortalCandidateSession;
    const profile = await profileRoute.GET(
      new Request(`http://localhost/api/v1/public/${tenantCode}/me/profile`),
      { params: Promise.resolve({ tenantCode }) },
    );
    expect(profile.status).toBe(200);
    const profileBody = (await profile.json()) as {
      data: { fullName: string };
    };
    expect(profileBody.data.fullName).toBe("Persisted Applicant");
    const mine = await myApplicationsRoute.GET(
      new Request(
        `http://localhost/api/v1/public/${tenantCode}/me/applications`,
      ),
      { params: Promise.resolve({ tenantCode }) },
    );
    expect(mine.status).toBe(200);
    const mineBody = (await mine.json()) as {
      data: Array<{ applicationId: string; stageLabel: string }>;
      nextCursor: string | null;
    };
    expect(mineBody.data).toHaveLength(1);
    expect(mineBody.data[0].applicationId).toBe(persistedApplication.id);
    expect(mineBody.data[0].stageLabel).toBe("Diterima");
  });
});
