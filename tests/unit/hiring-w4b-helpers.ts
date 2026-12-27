import { ulid } from "ulid";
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
import type { PortalCandidateSession } from "@/lib/hiring/portal-session";
import { DEFAULT_PIPELINE_STAGES } from "@/lib/hiring/state";

export const PAST = new Date("2020-01-01T00:00:00.000Z");

export class RollbackSignal extends Error {}

export async function withRollback<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const prisma = getPlatformPrisma();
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

export async function captureError(promise: Promise<unknown>): Promise<{
  code: string;
  httpStatus: number;
  fields?: Record<string, string>;
  message?: string;
}> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) {
      return {
        code: error.code,
        httpStatus: error.httpStatus,
        fields: error.fields,
        message: error.message,
      };
    }
    if (error instanceof PermissionError) {
      return {
        code: error.code,
        httpStatus: error.status,
        message: error.message,
      };
    }
    throw error;
  }
  throw new Error("Expected a DomainError or PermissionError");
}

export function makeScope(
  companyId: string | null,
  scopeType: ScopeTypeValue = "COMPANY",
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

export const DEFAULT_RECRUITER_PERMISSIONS = [
  "hris.hiring.vacancy.read",
  "hris.hiring.vacancy.edit",
  "hris.hiring.config.manage",
  "hris.hiring.portal.manage",
  "hris.hiring.candidate.read",
  "hris.hiring.application.manage",
  "hris.hiring.scorecard.submit",
  "hris.hiring.offer.manage",
  "hris.hiring.convert",
  "hris.employee.create",
  "hris.report.view",
  "hris.export",
] as const;

export type W4BEmployeeFixture = {
  employeeId: string;
  personId: string;
  userId: string | null;
  email: string;
};

export type W4BFixture = {
  runMarker: string;
  groupId: string;
  tenantId: string;
  tenantCode: string;
  companyId: string;
  companyBId: string;
  company2TenantId: string;
  company2Id: string;
  orgUnitId: string;
  positionId: string;
  employmentTypeId: string;
  candidateId: string;
  candidateUserId: string;
  candidateEmail: string;
  candidate2Id: string;
  candidate2UserId: string;
  candidate2Email: string;
  interviewer1: W4BEmployeeFixture;
  interviewer2: W4BEmployeeFixture;
  hiringManager: W4BEmployeeFixture;
  recruiterUserId: string;
};

export async function createFixture(
  tx: Prisma.TransactionClient,
  label = "W4B",
): Promise<W4BFixture> {
  const runMarker = `${label}-${ulid()}`;
  const group = await tx.group.create({
    data: { code: `${runMarker}-GRP`, name: "W4.B test group" },
  });
  const tenantCode = `${label}${runMarker.slice(-8).toUpperCase()}`.replace(
    /[^A-Za-z0-9_-]/g,
    "",
  );
  const tenant = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: tenantCode,
      name: "W4.B tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  const company = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `A-${runMarker}`,
      name: "Company A",
      timezone: "Asia/Jakarta",
    },
  });
  const companyB = await tx.company.create({
    data: {
      tenantId: tenant.id,
      groupId: group.id,
      code: `B-${runMarker}`,
      name: "Company B",
      timezone: "Asia/Jakarta",
    },
  });
  const tenant2 = await tx.tenant.create({
    data: {
      groupId: group.id,
      code: `T2${runMarker.slice(-8).toUpperCase()}`.replace(
        /[^A-Za-z0-9_-]/g,
        "",
      ),
      name: "W4.B tenant 2",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  const company2 = await tx.company.create({
    data: {
      tenantId: tenant2.id,
      groupId: group.id,
      code: `C2-${runMarker}`,
      name: "Company Two",
      timezone: "Asia/Jakarta",
    },
  });
  const org = await tx.organizationUnit.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      type: "DEPARTMENT",
      name: "Engineering",
      code: `ENG-${runMarker}`,
      status: "ACTIVE",
    },
  });
  const position = await tx.position.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      title: "Backend Engineer",
      orgUnitId: org.id,
      status: "ACTIVE",
    },
  });
  const employmentType = await tx.masterValue.create({
    data: {
      tenantId: tenant.id,
      type: "EMPLOYMENT_TYPE",
      code: `FT-${runMarker}`,
      name: "Full Time",
      active: true,
    },
  });
  await tx.employeeCodeTemplate.create({
    data: {
      tenantId: tenant.id,
      prefix: `E${runMarker.slice(-3).toUpperCase()}`,
      sequenceLength: 4,
      yearFlag: false,
      resetPolicy: "NEVER",
      nextSequence: 1,
      active: true,
    },
  });

  const createEmployeeFixture = async (
    name: string,
    email: string,
    userId: string,
  ): Promise<W4BEmployeeFixture> => {
    const person = await tx.person.create({
      data: { tenantId: tenant.id, legalName: name, personalEmail: email },
    });
    const employee = await tx.employee.create({
      data: {
        tenantId: tenant.id,
        personId: person.id,
        employeeCode: `F-${runMarker.slice(-6)}-${ulid().slice(-5)}`,
        companyId: company.id,
        status: "ACTIVE",
        statusEffectiveAt: PAST,
      },
    });
    await tx.identityLink.create({
      data: {
        userId,
        tenantId: tenant.id,
        provider: "PASSWORD",
        externalSubject: userId,
        emailSnapshot: email,
        personId: person.id,
        employeeId: employee.id,
      },
    });
    return {
      employeeId: employee.id,
      personId: person.id,
      userId,
      email,
    };
  };

  const interviewer1Email = `int1-${runMarker}@example.com`;
  const interviewer1User = await tx.user.create({
    data: {
      name: "Interviewer One",
      email: interviewer1Email,
      tenantId: tenant.id,
      accountType: "EMPLOYEE",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const interviewer1 = await createEmployeeFixture(
    "Interviewer One",
    interviewer1Email,
    interviewer1User.id,
  );
  const interviewer2Email = `int2-${runMarker}@example.com`;
  const interviewer2User = await tx.user.create({
    data: {
      name: "Interviewer Two",
      email: interviewer2Email,
      tenantId: tenant.id,
      accountType: "EMPLOYEE",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const interviewer2 = await createEmployeeFixture(
    "Interviewer Two",
    interviewer2Email,
    interviewer2User.id,
  );
  const hmEmail = `hm-${runMarker}@example.com`;
  const hmUser = await tx.user.create({
    data: {
      name: "Hiring Manager",
      email: hmEmail,
      tenantId: tenant.id,
      accountType: "HIRING_MANAGER",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const hiringManager = await createEmployeeFixture(
    "Hiring Manager",
    hmEmail,
    hmUser.id,
  );
  const recruiterUserId = `recruiter-${runMarker}`;
  await tx.user.create({
    data: {
      id: recruiterUserId,
      name: "Recruiter",
      email: `recruiter-${runMarker}@example.com`,
      tenantId: tenant.id,
      accountType: "RECRUITER",
      status: "ACTIVE",
    },
  });

  const candidateEmail = `cand-${runMarker}@example.com`;
  const candidateUser = await tx.user.create({
    data: {
      name: "Candidate One",
      email: candidateEmail,
      tenantId: tenant.id,
      accountType: "CANDIDATE",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const candidate = await tx.candidate.create({
    data: {
      tenantId: tenant.id,
      email: candidateEmail,
      fullName: "Candidate One",
      phone: "0812000001",
      externalSubject: candidateUser.id,
      profile: toJsonValue({ city: "Jakarta" }),
      status: "ACTIVE",
    },
  });
  const candidate2Email = `cand2-${runMarker}@example.com`;
  const candidate2User = await tx.user.create({
    data: {
      name: "Candidate Two",
      email: candidate2Email,
      tenantId: tenant.id,
      accountType: "CANDIDATE",
      status: "ACTIVE",
    },
    select: { id: true },
  });
  const candidate2 = await tx.candidate.create({
    data: {
      tenantId: tenant.id,
      email: candidate2Email,
      fullName: "Candidate Two",
      externalSubject: candidate2User.id,
      status: "ACTIVE",
    },
  });

  return {
    runMarker,
    groupId: group.id,
    tenantId: tenant.id,
    tenantCode: tenant.code,
    companyId: company.id,
    companyBId: companyB.id,
    company2TenantId: tenant2.id,
    company2Id: company2.id,
    orgUnitId: org.id,
    positionId: position.id,
    employmentTypeId: employmentType.id,
    candidateId: candidate.id,
    candidateUserId: candidateUser.id,
    candidateEmail,
    candidate2Id: candidate2.id,
    candidate2UserId: candidate2User.id,
    candidate2Email,
    interviewer1,
    interviewer2,
    hiringManager,
    recruiterUserId,
  };
}

export function recruiterActor(
  fixture: W4BFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: fixture.recruiterUserId,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyId],
    permissions: new Set([...DEFAULT_RECRUITER_PERMISSIONS]),
    scopes: [makeScope(fixture.companyId, "COMPANY")],
    impersonation: null,
    requestId: "req_w4b_test",
    ...overrides,
  };
}

export function hiringManagerActor(
  fixture: W4BFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: fixture.hiringManager.userId ?? `hm-${fixture.runMarker}`,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyId],
    permissions: new Set([
      "hris.hiring.vacancy.read",
      "hris.hiring.candidate.read",
      "hris.hiring.scorecard.submit",
      "hris.report.view",
    ]),
    scopes: [makeScope(fixture.companyId, "COMPANY")],
    impersonation: null,
    requestId: "req_w4b_hm",
    ...overrides,
  };
}

export function interviewerActor(
  fixture: W4BFixture,
  interviewer: W4BEmployeeFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: interviewer.userId ?? `int-${fixture.runMarker}`,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyId],
    permissions: new Set([
      "hris.hiring.vacancy.read",
      "hris.hiring.candidate.read",
      "hris.hiring.scorecard.submit",
    ]),
    scopes: [makeScope(fixture.companyId, "COMPANY")],
    impersonation: null,
    requestId: "req_w4b_interviewer",
    ...overrides,
  };
}

export function auditorActor(
  fixture: W4BFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: `auditor-${fixture.runMarker}`,
    tenantId: fixture.tenantId,
    companyIds: [fixture.companyId],
    permissions: new Set([
      "hris.hiring.candidate.read",
      "hris.hiring.vacancy.read",
      "hris.audit.read",
      "hris.report.view",
      "hris.report.export",
      "hris.export",
    ]),
    scopes: [makeScope(fixture.companyId, "TENANT")],
    impersonation: null,
    requestId: "req_w4b_auditor",
    ...overrides,
  };
}

export function crossCompanyActor(
  fixture: W4BFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return recruiterActor(fixture, {
    userId: `cross-company-${fixture.runMarker}`,
    companyIds: [fixture.companyBId],
    scopes: [makeScope(fixture.companyBId, "COMPANY")],
    ...overrides,
  });
}

export function crossTenantActor(
  fixture: W4BFixture,
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId: `cross-tenant-${fixture.runMarker}`,
    tenantId: fixture.company2TenantId,
    companyIds: [fixture.company2Id],
    permissions: new Set([...DEFAULT_RECRUITER_PERMISSIONS]),
    scopes: [makeScope(fixture.company2Id, "COMPANY")],
    impersonation: null,
    requestId: "req_w4b_cross_tenant",
    ...overrides,
  };
}

export function candidateSession(
  fixture: W4BFixture,
  candidate: "one" | "two" = "one",
): PortalCandidateSession {
  return candidate === "one"
    ? {
        userId: fixture.candidateUserId,
        tenantId: fixture.tenantId,
        email: fixture.candidateEmail,
        name: "Candidate One",
      }
    : {
        userId: fixture.candidate2UserId,
        tenantId: fixture.tenantId,
        email: fixture.candidate2Email,
        name: "Candidate Two",
      };
}

export async function createVacancyForFixture(
  tx: Prisma.TransactionClient,
  fixture: W4BFixture,
  options: {
    status?: "DRAFT" | "OPEN" | "ON_HOLD" | "CLOSED" | "ARCHIVED";
    hiringManagerEmployeeId?: string | null;
    scorecardConfig?: Array<{
      key: string;
      label: string;
      weight: number;
      maxScore: number;
    }>;
  } = {},
) {
  const status = options.status ?? "OPEN";
  return tx.vacancy.create({
    data: {
      tenantId: fixture.tenantId,
      companyId: fixture.companyId,
      title: `Role ${ulid()}`,
      description: "Description",
      requirements: "Requirements",
      positionId: fixture.positionId,
      orgUnitId: fixture.orgUnitId,
      employmentTypeId: fixture.employmentTypeId,
      hiringManagerEmployeeId:
        options.hiringManagerEmployeeId === undefined
          ? fixture.hiringManager.employeeId
          : options.hiringManagerEmployeeId,
      pipelineConfig: toJsonValue([...DEFAULT_PIPELINE_STAGES]),
      scorecardConfig: toJsonValue(
        options.scorecardConfig ?? [
          { key: "fit", label: "Role fit", weight: 70, maxScore: 5 },
          { key: "comm", label: "Communication", weight: 30, maxScore: 10 },
        ],
      ),
      status,
      publishedAt: status === "OPEN" ? new Date() : null,
      createdBy: fixture.recruiterUserId,
    },
  });
}

export async function createApplicationForFixture(
  tx: Prisma.TransactionClient,
  fixture: W4BFixture,
  vacancyId: string,
  options: {
    candidateId?: string;
    stage?: string;
    status?: "IN_PROGRESS" | "HIRED" | "REJECTED" | "WITHDRAWN";
    source?: string;
  } = {},
) {
  return tx.application.create({
    data: {
      tenantId: fixture.tenantId,
      vacancyId,
      candidateId: options.candidateId ?? fixture.candidateId,
      currentStage: options.stage ?? "OFFER",
      status: options.status ?? "IN_PROGRESS",
      source: options.source ?? "CAREER_PORTAL",
    },
  });
}

export async function createOfferTemplateForFixture(
  tx: Prisma.TransactionClient,
  fixture: W4BFixture,
  overrides: { name?: string; bodyTemplate?: string; active?: boolean } = {},
) {
  return tx.offerTemplate.create({
    data: {
      tenantId: fixture.tenantId,
      name: overrides.name ?? "Default offer",
      bodyTemplate:
        overrides.bodyTemplate ??
        "Dear {{candidate_name}}, we offer you {{position}} starting {{start_date}} with salary {{salary}}.",
      active: overrides.active ?? true,
    },
  });
}

export const SEEDED_BASELINE_TABLES = [
  "audit",
  "vacancy",
  "candidate",
  "application",
  "user",
  "offer",
] as const;

export type SeededBaseline = Record<
  (typeof SEEDED_BASELINE_TABLES)[number],
  { STC: number; TCN: number }
>;

export async function captureSeededBaseline(): Promise<SeededBaseline> {
  const prisma = getPlatformPrisma();
  const baseline = {} as SeededBaseline;
  for (const key of SEEDED_BASELINE_TABLES) {
    baseline[key] = { STC: 0, TCN: 0 };
    for (const code of ["STC", "TCN"] as const) {
      const where = { tenant: { code } };
      switch (key) {
        case "audit":
          baseline[key][code] = await prisma.auditEvent.count({ where });
          break;
        case "vacancy":
          baseline[key][code] = await prisma.vacancy.count({ where });
          break;
        case "candidate":
          baseline[key][code] = await prisma.candidate.count({ where });
          break;
        case "application":
          baseline[key][code] = await prisma.application.count({ where });
          break;
        case "user":
          baseline[key][code] = await prisma.user.count({ where });
          break;
        case "offer":
          baseline[key][code] = await prisma.offer.count({ where });
          break;
      }
    }
  }
  return baseline;
}

export async function assertSeededBaselineUnchanged(
  baseline: SeededBaseline,
): Promise<void> {
  const current = await captureSeededBaseline();
  if (JSON.stringify(current) !== JSON.stringify(baseline)) {
    throw new Error(
      `Seeded STC/TCN row counts changed: ${JSON.stringify(current)} vs ${JSON.stringify(baseline)}`,
    );
  }
}
