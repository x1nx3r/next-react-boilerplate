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
import * as typeByIdRoute from "@/app/api/v1/leave/types/[typeId]/route";
import type {
  ActorContext,
  ActorScope,
  ScopeTypeValue,
} from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
const routeState = vi.hoisted(() => ({ actor: null as unknown }));
vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const PAST = new Date("2020-01-01T00:00:00.000Z");
let groupId: string;
let tenantId: string;
let companyId: string;
let leaveTypeId: string;
function makeScope(scopeType: ScopeTypeValue): ActorScope {
  return {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
  };
}
function makeActor(): ActorContext {
  return {
    userId: `user-${runMarker}`,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(["hris.leave.read", "hris.leave.policy.manage"]),
    scopes: [makeScope("COMPANY")],
    impersonation: null,
    requestId: "req_delete_idempotency_test",
  };
}
function deleteRequest(body: unknown): Request {
  return new Request(`http://localhost/api/v1/leave/types/${leaveTypeId}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Delete Idempotency Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Delete Idempotency Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Delete Idempotency Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
  const leaveType = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `INACTIVE-${runMarker}`,
      name: "Inactive Leave",
      unit: "DAY",
      accrualMethod: "NONE",
      active: false,
      eligibleEmploymentTypes: [],
    },
  });
  leaveTypeId = leaveType.id;
});
afterEach(() => {
  routeState.actor = null;
});
afterAll(async () => {
  const auditCount = await prisma.auditEvent.count({ where: { tenantId } });
  if (auditCount !== 0) {
    throw new Error(`Expected rollback-only audit rows, found ${auditCount}.`);
  }
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.leaveType.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});
describe("DELETE leave type idempotency", () => {
  it("accepts a body-only client_request_id, replays it, and rejects a different payload", async () => {
    routeState.actor = makeActor();
    const key = `delete-key-${runMarker}`;
    const first = await typeByIdRoute.DELETE(
      deleteRequest({ client_request_id: key, note: "first" }),
      { params: Promise.resolve({ typeId: leaveTypeId }) },
    );
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      data: { id: string; active: boolean };
    };
    expect(firstBody.data.id).toBe(leaveTypeId);
    expect(firstBody.data.active).toBe(false);
    const second = await typeByIdRoute.DELETE(
      deleteRequest({ client_request_id: key, note: "first" }),
      { params: Promise.resolve({ typeId: leaveTypeId }) },
    );
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as {
      data: { id: string; active: boolean };
    };
    expect(secondBody.data.id).toBe(firstBody.data.id);
    const conflict = await typeByIdRoute.DELETE(
      deleteRequest({ client_request_id: key, note: "second" }),
      { params: Promise.resolve({ typeId: leaveTypeId }) },
    );
    expect(conflict.status).toBe(409);
    const conflictBody = (await conflict.json()) as {
      error: { code: string };
    };
    expect(conflictBody.error.code).toBe("IDEMPOTENCY_CONFLICT");
    const keys = await prisma.idempotencyKey.findMany({
      where: { tenantId, key },
    });
    expect(keys).toHaveLength(1);
    expect(keys[0]?.scopeKey).toBe(`DELETE /api/v1/leave/types/${leaveTypeId}`);
  }, 20_000);
});
