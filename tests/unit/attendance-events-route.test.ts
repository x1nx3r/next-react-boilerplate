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
import * as eventsRoute from "@/app/api/v1/attendance/events/route";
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
let groupId: string;
let tenantId: string;

function makeActor(): ActorContext {
  return {
    userId: `user-events-${runMarker}`,
    tenantId,
    companyIds: [],
    permissions: new Set(["hris.attendance.event.ingest"]),
    scopes: [
      {
        scopeType: "TENANT",
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_events_route_test",
  };
}

function postRequest(input: {
  headerKey?: string;
  body: Record<string, unknown>;
}): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (input.headerKey) headers["idempotency-key"] = input.headerKey;
  return new Request("http://localhost/api/v1/attendance/events", {
    method: "POST",
    headers,
    body: JSON.stringify(input.body),
  });
}

beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `G-EVR-${runMarker}`, name: "Events Route Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `T-EVR-${runMarker}`,
      name: "Events Route Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
});

afterEach(() => {
  routeState.actor = null;
});

afterAll(async () => {
  const auditCount = await prisma.auditEvent.count({ where: { tenantId } });
  if (auditCount !== 0) {
    throw new Error(`Expected no audit rows, found ${auditCount}.`);
  }
  await prisma.idempotencyKey.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});

describe("POST /api/v1/attendance/events idempotency", () => {
  it("requires an Idempotency-Key header or client_request_id", async () => {
    routeState.actor = makeActor();
    const response = await eventsRoute.POST(
      postRequest({ body: { events: [] } }),
    );
    expect(response.status).toBe(422);
    const payload = (await response.json()) as {
      error: { code: string; fields?: Record<string, string> };
    };
    expect(payload.error.code).toBe("VALIDATION_FAILED");
    expect(payload.error.fields?.idempotencyKey).toBeDefined();
  });

  it("replays identical requests and rejects a changed payload under the same key", async () => {
    routeState.actor = makeActor();
    const key = `events-key-${runMarker}`;
    const first = await eventsRoute.POST(
      postRequest({
        headerKey: key,
        body: { events: [], client_request_id: key, note: "first" },
      }),
    );
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      data: { accepted: number; rejected: number; quarantined: unknown[] };
    };
    expect(firstBody.data).toEqual({
      accepted: 0,
      rejected: 0,
      quarantined: [],
    });
    expect(first.headers.get("x-request-id")).toBeTruthy();

    const replay = await eventsRoute.POST(
      postRequest({
        headerKey: key,
        body: { events: [], client_request_id: key, note: "first" },
      }),
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(firstBody);

    const conflict = await eventsRoute.POST(
      postRequest({
        headerKey: key,
        body: { events: [], client_request_id: key, note: "second" },
      }),
    );
    expect(conflict.status).toBe(409);
    const conflictBody = (await conflict.json()) as {
      error: { code: string };
    };
    expect(conflictBody.error.code).toBe("IDEMPOTENCY_CONFLICT");

    const stored = await prisma.idempotencyKey.findMany({
      where: { tenantId, key },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.scopeKey).toBe("POST /api/v1/attendance/events");
  });

  it("accepts a body-only client_request_id key", async () => {
    routeState.actor = makeActor();
    const key = `events-body-key-${runMarker}`;
    const response = await eventsRoute.POST(
      postRequest({ body: { events: [], client_request_id: key } }),
    );
    expect(response.status).toBe(200);
    const replay = await eventsRoute.POST(
      postRequest({ body: { events: [], client_request_id: key } }),
    );
    expect(replay.status).toBe(200);
  });
});
