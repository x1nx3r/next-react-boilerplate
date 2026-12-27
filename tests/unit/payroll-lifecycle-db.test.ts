import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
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
import * as adjustmentsRoute from "@/app/api/v1/payroll/runs/[runId]/adjustments/route";
import * as finalizeRoute from "@/app/api/v1/payroll/runs/[runId]/finalize/route";
import * as monthlyValueRoute from "@/app/api/v1/payroll/monthly-value/route";
import * as payslipsRoute from "@/app/api/v1/payroll/payslips/route";
import * as varianceRoute from "@/app/api/v1/payroll/runs/[runId]/variance/route";
import * as verifyRoute from "@/app/api/v1/payroll/runs/[runId]/verify/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { getStorage } from "@/lib/documents/storage";
import { getPlatformPrisma } from "@/lib/platform/db";
import { DomainError } from "@/lib/platform/errors";
import { createAdjustment, listAdjustments } from "@/lib/payroll/adjustments";
import { getMonthlyValue } from "@/lib/payroll/monthly-values";
import {
  approveRun,
  financeSignOff,
  finalizeRun,
  recordPayout,
  verifyRun,
} from "@/lib/payroll/lifecycle";
import { closePeriod, openPeriod } from "@/lib/payroll/periods";
import { createCompensation } from "@/lib/payroll/compensations";
import { calculateRun, createRun } from "@/lib/payroll/runs";
import type {
  ApproveRunInput,
  FinanceSignOffInput,
  RecordPayoutInput,
  VerifyRunInput,
} from "@/lib/payroll/schemas";
import { getPayslip, listPayslips } from "@/lib/payroll/payslips";
import { upsertSalaryComponent } from "@/lib/payroll/salary-components";
import { getRunVariance } from "@/lib/payroll/variance";
import { act } from "@/lib/workflow/engine";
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
const uploadDir = mkdtempSync(path.join(tmpdir(), "payroll-lifecycle-"));
process.env.UPLOAD_DIR = uploadDir;
const DB_TEST_TIMEOUT = 30_000;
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
    await prisma.$transaction(
      async (tx) => {
        result = await fn(tx);
        throw new RollbackSignal();
      },
      { timeout: DB_TEST_TIMEOUT },
    );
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
const EXECUTE_PERMISSIONS = [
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
const VERIFY_PERMISSIONS = [
  "hris.payroll.run.read",
  "hris.payroll.run.verify",
  "hris.salary.view",
];
const APPROVE_FINALIZE_PERMISSIONS = [
  "hris.payroll.run.read",
  "hris.payroll.run.approve",
  "hris.payroll.finalize",
  "hris.salary.view",
];
const FINANCE_PERMISSIONS = [
  "hris.payroll.run.read",
  "hris.payroll.finance.signoff",
  "hris.payroll.paid",
  "hris.payroll.payslip.read",
  "hris.salary.view",
];
const ADJUSTER_PERMISSIONS = [
  "hris.payroll.run.read",
  "hris.payroll.adjust",
  "hris.payroll.adjustment.read",
  "hris.salary.view",
];
const AUDITOR_PERMISSIONS = [
  "hris.payroll.period.read",
  "hris.payroll.component.read",
  "hris.payroll.compensation.read",
  "hris.payroll.run.read",
  "hris.payroll.adjustment.read",
  "hris.payroll.payslip.read",
  "hris.payroll.monthlyvalue.read",
];
function actorWith(
  userId: string,
  permissions: readonly string[],
  overrides: Partial<ActorContext> = {},
): ActorContext {
  return {
    userId,
    tenantId,
    companyIds: [companyAId],
    permissions: new Set(permissions),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_payroll_lifecycle_test",
    ...overrides,
  };
}
function otherTenantActor(
  userId: string,
  permissions: readonly string[],
): ActorContext {
  return actorWith(userId, permissions, {
    tenantId: otherTenantId,
    companyIds: [otherCompanyId],
    scopes: [makeScope("COMPANY", { companyId: otherCompanyId })],
  });
}
async function seedEmployee(
  tx: Prisma.TransactionClient,
  options: {
    personEmail?: string;
    startDate?: string;
    code?: string;
  } = {},
) {
  const email = options.personEmail ?? `pl-emp-${ulid()}@example.com`;
  const startDate = options.startDate ?? "2024-01-01";
  const person = await tx.person.create({
    data: {
      tenantId,
      legalName: `Payroll Lifecycle ${ulid()}`,
      personalEmail: email,
    },
  });
  const employee = await tx.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: options.code ?? `EMP-${ulid()}`,
      companyId: companyAId,
      status: "ACTIVE",
      statusEffectiveAt: d(startDate),
    },
  });
  const employment = await tx.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId: companyAId,
      startDate: d(startDate),
      status: "ACTIVE",
      statusEffectiveAt: d(startDate),
    },
  });
  return { person, employee, employment, email };
}
async function createUser(tx: Prisma.TransactionClient, email: string) {
  const user = await tx.user.create({
    data: {
      tenantId,
      name: `User ${ulid()}`,
      email,
      status: "ACTIVE",
    },
  });
  await linkUserToEmployeeByEmail(tx, {
    userId: user.id,
    tenantId,
    email,
  });
  return user;
}
type EmployeeSeed = {
  salary: string;
  allowances?: Record<string, number> | null;
  startDate?: string;
  personEmail?: string;
};
async function setupCalculatedRun(
  tx: Prisma.TransactionClient,
  options: {
    periodMonth?: string;
    employees?: EmployeeSeed[];
    creator?: ActorContext;
  } = {},
) {
  const creator =
    options.creator ?? actorWith(`creator-${ulid()}`, EXECUTE_PERMISSIONS);
  const opened = await openPeriod(
    creator,
    { companyId: companyAId, periodMonth: options.periodMonth ?? "2026-02" },
    tx,
  );
  const seeded = [];
  for (const def of options.employees ?? [
    { salary: "6000000", allowances: { transport: 500000 } },
  ]) {
    const employee = await seedEmployee(tx, {
      startDate: def.startDate,
      personEmail: def.personEmail,
    });
    await createCompensation(
      creator,
      {
        employeeId: employee.employee.id,
        effectiveDate: def.startDate ?? "2024-01-01",
        baseSalary: def.salary,
        allowances:
          def.allowances === undefined ? { transport: 500000 } : def.allowances,
      },
      tx,
    );
    seeded.push(employee);
  }
  await closePeriod(creator, opened.body.period.id, tx);
  const created = await createRun(
    creator,
    { periodId: opened.body.period.id },
    tx,
  );
  const calculated = await calculateRun(creator, created.body.run.id, tx);
  return {
    creator,
    period: opened.body.period,
    run: calculated.body.run,
    employees: seeded,
  };
}
async function driveRunToFinalized(
  tx: Prisma.TransactionClient,
  runId: string,
  options: {
    verifier?: ActorContext;
    approver?: ActorContext;
    finance?: ActorContext;
    finalizer?: ActorContext;
  } = {},
) {
  const verifier =
    options.verifier ?? actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
  const approver =
    options.approver ??
    actorWith(`approver-${ulid()}`, APPROVE_FINALIZE_PERMISSIONS);
  const finance =
    options.finance ?? actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);
  const finalizer =
    options.finalizer ??
    actorWith(`finalizer-${ulid()}`, [
      "hris.payroll.run.read",
      "hris.payroll.finalize",
      "hris.salary.view",
    ]);
  const beforeVerify = await tx.payrollRun.findUniqueOrThrow({
    where: { id: runId },
  });
  const verified = await verifyRun(
    verifier,
    runId,
    { notes: "reviewed", expectedVersion: beforeVerify.version },
    tx,
  );
  const approved = await approveRun(
    approver,
    runId,
    { expectedVersion: verified.body.run.version },
    tx,
  );
  await financeSignOff(
    finance,
    runId,
    { expectedVersion: approved.body.run.version },
    tx,
  );
  const runBeforeFinalize = await tx.payrollRun.findUniqueOrThrow({
    where: { id: runId },
  });
  const finalized = await finalizeRun(
    finalizer,
    runId,
    { expectedVersion: runBeforeFinalize.version },
    tx,
  );
  return {
    verifier,
    approver,
    finance,
    finalizer,
    finalizedRun: finalized.body.run,
    payslips: finalized.body.payslips as Array<{
      id: string;
      employeeId: string;
      gross: Prisma.Decimal;
      net: Prisma.Decimal;
      deductions: Prisma.JsonValue;
      payslipNumber: string | null;
      status: string;
      documentId: string | null;
      issuedAt: Date | null;
    }>,
  };
}
async function createAdjustmentWorkflow(tx: Prisma.TransactionClient) {
  const role = await tx.role.create({
    data: {
      tenantId,
      code: `ADJ-ROLE-${ulid()}`,
      name: "Adjustment approver",
      kind: "TENANT",
    },
  });
  const approverUser = await createUser(
    tx,
    `adj-approver-${ulid()}@example.com`,
  );
  await tx.userRole.create({
    data: {
      userId: approverUser.id,
      roleId: role.id,
      companyId: companyAId,
      effectiveFrom: PAST,
      effectiveTo: null,
    },
  });
  await tx.workflowDefinition.create({
    data: {
      tenantId,
      type: "PAYROLL_ADJUSTMENT",
      version: 1,
      active: true,
      config: {
        steps: [
          {
            key: "approver",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: role.code,
            slaHours: 48,
          },
        ],
        allowSelfApproval: false,
      },
    },
  });
  return {
    role,
    approverUser,
    approverActor: actorWith(approverUser.id, []),
  };
}
beforeAll(async () => {
  stcAuditBaseline = await seededAuditCount("STC");
  tcnAuditBaseline = await seededAuditCount("TCN");
  const group = await prisma.group.create({
    data: { code: `TEST-PAYL-GROUP-${runMarker}`, name: "Payroll lifecycle" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-PAYL-TENANT-${runMarker}`,
      name: "Payroll lifecycle tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const otherTenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-PAYL-OTHER-${runMarker}`,
      name: "Payroll lifecycle other tenant",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  otherTenantId = otherTenant.id;
  const companyA = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `PLA-${runMarker}`,
      name: "Payroll Lifecycle Company A",
    },
  });
  companyAId = companyA.id;
  const companyB = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `PLB-${runMarker}`,
      name: "Payroll Lifecycle Company B",
    },
  });
  companyBId = companyB.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `PLO-${runMarker}`,
      name: "Payroll Lifecycle Other Company",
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
  rmSync(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});
