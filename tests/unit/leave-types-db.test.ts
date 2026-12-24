import "dotenv/config";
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
  createLeaveType,
  deactivateLeaveType,
  getLeaveType,
  listLeaveTypes,
  updateLeaveType,
} from "@/lib/attendance/leave-types";
import type { CreateLeaveTypeInput } from "@/lib/attendance/leave-schemas";
const DB_TEST_TIMEOUT = 20_000;
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
let groupId: string;
let tenantId: string;
let otherTenantId: string;
let companyId: string;
let otherCompanyId: string;
let annualTypeId: string;
let otherTypeId: string;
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
    permissions: new Set(["hris.leave.read", "hris.leave.policy.manage"]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_leave_types_test",
    ...overrides,
  };
}
function validType(
  code: string,
  overrides: Record<string, unknown> = {},
): CreateLeaveTypeInput {
  return {
    code,
    name: `${code} Leave`,
    unit: "DAY",
    paid: true,
    accrualMethod: "MONTHLY",
    annualQuota: 12,
    carryForwardCap: 6,
    expiryPolicy: { carryForwardPct: 50, expiry: "03-31" },
    requiresAttachment: false,
    payrollImpact: false,
    eligibleEmploymentTypes: ["FULL_TIME"],
    active: true,
    ...overrides,
  } as CreateLeaveTypeInput;
}
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Leave Type Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Leave Type Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const other = await prisma.tenant.create({
    data: {
      groupId,
      code: `OT-${runMarker}`,
      name: "Other Leave Tenant",
      status: "ACTIVE",
    },
  });
  otherTenantId = other.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Leave Type Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `OC-${runMarker}`,
      name: "Other Leave Company",
      status: "ACTIVE",
    },
  });
  otherCompanyId = otherCompany.id;
  const annual = await prisma.leaveType.create({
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
  annualTypeId = annual.id;
  const foreignType = await prisma.leaveType.create({
    data: {
      tenantId: otherTenantId,
      code: "OTHER",
      name: "Other Tenant Leave",
      unit: "DAY",
      accrualMethod: "NONE",
      eligibleEmploymentTypes: [],
    },
  });
  otherTypeId = foreignType.id;
});
afterAll(async () => {
  const auditCount = await prisma.auditEvent.count({ where: { tenantId } });
  expect(auditCount).toBe(0);
  await prisma.leaveType.deleteMany({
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
describe("leave type policy CRUD", () => {
  it(
    "creates a leave type with policy fields and writes an audit row",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await createLeaveType(
          actor,
          validType(`MAT-${runMarker}`),
          { tx },
        );
        expect(created.code).toBe(`MAT-${runMarker}`);
        expect(Number(created.annualQuota)).toBe(12);
        expect(created.expiryPolicy).toEqual({
          carryForwardPct: 50,
          expiry: "03-31",
        });
        const audit = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_TYPE_CREATED" },
        });
        expect(audit).toHaveLength(1);
        expect(audit[0]?.entityId).toBe(created.id);
        const fetched = await getLeaveType(actor, created.id, tx);
        expect(fetched.id).toBe(created.id);
        const listed = await listLeaveTypes(
          actor,
          { q: `MAT-${runMarker}` },
          tx,
        );
        expect(listed.data.map((row) => row.id)).toEqual([created.id]);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects duplicate code with DUPLICATE_LEAVE_TYPE 409",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const error = await captureDomainError(
          createLeaveType(actor, validType(`ANNUAL-${runMarker}`), { tx }),
        );
        expect(error.code).toBe("DUPLICATE_LEAVE_TYPE");
        expect(error.httpStatus).toBe(409);
        expect(error.fields).toEqual({ code: "duplicate" });
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "validates accrual, expiry policy and code inputs",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const noQuota = await captureDomainError(
          createLeaveType(
            actor,
            validType("NO_QUOTA", {
              accrualMethod: "MONTHLY",
              annualQuota: null,
            }),
            { tx },
          ),
        );
        expect(noQuota.code).toBe("VALIDATION_FAILED");
        expect(noQuota.httpStatus).toBe(422);
        expect(noQuota.fields?.annualQuota).toBe("required_for_accrual_method");
        const badCode = await captureDomainError(
          createLeaveType(actor, validType("lower-case"), { tx }),
        );
        expect(badCode.code).toBe("VALIDATION_FAILED");
        expect(badCode.httpStatus).toBe(422);
        expect(badCode.fields?.code).toBe("validation.invalidCode");
        const badPolicy = await captureDomainError(
          createLeaveType(
            actor,
            validType("BAD_POLICY", {
              expiryPolicy: { expiry: "13-40" },
            }),
            { tx },
          ),
        );
        expect(badPolicy.code).toBe("VALIDATION_FAILED");
        expect(badPolicy.httpStatus).toBe(422);
        expect(badPolicy.fields?.expiryPolicy).toBe("expiry_must_be_MM-DD");
        const badDelta = await captureDomainError(
          createLeaveType(
            actor,
            validType("BAD_AMOUNT", { annualQuota: 1.234 }),
            { tx },
          ),
        );
        expect(badDelta.code).toBe("VALIDATION_FAILED");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "requires hris.leave.policy.manage for mutations",
    async () => {
      await withRollback(async (tx) => {
        const reader = makeActor({
          permissions: new Set(["hris.leave.read"]),
        });
        const error = await capturePermissionError(
          createLeaveType(reader, validType(`NOPE-${runMarker}`), { tx }),
        );
        expect(error.code).toBe("FORBIDDEN_SCOPE");
        const read = await getLeaveType(reader, annualTypeId, tx);
        expect(read.id).toBe(annualTypeId);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "updates policy fields and audits before/after",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await createLeaveType(
          actor,
          validType(`UPD-${runMarker}`),
          { tx },
        );
        const updated = await updateLeaveType(
          actor,
          created.id,
          {
            name: "Updated Leave",
            annualQuota: 20,
            active: false,
            expiryPolicy: { carryForwardPct: 25, expiry: "06-30" },
          },
          { tx },
        );
        expect(updated.name).toBe("Updated Leave");
        expect(Number(updated.annualQuota)).toBe(20);
        expect(updated.active).toBe(false);
        expect(updated.expiryPolicy).toEqual({
          carryForwardPct: 25,
          expiry: "06-30",
        });
        const rows = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_TYPE_UPDATED" },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.entityId).toBe(created.id);
        const before = rows[0]?.before as Record<string, unknown> | null;
        const after = rows[0]?.after as Record<string, unknown> | null;
        expect(before?.name).toBe(`${`UPD-${runMarker}`} Leave`);
        expect(after?.name).toBe("Updated Leave");
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "rejects a code change that collides with another type in the tenant",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await createLeaveType(
          actor,
          validType(`COL-${runMarker}`),
          { tx },
        );
        const error = await captureDomainError(
          updateLeaveType(
            actor,
            created.id,
            { code: `ANNUAL-${runMarker}` },
            { tx },
          ),
        );
        expect(error.code).toBe("DUPLICATE_LEAVE_TYPE");
        expect(error.httpStatus).toBe(409);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "deactivates a leave type idempotently and writes one audit row",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const created = await createLeaveType(
          actor,
          validType(`DEACT-${runMarker}`),
          { tx },
        );
        const deactivated = await deactivateLeaveType(actor, created.id, {
          tx,
        });
        expect(deactivated.active).toBe(false);
        const again = await deactivateLeaveType(actor, created.id, { tx });
        expect(again.active).toBe(false);
        const audits = await tx.auditEvent.findMany({
          where: { tenantId, action: "LEAVE_TYPE_DEACTIVATED" },
        });
        expect(audits).toHaveLength(1);
        expect(audits[0]?.entityId).toBe(created.id);
        const activeList = await listLeaveTypes(actor, { active: true }, tx);
        expect(activeList.data.map((row) => row.id)).not.toContain(created.id);
      });
    },
    DB_TEST_TIMEOUT,
  );
  it(
    "enforces tenant isolation on read, update and deactivate",
    async () => {
      await withRollback(async (tx) => {
        const actor = makeActor();
        const read = await captureDomainError(
          getLeaveType(actor, otherTypeId, tx),
        );
        expect(read.code).toBe("TENANT_SCOPE_VIOLATION");
        expect(read.httpStatus).toBe(403);
        const update = await captureDomainError(
          updateLeaveType(actor, otherTypeId, { name: "Hijack" }, { tx }),
        );
        expect(update.code).toBe("TENANT_SCOPE_VIOLATION");
        const deactivate = await captureDomainError(
          deactivateLeaveType(actor, otherTypeId, { tx }),
        );
        expect(deactivate.code).toBe("TENANT_SCOPE_VIOLATION");
        const missing = await captureDomainError(
          getLeaveType(actor, "missing-type-id", tx),
        );
        expect(missing.code).toBe("NOT_FOUND");
        expect(missing.httpStatus).toBe(404);
        const list = await listLeaveTypes(actor, {}, tx);
        expect(list.data.map((row) => row.id)).not.toContain(otherTypeId);
        expect(otherCompanyId).toBeTruthy();
      });
    },
    DB_TEST_TIMEOUT,
  );
});
