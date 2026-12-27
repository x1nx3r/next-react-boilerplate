import "dotenv/config";
import { linkUserToEmployeeByEmail } from "./identity-fixture";
import { ulid } from "ulid";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import * as requestsRoute from "@/app/api/v1/leave/requests/route";
import * as requestByIdRoute from "@/app/api/v1/leave/requests/[requestId]/route";
import * as decisionRoute from "@/app/api/v1/leave/requests/[requestId]/decision/route";
import * as cancelRoute from "@/app/api/v1/leave/requests/[requestId]/cancel/route";
import * as quotaRoute from "@/app/api/v1/leave/requests/quota/route";
import * as aliasLeavesRoute from "@/app/api/v1/leaves/route";
import * as aliasLeaveBalancesRoute from "@/app/api/v1/leave-balances/route";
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
vi.mock("@/lib/platform/outbox", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/platform/outbox")>();
  return {
    ...actual,
    dispatchEvents: async () => ({ processed: 0, delivered: 0, failed: 0 }),
  };
});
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
const past = new Date("2020-01-01T00:00:00.000Z");

let groupId: string;
let tenantId: string;
let companyId: string;
let requesterEmployeeId: string;
let managerEmployeeId: string;
let requesterUserId: string;
let managerUserId: string;
let hrdUserId: string;
let annualTypeId: string;
let detailRequestId: string;
const createdUserIds: string[] = [];
const createdRoleIds: string[] = [];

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

function makeActor(
  userId: string,
  permissions: string[],
  scopeType: ScopeTypeValue = "COMPANY",
): ActorContext {
  const scope: ActorScope = {
    scopeType,
    companyId,
    orgUnitId: null,
    effectiveFrom: past,
    effectiveTo: null,
  };
  return {
    userId,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(permissions),
    scopes: [scope],
    impersonation: null,
    requestId: "req_leave_routes_test",
  };
}
const requesterActor = () =>
  makeActor(requesterUserId, ["hris.leave.read", "hris.leave.request"], "OWN");
const managerActor = () =>
  makeActor(
    managerUserId,
    ["hris.leave.read", "hris.leave.approve"],
    "DIRECT_REPORTS",
  );
const hrdActor = () =>
  makeActor(
    hrdUserId,
    [
      "hris.leave.read",
      "hris.leave.approve",
      "hris.leave.override",
      "hris.leave.balance.adjust",
    ],
    "COMPANY",
  );

function jsonRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    rawBody?: string;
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
  if (options.body !== undefined || options.rawBody !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new Request(url, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
  });
}

function submitBody(overrides: Record<string, unknown> = {}) {
  return {
    leaveTypeId: annualTypeId,
    startDate: "2026-02-02",
    endDate: "2026-02-06",
    reason: "Family trip",
    ...overrides,
  };
}

async function createEmployee(
  code: string,
  email: string,
  employmentTypeId: string,
): Promise<string> {
  const person = await prisma.person.create({
    data: {
      tenantId,
      legalName: `Route Employee ${code}`,
      personalEmail: email,
    },
  });
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      personId: person.id,
      employeeCode: `${code}-${runMarker}`,
      companyId,
      status: "PREBOARDING",
      statusEffectiveAt: past,
    },
  });
  await prisma.employment.create({
    data: {
      tenantId,
      employeeId: employee.id,
      companyId,
      employmentTypeId,
      startDate: past,
      status: "ACTIVE",
      statusEffectiveAt: past,
    },
  });
  return employee.id;
}