describe("payroll run verification, finalize and payout", () => {
  it("runs the happy path with SoD actors, payslips, audit redaction, events and payout", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
        employees: [
          { salary: "6000000", allowances: { transport: 500000 } },
          { salary: "5000000", allowances: { transport: 500000 } },
        ],
      });
      const verifier = actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
      const approver = actorWith(
        `approver-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finance = actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);
      const finalizer = actorWith(`finalizer-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.payroll.finalize",
        "hris.salary.view",
      ]);

      const verified = await verifyRun(
        verifier,
        setup.run.id,
        { notes: "checked", expectedVersion: setup.run.version },
        tx,
      );
      expect(verified.body.run.status).toBe("VERIFIED");
      expect(verified.body.run.verifiedBy).toBe(verifier.userId);
      const approved = await approveRun(
        approver,
        setup.run.id,
        {
          expectedVersion: verified.body.run.version,
        },
        tx,
      );
      expect(approved.body.run.status).toBe("APPROVED");
      expect(approved.body.run.approvedBy).toBe(approver.userId);

      const currentBeforeSignOff = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const missingSignOff = await captureDomainError(
        finalizeRun(
          finalizer,
          setup.run.id,
          { expectedVersion: currentBeforeSignOff.version },
          tx,
        ),
      );
      expect(missingSignOff.code).toBe("FINANCE_APPROVAL_REQUIRED");
      expect(missingSignOff.httpStatus).toBe(422);

      const signed = await financeSignOff(
        finance,
        setup.run.id,
        { expectedVersion: approved.body.run.version },
        tx,
      );
      expect(signed.body.run.financeSignOffAt).not.toBeNull();
      expect(signed.body.run.financeSignOffBy).toBe(finance.userId);

      const stale = await captureDomainError(
        finalizeRun(
          finalizer,
          setup.run.id,
          { expectedVersion: signed.body.run.version - 1 },
          tx,
        ),
      );
      expect(stale.code).toBe("CONFLICT_STATE");
      expect(stale.httpStatus).toBe(409);

      const finalized = await finalizeRun(
        finalizer,
        setup.run.id,
        { expectedVersion: signed.body.run.version },
        tx,
      );
      expect(finalized.body.run.status).toBe("FINALIZED");
      expect(finalized.body.run.finalizedBy).toBe(finalizer.userId);
      expect(finalized.body.payslipCount).toBe(2);
      expect(finalized.body.payslips).toHaveLength(2);
      const payslips = finalized.body.payslips as Array<{
        id: string;
        employeeId: string;
        gross: Prisma.Decimal;
        net: Prisma.Decimal;
        deductions: Prisma.JsonValue;
        payslipNumber: string | null;
        status: string;
        documentId: string | null;
        issuedAt: Date | null;
      }>;
      for (const payslip of payslips) {
        expect(payslip.status).toBe("ISSUED");
        expect(payslip.issuedAt).not.toBeNull();
        expect(payslip.payslipNumber).toMatch(/^PS-202602-\d{5}$/);
        expect(payslip.documentId).not.toBeNull();
      }
      expect(
        payslips.map((payslip) => payslip.gross.toFixed(2)).sort(),
      ).toEqual(["5500000.00", "6500000.00"]);
      const items = await tx.payrollItem.findMany({
        where: { tenantId, runId: setup.run.id },
      });
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((item) => item.status === "FROZEN")).toBe(true);
      const documents = await tx.document.findMany({
        where: { tenantId, entityType: "EMPLOYEE" },
        include: { documentType: true, currentVersion: true },
      });
      expect(
        documents.filter(
          (document) => document.documentType.code === "PAYSLIP",
        ),
      ).toHaveLength(2);
      expect(
        documents.every(
          (document) =>
            document.currentVersionId !== null &&
            document.currentVersion?.mimeType === "text/html",
        ),
      ).toBe(true);
      const finalizeAudit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "PAYROLL_RUN_FINALIZED" },
      });
      expect(finalizeAudit).not.toBeNull();
      expect(
        (finalizeAudit?.after as Record<string, unknown>)?.totalGross,
      ).toBe("[REDACTED]");
      expect((finalizeAudit?.after as Record<string, unknown>)?.totalNet).toBe(
        "[REDACTED]",
      );
      const finalizeEvent = await tx.domainEvent.findFirst({
        where: { tenantId, eventType: "payroll.finalized" },
      });
      expect(finalizeEvent?.aggregateId).toBe(setup.run.id);
      expect(
        (finalizeEvent?.payload as Record<string, unknown>)?.payslipCount,
      ).toBe(2);
      const totalNet = finalized.body.run.totalNet?.toFixed(2) as string;

      const mismatch = await captureDomainError(
        recordPayout(
          finance,
          setup.run.id,
          {
            paidAmount: "1.00",
            paymentRef: "PAY-BAD",
            expectedVersion: finalized.body.run.version,
          },
          tx,
        ),
      );
      expect(mismatch.code).toBe("AMOUNT_MISMATCH");
      expect(mismatch.httpStatus).toBe(422);
      const failedMismatch = await captureDomainError(
        recordPayout(
          finance,
          setup.run.id,
          {
            paidAmount: "1.00",
            paymentRef: "PAY-FAILED-MISMATCH",
            attemptStatus: "FAILED",
            expectedVersion: finalized.body.run.version,
            reason: "wrong transfer amount",
          },
          tx,
        ),
      );
      expect(failedMismatch.code).toBe("AMOUNT_MISMATCH");
      expect(failedMismatch.httpStatus).toBe(422);
      expect(
        await tx.paymentAttempt.count({
          where: { tenantId, runId: setup.run.id },
        }),
      ).toBe(0);

      const failed = await recordPayout(
        finance,
        setup.run.id,
        {
          paidAmount: totalNet,
          paymentRef: "PAY-FAILED",
          attemptStatus: "FAILED",
          expectedVersion: finalized.body.run.version,
          reason: "bank rejected",
        },
        tx,
      );
      expect(failed.body.run.status).toBe("FINALIZED");
      expect((failed.body.paymentAttempt as { status: string }).status).toBe(
        "FAILED",
      );
      expect(
        await tx.payslip.count({
          where: { tenantId, runId: setup.run.id, status: "ISSUED" },
        }),
      ).toBe(2);
      expect(
        await tx.domainEvent.count({
          where: { tenantId, eventType: "payroll.payment.recorded" },
        }),
      ).toBe(0);

      const paid = await recordPayout(
        finance,
        setup.run.id,
        {
          paidAmount: totalNet,
          paymentRef: "PAY-OK",
          expectedVersion: finalized.body.run.version,
        },
        tx,
      );
      expect(paid.body.run.status).toBe("PAID");
      expect(paid.body.run.paidAt).not.toBeNull();
      expect(paid.body.payslipsUpdated).toBe(2);
      expect((paid.body.paymentAttempt as { status: string }).status).toBe(
        "SUCCEEDED",
      );
      expect(
        await tx.payslip.count({
          where: { tenantId, runId: setup.run.id, status: "PAID" },
        }),
      ).toBe(2);
      const paymentEvent = await tx.domainEvent.findFirst({
        where: { tenantId, eventType: "payroll.payment.recorded" },
      });
      expect(paymentEvent?.aggregateId).toBe(setup.run.id);
      const paidAudit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "PAYROLL_RUN_PAID" },
      });
      expect((paidAudit?.after as Record<string, unknown>)?.amount).toBe(
        "[REDACTED]",
      );
      const actions = (
        await tx.auditEvent.findMany({
          where: { tenantId },
          select: { action: true },
        })
      ).map((row) => row.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          "PAYROLL_RUN_VERIFIED",
          "PAYROLL_RUN_APPROVED",
          "FINANCE_SIGN_OFF",
          "PAYROLL_RUN_FINALIZED",
          "PAYROLL_RUN_PAID",
        ]),
      );
    });
  });
  it("enforces separation of duties, state guards and self-approval", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
      });
      const dual = actorWith(`dual-${ulid()}`, [
        ...VERIFY_PERMISSIONS,
        "hris.payroll.run.approve",
        "hris.payroll.finalize",
      ]);
      const badApproveBeforeVerify = await captureDomainError(
        approveRun(
          dual,
          setup.run.id,
          { expectedVersion: setup.run.version },
          tx,
        ),
      );
      expect(badApproveBeforeVerify.code).toBe("CONFLICT_STATE");

      await verifyRun(
        dual,
        setup.run.id,
        { expectedVersion: setup.run.version },
        tx,
      );
      const afterVerify = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const doubleVerify = await captureDomainError(
        verifyRun(
          dual,
          setup.run.id,
          { expectedVersion: afterVerify.version },
          tx,
        ),
      );
      expect(doubleVerify.code).toBe("CONFLICT_STATE");
      const sameVerifierApprove = await captureDomainError(
        approveRun(
          dual,
          setup.run.id,
          { expectedVersion: afterVerify.version },
          tx,
        ),
      );
      expect(sameVerifierApprove.code).toBe("SEPARATION_OF_DUTIES_VIOLATION");
      expect(sameVerifierApprove.httpStatus).toBe(422);

      const approver = actorWith(`approver-${ulid()}`, [
        ...APPROVE_FINALIZE_PERMISSIONS,
        "hris.payroll.finance.signoff",
      ]);
      await approveRun(
        approver,
        setup.run.id,
        { expectedVersion: afterVerify.version },
        tx,
      );
      const afterApprove = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const approverSignOff = await captureDomainError(
        financeSignOff(
          approver,
          setup.run.id,
          { expectedVersion: afterApprove.version },
          tx,
        ),
      );
      expect(approverSignOff.code).toBe("SEPARATION_OF_DUTIES_VIOLATION");

      const finance = actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);
      await financeSignOff(
        finance,
        setup.run.id,
        { expectedVersion: afterApprove.version },
        tx,
      );
      const runAfterSignOff = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const verifierFinalize = await captureDomainError(
        finalizeRun(
          dual,
          setup.run.id,
          { expectedVersion: runAfterSignOff.version },
          tx,
        ),
      );
      expect(verifierFinalize.code).toBe("SEPARATION_OF_DUTIES_VIOLATION");
      const approverFinalize = await captureDomainError(
        finalizeRun(
          approver,
          setup.run.id,
          { expectedVersion: runAfterSignOff.version },
          tx,
        ),
      );
      expect(approverFinalize.code).toBe("SEPARATION_OF_DUTIES_VIOLATION");
      const financeFinalizer = actorWith(finance.userId, [
        ...FINANCE_PERMISSIONS,
        "hris.payroll.finalize",
      ]);
      const financeFinalize = await captureDomainError(
        finalizeRun(
          financeFinalizer,
          setup.run.id,
          { expectedVersion: runAfterSignOff.version },
          tx,
        ),
      );
      expect(financeFinalize.code).toBe("SEPARATION_OF_DUTIES_VIOLATION");

      const creatorOwner = actorWith(`owner-creator-${ulid()}`, [
        ...EXECUTE_PERMISSIONS,
        ...VERIFY_PERMISSIONS,
        ...APPROVE_FINALIZE_PERMISSIONS,
        "hris.payroll.finance.signoff",
        "hris.payroll.paid",
      ]);
      const second = await setupCalculatedRun(tx, {
        periodMonth: "2026-03",
        creator: creatorOwner,
      });
      await verifyRun(
        actorWith(`verifier2-${ulid()}`, VERIFY_PERMISSIONS),
        second.run.id,
        { expectedVersion: second.run.version },
        tx,
      );
      const secondAfterVerify = await tx.payrollRun.findUniqueOrThrow({
        where: { id: second.run.id },
      });
      const selfApproval = await captureDomainError(
        approveRun(
          creatorOwner,
          second.run.id,
          { expectedVersion: secondAfterVerify.version },
          tx,
        ),
      );
      expect(selfApproval.code).toBe("SELF_APPROVAL_FORBIDDEN");
      expect(selfApproval.httpStatus).toBe(403);

      const otherTenant = otherTenantActor(
        `other-${ulid()}`,
        PAYSLIP_LIKE_PERMISSIONS(),
      );
      const crossTenant = await captureDomainError(
        verifyRun(
          otherTenant,
          setup.run.id,
          { expectedVersion: setup.run.version },
          tx,
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
    });
  });
  it("enforces optimistic expectedVersion on verify, approve and finance sign-off", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-04",
      });
      const before = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const verifier = actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
      const approver = actorWith(
        `approver-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finance = actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);

      const staleVerify = await captureDomainError(
        verifyRun(
          verifier,
          setup.run.id,
          { expectedVersion: before.version + 1 },
          tx,
        ),
      );
      expect(staleVerify.code).toBe("CONFLICT_STATE");
      expect(staleVerify.httpStatus).toBe(409);
      expect(staleVerify.fields?.expectedVersion).toBe("stale_version");
      const afterStaleVerify = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(afterStaleVerify.status).toBe("REVIEW");
      expect(afterStaleVerify.version).toBe(before.version);
      expect(afterStaleVerify.verifiedBy).toBeNull();

      const verified = await verifyRun(
        verifier,
        setup.run.id,
        { expectedVersion: before.version },
        tx,
      );
      expect(verified.body.run.status).toBe("VERIFIED");
      expect(verified.body.run.version).toBe(before.version + 1);

      const staleApprove = await captureDomainError(
        approveRun(
          approver,
          setup.run.id,
          { expectedVersion: before.version },
          tx,
        ),
      );
      expect(staleApprove.code).toBe("CONFLICT_STATE");
      expect(staleApprove.httpStatus).toBe(409);
      expect(staleApprove.fields?.expectedVersion).toBe("stale_version");
      const afterStaleApprove = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(afterStaleApprove.status).toBe("VERIFIED");
      expect(afterStaleApprove.approvedBy).toBeNull();

      const approved = await approveRun(
        approver,
        setup.run.id,
        { expectedVersion: verified.body.run.version },
        tx,
      );
      expect(approved.body.run.status).toBe("APPROVED");
      expect(approved.body.run.version).toBe(verified.body.run.version + 1);

      const staleFinance = await captureDomainError(
        financeSignOff(
          finance,
          setup.run.id,
          { expectedVersion: verified.body.run.version },
          tx,
        ),
      );
      expect(staleFinance.code).toBe("CONFLICT_STATE");
      expect(staleFinance.httpStatus).toBe(409);
      expect(staleFinance.fields?.expectedVersion).toBe("stale_version");
      const afterStaleFinance = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(afterStaleFinance.financeSignOffAt).toBeNull();
      expect(afterStaleFinance.financeSignOffBy).toBeNull();

      const signed = await financeSignOff(
        finance,
        setup.run.id,
        { expectedVersion: approved.body.run.version },
        tx,
      );
      expect(signed.body.run.financeSignOffAt).not.toBeNull();
      expect(signed.body.run.financeSignOffBy).toBe(finance.userId);
    });
  });

  it("rejects verify, approve and finance sign-off when expectedVersion is missing", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-05",
      });
      const before = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const verifier = actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
      const approver = actorWith(
        `approver-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finance = actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);
      const missingVerify = await captureDomainError(
        verifyRun(verifier, setup.run.id, {} as unknown as VerifyRunInput, tx),
      );
      expect(missingVerify.code).toBe("VALIDATION_FAILED");
      expect(missingVerify.httpStatus).toBe(422);
      expect(missingVerify.fields?.expectedVersion).toBeTruthy();
      const missingApprove = await captureDomainError(
        approveRun(
          approver,
          setup.run.id,
          {} as unknown as ApproveRunInput,
          tx,
        ),
      );
      expect(missingApprove.code).toBe("VALIDATION_FAILED");
      expect(missingApprove.httpStatus).toBe(422);
      expect(missingApprove.fields?.expectedVersion).toBeTruthy();
      const missingFinance = await captureDomainError(
        financeSignOff(
          finance,
          setup.run.id,
          {} as unknown as FinanceSignOffInput,
          tx,
        ),
      );
      expect(missingFinance.code).toBe("VALIDATION_FAILED");
      expect(missingFinance.httpStatus).toBe(422);
      expect(missingFinance.fields?.expectedVersion).toBeTruthy();
      const after = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(after.status).toBe("REVIEW");
      expect(after.version).toBe(before.version);
      expect(after.verifiedBy).toBeNull();
    });
  });
  it("checks finalizeRun expectedVersion before state, finance and SoD guards", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-06",
      });
      const verifier = actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
      const approver = actorWith(
        `approver-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finalizer = actorWith(`finalizer-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.payroll.finalize",
        "hris.salary.view",
      ]);
      const before = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const staleReview = await captureDomainError(
        finalizeRun(
          finalizer,
          setup.run.id,
          { expectedVersion: before.version + 1 },
          tx,
        ),
      );
      expect(staleReview.code).toBe("CONFLICT_STATE");
      expect(staleReview.httpStatus).toBe(409);
      expect(staleReview.fields?.expectedVersion).toBe("stale_version");
      let current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(current.status).toBe("REVIEW");
      expect(current.version).toBe(before.version);

      const verified = await verifyRun(
        verifier,
        setup.run.id,
        { expectedVersion: before.version },
        tx,
      );
      await approveRun(
        approver,
        setup.run.id,
        { expectedVersion: verified.body.run.version },
        tx,
      );
      const approved = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(approved.status).toBe("APPROVED");
      expect(approved.financeSignOffAt).toBeNull();

      const staleApproved = await captureDomainError(
        finalizeRun(
          finalizer,
          setup.run.id,
          { expectedVersion: before.version },
          tx,
        ),
      );
      expect(staleApproved.code).toBe("CONFLICT_STATE");
      expect(staleApproved.httpStatus).toBe(409);
      expect(staleApproved.fields?.expectedVersion).toBe("stale_version");
      current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(current.status).toBe("APPROVED");
      expect(current.version).toBe(approved.version);
      expect(current.financeSignOffAt).toBeNull();

      const currentVersionUnsigned = await captureDomainError(
        finalizeRun(
          finalizer,
          setup.run.id,
          { expectedVersion: approved.version },
          tx,
        ),
      );
      expect(currentVersionUnsigned.code).toBe("FINANCE_APPROVAL_REQUIRED");
      expect(currentVersionUnsigned.httpStatus).toBe(422);
    });
  });

  it("requires recordPayout expectedVersion and checks it before the FINALIZED guard", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-07",
      });
      const verifier = actorWith(`verifier-${ulid()}`, VERIFY_PERMISSIONS);
      const approver = actorWith(
        `approver-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finance = actorWith(`finance-${ulid()}`, FINANCE_PERMISSIONS);
      const finalizer = actorWith(`finalizer-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.payroll.finalize",
        "hris.salary.view",
      ]);
      const verified = await verifyRun(
        verifier,
        setup.run.id,
        { expectedVersion: setup.run.version },
        tx,
      );
      await approveRun(
        approver,
        setup.run.id,
        { expectedVersion: verified.body.run.version },
        tx,
      );
      const approved = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(approved.status).toBe("APPROVED");
      const amount = approved.totalNet?.toFixed(2) ?? "0.00";
      const staleApproved = await captureDomainError(
        recordPayout(
          finance,
          setup.run.id,
          {
            paidAmount: amount,
            paymentRef: "PAY-STALE-APPROVED",
            expectedVersion: approved.version - 1,
          },
          tx,
        ),
      );
      expect(staleApproved.code).toBe("CONFLICT_STATE");
      expect(staleApproved.httpStatus).toBe(409);
      expect(staleApproved.fields?.expectedVersion).toBe("stale_version");
      let current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(current.status).toBe("APPROVED");
      expect(current.version).toBe(approved.version);

      const signed = await financeSignOff(
        finance,
        setup.run.id,
        { expectedVersion: approved.version },
        tx,
      );
      const finalized = await finalizeRun(
        finalizer,
        setup.run.id,
        { expectedVersion: signed.body.run.version },
        tx,
      );
      const finalizedRun = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(finalized.body.run.status).toBe("FINALIZED");
      expect(finalizedRun.status).toBe("FINALIZED");

      const missing = await captureDomainError(
        recordPayout(
          finance,
          setup.run.id,
          {
            paidAmount: finalizedRun.totalNet?.toFixed(2) ?? "0.00",
            paymentRef: "PAY-MISSING-VERSION",
          } as unknown as RecordPayoutInput,
          tx,
        ),
      );
      expect(missing.code).toBe("VALIDATION_FAILED");
      expect(missing.httpStatus).toBe(422);
      expect(missing.fields?.expectedVersion).toBeTruthy();
      current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(current.status).toBe("FINALIZED");
      expect(current.version).toBe(finalizedRun.version);
      expect(
        await tx.paymentAttempt.count({
          where: { tenantId, runId: setup.run.id },
        }),
      ).toBe(0);

      const staleFinalized = await captureDomainError(
        recordPayout(
          finance,
          setup.run.id,
          {
            paidAmount: finalizedRun.totalNet?.toFixed(2) ?? "0.00",
            paymentRef: "PAY-STALE-FINALIZED",
            expectedVersion: finalizedRun.version + 1,
          },
          tx,
        ),
      );
      expect(staleFinalized.code).toBe("CONFLICT_STATE");
      expect(staleFinalized.httpStatus).toBe(409);
      expect(staleFinalized.fields?.expectedVersion).toBe("stale_version");
      current = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(current.status).toBe("FINALIZED");
      expect(current.version).toBe(finalizedRun.version);
    });
  });
});
const PAYSLIP_LIKE_PERMISSIONS = () => [...VERIFY_PERMISSIONS];
describe("payroll post-final adjustments", () => {
  it("creates an adjustment through workflow approval without mutating the original payslip", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
        employees: [
          { salary: "6000000", allowances: { transport: 500000 } },
          { salary: "5000000", allowances: null },
        ],
      });
      const workflow = await createAdjustmentWorkflow(tx);
      const { finalizedRun, payslips } = await driveRunToFinalized(
        tx,
        setup.run.id,
      );
      const employeeA = setup.employees[0];
      const employeeB = setup.employees[1];
      if (!employeeA || !employeeB) throw new Error("employees missing");
      const originalPayslip = payslips.find(
        (payslip) => payslip.employeeId === employeeA.employee.id,
      );
      if (!originalPayslip) throw new Error("payslip missing");
      const originalItems = await tx.payrollItem.findMany({
        where: { tenantId, runId: setup.run.id },
        orderBy: { id: "asc" },
      });
      const adjuster = actorWith(`adjuster-${ulid()}`, ADJUSTER_PERMISSIONS);
      const created = await createAdjustment(
        adjuster,
        setup.run.id,
        {
          employeeId: employeeA.employee.id,
          adjustmentType: "EARNING",
          amount: "500000",
          reason: "Backpay correction",
          expectedVersion: finalizedRun.version,
        },
        tx,
      );
      expect(created.status).toBe(201);
      const adjustment = created.body.adjustment;
      expect(adjustment.status).toBe("PENDING_APPROVAL");
      expect(adjustment.workflowInstanceId).not.toBeNull();
      const workflowInstance = created.body.workflow as {
        id: string;
        status: string;
      };
      expect(workflowInstance.status).toBe("IN_REVIEW");
      const runAfterCreate = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(runAfterCreate.version).toBe(finalizedRun.version + 1);

      const duplicate = await captureDomainError(
        createAdjustment(
          adjuster,
          setup.run.id,
          {
            employeeId: employeeA.employee.id,
            adjustmentType: "DEDUCTION",
            amount: "100000",
            reason: "Second open adjustment",
            expectedVersion: runAfterCreate.version,
          },
          tx,
        ),
      );
      expect(duplicate.code).toBe("ADJUSTMENT_ALREADY_EXISTS");
      expect(duplicate.httpStatus).toBe(409);

      const stale = await captureDomainError(
        createAdjustment(
          adjuster,
          setup.run.id,
          {
            employeeId: employeeB.employee.id,
            adjustmentType: "EARNING",
            amount: "100000",
            reason: "Stale version",
            expectedVersion: finalizedRun.version,
          },
          tx,
        ),
      );
      expect(stale.code).toBe("CONFLICT_STATE");
      expect(stale.httpStatus).toBe(409);

      const stalePayout = await captureDomainError(
        recordPayout(
          actorWith(`finance2-${ulid()}`, FINANCE_PERMISSIONS),
          setup.run.id,
          {
            paidAmount: finalizedRun.totalNet?.toFixed(2) as string,
            paymentRef: "PAY-STALE",
            expectedVersion: finalizedRun.version,
          },
          tx,
        ),
      );
      expect(stalePayout.code).toBe("CONFLICT_STATE");

      const task = await tx.workflowTask.findFirstOrThrow({
        where: { instanceId: workflowInstance.id, status: "PENDING" },
      });
      expect(task.assigneeUserId).toBe(workflow.approverUser.id);
      const acted = await act(
        workflow.approverActor,
        task.id,
        "APPROVE",
        "approved",
        { tx },
      );
      expect(acted.status).toBe("COMPLETED");

      const applied = await tx.payrollAdjustment.findUniqueOrThrow({
        where: { id: adjustment.id },
      });
      expect(applied.status).toBe("APPLIED");
      expect(applied.appliedAt).not.toBeNull();
      expect(applied.documentId).not.toBeNull();
      const unaffected = await tx.payslip.findUniqueOrThrow({
        where: { id: originalPayslip.id },
      });
      expect(unaffected.gross.toFixed(2)).toBe(
        originalPayslip.gross.toFixed(2),
      );
      expect(unaffected.net.toFixed(2)).toBe(originalPayslip.net.toFixed(2));
      expect(unaffected.deductions).toEqual(originalPayslip.deductions);
      expect(unaffected.status).toBe("ISSUED");
      expect(unaffected.documentId).toBe(originalPayslip.documentId);
      expect(
        await tx.payslip.count({
          where: { tenantId, runId: setup.run.id },
        }),
      ).toBe(2);
      const runAfterApply = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      expect(runAfterApply.version).toBe(runAfterCreate.version + 1);
      expect(runAfterApply.totalGross?.toFixed(2)).toBe(
        finalizedRun.totalGross?.toFixed(2),
      );
      expect(runAfterApply.totalNet?.toFixed(2)).toBe(
        finalizedRun.totalNet?.toFixed(2),
      );
      const itemsAfter = await tx.payrollItem.findMany({
        where: { tenantId, runId: setup.run.id },
        orderBy: { id: "asc" },
      });
      expect(itemsAfter).toHaveLength(originalItems.length + 1);
      for (const item of originalItems) {
        const same = itemsAfter.find((row) => row.id === item.id);
        expect(same?.amount.toFixed(2)).toBe(item.amount.toFixed(2));
        expect(same?.status).toBe("FROZEN");
      }
      const deltaItem = itemsAfter.find(
        (item) => !originalItems.some((row) => row.id === item.id),
      );
      expect(deltaItem?.componentCode).toBe("ADJUSTMENT_EARNING");
      expect(deltaItem?.type).toBe("EARNING");
      expect(deltaItem?.amount.toFixed(2)).toBe("500000.00");
      expect(deltaItem?.status).toBe("FROZEN");
      expect(deltaItem?.trace).toMatchObject({
        formula: "post-final adjustment",
        result: "500000.00",
      });
      const deltaDocument = await tx.document.findUniqueOrThrow({
        where: { id: applied.documentId as string },
        include: { documentType: true },
      });
      expect(deltaDocument.documentType.code).toBe("PAYSLIP");
      expect(deltaDocument.entityId).toBe(employeeA.employee.id);
      expect(deltaDocument.title).toContain("Adjustment payslip");
      const adjustmentEvent = await tx.domainEvent.findFirst({
        where: { tenantId, eventType: "payroll.adjustment.applied" },
      });
      expect(adjustmentEvent?.aggregateId).toBe(adjustment.id);
      expect(
        (adjustmentEvent?.payload as Record<string, unknown>)?.amount,
      ).toBe("500000.00");
      const appliedAudit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "ADJUSTMENT_APPLIED" },
      });
      expect((appliedAudit?.after as Record<string, unknown>)?.amount).toBe(
        "[REDACTED]",
      );
      expect(
        await tx.auditEvent.count({
          where: { tenantId, action: "ADJUSTMENT_CREATED" },
        }),
      ).toBe(1);

      const listed = await listAdjustments(
        actorWith(`auditor-${ulid()}`, AUDITOR_PERMISSIONS),
        { runId: setup.run.id },
        tx,
      );
      expect(listed.data).toHaveLength(1);
      expect((listed.data[0] as { amount: unknown }).amount).toBeNull();
      expect(
        (listed.data[0] as { maskedFields?: string[] }).maskedFields,
      ).toEqual(["amount"]);
    });
  });
  it("rejects adjustments on non-final runs and employees outside the run", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
      });
      const adjuster = actorWith(`adjuster-${ulid()}`, ADJUSTER_PERMISSIONS);
      const run = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const notFinalized = await captureDomainError(
        createAdjustment(
          adjuster,
          setup.run.id,
          {
            employeeId: setup.employees[0]!.employee.id,
            adjustmentType: "EARNING",
            amount: "100000",
            reason: "Too early",
            expectedVersion: run.version,
          },
          tx,
        ),
      );
      expect(notFinalized.code).toBe("CONFLICT_STATE");

      const { finalizedRun } = await driveRunToFinalized(tx, setup.run.id);
      const outsider = await seedEmployee(tx, {});
      const notInRun = await captureDomainError(
        createAdjustment(
          adjuster,
          setup.run.id,
          {
            employeeId: outsider.employee.id,
            adjustmentType: "EARNING",
            amount: "100000",
            reason: "Not in run",
            expectedVersion: finalizedRun.version,
          },
          tx,
        ),
      );
      expect(notInRun.code).toBe("VALIDATION_FAILED");
      expect(notInRun.fields?.employeeId).toBe("not_in_run");
      const zeroAmount = await captureDomainError(
        createAdjustment(
          adjuster,
          setup.run.id,
          {
            employeeId: setup.employees[0]!.employee.id,
            adjustmentType: "EARNING",
            amount: "0",
            reason: "Zero",
            expectedVersion: finalizedRun.version,
          },
          tx,
        ),
      );
      expect(zeroAmount.code).toBe("VALIDATION_FAILED");
    });
  });
  it("marks a rejected adjustment REJECTED so the run+employee slot can be retried", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
      });
      const workflow = await createAdjustmentWorkflow(tx);
      const { finalizedRun } = await driveRunToFinalized(tx, setup.run.id);
      const adjuster = actorWith(`adjuster-${ulid()}`, ADJUSTER_PERMISSIONS);
      const created = await createAdjustment(
        adjuster,
        setup.run.id,
        {
          employeeId: setup.employees[0]!.employee.id,
          adjustmentType: "EARNING",
          amount: "250000",
          reason: "Reject me",
          expectedVersion: finalizedRun.version,
        },
        tx,
      );
      const instance = created.body.workflow as { id: string; status: string };
      const task = await tx.workflowTask.findFirstOrThrow({
        where: { instanceId: instance.id, status: "PENDING" },
      });
      const rejected = await act(
        workflow.approverActor,
        task.id,
        "REJECT",
        "not valid",
        { tx },
      );
      expect(rejected.status).toBe("REJECTED");
      const adjustmentAfterReject =
        await tx.payrollAdjustment.findUniqueOrThrow({
          where: { id: created.body.adjustment.id },
        });
      expect(adjustmentAfterReject.status).toBe("REJECTED");
      expect(
        await tx.auditEvent.count({
          where: { tenantId, action: "ADJUSTMENT_REJECTED" },
        }),
      ).toBe(1);
      const runAfterReject = await tx.payrollRun.findUniqueOrThrow({
        where: { id: setup.run.id },
      });
      const retry = await createAdjustment(
        adjuster,
        setup.run.id,
        {
          employeeId: setup.employees[0]!.employee.id,
          adjustmentType: "EARNING",
          amount: "250000",
          reason: "Retry after reject",
          expectedVersion: runAfterReject.version,
        },
        tx,
      );
      expect(retry.status).toBe(201);
      expect(retry.body.adjustment.status).toBe("PENDING_APPROVAL");
      expect(retry.body.adjustment.id).not.toBe(created.body.adjustment.id);
    });
  });
  it("renders a deduction adjustment payslip whose gross minus deductions equals net", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
        employees: [{ salary: "6000000", allowances: { transport: 500000 } }],
      });
      const workflow = await createAdjustmentWorkflow(tx);
      const { finalizedRun, payslips } = await driveRunToFinalized(
        tx,
        setup.run.id,
      );
      const original = payslips[0]!;
      expect(original.gross.toFixed(2)).toBe("6500000.00");
      expect(original.net.toFixed(2)).toBe("6130000.00");
      expect(original.gross.minus(original.net).toFixed(2)).toBe("370000.00");
      const adjuster = actorWith(`adjuster-${ulid()}`, ADJUSTER_PERMISSIONS);
      const created = await createAdjustment(
        adjuster,
        setup.run.id,
        {
          employeeId: setup.employees[0]!.employee.id,
          adjustmentType: "DEDUCTION",
          amount: "200000",
          reason: "Overpayment recovery",
          expectedVersion: finalizedRun.version,
        },
        tx,
      );
      const instance = created.body.workflow as { id: string };
      const task = await tx.workflowTask.findFirstOrThrow({
        where: { instanceId: instance.id, status: "PENDING" },
      });
      const acted = await act(
        workflow.approverActor,
        task.id,
        "APPROVE",
        "approved",
        { tx },
      );
      expect(acted.status).toBe("COMPLETED");
      const applied = await tx.payrollAdjustment.findUniqueOrThrow({
        where: { id: created.body.adjustment.id },
      });
      const document = await tx.document.findUniqueOrThrow({
        where: { id: applied.documentId as string },
        include: { currentVersion: true },
      });
      const html = (
        await getStorage().get(document.currentVersion!.storageKey)
      ).toString("utf8");
      expect(html).toContain("IDR 6500000.00");
      expect(html).toContain("IDR 570000.00");
      expect(html).toContain("IDR 5930000.00");
      expect(html).not.toContain("IDR 370000.00");
      const deductionsSection = html.split("<h2>Deductions</h2>")[1] ?? "";
      expect(deductionsSection).toContain("ADJUSTMENT_DEDUCTION");
      expect(deductionsSection).toContain("200000.00");
      const earningsSection =
        html.split("<h2>Earnings</h2>")[1]?.split("<h2>Deductions</h2>")[0] ??
        "";
      expect(earningsSection).not.toContain("ADJUSTMENT_DEDUCTION");
      const originalAfter = await tx.payslip.findUniqueOrThrow({
        where: { id: original.id },
      });
      expect(originalAfter.gross.toFixed(2)).toBe(original.gross.toFixed(2));
      expect(originalAfter.net.toFixed(2)).toBe(original.net.toFixed(2));
      expect(originalAfter.deductions).toEqual(original.deductions);
      expect(originalAfter.documentId).toBe(original.documentId);
    });
  });
});
describe("payroll variance and monthly value", () => {
  it("compares current items against the previous finalized run with threshold config and masking", async () => {
    await withRollback(async (tx) => {
      const first = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
        employees: [
          { salary: "6000000", allowances: { transport: 500000 } },
          { salary: "5000000", allowances: null },
        ],
      });
      const { finalizedRun } = await driveRunToFinalized(tx, first.run.id);
      const creator = actorWith(`creator2-${ulid()}`, EXECUTE_PERMISSIONS);
      await createCompensation(
        creator,
        {
          employeeId: first.employees[0]!.employee.id,
          effectiveDate: "2026-03-01",
          baseSalary: "6600000",
          allowances: { transport: 500000 },
        },
        tx,
      );
      const opened = await openPeriod(
        creator,
        { companyId: companyAId, periodMonth: "2026-03" },
        tx,
      );
      await closePeriod(creator, opened.body.period.id, tx);
      const currentRun = await createRun(
        creator,
        { periodId: opened.body.period.id },
        tx,
      );
      await calculateRun(creator, currentRun.body.run.id, tx);
      const reader = actorWith(`reader-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.salary.view",
      ]);
      const variance = await getRunVariance(reader, currentRun.body.run.id, tx);
      expect(variance.body.currentRunId).toBe(currentRun.body.run.id);
      expect(variance.body.previousRunId).toBe(finalizedRun.id);
      const rows = variance.body.rows as Array<{
        employeeId: string;
        componentCode: string;
        current: string;
        previous: string;
        delta: string;
        deltaPct: number | null;
        flagged: boolean;
      }>;
      const basic = rows.find(
        (row) =>
          row.employeeId === first.employees[0]!.employee.id &&
          row.componentCode === "BASIC",
      );
      expect(basic).toMatchObject({
        current: "6600000.00",
        previous: "6000000.00",
        delta: "600000.00",
        deltaPct: 10,
        flagged: true,
      });
      const transport = rows.find(
        (row) =>
          row.employeeId === first.employees[0]!.employee.id &&
          row.componentCode === "ALLOWANCE_TRANSPORT",
      );
      expect(transport).toMatchObject({
        current: "500000.00",
        previous: "500000.00",
        delta: "0.00",
        deltaPct: 0,
        flagged: false,
      });
      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: null,
          area: "PAYROLL",
          key: "variance_threshold",
          value: 0.5,
          effectiveFrom: new Date(Date.now() - 1000),
          createdBy: reader.userId,
        },
      });
      const higher = await getRunVariance(reader, currentRun.body.run.id, tx);
      const higherBasic = (
        higher.body.rows as Array<{ componentCode: string; flagged: boolean }>
      ).find((row) => row.componentCode === "BASIC");
      expect(higherBasic?.flagged).toBe(false);

      const auditor = actorWith(`auditor-${ulid()}`, AUDITOR_PERMISSIONS);
      const masked = await getRunVariance(auditor, currentRun.body.run.id, tx);
      expect(masked.body.maskedFields).toEqual([
        "rows.current",
        "rows.previous",
        "rows.delta",
        "rows.deltaPct",
        "rows.flagged",
      ]);
      expect(
        (masked.body.rows[0] as { current: unknown; flagged: unknown }).current,
      ).toBeNull();
      expect(
        (masked.body.rows[0] as { current: unknown; flagged: unknown }).flagged,
      ).toBeNull();

      const otherTenant = otherTenantActor(`other-reader-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.salary.view",
      ]);
      const crossTenant = await captureDomainError(
        getRunVariance(otherTenant, currentRun.body.run.id, tx),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
    });
  });
  it("returns empty variance when no previous finalized run exists", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
      });
      const reader = actorWith(`reader-${ulid()}`, [
        "hris.payroll.run.read",
        "hris.salary.view",
      ]);
      const variance = await getRunVariance(reader, setup.run.id, tx);
      expect(variance.body.previousRunId).toBeNull();
      expect(variance.body.rows).toEqual([]);
    });
  });
  it("aggregates monthly values from effective-dated compensation, components and config method", async () => {
    await withRollback(async (tx) => {
      const creator = actorWith(`creator3-${ulid()}`, EXECUTE_PERMISSIONS);
      const emp = await seedEmployee(tx, {});
      await createCompensation(
        creator,
        {
          employeeId: emp.employee.id,
          effectiveDate: "2024-01-01",
          baseSalary: "6000000",
          allowances: { transport: 500000 },
        },
        tx,
      );
      await createCompensation(
        creator,
        {
          employeeId: emp.employee.id,
          effectiveDate: "2026-03-01",
          baseSalary: "6600000",
          allowances: { transport: 500000 },
        },
        tx,
      );
      const empDefault = await seedEmployee(tx, {});
      await upsertSalaryComponent(
        creator,
        {
          code: "MEAL",
          name: "Meal Allowance",
          type: "EARNING",
          taxable: true,
          defaultAmount: "300000",
        },
        tx,
      );
      await createCompensation(
        creator,
        {
          employeeId: empDefault.employee.id,
          effectiveDate: "2024-01-01",
          baseSalary: "5000000",
          allowances: null,
        },
        tx,
      );
      const reader = actorWith(`reader-${ulid()}`, [
        "hris.payroll.monthlyvalue.read",
        "hris.salary.view",
      ]);
      const march = await getMonthlyValue(
        reader,
        { companyId: companyAId, periodMonth: "2026-03" },
        tx,
      );
      expect(march.body.periodMonth).toBe("2026-03");
      expect(march.body.monthlyizationMethod).toBe("MONTHLY");
      const rows = march.body.rows as Array<{
        employeeId: string;
        effectiveDate: string;
        amount: string;
        components: Array<{ componentCode: string; amount: string }>;
      }>;
      const main = rows.find((row) => row.employeeId === emp.employee.id);
      expect(main).toMatchObject({
        effectiveDate: "2026-03-01",
        amount: "7100000.00",
      });
      expect(main?.components).toEqual([
        { componentCode: "ALLOWANCE_TRANSPORT", amount: "500000.00" },
        { componentCode: "BASIC", amount: "6600000.00" },
      ]);
      const defaulted = rows.find(
        (row) => row.employeeId === empDefault.employee.id,
      );
      expect(defaulted).toMatchObject({ amount: "5300000.00" });
      expect(defaulted?.components).toEqual([
        { componentCode: "BASIC", amount: "5000000.00" },
        { componentCode: "MEAL", amount: "300000.00" },
      ]);

      await tx.configEntry.create({
        data: {
          tenantId,
          companyId: null,
          area: "PAYROLL",
          key: "monthlyization_method",
          value: "ANNUAL_DIV_12",
          effectiveFrom: new Date(Date.now() - 1000),
          createdBy: reader.userId,
        },
      });
      const annual = await getMonthlyValue(
        reader,
        {
          companyId: companyAId,
          periodMonth: "2026-03",
          employeeId: emp.employee.id,
        },
        tx,
      );
      expect(annual.body.monthlyizationMethod).toBe("ANNUAL_DIV_12");
      expect((annual.body.rows[0] as { amount: string }).amount).toBe(
        "591666.67",
      );

      const auditor = actorWith(`auditor-${ulid()}`, AUDITOR_PERMISSIONS);
      const masked = await getMonthlyValue(
        auditor,
        { companyId: companyAId, periodMonth: "2026-03" },
        tx,
      );
      expect(masked.body.maskedFields).toEqual([
        "rows.amount",
        "rows.components.amount",
      ]);
      expect((masked.body.rows[0] as { amount: unknown }).amount).toBeNull();
      const missingMonth = await captureDomainError(
        getMonthlyValue(reader, { companyId: companyAId }, tx),
      );
      expect(missingMonth.code).toBe("VALIDATION_FAILED");
      const crossTenant = await captureDomainError(
        getMonthlyValue(
          otherTenantActor(`other-mv-${ulid()}`, [
            "hris.payroll.monthlyvalue.read",
            "hris.salary.view",
          ]),
          { companyId: companyAId, periodMonth: "2026-03" },
          tx,
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const forbiddenCompany = await captureDomainError(
        getMonthlyValue(
          actorWith(
            `company-b-${ulid()}`,
            ["hris.payroll.monthlyvalue.read", "hris.salary.view"],
            {
              companyIds: [companyBId],
              scopes: [makeScope("COMPANY", { companyId: companyBId })],
            },
          ),
          { companyId: companyAId, periodMonth: "2026-03" },
          tx,
        ),
      );
      expect(forbiddenCompany.code).toBe("FORBIDDEN_SCOPE");
    });
  });
});
describe("payroll payslip masking and scope", () => {
  it("allows own payslips, blocks other employees and masks auditors", async () => {
    await withRollback(async (tx) => {
      const emailA = `own-a-${ulid()}@example.com`;
      const emailB = `own-b-${ulid()}@example.com`;
      const emailManager = `mgr-${ulid()}@example.com`;
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
        employees: [
          { salary: "6000000", allowances: null, personEmail: emailA },
          { salary: "5000000", allowances: null, personEmail: emailB },
          { salary: "7000000", allowances: null, personEmail: emailManager },
        ],
      });
      const { payslips } = await driveRunToFinalized(tx, setup.run.id);
      const empA = setup.employees[0]!;
      const empB = setup.employees[1]!;
      const empManager = setup.employees[2]!;
      await tx.reportingAssignment.create({
        data: {
          tenantId,
          employeeId: empA.employee.id,
          managerEmployeeId: empManager.employee.id,
          type: "PRIMARY",
          effectiveFrom: PAST,
          effectiveTo: null,
        },
      });
      const userA = await createUser(tx, emailA);
      const userB = await createUser(tx, emailB);
      const userManager = await createUser(tx, emailManager);
      const payslipA = payslips.find(
        (row) => row.employeeId === empA.employee.id,
      )!;
      const payslipB = payslips.find(
        (row) => row.employeeId === empB.employee.id,
      )!;
      const payslipManager = payslips.find(
        (row) => row.employeeId === empManager.employee.id,
      )!;
      const employeeAActor = actorWith(
        userA.id,
        ["hris.payroll.payslip.read"],
        { scopes: [makeScope("OWN")] },
      );

      const managerActor = actorWith(
        userManager.id,
        ["hris.payroll.payslip.read"],
        { scopes: [makeScope("DIRECT_REPORTS")] },
      );
      const own = (await getPayslip(employeeAActor, payslipA.id, tx)) as {
        gross: Prisma.Decimal | null;
        maskedFields?: string[];
      };
      expect(own.gross?.toFixed(2)).toBe("6000000.00");
      expect(own.maskedFields).toBeUndefined();
      const ownAudit = await tx.auditEvent.findFirst({
        where: { tenantId, action: "PAYSLIP_ACCESSED" },
      });
      expect((ownAudit?.after as Record<string, unknown>)?.own).toBe(true);
      const deniedOther = await captureDomainError(
        getPayslip(employeeAActor, payslipB.id, tx),
      );
      expect(deniedOther.code).toBe("FORBIDDEN_SCOPE");
      expect(deniedOther.httpStatus).toBe(403);
      const managerOwn = (await getPayslip(
        managerActor,
        payslipManager.id,
        tx,
      )) as { gross: Prisma.Decimal | null };
      expect(managerOwn.gross?.toFixed(2)).toBe("7000000.00");
      const managerTeam = await captureDomainError(
        getPayslip(managerActor, payslipA.id, tx),
      );
      expect(managerTeam.code).toBe("FORBIDDEN_SCOPE");
      const payrollActor = actorWith(`payroll-${ulid()}`, [
        "hris.payroll.payslip.read",
        "hris.salary.view",
      ]);
      const all = (await getPayslip(payrollActor, payslipB.id, tx)) as {
        gross: Prisma.Decimal | null;
      };
      expect(all.gross?.toFixed(2)).toBe("5000000.00");
      const auditor = actorWith(
        `auditor-${ulid()}`,
        ["hris.payroll.payslip.read"],
        { scopes: [makeScope("TENANT", { companyId: null })] },
      );
      const masked = (await getPayslip(auditor, payslipA.id, tx)) as {
        gross: unknown;
        net: unknown;
        deductions: unknown;
        maskedFields?: string[];
      };
      expect(masked.gross).toBeNull();
      expect(masked.net).toBeNull();
      expect(masked.deductions).toBeNull();
      expect(masked.maskedFields).toEqual(["gross", "deductions", "net"]);
      const linkedAuditor = actorWith(userB.id, ["hris.payroll.payslip.read"], {
        scopes: [makeScope("TENANT", { companyId: null })],
      });
      const ownAuditorView = (await getPayslip(
        linkedAuditor,
        payslipB.id,
        tx,
      )) as {
        gross: unknown;
        maskedFields?: string[];
      };
      expect(ownAuditorView.gross).toBeNull();
      expect(ownAuditorView.maskedFields).toEqual([
        "gross",
        "deductions",
        "net",
      ]);
      const listLinkedAuditor = await listPayslips(linkedAuditor, {}, tx);
      expect(listLinkedAuditor.data).toHaveLength(3);
      expect(
        listLinkedAuditor.data.every(
          (row) => (row as { gross: unknown }).gross === null,
        ),
      ).toBe(true);
      const crossTenant = await captureDomainError(
        getPayslip(
          otherTenantActor(`other-payslip-${ulid()}`, [
            "hris.payroll.payslip.read",
          ]),
          payslipA.id,
          tx,
        ),
      );
      expect(crossTenant.code).toBe("TENANT_SCOPE_VIOLATION");
      const listOwn = await listPayslips(employeeAActor, {}, tx);
      expect(listOwn.data).toHaveLength(1);
      expect(listOwn.data[0]?.employeeId).toBe(empA.employee.id);
      const listManager = await listPayslips(managerActor, {}, tx);
      expect(listManager.data).toHaveLength(1);
      expect(listManager.data[0]?.employeeId).toBe(empManager.employee.id);
      const listAll = await listPayslips(payrollActor, {}, tx);
      expect(listAll.data).toHaveLength(3);
      const listAuditor = await listPayslips(auditor, {}, tx);
      expect(listAuditor.data).toHaveLength(3);
      expect(
        listAuditor.data.every(
          (row) =>
            (row as { gross: unknown }).gross === null &&
            (row as { maskedFields?: string[] }).maskedFields?.includes(
              "gross",
            ),
        ),
      ).toBe(true);
    });
  });
});
describe("payroll lifecycle routes", () => {
  it("returns the standard envelope, request id, idempotency validation and status codes", async () => {
    await withRollback(async (tx) => {
      const setup = await setupCalculatedRun(tx, {
        periodMonth: "2026-02",
      });
      routeState.tx = tx;
      const verifier = actorWith(
        `route-verifier-${ulid()}`,
        VERIFY_PERMISSIONS,
      );
      routeState.actor = verifier;
      const missingKey = await verifyRoute.POST(
        new Request(`http://test/api/v1/payroll/runs/${setup.run.id}/verify`, {
          method: "POST",
          headers: { "X-Request-Id": "req_route_missing_key" },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(missingKey.status).toBe(422);
      expect(missingKey.headers.get("X-Request-Id")).toBe(
        "req_route_missing_key",
      );
      const missingBody = (await missingKey.json()) as {
        error: {
          code: string;
          requestId: string;
          fields?: Record<string, string>;
        };
      };
      expect(missingBody.error.code).toBe("VALIDATION_FAILED");
      expect(missingBody.error.requestId).toBe("req_route_missing_key");
      expect(missingBody.error.fields?.idempotencyKey).toBe("required");
      const missingVersion = await verifyRoute.POST(
        new Request(`http://test/api/v1/payroll/runs/${setup.run.id}/verify`, {
          method: "POST",
          headers: { "Idempotency-Key": `verify-noversion-${ulid()}` },
          body: JSON.stringify({ notes: "no version" }),
        }),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(missingVersion.status).toBe(422);
      const missingVersionBody = (await missingVersion.json()) as {
        error: { code: string; fields?: Record<string, string> };
      };
      expect(missingVersionBody.error.code).toBe("VALIDATION_FAILED");
      expect(missingVersionBody.error.fields?.expectedVersion).toBeTruthy();
      const staleVersion = await verifyRoute.POST(
        new Request(`http://test/api/v1/payroll/runs/${setup.run.id}/verify`, {
          method: "POST",
          headers: { "Idempotency-Key": `verify-stale-${ulid()}` },
          body: JSON.stringify({
            notes: "stale route",
            expectedVersion: setup.run.version + 5,
          }),
        }),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(staleVersion.status).toBe(409);
      const staleVersionBody = (await staleVersion.json()) as {
        error: { code: string; fields?: Record<string, string> };
      };
      expect(staleVersionBody.error.code).toBe("CONFLICT_STATE");
      expect(staleVersionBody.error.fields?.expectedVersion).toBe(
        "stale_version",
      );

      const ok = await verifyRoute.POST(
        new Request(`http://test/api/v1/payroll/runs/${setup.run.id}/verify`, {
          method: "POST",
          headers: { "Idempotency-Key": `verify-${ulid()}` },
          body: JSON.stringify({
            notes: "route ok",
            expectedVersion: setup.run.version,
          }),
        }),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(ok.status).toBe(200);
      expect(ok.headers.get("X-Request-Id")).toBeTruthy();
      const okBody = (await ok.json()) as {
        data: { run: { status: string } };
      };
      expect(okBody.data.run.status).toBe("VERIFIED");
      expect(
        routeState.idempotencyCalls.some(
          (call) =>
            call.scopeKey ===
            `POST /api/v1/payroll/runs/${setup.run.id}/verify`,
        ),
      ).toBe(true);

      const notFound = await varianceRoute.GET(
        new Request(
          `http://test/api/v1/payroll/runs/${setup.run.id}/variance?x=1`,
        ),
        { params: Promise.resolve({ runId: "missing-run" }) },
      );
      expect(notFound.status).toBe(404);
      const notFoundBody = (await notFound.json()) as {
        error: { code: string };
      };
      expect(notFoundBody.error.code).toBe("NOT_FOUND");

      routeState.actor = actorWith(`route-reader-${ulid()}`, [
        "hris.payroll.payslip.read",
      ]);
      const varianceForbidden = await varianceRoute.GET(
        new Request(`http://test/api/v1/payroll/runs/${setup.run.id}/variance`),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(varianceForbidden.status).toBe(403);
      const varianceForbiddenBody = (await varianceForbidden.json()) as {
        error: { code: string };
      };
      expect(varianceForbiddenBody.error.code).toBe("FORBIDDEN_SCOPE");

      routeState.actor = actorWith(`route-mv-${ulid()}`, [
        "hris.payroll.monthlyvalue.read",
        "hris.salary.view",
      ]);
      const badMonthly = await monthlyValueRoute.GET(
        new Request("http://test/api/v1/payroll/monthly-value"),
      );
      expect(badMonthly.status).toBe(422);
      const monthly = await monthlyValueRoute.GET(
        new Request(
          `http://test/api/v1/payroll/monthly-value?periodMonth=2026-02&companyId=${companyAId}`,
        ),
      );
      expect(monthly.status).toBe(200);
      const monthlyBody = (await monthly.json()) as {
        data: unknown[];
        periodMonth: string;
      };
      expect(monthlyBody.periodMonth).toBe("2026-02");
      expect(Array.isArray(monthlyBody.data)).toBe(true);

      routeState.actor = actorWith(`route-payslips-${ulid()}`, [
        "hris.payroll.payslip.read",
        "hris.salary.view",
      ]);
      const payslipList = await payslipsRoute.GET(
        new Request("http://test/api/v1/payroll/payslips"),
      );
      expect(payslipList.status).toBe(200);
      const payslipListBody = (await payslipList.json()) as {
        data: unknown[];
        nextCursor: string | null;
      };
      expect(payslipListBody.data).toEqual([]);
      expect(payslipListBody.nextCursor).toBeNull();

      const finalizeBad = await finalizeRoute.POST(
        new Request(
          `http://test/api/v1/payroll/runs/${setup.run.id}/finalize`,
          {
            method: "POST",
            headers: { "Idempotency-Key": `finalize-${ulid()}` },
            body: JSON.stringify({ expectedVersion: 0 }),
          },
        ),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      routeState.actor = actorWith(
        `route-finalizer-${ulid()}`,
        APPROVE_FINALIZE_PERMISSIONS,
      );
      const finalizeForbidden = await finalizeRoute.POST(
        new Request(
          `http://test/api/v1/payroll/runs/${setup.run.id}/finalize`,
          {
            method: "POST",
            headers: { "Idempotency-Key": `finalize2-${ulid()}` },
            body: JSON.stringify({ expectedVersion: 0 }),
          },
        ),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(finalizeForbidden.status).toBe(409);
      const finalizeForbiddenBody = (await finalizeForbidden.json()) as {
        error: { code: string };
      };
      expect(finalizeForbiddenBody.error.code).toBe("CONFLICT_STATE");
      expect(finalizeBad.status).toBe(403);

      routeState.actor = actorWith(
        `route-adjuster-${ulid()}`,
        ADJUSTER_PERMISSIONS,
      );
      const adjustmentsList = await adjustmentsRoute.GET(
        new Request(
          `http://test/api/v1/payroll/runs/${setup.run.id}/adjustments`,
        ),
        { params: Promise.resolve({ runId: setup.run.id }) },
      );
      expect(adjustmentsList.status).toBe(404);
      const adjustmentsBody = (await adjustmentsList.json()) as {
        error: { code: string };
      };
      expect(adjustmentsBody.error.code).toBe("NOT_FOUND");
    });
  });
});
