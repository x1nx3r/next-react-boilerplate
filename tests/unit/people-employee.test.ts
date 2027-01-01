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
import * as rehireRoute from "@/app/api/v1/employees/[employeeId]/rehire/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  createEmployee,
  rehireEmployee,
  updateEmployeeProfile,
  updateSelfProfile,
} from "@/lib/people/employees";
import { getEmployee, listEmployees } from "@/lib/people/employee-queries";
import type { CreateEmployeeInput } from "@/lib/people/employee-schemas";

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
let groupId: string;
let tenantId: string;
let companyAId: string;
let companyBId: string;
let orgUnitAId: string;
let orgUnitBId: string;
let positionAId: string;
let positionBId: string;
let fullTimeId: string;
let templateId: string;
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
    companyId: companyAId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
    ...overrides,
  };
}

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set([
      "hris.employee.read",
      "hris.employee.create",
      "hris.employee.update",
    ]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_people_test",
    ...overrides,
  };
}

function hrActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return makeActor(overrides);
}

function validCreate(
  overrides: Record<string, unknown> = {},
): CreateEmployeeInput {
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
    npwp: "01.234.567.8-901.000",
    bankName: "Bank Mandiri",
    bankAccountNumber: "1234567890",
    bankAccountHolder: "Ayu Lestari",
    employmentTypeId: fullTimeId,
    startDate: "2026-01-15",
    orgUnitId: orgUnitAId,
    positionId: positionAId,
    probationEndDate: "2026-04-15",
    ...overrides,
  } as CreateEmployeeInput;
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
    person?: Partial<Prisma.PersonUncheckedCreateInput>;
    employment?: Partial<Prisma.EmploymentUncheckedCreateInput>;
  } = {},
) {
  const companyId = options.companyId ?? companyAId;
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: options.legalName ?? `Test Person ${ulid()}`,
      personalEmail: options.personalEmail ?? `person-${ulid()}@example.com`,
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
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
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
      startDate: new Date("2024-01-01T00:00:00.000Z"),
      status: options.status ?? "ACTIVE",
      statusEffectiveAt: new Date("2024-01-01T00:00:00.000Z"),
      ...options.employment,
    },
  });
  return { person, employee, employment };
}

async function createUserForEmail(
  tx: Prisma.TransactionClient,
  email: string,
): Promise<string> {
  const user = await tx.user.create({
    data: {
      name: `User ${email}`,
      email,
      tenantId,
      status: "ACTIVE",
    },
  });
  await linkUserToEmployeeByEmail(tx, {
    userId: user.id,
    tenantId,
    email,
  });
  return user.id;
}

beforeAll(async () => {
  seededAuditBaseline.STC = await seededAuditCount("STC");
  seededAuditBaseline.TCN = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-PPL-GROUP-${runMarker}`, name: "W1.1 people test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId: group.id,
      code: `TEST-PPL-TENANT-${runMarker}`,
      name: "W1.1 people tenant",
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
  const template = await prisma.employeeCodeTemplate.create({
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
  templateId = template.id;
});

afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
});

afterAll(async () => {
  const strayAuditRows = await prisma.auditEvent.count({ where: { tenantId } });
  if (strayAuditRows !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAuditRows} persisted audit rows.`,
    );
  }
  await prisma.domainEvent.deleteMany({ where: { tenantId } });
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.employmentEvent.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.numberSequence.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.position.deleteMany({ where: { tenantId } });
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