async function createUser(email: string, name: string): Promise<string> {
  const user = await prisma.user.create({
    data: {
      tenantId,
      name,
      email,
      accountType: "EMPLOYEE",
      status: "ACTIVE",
    },
  });
  createdUserIds.push(user.id);
  return user.id;
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-${runMarker}`, name: "Leave Request Route Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-${runMarker}`,
      name: "Leave Request Route Tenant",
      status: "ACTIVE",
      defaultTimezone: "Asia/Jakarta",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `C-${runMarker}`,
      name: "Leave Request Route Company",
      status: "ACTIVE",
      timezone: "Asia/Jakarta",
    },
  });
  companyId = company.id;
  const fullTime = await prisma.masterValue.create({
    data: {
      tenantId,
      type: "EMPLOYMENT_TYPE",
      code: "FULL_TIME",
      name: "Full Time",
      rank: 1,
      active: true,
    },
  });
  const requesterEmail = `req-route-${runMarker}@example.com`;
  const managerEmail = `mgr-route-${runMarker}@example.com`;
  const hrdEmail = `hrd-route-${runMarker}@example.com`;
  requesterEmployeeId = await createEmployee(
    "REQ",
    requesterEmail,
    fullTime.id,
  );
  managerEmployeeId = await createEmployee("MGR", managerEmail, fullTime.id);
  const hrdEmployeeId = await createEmployee("HRD", hrdEmail, fullTime.id);
  requesterUserId = await createUser(requesterEmail, "Requester Route");
  managerUserId = await createUser(managerEmail, "Manager Route");
  hrdUserId = await createUser(hrdEmail, "HRD Route");
  await linkUserToEmployeeByEmail(prisma, {
    userId: requesterUserId,
    tenantId,
    email: requesterEmail,
    employeeId: requesterEmployeeId,
  });
  await linkUserToEmployeeByEmail(prisma, {
    userId: managerUserId,
    tenantId,
    email: managerEmail,
    employeeId: managerEmployeeId,
  });
  await linkUserToEmployeeByEmail(prisma, {
    userId: hrdUserId,
    tenantId,
    email: hrdEmail,
    employeeId: hrdEmployeeId,
  });
  const hrdRole = await prisma.role.create({
    data: {
      tenantId,
      code: "HRIS-ROLE-003",
      name: "HRD Route Role",
      kind: "TENANT",
      isSystem: false,
    },
  });
  createdRoleIds.push(hrdRole.id);
  await prisma.userRole.create({
    data: {
      userId: hrdUserId,
      roleId: hrdRole.id,
      companyId,
      effectiveFrom: past,
    },
  });
  await prisma.reportingAssignment.create({
    data: {
      tenantId,
      employeeId: requesterEmployeeId,
      managerEmployeeId,
      type: "PRIMARY",
      effectiveFrom: past,
    },
  });
  const type = await prisma.leaveType.create({
    data: {
      tenantId,
      code: `ANNUAL-${runMarker}`,
      name: "Annual Leave",
      unit: "DAY",
      paid: true,
      accrualMethod: "MONTHLY",
      annualQuota: "12",
      requiresAttachment: false,
      payrollImpact: false,
      eligibleEmploymentTypes: ["FULL_TIME"],
      active: true,
    },
  });
  annualTypeId = type.id;
  await prisma.leaveBalance.create({
    data: {
      tenantId,
      employeeId: requesterEmployeeId,
      leaveTypeId: annualTypeId,
      periodYear: 2026,
      granted: "12",
    },
  });
  const detailRequest = await prisma.leaveRequest.create({
    data: {
      tenantId,
      employeeId: requesterEmployeeId,
      leaveTypeId: annualTypeId,
      startDate: new Date("2026-04-01T00:00:00.000Z"),
      endDate: new Date("2026-04-01T00:00:00.000Z"),
      daysRequested: "1",
      reason: "Fixture detail",
      status: "APPROVED",
      requestedBy: requesterUserId,
    },
  });
  detailRequestId = detailRequest.id;
  await prisma.workflowDefinition.create({
    data: {
      tenantId,
      type: "LEAVE_REQUEST",
      version: 1,
      active: true,
      config: {
        steps: [
          {
            key: "manager",
            mode: "SEQUENTIAL",
            approverSource: "MANAGER",
            slaHours: 48,
          },
          {
            key: "hrd",
            mode: "SEQUENTIAL",
            approverSource: "ROLE",
            roleCode: "HRIS-ROLE-003",
            slaHours: 72,
          },
        ],
        allowSelfApproval: false,
      },
    },
  });
});

