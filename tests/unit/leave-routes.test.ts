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
import * as typesRoute from "@/app/api/v1/leave/types/route";
import * as typeByIdRoute from "@/app/api/v1/leave/types/[typeId]/route";
import * as balancesRoute from "@/app/api/v1/leave/balances/route";
import * as adjustmentsRoute from "@/app/api/v1/leave/adjustments/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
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
let editableTypeId: string;
let otherTypeId: string;
let employeeId: string;
let otherTenantEmployeeId: string;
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
      "hris.leave.policy.manage",
      "hris.leave.balance.adjust",
    ]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_route_actor",
    ...overrides,
  };
}
function jsonRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    idempotencyKey?: string;
    requestId?: string;
  } = {},
): Request {
  const headers = new Headers();
  if (options.idempotencyKey) {
    headers.set("idempotency-key", options.idempotencyKey);
  }
  if (options.requestId) {
    headers.set("x-request-id", options.requestId);
  }
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new Request(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}
function typePayload(code: string, overrides: Record<string, unknown> = {}) {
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
  };
}
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Leave Route Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Leave Route Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const other = await prisma.tenant.create({
    data: {
      groupId,
      code: `OT-${runMarker}`,
      name: "Other Route Tenant",
      status: "ACTIVE",
    },
  });
  otherTenantId = other.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Route Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
  const otherCompany = await prisma.company.create({
    data: {
      tenantId: otherTenantId,
      groupId,
      code: `OC-${runMarker}`,
      name: "Other Route Company",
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
  const editable = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `EDIT-${runMarker}`,
      name: "Editable Leave",
      unit: "DAY",
      accrualMethod: "NONE",
      eligibleEmploymentTypes: [],
    },
  });
  editableTypeId = editable.id;
  const foreignType = await prisma.leaveType.create({
    data: {
      tenantId: otherTenantId,
      code: "FOREIGN",
      name: "Foreign Leave",
      unit: "DAY",
      accrualMethod: "NONE",
      eligibleEmploymentTypes: [],
    },
  });
  otherTypeId = foreignType.id;
  const person = await prisma.person.create({
    data: {
      tenantId,
      legalName: "Route Employee",
      personalEmail: `route-emp-${runMarker}@example.com`,
    },
  });
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `RT-${runMarker}`,
      companyId,
      status: "PREBOARDING",
      statusEffectiveAt: PAST,
    },
  });
  employeeId = employee.id;
  await prisma.leaveBalance.create({
    data: {
      tenantId,
      employeeId,
      leaveTypeId,
      periodYear: PERIOD_YEAR,
      granted: "12",
    },
  });
  const foreignPerson = await prisma.person.create({
    data: {
      tenantId: otherTenantId,
      legalName: "Foreign Employee",
      personalEmail: `foreign-emp-${runMarker}@example.com`,
    },
  });
  const foreignEmployee = await prisma.employee.create({
    data: {
      tenantId: otherTenantId,
      personId: foreignPerson.id,
      employeeCode: `FE-${runMarker}`,
      companyId: otherCompanyId,
      status: "PREBOARDING",
      statusEffectiveAt: PAST,
    },
  });
  otherTenantEmployeeId = foreignEmployee.id;
});
afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls = [];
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
  await prisma.employee.deleteMany({
    where: { tenantId: { in: [tenantId, otherTenantId] } },
  });
  await prisma.person.deleteMany({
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
describe("leave types routes", () => {
  it("returns 401 when no actor is present", async () => {
    routeState.actor = null;
    const response = await typesRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/types", {
        requestId: "req_no_actor",
      }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("x-request-id")).toBe("req_no_actor");
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("UNAUTHORIZED");
  });
  it("lists types in the standard envelope", async () => {
    routeState.actor = makeActor();
    const response = await typesRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/types?active=true"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Array<{ id: string; code: string }>;
      nextCursor: string | null;
    };
    expect(body.data.map((row) => row.id)).toContain(leaveTypeId);
    expect(body.nextCursor).toBeNull();
  });
  it("requires an idempotency key on create", async () => {
    routeState.actor = makeActor();
    const response = await typesRoute.POST(
      jsonRequest("http://localhost/api/v1/leave/types", {
        method: "POST",
        body: typePayload("NO_KEY"),
      }),
    );
    expect(response.status).toBe(422);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_FAILED");
  });
  it("creates a type with idempotency and maps duplicate code to 409", async () => {
    routeState.actor = makeActor();
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const created = await typesRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/types", {
          method: "POST",
          idempotencyKey: `key-create-${runMarker}`,
          body: typePayload(`ROUTE-${runMarker}`),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: { id: string; code: string };
      };
      expect(createdBody.data.code).toBe(`ROUTE-${runMarker}`);
      expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
        "POST /api/v1/leave/types",
      );
      const duplicate = await typesRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/types", {
          method: "POST",
          idempotencyKey: `key-dupe-${runMarker}`,
          body: typePayload(`ANNUAL-${runMarker}`),
        }),
      );
      expect(duplicate.status).toBe(409);
      const duplicateBody = (await duplicate.json()) as {
        error: { code: string };
      };
      expect(duplicateBody.error.code).toBe("DUPLICATE_LEAVE_TYPE");
    });
  });
  it("updates, reads and deactivates a type by id", async () => {
    routeState.actor = makeActor();
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const patched = await typeByIdRoute.PATCH(
        jsonRequest(`http://localhost/api/v1/leave/types/${editableTypeId}`, {
          method: "PATCH",
          idempotencyKey: `key-patch-${runMarker}`,
          body: {
            name: "Renamed Leave",
            annualQuota: 5,
            accrualMethod: "ANNUAL_GRANT",
          },
        }),
        { params: Promise.resolve({ typeId: editableTypeId }) },
      );
      expect(patched.status).toBe(200);
      const patchedBody = (await patched.json()) as {
        data: { name: string; annualQuota: string };
      };
      expect(patchedBody.data.name).toBe("Renamed Leave");
      expect(Number(patchedBody.data.annualQuota)).toBe(5);
      const removed = await typeByIdRoute.DELETE(
        jsonRequest(`http://localhost/api/v1/leave/types/${editableTypeId}`, {
          method: "DELETE",
          idempotencyKey: `key-delete-${runMarker}`,
        }),
        { params: Promise.resolve({ typeId: editableTypeId }) },
      );
      expect(removed.status).toBe(200);
      const removedBody = (await removed.json()) as {
        data: { active: boolean };
      };
      expect(removedBody.data.active).toBe(false);
    });
    const read = await typeByIdRoute.GET(
      jsonRequest(`http://localhost/api/v1/leave/types/${editableTypeId}`),
      { params: Promise.resolve({ typeId: editableTypeId }) },
    );
    expect(read.status).toBe(200);
    const foreign = await typeByIdRoute.GET(
      jsonRequest(`http://localhost/api/v1/leave/types/${otherTypeId}`),
      { params: Promise.resolve({ typeId: otherTypeId }) },
    );
    expect(foreign.status).toBe(403);
    const foreignBody = (await foreign.json()) as {
      error: { code: string };
    };
    expect(foreignBody.error.code).toBe("TENANT_SCOPE_VIOLATION");
  });
});
describe("leave balances and adjustments routes", () => {
  it("returns balances with asOf and validates query filters", async () => {
    routeState.actor = makeActor();
    const response = await balancesRoute.GET(
      jsonRequest(
        `http://localhost/api/v1/leave/balances?employeeId=${employeeId}&periodYear=${PERIOD_YEAR}`,
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Array<{
        employeeId: string;
        available: number;
        entitlement: number;
        leaveType: { code: string };
      }>;
      asOf: string;
    };
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.employeeId).toBe(employeeId);
    expect(body.data[0]?.available).toBe(12);
    expect(body.data[0]?.entitlement).toBe(12);
    expect(typeof body.asOf).toBe("string");
    const invalid = await balancesRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/balances?periodYear=abc"),
    );
    expect(invalid.status).toBe(422);
    const foreign = await balancesRoute.GET(
      jsonRequest(
        `http://localhost/api/v1/leave/balances?employeeId=${otherTenantEmployeeId}`,
      ),
    );
    expect(foreign.status).toBe(403);
    const foreignBody = (await foreign.json()) as {
      error: { code: string };
    };
    expect(foreignBody.error.code).toBe("TENANT_SCOPE_VIOLATION");
  });
  it("requires an idempotency key and reason on adjustments", async () => {
    routeState.actor = makeActor();
    const noKey = await adjustmentsRoute.POST(
      jsonRequest("http://localhost/api/v1/leave/adjustments", {
        method: "POST",
        body: {
          employeeId,
          leaveTypeId,
          periodYear: PERIOD_YEAR,
          delta: 1,
          reason: "Missing key",
        },
      }),
    );
    expect(noKey.status).toBe(422);
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const noReason = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-noreason-${runMarker}`,
          body: {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            delta: 1,
          },
        }),
      );
      expect(noReason.status).toBe(422);
      const noReasonBody = (await noReason.json()) as {
        error: { code: string };
      };
      expect(noReasonBody.error.code).toBe("REASON_REQUIRED");
    });
  });
  it("applies an adjustment and maps 404/409/422/403 semantics", async () => {
    routeState.actor = makeActor();
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const ok = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-ok-${runMarker}`,
          body: {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            delta: 2.5,
            reason: "Correction",
          },
        }),
      );
      expect(ok.status).toBe(201);
      const okBody = (await ok.json()) as {
        data: { opening: number; available: number; reason?: string };
      };
      expect(okBody.data.opening).toBe(2.5);
      expect(okBody.data.available).toBe(14.5);
      expect(routeState.idempotencyCalls.at(-1)?.scopeKey).toBe(
        "POST /api/v1/leave/adjustments",
      );
      const stale = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-stale-${runMarker}`,
          body: {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            delta: 1,
            reason: "Stale",
            expectedVersion: 99,
          },
        }),
      );
      expect(stale.status).toBe(409);
      const staleBody = (await stale.json()) as { error: { code: string } };
      expect(staleBody.error.code).toBe("CONFLICT_STATE");
      const missing = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-missing-${runMarker}`,
          body: {
            employeeId: "missing",
            leaveTypeId,
            delta: 1,
            reason: "Missing",
          },
        }),
      );
      expect(missing.status).toBe(404);
      const invalid = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-invalid-${runMarker}`,
          body: {
            employeeId,
            leaveTypeId,
            delta: 0,
            reason: "Zero",
          },
        }),
      );
      expect(invalid.status).toBe(422);
    });
    routeState.actor = makeActor({ permissions: new Set(["hris.leave.read"]) });
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const forbidden = await adjustmentsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/adjustments", {
          method: "POST",
          idempotencyKey: `key-adjust-forbidden-${runMarker}`,
          body: {
            employeeId,
            leaveTypeId,
            periodYear: PERIOD_YEAR,
            delta: 1,
            reason: "No permission",
          },
        }),
      );
      expect(forbidden.status).toBe(403);
    });
  });
  it("lists adjustments in scope", async () => {
    routeState.actor = makeActor();
    const response = await adjustmentsRoute.GET(
      jsonRequest(
        `http://localhost/api/v1/leave/adjustments?employeeId=${employeeId}`,
      ),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });
});
