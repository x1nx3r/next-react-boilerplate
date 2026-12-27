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
import * as calculateRoute from "@/app/api/v1/payroll/runs/[runId]/calculate/route";
import * as periodsRoute from "@/app/api/v1/payroll/periods/route";
import * as salaryComponentsRoute from "@/app/api/v1/payroll/salary-components/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import {
  createCompensation,
  listCompensations,
} from "@/lib/payroll/compensations";
import {
  closePeriod,
  getPeriod,
  listPeriods,
  openPeriod,
} from "@/lib/payroll/periods";
import { calculateRun, createRun, getRun, listRuns } from "@/lib/payroll/runs";
import {
  getSalaryComponent,
  listSalaryComponents,
  updateSalaryComponent,
  upsertSalaryComponent,
} from "@/lib/payroll/salary-components";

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
        "status" in (result as Record<string, unknown>) &&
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
let otherTenantId: string;
let otherCompanyId: string;
let stcAuditBaseline = 0;
let tcnAuditBaseline = 0;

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

function d(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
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

const PAYROLL_PERMISSIONS = [
  "hris.payroll.period.read",
  "hris.payroll.period.manage",
  "hris.payroll.component.read",
  "hris.payroll.component.manage",
  "hris.payroll.compensation.read",
  "hris.payroll.compensation.manage",
  "hris.payroll.run.read",
  "hris.payroll.run.execute",
  "hris.salary.view",
  "hris.statutory.view",
];

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-${runMarker}`,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set(PAYROLL_PERMISSIONS),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_payroll_test",
    ...overrides,
  };
}

function payrollActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return makeActor(overrides);
}

function auditorActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return makeActor({
    permissions: new Set([
      "hris.payroll.period.read",
      "hris.payroll.component.read",
      "hris.payroll.compensation.read",
      "hris.payroll.run.read",
      "hris.payroll.adjustment.read",
      "hris.payroll.payslip.read",
      "hris.payroll.monthlyvalue.read",
    ]),
    companyIds: [companyAId, companyBId],
    scopes: [makeScope("TENANT", { companyId: null })],
    ...overrides,
  });
}

function otherTenantActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return makeActor({
    tenantId: otherTenantId,
    companyIds: [otherCompanyId],
    scopes: [makeScope("COMPANY", { companyId: otherCompanyId })],
    ...overrides,
  });
}

type SeedEmploymentStatus =
  | "PREBOARDING"
  | "PROBATION"
  | "ACTIVE"
  | "NOTICE_PERIOD"
  | "TERMINATED"
  | "ARCHIVED";

async function seedEmployee(
  tx: Prisma.TransactionClient,
  options: {
    tenantId?: string;
    companyId?: string;
    code?: string;
    startDate?: string;
    endDate?: string | null;
    status?: SeedEmploymentStatus;
    statusEffectiveAt?: string;
    person?: {
      maritalStatus?: string | null;
      dependents?: Prisma.InputJsonValue;
    };
  } = {},
) {
  const employeeTenantId = options.tenantId ?? tenantId;
  const companyId = options.companyId ?? companyAId;
  const startDate = options.startDate ?? "2024-01-01";
  const status = options.status ?? "ACTIVE";
  const statusEffectiveAt = options.statusEffectiveAt ?? startDate;
  const person = await tx.person.create({
    data: {
      tenantId: employeeTenantId,
      legalName: `Payroll Person ${ulid()}`,
      personalEmail: `payroll-${ulid()}@example.com`,
      ...(options.person?.maritalStatus !== undefined
        ? { maritalStatus: options.person.maritalStatus }
        : {}),
      ...(options.person?.dependents !== undefined
        ? { dependents: options.person.dependents }
        : {}),
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId: employeeTenantId,
      personId: person.id,
      employeeCode: options.code ?? `EMP-${ulid()}`,
      companyId,
      status,
      statusEffectiveAt: d(statusEffectiveAt),
    },
  });
  const employment = await tx.employment.create({
    data: {
      tenantId: employeeTenantId,
      employeeId: employee.id,
      companyId,
      startDate: d(startDate),
      endDate: options.endDate ? d(options.endDate) : null,
      status,
      statusEffectiveAt: d(statusEffectiveAt),
    },
  });
  return { person, employee, employment };
}

beforeAll(async () => {
  stcAuditBaseline = await seededAuditCount("STC");
  tcnAuditBaseline = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-PAY-GROUP-${runMarker}`, name: "Payroll DB test" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-PAY-TENANT-${runMarker}`,
      name: "Payroll test tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-PAY-OTHER-${runMarker}`,
      name: "Payroll other tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  otherTenantId = otherTenant.id;
  const companyA = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `PA-${runMarker}`,
      name: "Payroll Company A",
    },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `PB-${runMarker}`,
      name: "Payroll Company B",
    },
  });
  companyBId = companyB.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `PO-${runMarker}`,
      name: "Payroll Other Company",
    },
  });
  otherCompanyId = otherCompany.id;
});

afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls = [];
});

afterAll(async () => {
  const strayAudits = await prisma.auditEvent.count({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  if (strayAudits !== 0) {
    throw new Error(
      `Expected rollback-only audit fixtures, found ${strayAudits} persisted audit rows.`,
    );
  }
  await prisma.company.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, otherTenantId] } },
  });
  await prisma.group.delete({ where: { id: groupId } });
  const stcAfter = await seededAuditCount("STC");
  const tcnAfter = await seededAuditCount("TCN");
  if (stcAfter !== stcAuditBaseline || tcnAfter !== tcnAuditBaseline) {
    throw new Error(
      `Seeded audit counts changed: STC ${stcAuditBaseline}->${stcAfter}, TCN ${tcnAuditBaseline}->${tcnAfter}`,
    );
  }
  await prisma.$disconnect();
});