afterAll(async () => {
  await prisma.notificationMessage.deleteMany({ where: { tenantId } });
  await prisma.workflowTask.deleteMany({ where: { tenantId } });
  await prisma.approvalAction.deleteMany({ where: { tenantId } });
  await prisma.workflowInstance.deleteMany({ where: { tenantId } });
  await prisma.workflowDefinition.deleteMany({ where: { tenantId } });
  await prisma.attendanceDay.deleteMany({ where: { tenantId } });
  await prisma.leaveRequest.deleteMany({ where: { tenantId } });
  await prisma.leaveBalanceLedger.deleteMany({ where: { tenantId } });
  await prisma.leaveBalance.deleteMany({ where: { tenantId } });
  await prisma.leaveType.deleteMany({ where: { tenantId } });
  await prisma.reportingAssignment.deleteMany({ where: { tenantId } });
  await prisma.employment.deleteMany({ where: { tenantId } });
  await prisma.employee.deleteMany({ where: { tenantId } });
  await prisma.person.deleteMany({ where: { tenantId } });
  if (createdUserIds.length > 0) {
    await prisma.userRole.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
  }
  if (createdRoleIds.length > 0) {
    await prisma.role.deleteMany({ where: { id: { in: createdRoleIds } } });
  }
  await prisma.masterValue.deleteMany({ where: { tenantId } });
  await prisma.identityLink.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});

