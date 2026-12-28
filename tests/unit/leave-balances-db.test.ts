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
import {
  resolveEffectiveLeaveQuota,
  setEmployeeLeaveQuotaOverride,
} from "@/lib/attendance/employee-policies";
import { DomainError } from "@/lib/platform/errors";
import {
  adjustLeaveBalance,
  carryForwardLeaveBalance,
  consumeLeaveBalance,
  expireLeaveBalance,
  getOrCreateLeaveBalance,
  grantLeaveBalance,
  listLeaveAdjustments,
  listLeaveBalances,
  releaseLeaveBalance,
  reserveLeaveBalance,
} from "@/lib/attendance/leave-balances";
const DB_TEST_TIMEOUT = 20_000;
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
const PERIOD_YEAR = 2026;
let groupId: string;
let tenantId: string;
let otherTenantId: string;
let companyId: string;
let otherCompanyId: string;
let leaveTypeId: string;
let employeeId: string;
let otherEmployeeId: string;
let selfEmployeeId: string;
let otherTenantEmployeeId: string;
let fixtureBalanceId: string;
let selfUserId: string;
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
  throw new Error("Expected a DomainError.");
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
  throw new Error("Expected a PermissionError.");
}
function makeScope(
  scopeType: ScopeTypeValue,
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
function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: `user-${runMarker}`,
    tenantId,
    companyIds: [companyId],
    permissions: new Set([
      "hris.leave.read",
      "hris.leave.balance.adjust",
      "hris.leave.policy.manage",
    ]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_leave_balances_test",
    ...overrides,
  };
}
async function createEmployee(
  db: Prisma.TransactionClient | typeof prisma,
  input: {
    code: string;
    tenantId: string;
    companyId: string;
    email?: string;
  },
): Promise<{ employeeId: string; personId: string }> {
  const person = await db.person.create({
    data: {
      tenantId: input.tenantId,
      legalName: `Employee ${input.code}`,
      personalEmail:
        input.email ?? `${input.code.toLowerCase()}-${runMarker}@example.com`,
    },
  });
  const employee = await db.employee.create({
    data: {
      tenantId: input.tenantId,
      personId: person.id,
      employeeCode: `${input.code}-${runMarker}`,
      companyId: input.companyId,
      status: "PREBOARDING",
      statusEffectiveAt: PAST,
    },
  });
  return { employeeId: employee.id, personId: person.id };
}
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Leave Balance Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Leave Balance Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const other = await prisma.tenant.create({
    data: {
      groupId,
      code: `OT-${runMarker}`,
      name: "Other Balance Tenant",
      status: "ACTIVE",
    },
  });
  otherTenantId = other.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Leave Balance Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `OC-${runMarker}`,
      name: "Other Balance Company",
      status: "ACTIVE",
    },
  });
  otherCompanyId = otherCompany.id;
  const leaveType = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `ANNUAL-${runMarker}`,
      name: "Annual Leave",
      unit: "DAY",
      accrualMethod: "MONTHLY",
      annualQuota: "12",
      carryForwardCap: "6",
      expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
      eligibleEmploymentTypes: ["FULL_TIME"],
    },
  });
  leaveTypeId = leaveType.id;
  const first = await createEmployee(prisma, {
    code: "EMP1",
    tenantId,
    companyId,
  });
  employeeId = first.employeeId;
  const second = await createEmployee(prisma, {
    code: "EMP2",
    tenantId,
    companyId,
  });
  otherEmployeeId = second.employeeId;
  const selfEmail = `self-${runMarker}@example.com`;
  const self = await createEmployee(prisma, {
    code: "SELF",
    tenantId,
    companyId,
    email: selfEmail,
  });
  selfEmployeeId = self.employeeId;
  const selfUser = await prisma.user.create({
    data: {
      tenantId,
      name: "Self Employee",
      email: selfEmail,
      accountType: "EMPLOYEE",
      status: "ACTIVE",
    },
  });
  selfUserId = selfUser.id;
  await linkUserToEmployeeByEmail(prisma, {
    userId: selfUser.id,
    tenantId,
    email: selfEmail,
    employeeId: self.employeeId,
  });
  const foreign = await createEmployee(prisma, {
    code: "FOREIGN",
    tenantId: otherTenantId,
    companyId: otherCompanyId,
  });
  otherTenantEmployeeId = foreign.employeeId;
  const balance = await prisma.leaveBalance.create({
    data: {
      tenantId,
      employeeId,
      leaveTypeId,
      periodYear: PERIOD_YEAR,
      granted: "12",
    },
  });
  fixtureBalanceId = balance.id;
  await prisma.leaveBalance.create({
    data: {
      tenantId,
      employeeId: otherEmployeeId,
      leaveTypeId,
      periodYear: PERIOD_YEAR,
      granted: "8",
      carriedForward: "4",
      used: "2",
    },
  });
  await prisma.leaveBalance.create({
    data: {
      tenantId,
      employeeId: selfEmployeeId,
      leaveTypeId,
      periodYear: PERIOD_YEAR,
      granted: "12",
    },
  });
});
afterAll(async () => {
  const auditCount = await prisma.auditEvent.count({ where: { tenantId } });
  if (auditCount !== 0) {
    throw new Error(`Expected rollback-only audit rows, found ${auditCount}.`);
  }
  await prisma.leaveBalanceLedger.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveBalance.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.leaveType.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.employment.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.employee.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.person.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.identityLink.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.user.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.company.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.tenant.deleteMany({
    where: { id: { in: [tenantId, otherTenantId] } },
  });
  await prisma.group.delete({ where: { id: groupId } });
});
describe("employee leave quota overrides", () => {
  it(
    "overrides entitlement and resolution for employee, leave type and year",
    async () => {
      await withRollback(async (tx) => {
        const actorWithPolicyOnly = makeActor({
          permissions: new Set(["hris.leave.read", "hris.leave.policy.manage"]),
        });
        const saved = await setEmployeeLeaveQuotaOverride(
          actorWithPolicyOnly,
          {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            annualQuota: 20,
            reason: "Tenure increase",
          },
          { tx },
        );
        expect(saved.annualQuota).toBe(20);
        expect(saved.version).toBe(0);

        const resolved = await resolveEffectiveLeaveQuota(tx, {
          tenantId,
          employeeId,
          leaveTypeId,
          periodYear: PERIOD_YEAR,
          leaveTypeAnnualQuota: "12",
        });
        expect(resolved).toEqual({
          annualQuota: 20,
          source: "EMPLOYEE",
          overrideId: saved.id,
        });

        const listed = await listLeaveBalances(
          actorWithPolicyOnly,
          { employeeId, periodYear: PERIOD_YEAR },
          tx,
        );
        const row = listed.data.find(
          (item) => item.leaveTypeId === leaveTypeId,
        );
        expect(row?.entitlement).toBe(20);
        expect(row?.leaveType.annualQuota).toBe(12);

        const audit = await tx.auditEvent.findFirst({
          where: {
            tenantId,
            action: "EMPLOYEE_LEAVE_QUOTA_UPDATED",
            entityId: saved.id,
          },
        });
        expect(audit).not.toBeNull();
      });
    },
    DB_TEST_TIMEOUT,
  );
});

