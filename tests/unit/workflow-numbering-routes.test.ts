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
import * as employeeCodeTemplatesRoute from "@/app/api/v1/employee-code-templates/route";
import * as workflowForceCloseRoute from "@/app/api/v1/workflows/[instanceId]/force-close/route";
import type { ActorContext } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";

const routeState = vi.hoisted(() => ({ actor: null as unknown }));
vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));

process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@127.0.0.1:5432/next_boilerplate?schema=public";
const prisma = getPlatformPrisma();
const runMarker = ulid();
const DAY_MS = 24 * 60 * 60 * 1000;
let groupId: string;
let tenantId: string;
let companyId: string;

function makeActor(permissions: string[]): ActorContext {
  const now = new Date();
  return {
    userId: `route-user-${runMarker}`,
    tenantId,
    companyIds: [companyId],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date(now.getTime() - 60_000),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_route_test",
  };
}

function jsonRequest(
  url: string,
  method: string,
  body: Record<string, unknown>,
  idempotencyKey?: string,
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  return new Request(url, {
    method,
    headers,
    body: JSON.stringify(body),
  });
}

async function createStaleInstance(): Promise<string> {
  const instance = await prisma.workflowInstance.create({
    data: {
      tenantId,
      companyId,
      type: "LEAVE_REQUEST",
      entityType: "LeaveRequest",
      entityId: `leave-${ulid()}`,
      status: "IN_REVIEW",
      currentStep: "hrd",
      requestedBy: `requester-${runMarker}`,
      startedAt: new Date(Date.now() - 31 * DAY_MS),
    },
  });
  await prisma.workflowTask.create({
    data: {
      tenantId,
      instanceId: instance.id,
      stepKey: "hrd",
      stepIndex: 0,
      status: "PENDING",
      assigneeUserId: `approver-${runMarker}`,
    },
  });
  return instance.id;
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `TEST-WNR-GROUP-${runMarker}`, name: "Route test group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `TEST-WNR-TENANT-${runMarker}`,
      name: "Route test tenant",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `WNR-${runMarker}`,
      name: "Route test company",
    },
  });
  companyId = company.id;
});

afterEach(async () => {
  routeState.actor = null;
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.employeeCodeTemplate.deleteMany({ where: { tenantId } });
  await prisma.approvalAction.deleteMany({ where: { tenantId } });
  await prisma.workflowTask.deleteMany({ where: { tenantId } });
  await prisma.workflowInstance.deleteMany({ where: { tenantId } });
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.auditEvent.deleteMany({ where: { tenantId } });
  });
});

afterAll(async () => {
  try {
    const [auditCount, actionCount, templateCount, idempotencyCount] =
      await Promise.all([
        prisma.auditEvent.count({ where: { tenantId } }),
        prisma.approvalAction.count({ where: { tenantId } }),
        prisma.employeeCodeTemplate.count({ where: { tenantId } }),
        prisma.idempotencyKey.count({ where: { tenantId } }),
      ]);
    if (
      auditCount !== 0 ||
      actionCount !== 0 ||
      templateCount !== 0 ||
      idempotencyCount !== 0
    ) {
      throw new Error("Expected route test fixtures to be fully cleaned.");
    }
    await prisma.company.delete({ where: { id: companyId } });
    await prisma.tenant.delete({ where: { id: tenantId } });
    await prisma.group.delete({ where: { id: groupId } });
  } finally {
    await prisma.$disconnect();
  }
});