describe("payroll salary components", () => {
  it(
    "upserts, archives, orders, audits and enforces scope",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const created = await upsertSalaryComponent(
          actor,
          {
            code: "meal",
            name: "Meal Allowance",
            type: "EARNING",
            taxable: true,
            defaultAmount: "300000",
            companyId: companyAId,
          },
          tx,
        );
        expect(created.status).toBe(201);
        expect(created.body.created).toBe(true);
        const meal = created.body.component as {
          id: string;
          code: string;
          defaultAmount: { toString(): string } | null;
        };
        expect(meal.code).toBe("MEAL");
        expect(meal.defaultAmount?.toString()).toBe("300000");
        const createAudits = await tx.auditEvent.findMany({
          where: { tenantId, action: "SALARY_COMPONENT_CREATED" },
        });
        expect(createAudits).toHaveLength(1);
        expect(createAudits[0]?.entityId).toBe(meal.id);
        expect(
          (createAudits[0]?.after as Record<string, unknown>)?.defaultAmount,
        ).toBe("[REDACTED]");

        const updated = await upsertSalaryComponent(
          actor,
          {
            code: "MEAL",
            name: "Meal Allowance Updated",
            type: "EARNING",
            taxable: false,
            defaultAmount: "350000",
          },
          tx,
        );
        expect(updated.status).toBe(200);
        expect(updated.body.created).toBe(false);
        const updateAudits = await tx.auditEvent.count({
          where: { tenantId, action: "SALARY_COMPONENT_UPDATED" },
        });
        expect(updateAudits).toBe(1);

        const archived = await updateSalaryComponent(
          actor,
          meal.id,
          { status: "ARCHIVED" },
          tx,
        );
        expect(archived.status).toBe(200);
        const archiveAudits = await tx.auditEvent.count({
          where: { tenantId, action: "SALARY_COMPONENT_ARCHIVED" },
        });
        expect(archiveAudits).toBe(1);
        const archiveRow = await tx.auditEvent.findFirst({
          where: { tenantId, action: "SALARY_COMPONENT_ARCHIVED" },
        });
        expect((archiveRow?.after as Record<string, unknown>)?.status).toBe(
          "ARCHIVED",
        );

        await upsertSalaryComponent(
          actor,
          {
            code: "BASIC",
            name: "Basic Salary",
            type: "EARNING",
            taxable: true,
          },
          tx,
        );
        await upsertSalaryComponent(
          actor,
          {
            code: "DEDUCTION_PPH21",
            name: "PPh 21",
            type: "DEDUCTION",
            pph21Flag: true,
          },
          tx,
        );
        await upsertSalaryComponent(
          actor,
          {
            code: "EMPLOYER_BPJS_KES",
            name: "BPJS Kesehatan (Employer)",
            type: "EMPLOYER_COST",
            bpjsCategory: "KESEHATAN",
          },
          tx,
        );
        const listed = await listSalaryComponents(
          actor,
          { companyId: companyAId },
          tx,
        );
        expect(listed.data.map((row) => row.code)).toEqual([
          "BASIC",
          "MEAL",
          "DEDUCTION_PPH21",
          "EMPLOYER_BPJS_KES",
        ]);
        const activeOnly = await listSalaryComponents(
          actor,
          { status: "ACTIVE" },
          tx,
        );
        expect(activeOnly.data.some((row) => row.code === "MEAL")).toBe(false);
        const fetched = await getSalaryComponent(actor, meal.id, tx);
        expect(fetched.code).toBe("MEAL");

        const reader = payrollActor({
          permissions: new Set(["hris.payroll.component.read"]),
        });
        const denied = await capturePermissionError(
          upsertSalaryComponent(
            reader,
            { code: "DENIED", name: "Denied", type: "EARNING" },
            tx,
          ),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");

        const otherScope = payrollActor({
          companyIds: [companyBId],
          scopes: [makeScope("COMPANY", { companyId: companyBId })],
        });
        const outOfScope = await captureDomainError(
          upsertSalaryComponent(
            otherScope,
            {
              code: "SCOPED",
              name: "Scoped",
              type: "EARNING",
              companyId: companyAId,
            },
            tx,
          ),
        );
        expect(outOfScope.code).toBe("FORBIDDEN_SCOPE");

        const otherActor = otherTenantActor();
        const otherComponent = await upsertSalaryComponent(
          otherActor,
          { code: "OTHER", name: "Other tenant", type: "EARNING" },
          tx,
        );
        const crossTenant = await captureDomainError(
          getSalaryComponent(
            actor,
            (otherComponent.body.component as { id: string }).id,
            tx,
          ),
        );
        expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");

        for (const badType of [
          "BOGUS",
          "constructor",
          "__proto__",
          "toString",
        ]) {
          const invalidType = await captureDomainError(
            listSalaryComponents(actor, { type: badType }, tx),
          );
          expect(invalidType.code).toBe("VALIDATION_FAILED");
          expect(invalidType.httpStatus).toBe(422);
          expect(invalidType.fields?.type).toBe("validation.invalid_type");
        }
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "returns 422 VALIDATION_FAILED for prototype-key enum query values",
    async () => {
      routeState.actor = payrollActor();
      routeState.tx = null;
      for (const badType of ["BOGUS", "constructor", "__proto__", "toString"]) {
        const response = await salaryComponentsRoute.GET(
          new Request(
            `http://localhost/api/v1/payroll/salary-components?type=${badType}`,
          ),
        );
        expect(response.status).toBe(422);
        const body = (await response.json()) as {
          error: { code: string; fields?: Record<string, string> };
        };
        expect(body.error.code).toBe("VALIDATION_FAILED");
        expect(body.error.fields?.type).toBe("validation.invalid_type");
      }
    },
    DB_TEST_TIMEOUT,
  );
});

describe("payroll compensations", () => {
  it(
    "keeps effective-dated history, rejects duplicates, masks salary and audits",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const { employee } = await seedEmployee(tx, {});
        const first = await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-01-01",
            baseSalary: "6000000",
            allowances: { transport: 500000 },
          },
          tx,
        );
        expect(first.status).toBe(201);
        const firstComp = first.body.compensation as {
          baseSalary: { toString(): string };
          effectiveDate: Date;
        };
        expect(firstComp.baseSalary.toString()).toBe("6000000");
        expect(firstComp.effectiveDate.toISOString().slice(0, 10)).toBe(
          "2026-01-01",
        );
        const second = await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-07-01",
            baseSalary: "7000000",
          },
          tx,
        );
        expect(second.status).toBe(201);
        const duplicate = await captureDomainError(
          createCompensation(
            actor,
            {
              employeeId: employee.id,
              effectiveDate: "2026-01-01",
              baseSalary: "6500000",
            },
            tx,
          ),
        );
        expect(duplicate.code).toBe("COMPENSATION_EFFECTIVE_DATE_CONFLICT");
        expect(duplicate.httpStatus).toBe(409);
        expect(duplicate.fields?.effectiveDate).toBe("conflict");

        const invalid = await captureDomainError(
          createCompensation(
            actor,
            {
              employeeId: employee.id,
              effectiveDate: "2026-02-01",
              baseSalary: "0",
            },
            tx,
          ),
        );
        expect(invalid.code).toBe("VALIDATION_FAILED");

        const history = await listCompensations(
          actor,
          { employeeId: employee.id },
          tx,
        );
        expect(history.data).toHaveLength(2);
        expect(
          history.data.map((row) =>
            row.effectiveDate.toISOString().slice(0, 10),
          ),
        ).toEqual(["2026-07-01", "2026-01-01"]);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "COMPENSATION_CREATED" },
          orderBy: { occurredAt: "asc" },
        });
        expect(audits).toHaveLength(2);
        expect((audits[0]?.after as Record<string, unknown>)?.baseSalary).toBe(
          "[REDACTED]",
        );
        expect((audits[0]?.after as Record<string, unknown>)?.allowances).toBe(
          "[REDACTED]",
        );

        const auditor = auditorActor();
        const masked = await listCompensations(
          auditor,
          { employeeId: employee.id },
          tx,
        );
        expect(masked.data).toHaveLength(2);
        expect(masked.data[0]?.baseSalary).toBeNull();
        expect(masked.data[0]?.allowances).toBeNull();
        expect(
          (masked.data[0] as { maskedFields?: string[] }).maskedFields,
        ).toEqual(["baseSalary", "allowances"]);

        const other = await seedEmployee(tx, {
          tenantId: otherTenantId,
          companyId: otherCompanyId,
        });
        const cross = await captureDomainError(
          createCompensation(
            actor,
            {
              employeeId: other.employee.id,
              effectiveDate: "2026-01-01",
              baseSalary: "5000000",
            },
            tx,
          ),
        );
        expect(cross.code).toBe("TENANT_SCOPE_VIOLATION");

        const { employee: employeeB } = await seedEmployee(tx, {
          companyId: companyBId,
        });
        const forbidden = await captureDomainError(
          createCompensation(
            actor,
            {
              employeeId: employeeB.id,
              effectiveDate: "2026-01-01",
              baseSalary: "5000000",
            },
            tx,
          ),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");

        const reader = payrollActor({
          permissions: new Set(["hris.payroll.compensation.read"]),
        });
        const denied = await capturePermissionError(
          createCompensation(
            reader,
            {
              employeeId: employee.id,
              effectiveDate: "2026-08-01",
              baseSalary: "5000000",
            },
            tx,
          ),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "validates compensation allowances as non-negative amount maps",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const { employee } = await seedEmployee(tx, {});
        const ownProto = JSON.parse('{"__proto__":"not-a-number"}') as Record<
          string,
          unknown
        >;
        for (const allowances of [
          { transport: "not-a-number" },
          { transport: -1 },
          [{ amount: "abc" }],
          { transport: null },
          { "": 100 },
          ownProto,
          { ["__proto__"]: "not-a-number" },
          { constructor: "not-a-number" },
          { prototype: "not-a-number" },
        ]) {
          const error = await captureDomainError(
            createCompensation(
              actor,
              {
                employeeId: employee.id,
                effectiveDate: "2026-01-01",
                baseSalary: "4400000",
                allowances,
              } as never,
              tx,
            ),
          );
          expect(error.code).toBe("VALIDATION_FAILED");
          expect(error.httpStatus).toBe(422);
        }
        const valid = await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-01-01",
            baseSalary: "4400000",
            allowances: { transport: 500000, meal: "250000" },
          },
          tx,
        );
        expect(valid.status).toBe(201);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "keeps narrow OWN and DEPARTMENT scopes out of company-wide compensation queries",
    async () => {
      await withRollback(async (tx) => {
        const operator = payrollActor();
        const { employee, person } = await seedEmployee(tx, {});
        await createCompensation(
          operator,
          {
            employeeId: employee.id,
            effectiveDate: "2026-01-01",
            baseSalary: "6000000",
          },
          tx,
        );
        const ownEmail = person.personalEmail ?? `own-${ulid()}@example.com`;
        const user = await tx.user.create({
          data: {
            tenantId,
            name: "Narrow Scope Payroll Reader",
            email: ownEmail,
            status: "ACTIVE",
          },
        });
        await linkUserToEmployeeByEmail(tx, {
          userId: user.id,
          tenantId,
          email: ownEmail,
          employeeId: employee.id,
        });
        const ownActor = makeActor({
          userId: user.id,
          permissions: new Set(["hris.payroll.compensation.read"]),
          scopes: [makeScope("OWN")],
        });
        const ownRows = await listCompensations(
          ownActor,
          { employeeId: employee.id },
          tx,
        );
        expect(ownRows.data).toHaveLength(1);
        expect(ownRows.data[0]?.baseSalary).toBeNull();
        expect(
          (ownRows.data[0] as { maskedFields?: string[] }).maskedFields,
        ).toEqual(["baseSalary", "allowances"]);
        const companyWide = await listCompensations(ownActor, {}, tx);
        expect(companyWide.data).toEqual([]);
        const companyFiltered = await captureDomainError(
          listCompensations(ownActor, { companyId: companyAId }, tx),
        );
        expect(companyFiltered.code).toBe("FORBIDDEN_SCOPE");

        const deptActor = makeActor({
          userId: `dept-${ulid()}`,
          permissions: new Set(["hris.payroll.compensation.read"]),
          scopes: [
            makeScope("DEPARTMENT", {
              companyId: companyAId,
              orgUnitId: "unit-not-assigned",
            }),
          ],
        });
        const deptRows = await listCompensations(deptActor, {}, tx);
        expect(deptRows.data).toEqual([]);
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("payroll periods", () => {
  it(
    "opens and closes with date rules, overlap guards and immutable population snapshot",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-01" },
          tx,
        );
        expect(opened.status).toBe(201);
        const period = opened.body.period;
        expect(period.status).toBe("OPEN");
        expect(period.cutOffDate.toISOString().slice(0, 10)).toBe("2026-01-31");
        expect(period.timezone).toBe("Asia/Jakarta");

        const duplicate = await captureDomainError(
          openPeriod(
            actor,
            { companyId: companyAId, periodMonth: "2026-01" },
            tx,
          ),
        );
        expect(duplicate.code).toBe("CONFLICT_STATE");

        const badMonth = await captureDomainError(
          openPeriod(
            actor,
            { companyId: companyAId, periodMonth: "2026-13" },
            tx,
          ),
        );
        expect(badMonth.code).toBe("VALIDATION_FAILED");

        const unsupportedPeriodType = await captureDomainError(
          openPeriod(
            actor,
            {
              companyId: companyAId,
              periodMonth: "2026-02",
              periodType: "REGULAR",
            },
            tx,
          ),
        );
        expect(unsupportedPeriodType.code).toBe("VALIDATION_FAILED");
        expect(unsupportedPeriodType.fields?.periodType).toBe(
          "validation.not_supported",
        );

        const badCutoff = await captureDomainError(
          openPeriod(
            actor,
            {
              companyId: companyAId,
              periodMonth: "2026-02",
              cutOffDate: "2026-03-01",
            },
            tx,
          ),
        );
        expect(badCutoff.code).toBe("VALIDATION_FAILED");
        expect(badCutoff.fields?.cutOffDate).toBe("must_be_inside_period");

        const crossCompany = await captureDomainError(
          openPeriod(
            actor,
            { companyId: otherCompanyId, periodMonth: "2026-01" },
            tx,
          ),
        );
        expect(crossCompany.code).toBe("TENANT_SCOPE_VIOLATION");

        const outOfScope = await captureDomainError(
          openPeriod(
            actor,
            { companyId: companyBId, periodMonth: "2026-01" },
            tx,
          ),
        );
        expect(outOfScope.code).toBe("FORBIDDEN_SCOPE");

        const eligible = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const joiner = await seedEmployee(tx, {
          startDate: "2026-01-19",
          status: "ACTIVE",
        });
        const resigner = await seedEmployee(tx, {
          startDate: "2024-01-01",
          endDate: "2026-01-15",
          status: "TERMINATED",
          statusEffectiveAt: "2026-01-15",
        });
        const terminatedBefore = await seedEmployee(tx, {
          startDate: "2024-01-01",
          endDate: "2025-12-31",
          status: "TERMINATED",
          statusEffectiveAt: "2025-12-31",
        });
        const preboarding = await seedEmployee(tx, {
          startDate: "2026-01-10",
          status: "PREBOARDING",
        });
        const otherCompany = await seedEmployee(tx, {
          companyId: companyBId,
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const otherTenant = await seedEmployee(tx, {
          tenantId: otherTenantId,
          companyId: otherCompanyId,
          startDate: "2024-01-01",
          status: "ACTIVE",
        });

        const closed = await closePeriod(actor, period.id, tx);
        expect(closed.status).toBe(200);
        expect(closed.body.period.status).toBe("CLOSED");
        expect(closed.body.populationCount).toBe(3);
        const snapshots = await tx.populationSnapshot.findMany({
          where: { tenantId, periodId: period.id },
          orderBy: { employeeId: "asc" },
        });
        expect(snapshots).toHaveLength(3);
        expect(snapshots.every((row) => row.runId === null)).toBe(true);
        const eligibilityByEmployee = Object.fromEntries(
          snapshots.map((row) => [row.employeeId, row.eligibility]),
        );
        expect(eligibilityByEmployee[eligible.employee.id]).toBe("ELIGIBLE");
        expect(eligibilityByEmployee[joiner.employee.id]).toBe("JOINER");
        expect(eligibilityByEmployee[resigner.employee.id]).toBe("RESIGNER");
        expect(
          eligibilityByEmployee[terminatedBefore.employee.id],
        ).toBeUndefined();
        expect(eligibilityByEmployee[preboarding.employee.id]).toBeUndefined();
        expect(eligibilityByEmployee[otherCompany.employee.id]).toBeUndefined();
        expect(eligibilityByEmployee[otherTenant.employee.id]).toBeUndefined();

        const detail = await getPeriod(actor, period.id, tx);
        expect(detail.populationCount).toBe(3);
        expect(detail.status).toBe("CLOSED");
        const more = await captureDomainError(
          closePeriod(actor, period.id, tx),
        );
        expect(more.code).toBe("CONFLICT_STATE");

        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "PAYROLL_PERIOD_OPENED" },
          }),
        ).toBe(1);
        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "PAYROLL_PERIOD_CLOSED" },
          }),
        ).toBe(1);
        const listed = await listPeriods(actor, { companyId: companyAId }, tx);
        expect(listed.data.map((row) => row.periodMonth)).toContain("2026-01");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "refuses to close a period with an active run",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-03" },
          tx,
        );
        await seedEmployee(tx, { startDate: "2024-01-01", status: "ACTIVE" });
        const special = await createRun(
          actor,
          {
            periodId: opened.body.period.id,
            runType: "SPECIAL",
            reason: "Off-cycle correction",
          },
          tx,
        );
        expect(special.status).toBe(201);
        expect(special.body.run.status).toBe("DRAFT");
        const conflict = await captureDomainError(
          closePeriod(actor, opened.body.period.id, tx),
        );
        expect(conflict.code).toBe("CONFLICT_STATE");
        expect(conflict.fields?.runs).toBe("active_run_exists");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("payroll runs and calculation", () => {
  it(
    "creates an immutable snapshot, calculates to REVIEW with traces and blocks recalculation",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-02" },
          tx,
        );
        const empA = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
          person: { maritalStatus: "MARRIED", dependents: [] },
        });
        const empB = await seedEmployee(tx, {
          startDate: "2026-02-16",
          status: "ACTIVE",
        });
        const noComp = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: empA.employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "6000000",
            allowances: { transport: 500000 },
          },
          tx,
        );
        await createCompensation(
          actor,
          {
            employeeId: empB.employee.id,
            effectiveDate: "2026-02-16",
            baseSalary: "4000000",
            allowances: { transport: 500000 },
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);

        const created = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        expect(created.status).toBe(201);
        const run = created.body.run;
        expect(run.status).toBe("DRAFT");
        expect(run.employeeCount).toBe(3);
        expect(run.version).toBe(0);
        const runSnapshots = await tx.populationSnapshot.findMany({
          where: { tenantId, runId: run.id },
          orderBy: { employeeId: "asc" },
        });
        expect(runSnapshots).toHaveLength(3);
        expect(runSnapshots.every((row) => row.runId === run.id)).toBe(true);
        expect(created.body.population.map((row) => row.employeeId)).toEqual(
          [empA.employee.id, empB.employee.id, noComp.employee.id].sort(),
        );

        const secondRun = await captureDomainError(
          createRun(actor, { periodId: opened.body.period.id }, tx),
        );
        expect(secondRun.code).toBe("CONFLICT_STATE");
        expect(secondRun.fields?.runs).toBe("open_run_exists");

        const missing = await captureDomainError(
          calculateRun(actor, run.id, tx),
        );
        expect(missing.code).toBe("INPUT_DATA_MISSING");
        expect(missing.httpStatus).toBe(422);
        const stillDraft = await tx.payrollRun.findUniqueOrThrow({
          where: { id: run.id },
        });
        expect(stillDraft.status).toBe("DRAFT");
        expect(await tx.payrollItem.count({ where: { runId: run.id } })).toBe(
          0,
        );

        await createCompensation(
          actor,
          {
            employeeId: noComp.employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "5000000",
            allowances: { transport: 500000 },
          },
          tx,
        );
        const addedAfterRun = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: addedAfterRun.employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "5000000",
          },
          tx,
        );

        const calculated = await calculateRun(actor, run.id, tx);
        expect(calculated.status).toBe(200);
        expect(calculated.body.run.status).toBe("REVIEW");
        expect(calculated.body.totals.employeeCount).toBe(3);
        expect(calculated.body.itemCount).toBeGreaterThan(0);
        const updated = await tx.payrollRun.findUniqueOrThrow({
          where: { id: run.id },
        });
        expect(updated.status).toBe("REVIEW");
        expect(updated.calculatedAt).not.toBeNull();
        expect(updated.employeeCount).toBe(3);
        expect(updated.totalGross?.toFixed(2)).toBe("14250000.00");
        expect(updated.totalNet?.toFixed(2)).toBe("13506250.00");

        const items = await tx.payrollItem.findMany({
          where: { tenantId, runId: run.id },
        });
        expect(items.every((item) => item.status === "CALCULATED")).toBe(true);
        expect(
          items.some((item) => item.employeeId === addedAfterRun.employee.id),
        ).toBe(false);
        const snapshotsAfter = await tx.populationSnapshot.count({
          where: { tenantId, runId: run.id },
        });
        expect(snapshotsAfter).toBe(3);

        const empAItems = items.filter(
          (item) => item.employeeId === empA.employee.id,
        );
        const baseA = empAItems.find((item) => item.componentCode === "BASIC");
        expect(baseA?.amount.toFixed(2)).toBe("6000000.00");
        expect(baseA?.status).toBe("CALCULATED");
        expect(baseA?.trace).toMatchObject({
          formula: expect.any(String),
          result: "6000000.00",
        });
        expect((baseA?.trace as Record<string, unknown>)?.inputs).toMatchObject(
          { workedDays: "20.00", periodWorkingDays: "20.00" },
        );
        expect(
          empAItems
            .find((item) => item.componentCode === "DEDUCTION_PPH21")
            ?.amount.toFixed(2),
        ).toBe("130000.00");
        expect(
          empAItems
            .find((item) => item.componentCode === "DEDUCTION_BPJS_KES")
            ?.amount.toFixed(2),
        ).toBe("60000.00");
        const employerKes = empAItems.find(
          (item) => item.componentCode === "EMPLOYER_BPJS_KES",
        );
        expect(employerKes?.type).toBe("EMPLOYER_COST");
        expect(employerKes?.trace).not.toBeNull();

        const empBItems = items.filter(
          (item) => item.employeeId === empB.employee.id,
        );
        const baseB = empBItems.find((item) => item.componentCode === "BASIC");
        expect(baseB?.amount.toFixed(2)).toBe("2000000.00");
        expect(baseB?.prorationFlag).toBe(true);
        expect(
          empBItems
            .find((item) => item.componentCode === "ALLOWANCE_TRANSPORT")
            ?.amount.toFixed(2),
        ).toBe("250000.00");
        expect(
          empBItems
            .find((item) => item.componentCode === "DEDUCTION_PPH21")
            ?.amount.toFixed(2),
        ).toBe("0.00");

        const noCompItems = items.filter(
          (item) => item.employeeId === noComp.employee.id,
        );
        expect(
          noCompItems
            .find((item) => item.componentCode === "DEDUCTION_PPH21")
            ?.amount.toFixed(2),
        ).toBe("13750.00");

        const recalc = await captureDomainError(
          calculateRun(actor, run.id, tx),
        );
        expect(recalc.code).toBe("CONFLICT_STATE");

        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "PAYROLL_RUN_CREATED" },
          }),
        ).toBe(1);
        expect(
          await tx.auditEvent.count({
            where: { tenantId, action: "PAYROLL_RUN_CALCULATED" },
          }),
        ).toBe(1);
        const calcAudit = await tx.auditEvent.findFirst({
          where: { tenantId, action: "PAYROLL_RUN_CALCULATED" },
        });
        const calcAuditAfter = (calcAudit?.after ?? {}) as Record<
          string,
          unknown
        >;
        expect(calcAudit?.sensitive).toBe(true);
        expect(calcAuditAfter).not.toHaveProperty("totalGross");
        expect(calcAuditAfter).not.toHaveProperty("totalNet");
        expect(calcAuditAfter).not.toHaveProperty("totalEmployerCost");
        expect(JSON.stringify(calcAuditAfter)).not.toContain("14250000");
        expect(JSON.stringify(calcAuditAfter)).not.toContain("13506250");

        const detail = await getRun(actor, run.id, tx);
        expect(detail.snapshots).toHaveLength(3);
        expect(detail.items).toHaveLength(items.length);
        expect(detail.period.periodMonth).toBe("2026-02");

        const auditor = auditorActor();
        const masked = (await getRun(auditor, run.id, tx)) as {
          maskedFields?: string[];
          items: Array<{ amount: unknown; trace: unknown }>;
        };
        expect(masked.maskedFields).toEqual(["items.amount", "items.trace"]);
        expect(
          masked.items.every(
            (item) => item.amount === null && item.trace === null,
          ),
        ).toBe(true);

        const cross = await captureDomainError(
          getRun(otherTenantActor(), run.id, tx),
        );
        expect(cross.code).toBe("TENANT_SCOPE_VIOLATION");
        const forbidden = await captureDomainError(
          getRun(
            payrollActor({
              companyIds: [companyBId],
              scopes: [makeScope("COMPANY", { companyId: companyBId })],
            }),
            run.id,
            tx,
          ),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");

        const runs = await listRuns(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        expect(runs.data.map((row) => row.id)).toContain(run.id);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "persists segment-based traces that explain mid-period compensation changes",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-07" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "4400000",
            allowances: { transport: 500000 },
          },
          tx,
        );
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-07-16",
            baseSalary: "6600000",
            allowances: { transport: 750000 },
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        await calculateRun(actor, run.body.run.id, tx);
        const items = await tx.payrollItem.findMany({
          where: { tenantId, runId: run.body.run.id },
        });
        for (const code of ["BASIC", "ALLOWANCE_TRANSPORT"]) {
          const item = items.find((entry) => entry.componentCode === code);
          const trace = item?.trace as {
            inputs?: {
              segments?: Array<{
                allowance?: string;
                baseSalary?: string;
                workedDays: string;
                periodWorkingDays: string;
                amount: string;
              }>;
            };
          };
          const tracedSegments = trace.inputs?.segments ?? [];
          expect(tracedSegments).toHaveLength(2);
          const segmentSum = tracedSegments.reduce(
            (total, segment) => total + Number(segment.amount),
            0,
          );
          expect(segmentSum.toFixed(2)).toBe(item?.amount.toFixed(2));
          if (code === "ALLOWANCE_TRANSPORT") {
            for (const segment of tracedSegments) {
              const expected =
                (Number(segment.allowance) * Number(segment.workedDays)) /
                Number(segment.periodWorkingDays);
              expect(Number(segment.amount).toFixed(2)).toBe(
                expected.toFixed(2),
              );
            }
          }
        }
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "prorates a TERMINATED employee with null endDate at statusEffectiveAt",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-02" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "TERMINATED",
          statusEffectiveAt: "2026-02-13",
          endDate: null,
        });
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "4400000",
            allowances: {},
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        await calculateRun(actor, run.body.run.id, tx);
        const items = await tx.payrollItem.findMany({
          where: { tenantId, runId: run.body.run.id },
        });
        const base = items.find((item) => item.componentCode === "BASIC");
        expect(base?.amount.toFixed(2)).toBe("2200000.00");
        const inputs = (base?.trace as { inputs?: Record<string, unknown> })
          ?.inputs;
        expect(inputs?.workedDays).toBe("10.00");
        expect(inputs?.periodWorkingDays).toBe("20.00");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "uses all in-period compensation segments for a mid-period joiner",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-03" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2026-03-10",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-03-10",
            baseSalary: "4400000",
            allowances: {},
          },
          tx,
        );
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2026-03-20",
            baseSalary: "6600000",
            allowances: {},
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        await calculateRun(actor, run.body.run.id, tx);
        const items = await tx.payrollItem.findMany({
          where: { tenantId, runId: run.body.run.id },
        });
        const base = items.find((item) => item.componentCode === "BASIC");
        expect(base?.amount.toFixed(2)).toBe("4000000.00");
        const tracedSegments = (
          base?.trace as {
            inputs?: { segments?: Array<Record<string, string>> };
          }
        )?.inputs?.segments;
        expect(tracedSegments).toHaveLength(2);
        expect(tracedSegments?.[0]).toMatchObject({
          effectiveFrom: "2026-03-10",
          effectiveTo: "2026-03-19",
          baseSalary: "4400000.00",
          workedDays: "8.00",
        });
        expect(tracedSegments?.[1]).toMatchObject({
          effectiveFrom: "2026-03-20",
          effectiveTo: "2026-03-31",
          baseSalary: "6600000.00",
          workedDays: "8.00",
        });
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "returns VALIDATION_FAILED 422 for invalid persisted allowances at calculation",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-08" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const compensation = await tx.compensation.create({
          data: {
            tenantId,
            employeeId: employee.id,
            effectiveDate: d("2024-01-01"),
            baseSalary: "4400000",
            allowances: { transport: 500000 },
            createdBy: actor.userId,
          },
        });
        // Prisma's create path strips __proto__; emulate a bad persisted JSONB
        // row written by an external importer.
        await tx.$executeRaw`UPDATE compensations SET allowances = '{"__proto__":"not-a-number"}'::jsonb WHERE id = ${compensation.id}`;
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        const error = await captureDomainError(
          calculateRun(actor, run.body.run.id, tx),
        );
        expect(error.code).toBe("VALIDATION_FAILED");
        expect(error.httpStatus).toBe(422);
        const draft = await tx.payrollRun.findUniqueOrThrow({
          where: { id: run.body.run.id },
        });
        expect(draft.status).toBe("DRAFT");
        expect(
          await tx.payrollItem.count({ where: { runId: run.body.run.id } }),
        ).toBe(0);
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "SPECIAL runs require a reason and restrict the snapshot to a population subset",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-04" },
          tx,
        );
        const e1 = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const e2 = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const noReason = await captureDomainError(
          createRun(
            actor,
            { periodId: opened.body.period.id, runType: "SPECIAL" },
            tx,
          ),
        );
        expect(noReason.code).toBe("VALIDATION_FAILED");
        expect(noReason.fields?.reason).toBe("required_for_special");

        const regularOnOpen = await captureDomainError(
          createRun(actor, { periodId: opened.body.period.id }, tx),
        );
        expect(regularOnOpen.code).toBe("CONFLICT_STATE");
        expect(regularOnOpen.fields?.periodId).toBe("period_not_closed");

        const special = await createRun(
          actor,
          {
            periodId: opened.body.period.id,
            runType: "SPECIAL",
            reason: "Correction",
            employeeIds: [e1.employee.id],
          },
          tx,
        );
        expect(special.status).toBe(201);
        expect(special.body.population).toEqual([
          { employeeId: e1.employee.id, eligibility: "ELIGIBLE" },
        ]);
        const snapshots = await tx.populationSnapshot.findMany({
          where: { tenantId, runId: special.body.run.id },
        });
        expect(snapshots).toHaveLength(1);
        expect(snapshots[0]?.employeeId).toBe(e1.employee.id);

        const opened2 = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-05" },
          tx,
        );
        const stranger = await seedEmployee(tx, {
          companyId: companyBId,
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        const invalidSubset = await captureDomainError(
          createRun(
            actor,
            {
              periodId: opened2.body.period.id,
              runType: "SPECIAL",
              reason: "Invalid subset",
              employeeIds: [stranger.employee.id],
            },
            tx,
          ),
        );
        expect(invalidSubset.code).toBe("VALIDATION_FAILED");
        expect(invalidSubset.fields?.employeeIds).toBe("not_in_population");

        await closePeriod(actor, opened2.body.period.id, tx);
        const regularWithIds = await captureDomainError(
          createRun(
            actor,
            {
              periodId: opened2.body.period.id,
              employeeIds: [e1.employee.id],
            },
            tx,
          ),
        );
        expect(regularWithIds.code).toBe("VALIDATION_FAILED");
        expect(regularWithIds.fields?.employeeIds).toBe("only_for_special");

        const reader = payrollActor({
          permissions: new Set(["hris.payroll.run.read"]),
        });
        const denied = await capturePermissionError(
          createRun(reader, { periodId: opened2.body.period.id }, tx),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");
        expect(e2.employee.id).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "consumes payroll config and approved unpaid leave inputs",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-06" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "4400000",
            allowances: {},
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        await tx.configEntry.create({
          data: {
            tenantId,
            companyId: companyAId,
            area: "PAYROLL",
            key: "tax_method",
            value: "ANNUALIZED",
            effectiveFrom: new Date(Date.now() - 60_000),
            createdBy: actor.userId,
          },
        });
        const leaveType = await tx.leaveType.create({
          data: {
            tenantId,
            code: `UNPAID-${ulid()}`,
            name: "Unpaid Leave",
            unit: "DAY",
            paid: false,
            accrualMethod: "NONE",
            payrollImpact: true,
          },
        });
        await tx.leaveRequest.create({
          data: {
            tenantId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            startDate: d("2026-06-01"),
            endDate: d("2026-06-02"),
            daysRequested: "2",
            reason: "Personal",
            status: "APPROVED",
            requestedBy: actor.userId,
          },
        });
        await tx.leaveRequest.create({
          data: {
            tenantId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            startDate: d("2026-06-08"),
            endDate: d("2026-06-09"),
            daysRequested: "2",
            reason: "Not approved",
            status: "SUBMITTED",
            requestedBy: actor.userId,
          },
        });

        const calculated = await calculateRun(actor, run.body.run.id, tx);
        expect(calculated.status).toBe(200);
        const items = await tx.payrollItem.findMany({
          where: { tenantId, runId: run.body.run.id },
        });
        const base = items.find((item) => item.componentCode === "BASIC");
        // June 2026 has 22 working days; 2 unpaid days -> 20/22 of 4.4m = 4m.
        expect(base?.amount.toFixed(2)).toBe("4000000.00");
        expect(base?.prorationFlag).toBe(true);
        expect(
          (base?.trace as { inputs?: Record<string, unknown> })?.inputs
            ?.unpaidLeaveDays,
        ).toBe("2.00");
        const pph = items.find(
          (item) => item.componentCode === "DEDUCTION_PPH21",
        );
        expect(
          (pph?.trace as { inputs?: Record<string, unknown> })?.inputs?.method,
        ).toBe("ANNUALIZED");
        expect(pph?.amount.toFixed(2)).toBe("0.00");
        const bpjsKes = items.find(
          (item) => item.componentCode === "DEDUCTION_BPJS_KES",
        );
        // BPJS uses the monthly base salary (4.4m), not the prorated base.
        expect(bpjsKes?.amount.toFixed(2)).toBe("44000.00");
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("payroll routes", () => {
  it(
    "enforces idempotency keys, RBAC and the standard response envelope",
    async () => {
      await withRollback(async (tx) => {
        routeState.actor = payrollActor();
        routeState.tx = tx;
        const noKey = await periodsRoute.POST(
          new Request("http://localhost/api/v1/payroll/periods", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              companyId: companyAId,
              periodMonth: "2026-09",
            }),
          }),
        );
        expect(noKey.status).toBe(422);
        const noKeyBody = (await noKey.json()) as {
          error: {
            code: string;
            message: string;
            requestId: string;
            fields?: Record<string, string>;
          };
        };
        expect(noKeyBody.error.code).toBe("VALIDATION_FAILED");
        expect(noKeyBody.error.fields?.idempotencyKey).toBe("required");
        expect(noKey.headers.get("x-request-id")).toBeTruthy();
        expect(noKeyBody.error.requestId).toBe(
          noKey.headers.get("x-request-id"),
        );

        const withKey = await periodsRoute.POST(
          new Request("http://localhost/api/v1/payroll/periods", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": "period-key-1",
              "x-request-id": "req_period_route",
            },
            body: JSON.stringify({
              companyId: companyAId,
              periodMonth: "2026-09",
            }),
          }),
        );
        expect(withKey.status).toBe(201);
        expect(withKey.headers.get("x-request-id")).toBe("req_period_route");
        const withKeyBody = (await withKey.json()) as {
          data: { period: { periodMonth: string; status: string } };
        };
        expect(withKeyBody.data.period.periodMonth).toBe("2026-09");
        expect(withKeyBody.data.period.status).toBe("OPEN");
        expect(routeState.idempotencyCalls[0]).toMatchObject({
          scopeKey: "POST /api/v1/payroll/periods",
          key: "period-key-1",
        });

        const viaBodyKey = await periodsRoute.POST(
          new Request("http://localhost/api/v1/payroll/periods", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              client_request_id: "period-key-2",
              companyId: companyAId,
              periodMonth: "2026-10",
            }),
          }),
        );
        expect(viaBodyKey.status).toBe(201);
        expect(
          routeState.idempotencyCalls.some(
            (call) => call.key === "period-key-2",
          ),
        ).toBe(true);

        routeState.actor = null;
        const unauthorized = await periodsRoute.GET(
          new Request("http://localhost/api/v1/payroll/periods"),
        );
        expect(unauthorized.status).toBe(401);
        const unauthorizedBody = (await unauthorized.json()) as {
          error: { code: string };
        };
        expect(unauthorizedBody.error.code).toBe("UNAUTHORIZED");

        routeState.actor = payrollActor({
          permissions: new Set(["hris.payroll.period.read"]),
        });
        const forbidden = await periodsRoute.POST(
          new Request("http://localhost/api/v1/payroll/periods", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": "period-key-3",
            },
            body: JSON.stringify({
              companyId: companyAId,
              periodMonth: "2026-11",
            }),
          }),
        );
        expect(forbidden.status).toBe(403);
        const forbiddenBody = (await forbidden.json()) as {
          error: { code: string };
        };
        expect(forbiddenBody.error.code).toBe("FORBIDDEN_SCOPE");

        routeState.actor = payrollActor();
        const listed = await periodsRoute.GET(
          new Request(
            `http://localhost/api/v1/payroll/periods?companyId=${companyAId}`,
          ),
        );
        expect(listed.status).toBe(200);
        const listBody = (await listed.json()) as {
          data: Array<{ periodMonth: string }>;
          nextCursor: string | null;
        };
        expect(Array.isArray(listBody.data)).toBe(true);
        expect(listBody).toHaveProperty("nextCursor");
      });
    },
    DB_TEST_TIMEOUT,
  );

  it(
    "calculates through the run route with the standard envelope",
    async () => {
      await withRollback(async (tx) => {
        const actor = payrollActor();
        routeState.actor = actor;
        routeState.tx = tx;
        const opened = await openPeriod(
          actor,
          { companyId: companyAId, periodMonth: "2026-12" },
          tx,
        );
        const { employee } = await seedEmployee(tx, {
          startDate: "2024-01-01",
          status: "ACTIVE",
        });
        await createCompensation(
          actor,
          {
            employeeId: employee.id,
            effectiveDate: "2024-01-01",
            baseSalary: "6000000",
            allowances: {},
          },
          tx,
        );
        await closePeriod(actor, opened.body.period.id, tx);
        const run = await createRun(
          actor,
          { periodId: opened.body.period.id },
          tx,
        );
        const runId = run.body.run.id;

        const noKey = await calculateRoute.POST(
          new Request(
            `http://localhost/api/v1/payroll/runs/${runId}/calculate`,
            { method: "POST" },
          ),
          { params: Promise.resolve({ runId }) },
        );
        expect(noKey.status).toBe(422);

        const calculated = await calculateRoute.POST(
          new Request(
            `http://localhost/api/v1/payroll/runs/${runId}/calculate`,
            {
              method: "POST",
              headers: {
                "idempotency-key": "calc-key-1",
                "x-request-id": "req_calc_route",
              },
            },
          ),
          { params: Promise.resolve({ runId }) },
        );
        expect(calculated.status).toBe(200);
        expect(calculated.headers.get("x-request-id")).toBe("req_calc_route");
        const body = (await calculated.json()) as {
          data: {
            run: { status: string; totalGross: string | null };
            totals: { employeeCount: number };
            itemCount: number;
          };
        };
        expect(body.data.run.status).toBe("REVIEW");
        expect(body.data.totals.employeeCount).toBe(1);
        expect(body.data.itemCount).toBeGreaterThan(0);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