describe("leave balance primitives and ledger", () => {
  it(
    "reserves, consumes, releases, grants, carries forward and expires with ledger rows",
    async () => {
      await withRollback(async (tx) => {
        const start = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: fixtureBalanceId },
        });
        const reserved = await reserveLeaveBalance(tx, {
          balanceId: start.id,
          days: 3,
          reason: "Reserve leave",
          referenceType: "LEAVE_REQUEST",
          referenceId: "REQ-1",
        });
        expect(Number(reserved.pending)).toBe(3);
        const consumed = await consumeLeaveBalance(tx, {
          balanceId: start.id,
          days: 3,
          reason: "Approve leave",
          referenceType: "LEAVE_REQUEST",
          referenceId: "REQ-1",
        });
        expect(Number(consumed.pending)).toBe(0);
        expect(Number(consumed.used)).toBe(3);
        const restored = await releaseLeaveBalance(tx, {
          balanceId: start.id,
          days: 1,
          from: "USED",
          reason: "Cancel approved leave",
          referenceType: "LEAVE_REQUEST",
          referenceId: "REQ-1",
        });
        expect(Number(restored.used)).toBe(2);
        const reservedAgain = await reserveLeaveBalance(tx, {
          balanceId: start.id,
          days: 2,
          reason: "Reserve again",
        });
        expect(Number(reservedAgain.pending)).toBe(2);
        const releasedPending = await releaseLeaveBalance(tx, {
          balanceId: start.id,
          days: 2,
          from: "PENDING",
          reason: "Cancel before approval",
        });
        expect(Number(releasedPending.pending)).toBe(0);
        const granted = await grantLeaveBalance(tx, {
          balanceId: start.id,
          days: 1,
          reason: "Bonus grant",
        });
        expect(Number(granted.granted)).toBe(13);
        const carried = await carryForwardLeaveBalance(tx, {
          balanceId: start.id,
          days: 2,
          reason: "Carry forward",
        });
        expect(Number(carried.carriedForward)).toBe(2);
        const expired = await expireLeaveBalance(tx, {
          balanceId: start.id,
          days: 1,
          reason: "Expire carry forward",
        });
        expect(Number(expired.expired)).toBe(1);
        expect(expired.version).toBe(start.version + 8);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { balanceId: start.id },
          orderBy: { createdAt: "asc" },
        });
        const byBucket = (bucket: string) =>
          ledger
            .filter((row) => row.bucket === bucket)
            .map((row) => Number(row.delta));
        expect(byBucket("PENDING")).toEqual([3, 2]);
        expect(byBucket("USE")).toEqual([3]);
        expect(byBucket("RELEASE")).toEqual([-1, -2]);
        expect(byBucket("GRANT")).toEqual([1]);
        expect(byBucket("CARRY_FORWARD")).toEqual([2]);
        expect(byBucket("EXPIRE")).toEqual([1]);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "refuses overdrafts and invalid releases with module errors",
    async () => {
      await withRollback(async (tx) => {
        const insufficient = await captureDomainError(
          reserveLeaveBalance(tx, {
            balanceId: fixtureBalanceId,
            days: 13,
            reason: "Too many",
          }),
        );
        expect(insufficient.code).toBe("INSUFFICIENT_LEAVE_BALANCE");
        expect(insufficient.httpStatus).toBe(422);
        const consume = await captureDomainError(
          consumeLeaveBalance(tx, {
            balanceId: fixtureBalanceId,
            days: 1,
            reason: "No pending",
          }),
        );
        expect(consume.code).toBe("CONFLICT_STATE");
        expect(consume.httpStatus).toBe(409);
        const releasePending = await captureDomainError(
          releaseLeaveBalance(tx, {
            balanceId: fixtureBalanceId,
            days: 1,
            from: "PENDING",
            reason: "No pending",
          }),
        );
        expect(releasePending.code).toBe("CONFLICT_STATE");
        const releaseUsed = await captureDomainError(
          releaseLeaveBalance(tx, {
            balanceId: fixtureBalanceId,
            days: 1,
            from: "USED",
            reason: "No used",
          }),
        );
        expect(releaseUsed.code).toBe("CONFLICT_STATE");
        const zeroDays = await captureDomainError(
          grantLeaveBalance(tx, {
            balanceId: fixtureBalanceId,
            days: 0,
            reason: "Zero",
          }),
        );
        expect(zeroDays.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects stale expectedVersion writes with CONFLICT_STATE",
    async () => {
      await withRollback(async (tx) => {
        const balance = await tx.leaveBalance.findUniqueOrThrow({
          where: { id: fixtureBalanceId },
        });
        await grantLeaveBalance(tx, {
          balanceId: balance.id,
          days: 1,
          reason: "First write",
          expectedVersion: balance.version,
        });
        const stale = await captureDomainError(
          grantLeaveBalance(tx, {
            balanceId: balance.id,
            days: 1,
            reason: "Stale write",
            expectedVersion: balance.version,
          }),
        );
        expect(stale.code).toBe("CONFLICT_STATE");
        expect(stale.httpStatus).toBe(409);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "creates a zeroed balance row through getOrCreateLeaveBalance",
    async () => {
      await withRollback(async (tx) => {
        const created = await getOrCreateLeaveBalance(tx, {
          tenantId,
          employeeId,
          leaveTypeId,
          periodYear: 2025,
        });
        expect(created.periodYear).toBe(2025);
        expect(Number(created.granted)).toBe(0);
        const again = await getOrCreateLeaveBalance(tx, {
          tenantId,
          employeeId,
          leaveTypeId,
          periodYear: 2025,
        });
        expect(again.id).toBe(created.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("leave balance queries", () => {
  it(
    "returns scoped balances with computed available/expiring fields",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const result = await listLeaveBalances(
          actor,
          { employeeId, periodYear: PERIOD_YEAR },
          tx,
        );
        expect(result.data).toHaveLength(1);
        const item = result.data[0];
        expect(item?.leaveType.code).toBe(`ANNUAL-${runMarker}`);
        expect(item?.entitlement).toBe(12);
        expect(item?.accrued).toBe(12);
        expect(item?.available).toBe(12);
        expect(item?.used).toBe(0);
        expect(item?.pending).toBe(0);
        expect(item?.carriedForward).toBe(0);
        expect(item?.expiring).toBe(0);
        expect(item?.asOf).toBe(result.asOf);
        const second = await listLeaveBalances(
          actor,
          { employeeId: otherEmployeeId, periodYear: PERIOD_YEAR },
          tx,
        );
        expect(second.data[0]?.available).toBe(10);
        expect(second.data[0]?.expiring).toBe(4);
        const all = await listLeaveBalances(actor, {}, tx);
        expect(all.data.length).toBeGreaterThanOrEqual(3);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "limits OWN scope to the acting employee and denies other employees",
    async () => {
      await withRollback(async (tx) => {
        const selfActor = makeActor({
          userId: selfUserId,
          permissions: new Set(["hris.leave.read"]),
          scopes: [makeScope("OWN")],
        });
        const own = await listLeaveBalances(selfActor, {}, tx);
        expect(own.data.map((row) => row.employeeId)).toEqual([selfEmployeeId]);
        const denied = await capturePermissionError(
          listLeaveBalances(selfActor, { employeeId: otherEmployeeId }, tx),
        );
        expect(denied.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces tenant isolation and not-found semantics",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const foreignActor = makeActor({
          tenantId: otherTenantId,
          companyIds: [otherCompanyId],
          scopes: [makeScope("COMPANY", { companyId: otherCompanyId })],
        });
        const foreign = await captureDomainError(
          listLeaveBalances(
            foreignActor,
            { employeeId, periodYear: PERIOD_YEAR },
            tx,
          ),
        );
        expect(foreign.code).toBe("TENANT_SCOPE_VIOLATION");
        expect(foreign.httpStatus).toBe(403);
        const missing = await captureDomainError(
          listLeaveBalances(actor, { employeeId: "missing-employee" }, tx),
        );
        expect(missing.code).toBe("NOT_FOUND");
        expect(missing.httpStatus).toBe(404);
        const invalidYear = await captureDomainError(
          listLeaveBalances(actor, { periodYear: 2026.5 }, tx),
        );
        expect(invalidYear.code).toBe("VALIDATION_FAILED");
        const noPermission = makeActor({ permissions: new Set() });
        const forbidden = await capturePermissionError(
          listLeaveBalances(noPermission, {}, tx),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        expect(otherTenantEmployeeId).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
});
describe("manual leave balance adjustments", () => {
  it(
    "applies a signed delta to opening with ledger row and audit",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const adjusted = await adjustLeaveBalance(
          actor,
          {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            delta: 2.5,
            reason: "Carry correction",
          },
          { tx },
        );
        expect(adjusted.opening).toBe(2.5);
        expect(adjusted.available).toBe(14.5);
        expect(adjusted.version).toBe(1);
        const ledger = await tx.leaveBalanceLedger.findMany({
          where: { balanceId: fixtureBalanceId, bucket: "ADJUST" },
        });
        expect(ledger).toHaveLength(1);
        expect(Number(ledger[0]?.delta)).toBe(2.5);
        expect(ledger[0]?.reason).toBe("Carry correction");
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_BALANCE_ADJUSTED" },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.reason).toBe("Carry correction");
        const listed = await listLeaveAdjustments(
          actor,
          { employeeId, periodYear: PERIOD_YEAR },
          tx,
        );
        expect(listed.data).toHaveLength(1);
        expect(listed.data[0]?.delta).toBe(2.5);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "creates a missing balance row and supports negative deltas",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const adjusted = await adjustLeaveBalance(
          actor,
          {
            employeeId,
            leaveTypeId,
            periodYear: 2025,
            delta: -1.5,
            reason: "Opening correction",
          },
          { tx },
        );
        expect(adjusted.periodYear).toBe(2025);
        expect(adjusted.opening).toBe(-1.5);
        expect(adjusted.available).toBe(-1.5);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "requires a reason, non-zero delta, permission and optimistic version",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const noReason = await captureDomainError(
          adjustLeaveBalance(
            actor,
            {
              employeeId,
              leaveTypeId,
              periodYear: PERIOD_YEAR,
              delta: 1,
              reason: "   ",
            },
            { tx },
          ),
        );
        expect(noReason.code).toBe("REASON_REQUIRED");
        expect(noReason.httpStatus).toBe(422);
        const zero = await captureDomainError(
          adjustLeaveBalance(
            actor,
            {
              employeeId,
              leaveTypeId,
              periodYear: PERIOD_YEAR,
              delta: 0,
              reason: "Zero",
            },
            { tx },
          ),
        );
        expect(zero.code).toBe("VALIDATION_FAILED");
        const noPermission = makeActor({
          permissions: new Set(["hris.leave.read"]),
        });
        const forbidden = await capturePermissionError(
          adjustLeaveBalance(
            noPermission,
            {
              employeeId,
              leaveTypeId,
              periodYear: PERIOD_YEAR,
              delta: 1,
              reason: "No permission",
            },
            { tx },
          ),
        );
        expect(forbidden.code).toBe("FORBIDDEN_SCOPE");
        const stale = await captureDomainError(
          adjustLeaveBalance(
            actor,
            {
              employeeId,
              leaveTypeId,
              periodYear: PERIOD_YEAR,
              delta: 1,
              reason: "Stale",
              expectedVersion: 99,
            },
            { tx },
          ),
        );
        expect(stale.code).toBe("CONFLICT_STATE");
        expect(stale.httpStatus).toBe(409);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces employee existence, tenant and company scope",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const missing = await captureDomainError(
          adjustLeaveBalance(
            actor,
            {
              employeeId: "missing-employee",
              leaveTypeId,
              delta: 1,
              reason: "Missing",
            },
            { tx },
          ),
        );
        expect(missing.code).toBe("NOT_FOUND");
        expect(missing.httpStatus).toBe(404);
        const foreign = await captureDomainError(
          adjustLeaveBalance(
            actor,
            {
              employeeId: otherTenantEmployeeId,
              leaveTypeId,
              delta: 1,
              reason: "Foreign",
            },
            { tx },
          ),
        );
        expect(foreign.code).toBe("TENANT_SCOPE_VIOLATION");
        const otherCompanyActor = makeActor({
          companyIds: [otherCompanyId],
          scopes: [makeScope("COMPANY", { companyId: otherCompanyId })],
        });
        const outOfCompany = await capturePermissionError(
          adjustLeaveBalance(
            otherCompanyActor,
            {
              employeeId,
              leaveTypeId,
              periodYear: PERIOD_YEAR,
              delta: 1,
              reason: "Out of company",
            },
            { tx },
          ),
        );
        expect(outOfCompany.code).toBe("FORBIDDEN_SCOPE");
      });
    },
    DB_TEST_TIMEOUT,
  );
});