describe("POST /api/v1/workflows/:instanceId/force-close route", () => {
  it("force-closes a stale instance and replays idempotent requests", async () => {
    const instanceId = await createStaleInstance();
    routeState.actor = makeActor(["hris.workflow.force_close"]);
    const key = `force-close-${runMarker}`;
    const request = () =>
      jsonRequest(
        `http://localhost/api/v1/workflows/${instanceId}/force-close`,
        "POST",
        { reason: "stale review cleanup", client_request_id: key },
        key,
      );
    const first = await workflowForceCloseRoute.POST(request(), {
      params: Promise.resolve({ instanceId }),
    });
    expect(first.status).toBe(200);
    expect(first.headers.get("x-request-id")).toBeTruthy();
    const firstBody = (await first.json()) as {
      data: { status: string; cancelledAt: string | null };
    };
    expect(firstBody.data.status).toBe("CANCELLED");
    expect(firstBody.data.cancelledAt).toBeTruthy();

    const replay = await workflowForceCloseRoute.POST(request(), {
      params: Promise.resolve({ instanceId }),
    });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(firstBody);
    const task = await prisma.workflowTask.findFirstOrThrow({
      where: { instanceId },
    });
    expect(task.status).toBe("CANCELLED");
    const actionCount = await prisma.approvalAction.count({
      where: { instanceId, action: "FORCE_CLOSE" },
    });
    expect(actionCount).toBe(1);
    const auditCount = await prisma.auditEvent.count({
      where: {
        tenantId,
        entityId: instanceId,
        action: "WORKFLOW_FORCE_CLOSED",
      },
    });
    expect(auditCount).toBe(1);
  });

  it("requires an idempotency key, permission and a reason", async () => {
    const instanceId = await createStaleInstance();
    routeState.actor = makeActor(["hris.workflow.force_close"]);
    const missingKey = await workflowForceCloseRoute.POST(
      jsonRequest(
        `http://localhost/api/v1/workflows/${instanceId}/force-close`,
        "POST",
        { reason: "stale" },
      ),
      { params: Promise.resolve({ instanceId }) },
    );
    expect(missingKey.status).toBe(422);
    const missingReason = await workflowForceCloseRoute.POST(
      jsonRequest(
        `http://localhost/api/v1/workflows/${instanceId}/force-close`,
        "POST",
        { reason: "   " },
        `force-close-reason-${runMarker}`,
      ),
      { params: Promise.resolve({ instanceId }) },
    );
    expect(missingReason.status).toBe(422);
    routeState.actor = makeActor([]);
    const denied = await workflowForceCloseRoute.POST(
      jsonRequest(
        `http://localhost/api/v1/workflows/${instanceId}/force-close`,
        "POST",
        { reason: "stale" },
        `force-close-denied-${runMarker}`,
      ),
      { params: Promise.resolve({ instanceId }) },
    );
    expect(denied.status).toBe(403);
  });
});

describe("GET/PUT /api/v1/employee-code-templates route", () => {
  it("upserts idempotently, lists the active template and audits it", async () => {
    routeState.actor = makeActor(["hris.numbering.configure"]);
    const key = `template-put-${runMarker}`;
    const body = {
      prefix: "EMP-",
      sequenceLength: 4,
      yearFlag: true,
      resetPolicy: "YEARLY",
      startSequence: 5,
      client_request_id: key,
    };
    const put = await employeeCodeTemplatesRoute.PUT(
      jsonRequest(
        "http://localhost/api/v1/employee-code-templates",
        "PUT",
        body,
        key,
      ),
    );
    expect(put.status).toBe(200);
    const putBody = (await put.json()) as {
      data: { id: string; prefix: string; nextSequence: number };
    };
    expect(putBody.data.prefix).toBe("EMP-");
    expect(putBody.data.nextSequence).toBe(5);
    const replay = await employeeCodeTemplatesRoute.PUT(
      jsonRequest(
        "http://localhost/api/v1/employee-code-templates",
        "PUT",
        body,
        key,
      ),
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(putBody);
    const conflict = await employeeCodeTemplatesRoute.PUT(
      jsonRequest(
        "http://localhost/api/v1/employee-code-templates",
        "PUT",
        { ...body, prefix: "STF-" },
        key,
      ),
    );
    expect(conflict.status).toBe(409);
    const get = await employeeCodeTemplatesRoute.GET(
      new Request("http://localhost/api/v1/employee-code-templates", {
        method: "GET",
      }),
    );
    expect(get.status).toBe(200);
    const getBody = (await get.json()) as {
      data: Array<{ id: string; prefix: string }>;
    };
    expect(getBody.data).toHaveLength(1);
    expect(getBody.data[0]?.id).toBe(putBody.data.id);
    expect(
      await prisma.auditEvent.count({
        where: {
          tenantId,
          action: "EMPLOYEE_CODE_TEMPLATE_UPDATED",
          entityId: putBody.data.id,
        },
      }),
    ).toBe(1);
  });

  it("rejects unauthorized reads and invalid template payloads", async () => {
    routeState.actor = makeActor(["hris.employee.read"]);
    const denied = await employeeCodeTemplatesRoute.GET(
      new Request("http://localhost/api/v1/employee-code-templates", {
        method: "GET",
      }),
    );
    expect(denied.status).toBe(403);
    routeState.actor = makeActor(["hris.numbering.configure"]);
    const invalid = await employeeCodeTemplatesRoute.PUT(
      jsonRequest(
        "http://localhost/api/v1/employee-code-templates",
        "PUT",
        { prefix: "-bad", sequenceLength: 99 },
        `template-invalid-${runMarker}`,
      ),
    );
    expect(invalid.status).toBe(422);
  });
});