describe("createEmployee", () => {
  it(
    "creates Person + Employee + Employment, audit and outbox event in one transaction",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const input = validCreate();
        const created = await createEmployee(actor, input, tx);
        expect(created.status).toBe("PREBOARDING");
        expect(created.employeeCode).toBe("TST-00001");

        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { person: true, employment: true },
        });
        expect(employee.status).toBe("PREBOARDING");
        expect(employee.companyId).toBe(companyAId);
        expect(employee.statusEffectiveAt.toISOString()).toBe(
          "2026-01-15T00:00:00.000Z",
        );
        expect(employee.person.legalName).toBe("Ayu Lestari");
        expect(employee.person.nik).toBe("3273010101010001");
        expect(employee.person.address).toEqual({ city: "Jakarta" });
        expect(employee.employment?.id).toBe(created.employmentId);
        expect(employee.employment?.status).toBe("PREBOARDING");
        expect(employee.employment?.companyId).toBe(companyAId);
        expect(employee.employment?.orgUnitId).toBe(orgUnitAId);
        expect(employee.employment?.positionId).toBe(positionAId);
        expect(employee.employment?.employmentTypeId).toBe(fullTimeId);
        expect(employee.employment?.startDate.toISOString()).toBe(
          "2026-01-15T00:00:00.000Z",
        );
        expect(employee.employment?.probationEndDate?.toISOString()).toBe(
          "2026-04-15T00:00:00.000Z",
        );

        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "EMPLOYEE_CREATED" },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.entityType).toBe("Employee");
        expect(audits[0]?.entityId).toBe(created.employeeId);
        expect(audits[0]?.actorUserId).toBe(actor.userId);
        expect((audits[0]?.after as Record<string, unknown>).employeeCode).toBe(
          "TST-00001",
        );

        const events = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "employee.created" },
        });
        expect(events).toHaveLength(1);
        const payload = events[0]?.payload as Record<string, unknown>;
        expect(payload.employeeId).toBe(created.employeeId);
        expect(payload.personId).toBe(created.personId);
        expect(payload.employmentId).toBe(created.employmentId);
        expect(payload.employeeCode).toBe("TST-00001");
        expect(payload.companyId).toBe(companyAId);
        expect(payload.startDate).toBe("2026-01-15T00:00:00.000Z");
        expect(payload.rehire).toBe(false);
        const started = await tx.domainEvent.count({
          where: { tenantId, eventType: "employment.started" },
        });
        expect(started).toBe(0);

        const seq = await tx.numberSequence.findMany({ where: { tenantId } });
        expect(seq).toHaveLength(1);
        expect(seq[0]?.key).toBe(templateId);
        expect(seq[0]?.nextValue).toBe(1);

        const timeline = await tx.employmentEvent.findMany({
          where: { tenantId, employeeId: created.employeeId },
        });
        expect(timeline).toHaveLength(1);
        expect(timeline[0]?.eventType).toBe("JOIN");
        expect(timeline[0]?.status).toBe("APPLIED");
        expect(timeline[0]?.effectiveDate.toISOString()).toBe(
          "2026-01-15T00:00:00.000Z",
        );
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects duplicate NIK/NPWP and personal email without partial rows",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const input = validCreate();
        await createEmployee(actor, input, tx);
        const counts = async () => ({
          persons: await tx.person.count({ where: { tenantId } }),
          employees: await tx.employee.count({ where: { tenantId } }),
          audits: await tx.auditEvent.count({ where: { tenantId } }),
          events: await tx.domainEvent.count({ where: { tenantId } }),
          sequences: await tx.numberSequence.count({ where: { tenantId } }),
        });
        const before = await counts();

        const identityError = await captureDomainError(
          createEmployee(
            actor,
            {
              ...input,
              legalName: "Duplicate Identity",
              personalEmail: `other-${ulid()}@example.com`,
            },
            tx,
          ),
        );
        expect(identityError.code).toBe("IDENTITY_ALREADY_REGISTERED");
        expect(identityError.httpStatus).toBe(409);
        expect(identityError.fields?.nik).toBe("identity_already_registered");

        const contactError = await captureDomainError(
          createEmployee(
            actor,
            {
              ...input,
              legalName: "Duplicate Contact",
              nik: "3273010101010099",
              npwp: "09.876.543.2-109.000",
            },
            tx,
          ),
        );
        expect(contactError.code).toBe("EMPLOYEE_DUPLICATE");
        expect(contactError.httpStatus).toBe(409);
        expect(contactError.fields?.personalEmail).toBe("employee_duplicate");

        expect(await counts()).toEqual(before);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rolls back every row and side effect on a late transaction failure",
    async () => {
      const counts = async () => ({
        persons: await prisma.person.count({ where: { tenantId } }),
        employees: await prisma.employee.count({ where: { tenantId } }),
        employments: await prisma.employment.count({ where: { tenantId } }),
        employmentEvents: await prisma.employmentEvent.count({
          where: { tenantId },
        }),
        audits: await prisma.auditEvent.count({ where: { tenantId } }),
        events: await prisma.domainEvent.count({ where: { tenantId } }),
        sequences: await prisma.numberSequence.count({ where: { tenantId } }),
      });
      const before = await counts();
      const brokenActor = hrActor({ requestId: 123 as unknown as string });
      await expect(
        createEmployee(brokenActor, validCreate()),
      ).rejects.toThrow();
      expect(await counts()).toEqual(before);
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "validates the org unit, position and employment type master",
    async () => {
      await withRollback(async (tx) => {
        await tx.position.update({
          where: { id: positionAId },
          data: { status: "INACTIVE" },
        });
        const error = await captureDomainError(
          createEmployee(hrActor(), validCreate(), tx),
        );
        expect(error.code).toBe("VALIDATION_FAILED");
        expect(error.httpStatus).toBe(422);
        expect(error.fields?.positionId).toBe("invalid_or_inactive");
        expect(await tx.person.count({ where: { tenantId } })).toBe(0);
        expect(await tx.auditEvent.count({ where: { tenantId } })).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "rejects a position that belongs to a different org unit in the same company",
    async () => {
      await withRollback(async (tx) => {
        const otherOrgUnit = await tx.organizationUnit.create({
          data: {
            tenantId,
            companyId: companyAId,
            type: "DEPARTMENT",
            name: "Finance",
            code: `FIN-${runMarker}`,
            status: "ACTIVE",
          },
        });
        const financePosition = await tx.position.create({
          data: {
            tenantId,
            companyId: companyAId,
            orgUnitId: otherOrgUnit.id,
            title: "Finance Analyst",
            status: "ACTIVE",
          },
        });
        const error = await captureDomainError(
          createEmployee(
            hrActor(),
            validCreate({ positionId: financePosition.id }),
            tx,
          ),
        );
        expect(error.code).toBe("VALIDATION_FAILED");
        expect(error.httpStatus).toBe(422);
        expect(error.fields?.positionId).toBe("invalid_or_inactive");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("rehireEmployee", () => {
  it(
    "blocks active employment and reuses the Person with a new Employee, code and Employment",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const created = await createEmployee(actor, validCreate(), tx);
        const rehireInput = {
          employmentTypeId: fullTimeId,
          startDate: "2026-06-01",
          orgUnitId: orgUnitAId,
          positionId: positionAId,
        };
        const activeError = await captureDomainError(
          rehireEmployee(actor, created.employeeId, rehireInput, tx),
        );
        expect(activeError.code).toBe("ACTIVE_EMPLOYMENT_EXISTS");
        expect(activeError.httpStatus).toBe(409);

        await tx.employee.update({
          where: { id: created.employeeId },
          data: { status: "TERMINATED" },
        });
        await tx.employment.update({
          where: { id: created.employmentId },
          data: { status: "TERMINATED" },
        });
        const rehired = await rehireEmployee(
          actor,
          created.employeeId,
          rehireInput,
          tx,
        );
        expect(rehired.employeeId).not.toBe(created.employeeId);
        expect(rehired.employeeCode).not.toBe(created.employeeCode);
        expect(rehired.employeeCode).toBe("TST-00002");
        expect(rehired.personId).toBe(created.personId);
        expect(rehired.employmentId).not.toBe(created.employmentId);
        expect(rehired.status).toBe("PREBOARDING");

        const oldEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: created.employeeId },
          include: { employment: true },
        });
        expect(oldEmployee.employeeCode).toBe("TST-00001");
        expect(oldEmployee.status).toBe("TERMINATED");
        expect(oldEmployee.employment?.status).toBe("TERMINATED");

        const newEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: rehired.employeeId },
          include: { employment: true },
        });
        expect(newEmployee.personId).toBe(created.personId);
        expect(newEmployee.status).toBe("PREBOARDING");
        expect(newEmployee.employment?.orgUnitId).toBe(orgUnitAId);
        expect(newEmployee.employment?.startDate.toISOString()).toBe(
          "2026-06-01T00:00:00.000Z",
        );
        expect(await tx.person.count({ where: { tenantId } })).toBe(1);
        expect(await tx.employee.count({ where: { tenantId } })).toBe(2);

        const rehireAudits = await tx.auditEvent.findMany({
          where: { tenantId, action: "EMPLOYEE_REHIRED" },
        });
        expect(rehireAudits).toHaveLength(1);
        expect(rehireAudits[0]?.entityId).toBe(rehired.employeeId);

        const events = await tx.domainEvent.findMany({
          where: { tenantId, eventType: "employee.created" },
        });
        expect(events).toHaveLength(2);
        const rehireEvent = events.find(
          (event) => event.aggregateId === rehired.employeeId,
        );
        expect((rehireEvent?.payload as Record<string, unknown>).rehire).toBe(
          true,
        );
        const timeline = await tx.employmentEvent.findMany({
          where: { tenantId },
        });
        expect(timeline).toHaveLength(2);
        expect(
          timeline.find((event) => event.employeeId === created.employeeId)
            ?.eventType,
        ).toBe("JOIN");
        expect(
          timeline.find((event) => event.employeeId === rehired.employeeId)
            ?.eventType,
        ).toBe("REHIRE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "routes POST /employees/{employeeId}/rehire with an employee id through the service",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const created = await createEmployee(actor, validCreate(), tx);
        await tx.employee.update({
          where: { id: created.employeeId },
          data: { status: "TERMINATED" },
        });
        await tx.employment.update({
          where: { id: created.employmentId },
          data: { status: "TERMINATED" },
        });
        routeState.actor = actor;
        routeState.tx = tx;
        const request = new Request(
          `http://localhost/api/v1/employees/${created.employeeId}/rehire`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": "route-rehire-key",
            },
            body: JSON.stringify({
              employmentTypeId: fullTimeId,
              startDate: "2026-07-01",
              orgUnitId: orgUnitAId,
              positionId: positionAId,
            }),
          },
        );
        const response = await rehireRoute.POST(request, {
          params: Promise.resolve({ employeeId: created.employeeId }),
        });
        expect(response.status).toBe(201);
        const json = (await response.json()) as {
          data: Record<string, unknown>;
        };
        expect(json.data.personId).toBe(created.personId);
        expect(json.data.employeeId).not.toBe(created.employeeId);
        expect(json.data.status).toBe("PREBOARDING");
        expect(json.data.employeeCode).toBe("TST-00002");
        expect(routeState.idempotencyCalls.at(-1)).toMatchObject({
          tenantId,
          key: "route-rehire-key",
          scopeKey: `POST /api/v1/employees/${created.employeeId}/rehire`,
        });
        const rehiredEmployee = await tx.employee.findUniqueOrThrow({
          where: { id: String(json.data.employeeId) },
        });
        expect(rehiredEmployee.personId).toBe(created.personId);
        expect(rehiredEmployee.status).toBe("PREBOARDING");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("updateEmployeeProfile and updateSelfProfile", () => {
  it(
    "updates HR fields, redacts the audit diff and rejects employment-controlled fields",
    async () => {
      await withRollback(async (tx) => {
        const actor = hrActor();
        const created = await createEmployee(actor, validCreate(), tx);
        const employmentBefore = await tx.employment.findUniqueOrThrow({
          where: { id: created.employmentId },
        });
        const updated = await updateEmployeeProfile(
          actor,
          created.employeeId,
          {
            phone: "0812777777",
            legalName: "Ayu Lestari Updated",
            nik: "3273010101010099",
            bankAccountNumber: "9999999999",
          },
          tx,
        );
        expect(updated.phone).toBe("0812777777");
        expect(updated.legalName).toBe("Ayu Lestari Updated");
        expect(updated.nik).toBeNull();
        expect(updated.bankAccountNumber).toBeNull();
        expect(updated.maskedFields).toContain("nik");
        expect(updated.maskedFields).toContain("bankAccountNumber");

        const person = await tx.person.findUniqueOrThrow({
          where: { id: created.personId },
        });
        expect(person.phone).toBe("0812777777");
        expect(person.legalName).toBe("Ayu Lestari Updated");
        expect(person.nik).toBe("3273010101010099");
        expect(person.bankAccountNumber).toBe("9999999999");

        const employmentAfter = await tx.employment.findUniqueOrThrow({
          where: { id: created.employmentId },
        });
        expect(employmentAfter).toEqual(employmentBefore);

        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "EMPLOYEE_UPDATED" },
        });
        expect(audits).toHaveLength(1);
        const audit = audits[0];
        expect(audit?.entityId).toBe(created.employeeId);
        expect(audit?.sensitive).toBe(true);
        const before = audit?.before as Record<string, unknown>;
        const after = audit?.after as Record<string, unknown>;
        expect(before.phone).toBe("[REDACTED]");
        expect(after.phone).toBe("[REDACTED]");
        expect(before.nik).toBe("[REDACTED]");
        expect(after.nik).toBe("[REDACTED]");
        expect(JSON.stringify(audit?.after)).not.toContain("3273010101010099");
        expect(JSON.stringify(audit?.after)).not.toContain("9999999999");

        const controlled = await captureDomainError(
          updateEmployeeProfile(
            actor,
            created.employeeId,
            { employeeCode: "HACK-1" },
            tx,
          ),
        );
        expect(controlled.code).toBe("CONFLICT_STATE");
        expect(controlled.httpStatus).toBe(409);
        expect(controlled.fields?.employeeCode).toBe("employment_controlled");

        const invalid = await captureDomainError(
          updateEmployeeProfile(actor, created.employeeId, { nik: "123" }, tx),
        );
        expect(invalid.code).toBe("VALIDATION_FAILED");
        expect(invalid.httpStatus).toBe(422);
        expect(invalid.fields?.nik).toBe("validation.nik");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "limits self-service to configured fields and returns FIELD_RESTRICTED otherwise",
    async () => {
      await withRollback(async (tx) => {
        const email = `self-${ulid()}@example.com`;
        const created = await createEmployee(
          hrActor(),
          validCreate({ personalEmail: email }),
          tx,
        );
        const userId = await createUserForEmail(tx, email);
        const selfActor = makeActor({
          userId,
          permissions: new Set(["hris.self.update"]),
          scopes: [makeScope("OWN")],
          companyIds: [companyAId],
        });
        const updated = await updateSelfProfile(
          selfActor,
          {
            phone: "0899999999",
            address: { city: "Bandung" },
            emergencyContact: { name: "Ibu" },
            education: [{ school: "UI" }],
            photoDocumentId: "doc-photo-1",
          },
          tx,
        );
        expect(updated.phone).toBe("0899999999");
        expect(updated.address).toEqual({ city: "Bandung" });
        const person = await tx.person.findUniqueOrThrow({
          where: { id: created.personId },
        });
        expect(person.phone).toBe("0899999999");
        expect(person.address).toEqual({ city: "Bandung" });
        expect(person.photoDocumentId).toBe("doc-photo-1");

        const codeRestricted = await captureDomainError(
          updateSelfProfile(selfActor, { employeeCode: "HACK-2" }, tx),
        );
        expect(codeRestricted.code).toBe("FIELD_RESTRICTED");
        expect(codeRestricted.httpStatus).toBe(403);
        expect(codeRestricted.fields?.employeeCode).toBe("field_restricted");

        const nikRestricted = await captureDomainError(
          updateSelfProfile(selfActor, { nik: "3273010101010001" }, tx),
        );
        expect(nikRestricted.code).toBe("FIELD_RESTRICTED");
        expect(nikRestricted.fields?.nik).toBe("field_restricted");

        const statusRestricted = await captureDomainError(
          updateSelfProfile(selfActor, { status: "ACTIVE" }, tx),
        );
        expect(statusRestricted.code).toBe("FIELD_RESTRICTED");
        expect(statusRestricted.fields?.status).toBe("field_restricted");

        const orgRestricted = await captureDomainError(
          updateSelfProfile(selfActor, { orgUnitId: orgUnitBId }, tx),
        );
        expect(orgRestricted.code).toBe("FIELD_RESTRICTED");
        expect(orgRestricted.fields?.orgUnitId).toBe("field_restricted");

        await tx.configEntry.create({
          data: {
            tenantId,
            companyId: companyAId,
            area: "EMPLOYMENT",
            key: "self_service_fields",
            value: ["phone"],
            effectiveFrom: new Date(0),
            createdBy: "test",
          },
        });
        const addressBlocked = await captureDomainError(
          updateSelfProfile(selfActor, { address: { city: "Bogor" } }, tx),
        );
        expect(addressBlocked.code).toBe("FIELD_RESTRICTED");
        expect(addressBlocked.fields?.address).toBe("field_restricted");
        const phoneAllowed = await updateSelfProfile(
          selfActor,
          { phone: "081311112222" },
          tx,
        );
        expect(phoneAllowed.phone).toBe("081311112222");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("listEmployees and getEmployee", () => {
  it(
    "scopes HR to the company, masks statutory/bank fields, and reveals them with hris.statutory.view",
    async () => {
      await withRollback(async (tx) => {
        const employeeA = await seedEmployee(tx, {
          code: "HRD-001",
          legalName: "Ayu Lestari",
          person: {
            nik: "3273010101010001",
            npwp: "01.234.567.8-901.000",
            bankName: "Bank Mandiri",
            bankAccountNumber: "1234567890",
            bankAccountHolder: "Ayu Lestari",
          },
          employment: {
            contractEndDate: new Date("2026-02-01T00:00:00.000Z"),
          },
        });
        const employeeA2 = await seedEmployee(tx, {
          code: "HRD-002",
          legalName: "Budi Santoso",
        });
        const employeeB = await seedEmployee(tx, {
          code: "HRD-003",
          legalName: "Citra Company B",
          companyId: companyBId,
          orgUnitId: orgUnitBId,
          positionId: positionBId,
        });
        const actor = hrActor();
        const list = await listEmployees(actor, {}, tx);
        expect(list.nextCursor).toBeNull();
        expect(list.data).toHaveLength(2);
        expect(list.data.map((row) => row.employeeId).sort()).toEqual(
          [employeeA.employee.id, employeeA2.employee.id].sort(),
        );
        expect(list.data.map((row) => row.employeeId)).not.toContain(
          employeeB.employee.id,
        );
        for (const row of list.data) {
          expect(row.employeeCode).toBeTruthy();
          expect(row.legalName).toBeTruthy();
          expect(row.positionTitle).toBe("Software Engineer");
          expect(row.maskedFields).toBeUndefined();
        }

        const byQuery = await listEmployees(actor, { q: "Ayu" }, tx);
        expect(byQuery.data.map((row) => row.employeeId)).toEqual([
          employeeA.employee.id,
        ]);
        const byOrg = await listEmployees(actor, { orgUnitId: orgUnitAId }, tx);
        expect(byOrg.data).toHaveLength(2);
        const byType = await listEmployees(
          actor,
          { employmentTypeId: fullTimeId },
          tx,
        );
        expect(byType.data).toHaveLength(2);
        const expiringBefore = await listEmployees(
          actor,
          { contractExpiringBefore: "2026-01-15" },
          tx,
        );
        expect(expiringBefore.data).toHaveLength(0);
        const expiringAfter = await listEmployees(
          actor,
          { contractExpiringBefore: "2026-03-01" },
          tx,
        );
        expect(expiringAfter.data.map((row) => row.employeeId)).toEqual([
          employeeA.employee.id,
        ]);

        const detail = await getEmployee(actor, employeeA.employee.id, tx);
        expect(detail.employeeId).toBe(employeeA.employee.id);
        expect(detail.legalName).toBe("Ayu Lestari");
        expect(detail.nik).toBeNull();
        expect(detail.bankAccountNumber).toBeNull();
        expect((detail.person as Record<string, unknown>).nik).toBeNull();
        expect(detail.maskedFields).toContain("nik");
        expect(detail.maskedFields).toContain("bankAccountNumber");
        expect(JSON.stringify(detail)).not.toContain("3273010101010001");
        expect(JSON.stringify(detail)).not.toContain("1234567890");
        expect((detail.employment as Record<string, unknown>).id).toBe(
          employeeA.employment.id,
        );
        expect((detail.orgUnit as Record<string, unknown>).id).toBe(orgUnitAId);
        expect((detail.position as Record<string, unknown>).title).toBe(
          "Software Engineer",
        );
        expect(detail.reportingLines).toEqual([]);

        const statutoryActor = hrActor({
          permissions: new Set([
            "hris.employee.read",
            "hris.employee.update",
            "hris.statutory.view",
          ]),
        });
        const unmasked = await getEmployee(
          statutoryActor,
          employeeA.employee.id,
          tx,
        );
        expect(unmasked.nik).toBe("3273010101010001");
        expect(unmasked.bankAccountNumber).toBe("1234567890");
        expect(unmasked.maskedFields).not.toContain("nik");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "limits a manager to direct reports and returns FORBIDDEN_SCOPE for another team",
    async () => {
      await withRollback(async (tx) => {
        const managerEmail = `manager-${ulid()}@example.com`;
        const manager = await seedEmployee(tx, {
          code: "MGR-001",
          legalName: "Manager One",
          personalEmail: managerEmail,
        });
        const report = await seedEmployee(tx, {
          code: "RPT-001",
          legalName: "Report One",
        });
        const other = await seedEmployee(tx, {
          code: "OTH-001",
          legalName: "Other Team",
        });
        await tx.reportingAssignment.create({
          data: {
            tenantId,
            employeeId: report.employee.id,
            managerEmployeeId: manager.employee.id,
            type: "PRIMARY",
            effectiveFrom: PAST,
          },
        });
        const userId = await createUserForEmail(tx, managerEmail);
        const managerActor = makeActor({
          userId,
          permissions: new Set(["hris.employee.read"]),
          scopes: [makeScope("DIRECT_REPORTS")],
          companyIds: [companyAId],
        });
        const list = await listEmployees(managerActor, {}, tx);
        expect(list.data.map((row) => row.employeeId)).toEqual([
          report.employee.id,
        ]);
        expect(list.data[0]?.legalName).toBe("Report One");
        expect(list.data[0]?.employeeCode).toBe("RPT-001");
        expect(list.data[0]?.positionTitle).toBe("Software Engineer");
        expect(list.data[0]?.maskedFields ?? []).not.toContain("positionId");

        const detail = await getEmployee(managerActor, report.employee.id, tx);
        expect(detail.legalName).toBe("Report One");
        expect(detail.personalEmail).toBeNull();
        expect(detail.maskedFields).toContain("personalEmail");
        expect(detail.maskedFields).toContain("nik");
        const lines = detail.reportingLines as Array<Record<string, unknown>>;
        expect(lines).toHaveLength(1);
        expect(lines[0]?.managerEmployeeId).toBe(manager.employee.id);
        expect(lines[0]?.type).toBe("PRIMARY");

        const forbidden = await capturePermissionError(
          getEmployee(managerActor, other.employee.id, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "lets an employee see only their own record and masks statutory/bank fields",
    async () => {
      await withRollback(async (tx) => {
        const email = `employee-${ulid()}@example.com`;
        const self = await seedEmployee(tx, {
          code: "SELF-001",
          legalName: "Self Person",
          personalEmail: email,
          person: {
            phone: "081200001111",
            nik: "3273010101010001",
            bankAccountNumber: "1234567890",
          },
        });
        const other = await seedEmployee(tx, {
          code: "SELF-002",
          legalName: "Other Person",
        });
        const userId = await createUserForEmail(tx, email);
        const employeeActor = makeActor({
          userId,
          permissions: new Set(["hris.employee.read", "hris.self.update"]),
          scopes: [makeScope("OWN")],
          companyIds: [companyAId],
        });
        const list = await listEmployees(employeeActor, {}, tx);
        expect(list.data.map((row) => row.employeeId)).toEqual([
          self.employee.id,
        ]);
        expect(list.data[0]?.legalName).toBe("Self Person");
        expect(list.data[0]?.employeeCode).toBe("SELF-001");

        const detail = await getEmployee(employeeActor, self.employee.id, tx);
        expect(detail.legalName).toBe("Self Person");
        expect(detail.phone).toBe("081200001111");
        expect(detail.nik).toBeNull();
        expect(detail.bankAccountNumber).toBeNull();
        expect(detail.maskedFields).toContain("nik");
        expect(detail.maskedFields).toContain("bankAccountNumber");
        expect(detail.maskedFields).not.toContain("phone");

        const forbidden = await capturePermissionError(
          getEmployee(employeeActor, other.employee.id, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "returns TENANT_SCOPE_VIOLATION across tenants and masks non-HR read-only rows",
    async () => {
      await withRollback(async (tx) => {
        const employee = await seedEmployee(tx, {
          code: "RO-001",
          legalName: "Read Only Person",
        });
        const otherTenantActor = makeActor({
          tenantId: `other-tenant-${runMarker}`,
          permissions: new Set(["hris.employee.read"]),
          scopes: [makeScope("TENANT", { companyId: null })],
          companyIds: [companyAId],
        });
        const otherList = await listEmployees(otherTenantActor, {}, tx);
        expect(otherList.data).toEqual([]);
        const crossTenant = await captureDomainError(
          getEmployee(otherTenantActor, employee.employee.id, tx),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
        expect(crossTenant.httpStatus).toBe(403);
        const missing = await captureDomainError(
          getEmployee(otherTenantActor, `missing-${runMarker}`, tx),
        );
        expect(missing.code).toBe("NOT_FOUND");
        expect(missing.httpStatus).toBe(404);

        const readOnlyActor = makeActor({
          permissions: new Set(["hris.employee.read"]),
          scopes: [makeScope("TENANT", { companyId: null })],
          companyIds: [companyAId, companyBId],
        });
        const maskedList = await listEmployees(readOnlyActor, {}, tx);
        expect(maskedList.data).toHaveLength(1);
        const row = maskedList.data[0];
        expect(row?.employeeCode).toBeNull();
        expect(row?.legalName).toBeNull();
        expect(row?.orgUnitId).toBeNull();
        expect(row?.positionTitle).toBeNull();
        expect(row?.status).toBeNull();
        expect(row?.maskedFields).toEqual(
          expect.arrayContaining([
            "legalName",
            "employeeCode",
            "orgUnitId",
            "positionId",
            "status",
          ]),
        );
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "paginates with a cursor, validates whitelisted filters, and sorts within the whitelist",
    async () => {
      await withRollback(async (tx) => {
        await seedEmployee(tx, { code: "PAG-001", legalName: "Charlie" });
        await seedEmployee(tx, { code: "PAG-002", legalName: "Alice" });
        await seedEmployee(tx, { code: "PAG-003", legalName: "Bob" });
        const actor = hrActor();
        const first = await listEmployees(actor, { limit: 2 }, tx);
        expect(first.data.map((row) => row.employeeCode)).toEqual([
          "PAG-001",
          "PAG-002",
        ]);
        expect(first.nextCursor).toBeTruthy();
        const second = await listEmployees(
          actor,
          { limit: 2, cursor: first.nextCursor ?? undefined },
          tx,
        );
        expect(second.data.map((row) => row.employeeCode)).toEqual(["PAG-003"]);
        expect(second.nextCursor).toBeNull();

        const byName = await listEmployees(
          actor,
          { sort: "legalName", order: "asc" },
          tx,
        );
        expect(byName.data.map((row) => row.legalName)).toEqual([
          "Alice",
          "Bob",
          "Charlie",
        ]);

        const byCode = await listEmployees(
          actor,
          { employeeCode: "PAG-00" },
          tx,
        );
        expect(byCode.data).toHaveLength(3);
        const byNameFilter = await listEmployees(actor, { name: "alice" }, tx);
        expect(byNameFilter.data.map((row) => row.legalName)).toEqual([
          "Alice",
        ]);
        const byStatuses = await listEmployees(
          actor,
          { statuses: ["ACTIVE"] },
          tx,
        );
        expect(byStatuses.data).toHaveLength(3);
        const byOrgIds = await listEmployees(
          actor,
          { orgUnitIds: [orgUnitAId] },
          tx,
        );
        expect(byOrgIds.data).toHaveLength(3);
        const byPosition = await listEmployees(
          actor,
          { positionTitle: "software" },
          tx,
        );
        expect(byPosition.data).toHaveLength(3);
        const byOrgSort = await listEmployees(
          actor,
          { sort: "orgUnit:asc" },
          tx,
        );
        expect(byOrgSort.data).toHaveLength(3);
        const byPositionSort = await listEmployees(
          actor,
          { sort: "position:desc" },
          tx,
        );
        expect(byPositionSort.data).toHaveLength(3);

        const badSort = await captureDomainError(
          listEmployees(actor, { sort: "password" }, tx),
        );
        expect(badSort.code).toBe("VALIDATION_FAILED");
        expect(badSort.fields?.sort).toBe("not_allowed");

        const badStatus = await captureDomainError(
          listEmployees(actor, { status: "NOPE" }, tx),
        );
        expect(badStatus.code).toBe("VALIDATION_FAILED");
        expect(badStatus.fields?.status).toBe("invalid_status");
        const badCursor = await captureDomainError(
          listEmployees(actor, { cursor: "garbage" }, tx),
        );
        expect(badCursor.code).toBe("VALIDATION_FAILED");
        expect(badCursor.fields?.cursor).toBe("invalid_cursor");
        const unknownCursorValue = Buffer.from(
          JSON.stringify({ id: "unknown-employee-id" }),
          "utf8",
        ).toString("base64url");
        const unknownCursor = await captureDomainError(
          listEmployees(actor, { cursor: unknownCursorValue }, tx),
        );
        expect(unknownCursor.code).toBe("VALIDATION_FAILED");
        expect(unknownCursor.fields?.cursor).toBe("invalid_cursor");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