describe("leave request routes", () => {
  it("requires authentication and echoes X-Request-Id on errors", async () => {
    routeState.actor = null;
    const response = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests", {
        requestId: "req_no_actor",
      }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("x-request-id")).toBe("req_no_actor");
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("lists requests in the standard envelope and validates filters", async () => {
    routeState.actor = requesterActor();
    const list = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests?limit=10"),
    );
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      data: unknown[];
      nextCursor: string | null;
    };
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.nextCursor).toBeNull();
    const alias = await aliasLeavesRoute.GET(
      jsonRequest("http://localhost/api/v1/leaves?limit=10"),
    );
    expect(alias.status).toBe(200);
    const badStatus = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests?status=PENDING"),
    );
    expect(badStatus.status).toBe(422);
    const badLimit = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests?limit=abc"),
    );
    expect(badLimit.status).toBe(422);
    const blankEmployee = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests?employeeId=%20%20"),
    );
    expect(blankEmployee.status).toBe(422);
    const blankType = await requestsRoute.GET(
      jsonRequest("http://localhost/api/v1/leave/requests?leaveTypeId=%20%20"),
    );
    expect(blankType.status).toBe(422);
  });

  it("requires idempotency on submit, accepts body client_request_id and validates input", async () => {
    routeState.actor = requesterActor();
    const noKey = await requestsRoute.POST(
      jsonRequest("http://localhost/api/v1/leave/requests", {
        method: "POST",
        body: submitBody(),
      }),
    );
    expect(noKey.status).toBe(422);
    const malformed = await requestsRoute.POST(
      jsonRequest("http://localhost/api/v1/leave/requests", {
        method: "POST",
        idempotencyKey: `malformed-${runMarker}`,
        rawBody: "{bad json",
      }),
    );
    expect(malformed.status).toBe(422);
    const badDate = await requestsRoute.POST(
      jsonRequest("http://localhost/api/v1/leave/requests", {
        method: "POST",
        idempotencyKey: `bad-date-${runMarker}`,
        body: submitBody({ startDate: "2026-02-30" }),
      }),
    );
    expect(badDate.status).toBe(422);
    await withRollback(async (tx) => {
      routeState.tx = tx;
      routeState.actor = hrdActor();
      const overrideMissingReason = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          idempotencyKey: `override-${runMarker}`,
          body: submitBody({
            employeeId: requesterEmployeeId,
            startDate: "2026-03-02",
            endDate: "2026-03-02",
          }),
        }),
      );
      expect(overrideMissingReason.status).toBe(403);
      const overrideBody = (await overrideMissingReason.json()) as {
        error: { code: string };
      };
      expect(overrideBody.error.code).toBe("OVERRIDE_FORBIDDEN");
      routeState.actor = requesterActor();
      routeState.idempotencyCalls.length = 0;
      const created = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          body: submitBody({ client_request_id: `cr-${runMarker}` }),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: {
          id: string;
          status: string;
          daysRequested: number;
          workflow: { status: string };
        };
      };
      expect(createdBody.data.status).toBe("SUBMITTED");
      expect(createdBody.data.daysRequested).toBe(5);
      expect(createdBody.data.workflow.status).toBe("IN_REVIEW");
      expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
        "POST /api/v1/leave/requests",
      );
      expect(routeState.idempotencyCalls[0]?.key).toBe(`cr-${runMarker}`);
      const overlap = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          idempotencyKey: `overlap-${runMarker}`,
          body: submitBody(),
        }),
      );
      expect(overlap.status).toBe(409);
      const overlapBody = (await overlap.json()) as {
        error: { code: string };
      };
      expect(overlapBody.error.code).toBe("LEAVE_OVERLAP");
      const detail = await requestByIdRoute.GET(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${detailRequestId}`,
        ),
        { params: Promise.resolve({ requestId: detailRequestId }) },
      );
      expect(detail.status).toBe(200);
      const detailBody = (await detail.json()) as {
        data: { id: string; leaveType: { code: string } };
      };
      expect(detailBody.data.id).toBe(detailRequestId);
      const aliasDetail = await requestByIdRoute.GET(
        jsonRequest(`http://localhost/api/v1/leaves/${detailRequestId}`),
        { params: Promise.resolve({ requestId: detailRequestId }) },
      );
      expect(aliasDetail.status).toBe(200);
      const missingDetail = await requestByIdRoute.GET(
        jsonRequest("http://localhost/api/v1/leave/requests/does-not-exist"),
        { params: Promise.resolve({ requestId: "does-not-exist" }) },
      );
      expect(missingDetail.status).toBe(404);
    });
  });

  it("decides through the workflow task route and enforces key and action validation", async () => {
    await withRollback(async (tx) => {
      routeState.tx = tx;
      routeState.actor = requesterActor();
      const created = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          idempotencyKey: `decide-create-${runMarker}`,
          body: submitBody(),
        }),
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as { data: { id: string } };
      const requestId = createdBody.data.id;
      routeState.actor = managerActor();
      const noKey = await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          { method: "PATCH", body: { action: "APPROVE" } },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(noKey.status).toBe(422);
      const badAction = await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          {
            method: "PATCH",
            idempotencyKey: `bad-action-${runMarker}`,
            body: { action: "CANCEL" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(badAction.status).toBe(422);
      routeState.idempotencyCalls.length = 0;
      const first = await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          {
            method: "PATCH",
            idempotencyKey: `manager-approve-${runMarker}`,
            body: { action: "APPROVE", comment: "manager ok" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(first.status).toBe(200);
      const firstBody = (await first.json()) as {
        data: { status: string; workflow: { currentStep: string } };
      };
      expect(firstBody.data.status).toBe("IN_REVIEW");
      expect(firstBody.data.workflow.currentStep).toBe("hrd");
      expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
        `PATCH /api/v1/leave/requests/${requestId}/decision`,
      );
      routeState.actor = hrdActor();
      const second = await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          {
            method: "PATCH",
            idempotencyKey: `hrd-approve-${runMarker}`,
            body: { action: "APPROVE", comment: "hrd ok" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(second.status).toBe(200);
      const secondBody = (await second.json()) as {
        data: { status: string; workflow: { status: string } };
      };
      expect(secondBody.data.status).toBe("APPROVED");
      expect(secondBody.data.workflow.status).toBe("COMPLETED");
    });
  });

  it("cancels through the route with idempotency, reason rules and quota endpoint shape", async () => {
    await withRollback(async (tx) => {
      routeState.tx = tx;
      routeState.actor = requesterActor();
      const created = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          idempotencyKey: `cancel-create-${runMarker}`,
          body: submitBody(),
        }),
      );
      const createdBody = (await created.json()) as { data: { id: string } };
      const requestId = createdBody.data.id;
      const noKey = await cancelRoute.POST(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/cancel`,
          { method: "POST", body: {} },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(noKey.status).toBe(422);
      routeState.idempotencyCalls.length = 0;
      const cancelled = await cancelRoute.POST(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/cancel`,
          {
            method: "POST",
            idempotencyKey: `cancel-${runMarker}`,
            body: {},
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(cancelled.status).toBe(200);
      const cancelledBody = (await cancelled.json()) as {
        data: { status: string };
      };
      expect(cancelledBody.data.status).toBe("CANCELLED");
      expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
        `POST /api/v1/leave/requests/${requestId}/cancel`,
      );
      const quota = await quotaRoute.GET(
        jsonRequest("http://localhost/api/v1/leave/requests/quota"),
      );
      expect(quota.status).toBe(200);
      const quotaBody = (await quota.json()) as {
        data: Array<{
          leaveTypeId: string;
          entitlement: number;
          reserved: number;
          used: number;
          available: number;
        }>;
        asOf: string;
      };
      expect(typeof quotaBody.asOf).toBe("string");
      const row = quotaBody.data.find(
        (entry) => entry.leaveTypeId === annualTypeId,
      );
      expect(row).toBeDefined();
      expect(row?.entitlement).toBe(12);
      expect(row?.reserved).toBe(0);
      expect(row?.used).toBe(0);
      expect(row?.available).toBe(12);
      const aliasBalances = await aliasLeaveBalancesRoute.GET(
        jsonRequest("http://localhost/api/v1/leave-balances"),
      );
      expect(aliasBalances.status).toBe(200);
    });
  });

  it("rejects post-approval cancel without a reason and accepts one with a reason", async () => {
    await withRollback(async (tx) => {
      routeState.tx = tx;
      routeState.actor = requesterActor();
      const created = await requestsRoute.POST(
        jsonRequest("http://localhost/api/v1/leave/requests", {
          method: "POST",
          idempotencyKey: `postapprove-create-${runMarker}`,
          body: submitBody(),
        }),
      );
      const requestId = ((await created.json()) as { data: { id: string } })
        .data.id;
      routeState.actor = managerActor();
      await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          {
            method: "PATCH",
            idempotencyKey: `postapprove-mgr-${runMarker}`,
            body: { action: "APPROVE" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      routeState.actor = hrdActor();
      await decisionRoute.PATCH(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/decision`,
          {
            method: "PATCH",
            idempotencyKey: `postapprove-hrd-${runMarker}`,
            body: { action: "APPROVE" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      routeState.actor = requesterActor();
      const noReason = await cancelRoute.POST(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/cancel`,
          {
            method: "POST",
            idempotencyKey: `postapprove-noreason-${runMarker}`,
            body: {},
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(noReason.status).toBe(422);
      const noReasonBody = (await noReason.json()) as {
        error: { code: string };
      };
      expect(noReasonBody.error.code).toBe("REASON_REQUIRED");
      const withReason = await cancelRoute.POST(
        jsonRequest(
          `http://localhost/api/v1/leave/requests/${requestId}/cancel`,
          {
            method: "POST",
            idempotencyKey: `postapprove-reason-${runMarker}`,
            body: { reason: "Plans changed" },
          },
        ),
        { params: Promise.resolve({ requestId }) },
      );
      expect(withReason.status).toBe(200);
      const withReasonBody = (await withReason.json()) as {
        data: { status: string };
      };
      expect(withReasonBody.data.status).toBe("CANCELLED");
    });
  });
});
