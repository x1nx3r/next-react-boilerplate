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
import * as reportsRoute from "@/app/api/v1/reports/route";
import * as reportByKeyRoute from "@/app/api/v1/reports/[key]/route";
import * as reportExportRoute from "@/app/api/v1/reports/[key]/export/route";
import * as exportsRoute from "@/app/api/v1/exports/route";
import * as viewsRoute from "@/app/api/v1/reports/[key]/views/route";
import * as viewByIdRoute from "@/app/api/v1/reports/[key]/views/[viewId]/route";
import * as flatViewsRoute from "@/app/api/v1/report-views/route";
import * as flatViewByIdRoute from "@/app/api/v1/report-views/[viewId]/route";
import type { ActorContext, ActorScope } from "@/lib/identity/actor-core";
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
let groupId: string;
let tenantId: string;
let companyId: string;
let userId: string;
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
function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  const scope: ActorScope = {
    scopeType: "COMPANY",
    companyId,
    orgUnitId: null,
    effectiveFrom: PAST,
    effectiveTo: null,
  };
  return {
    userId,
    tenantId,
    companyIds: [companyId],
    permissions: new Set([
      "hris.employee.read",
      "hris.employee.update",
      "hris.report.view",
      "hris.report.export",
      "hris.report.catalog.manage",
      "hris.export",
      "hris.audit.read",
    ]),
    scopes: [scope],
    impersonation: null,
    requestId: "req_reporting_route",
    ...overrides,
  };
}
function request(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    rawBody?: string;
    idempotencyKey?: string;
  } = {},
): Request {
  const headers = new Headers();
  if (options.idempotencyKey) {
    headers.set("idempotency-key", options.idempotencyKey);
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
beforeAll(async () => {
  const group = await prisma.group.create({
    data: { code: `RPR-G-${runMarker}`, name: "Reporting Route Group" },
  });
  groupId = group.id;
  const tenant = await prisma.tenant.create({
    data: {
      groupId,
      code: `RPR-T-${runMarker}`,
      name: "Reporting Route Tenant",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;
  const company = await prisma.company.create({
    data: {
      tenantId,
      groupId,
      code: `RPR-C-${runMarker}`,
      name: "Reporting Route Company",
      status: "ACTIVE",
    },
  });
  companyId = company.id;
  const user = await prisma.user.create({
    data: {
      name: "Reporting Route User",
      email: `reporting-route-${runMarker}@example.com`,
      tenantId,
      status: "ACTIVE",
      accountType: "HRD",
    },
  });
  userId = user.id;
});
afterEach(() => {
  routeState.actor = null;
  routeState.tx = null;
  routeState.idempotencyCalls = [];
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.group.delete({ where: { id: groupId } });
});
describe("W6.A reporting routes", () => {
  it("lists catalog entries visible to the actor and returns REPORT_NOT_FOUND for unknown keys", async () => {
    routeState.actor = makeActor({
      permissions: new Set(["hris.report.view"]),
    });
    const catalog = await reportsRoute.GET(
      request("http://localhost/api/v1/reports"),
    );
    expect(catalog.status).toBe(200);
    const body = (await catalog.json()) as {
      data: Array<{ key: string }>;
    };
    const keys = body.data.map((entry) => entry.key);
    expect(keys).toContain("employee.headcount");
    expect(keys).not.toContain("employee.directory");
    const missing = await reportByKeyRoute.GET(
      request("http://localhost/api/v1/reports/missing.report"),
      { params: Promise.resolve({ key: "missing.report" }) },
    );
    expect(missing.status).toBe(404);
    const missingBody = (await missing.json()) as {
      error: { code: string; requestId: string };
    };
    expect(missingBody.error.code).toBe("REPORT_NOT_FOUND");
    expect(missingBody.error.requestId).toBeTruthy();
  });
  it("requires idempotency keys and returns the standard error envelope", async () => {
    routeState.actor = makeActor();
    const noKey = await exportsRoute.POST(
      request("http://localhost/api/v1/exports", {
        method: "POST",
        body: {
          reportKey: "employee.headcount",
          format: "XLSX",
        },
      }),
    );
    expect(noKey.status).toBe(422);
    const noKeyBody = (await noKey.json()) as {
      error: { code: string; fields: Record<string, string> };
    };
    expect(noKeyBody.error.code).toBe("VALIDATION_FAILED");
    expect(noKeyBody.error.fields).toMatchObject({
      idempotencyKey: "required",
    });
    const malformed = await exportsRoute.POST(
      request("http://localhost/api/v1/exports", {
        method: "POST",
        rawBody: "{not-json",
        idempotencyKey: "malformed-key",
      }),
    );
    expect(malformed.status).toBe(422);
    const proto = await exportsRoute.POST(
      request("http://localhost/api/v1/exports", {
        method: "POST",
        rawBody: '{"__proto__":{"x":1}}',
        idempotencyKey: "proto-key",
      }),
    );
    expect(proto.status).toBe(422);
    const deleteNoKey = await viewByIdRoute.DELETE(
      request("http://localhost/api/v1/reports/employee.directory/views/v1", {
        method: "DELETE",
        body: {},
      }),
      {
        params: Promise.resolve({
          key: "employee.directory",
          viewId: "v1",
        }),
      },
    );
    expect(deleteNoKey.status).toBe(422);
  });
  it("runs the export request route with body client_request_id and replays scope metadata", async () => {
    routeState.actor = makeActor();
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const response = await exportsRoute.POST(
        request("http://localhost/api/v1/exports", {
          method: "POST",
          body: {
            reportKey: "employee.headcount",
            format: "XLSX",
            filters: {},
            client_request_id: `route-export-${runMarker}`,
          },
        }),
      );
      expect(response.status).toBe(201);
      const body = (await response.json()) as {
        data: { id: string; jobId: string; status: string };
      };
      expect(body.data.id).toBeTruthy();
      expect(body.data.jobId).toBe(body.data.id);
      expect(body.data.status).toBe("QUEUED");
      expect(routeState.idempotencyCalls).toHaveLength(1);
      expect(routeState.idempotencyCalls[0]?.scopeKey).toBe(
        "POST /api/v1/exports",
      );
      expect(routeState.idempotencyCalls[0]?.key).toBe(
        `route-export-${runMarker}`,
      );
      const alias = await reportExportRoute.POST(
        request("http://localhost/api/v1/reports/employee.headcount/export", {
          method: "POST",
          body: { format: "HTML", filters: {} },
          idempotencyKey: `route-alias-${runMarker}`,
        }),
        { params: Promise.resolve({ key: "employee.headcount" }) },
      );
      expect(alias.status).toBe(201);
      expect(routeState.idempotencyCalls[1]?.scopeKey).toBe(
        "POST /api/v1/reports/employee.headcount/export",
      );
    });
  });
  it("creates, updates and deletes saved views through nested and flat routes with body idempotency", async () => {
    routeState.actor = makeActor();
    await withRollback(async (tx) => {
      routeState.tx = tx;
      const created = await viewsRoute.POST(
        request("http://localhost/api/v1/reports/employee.directory/views", {
          method: "POST",
          body: {
            name: "Route view",
            filters: { status: "ACTIVE" },
            client_request_id: `route-view-${runMarker}`,
          },
        }),
        { params: Promise.resolve({ key: "employee.directory" }) },
      );
      expect(created.status).toBe(201);
      const createdBody = (await created.json()) as {
        data: { id: string; visibility: string };
      };
      expect(createdBody.data.visibility).toBe("PRIVATE");
      const listed = await viewsRoute.GET(
        request("http://localhost/api/v1/reports/employee.directory/views"),
        { params: Promise.resolve({ key: "employee.directory" }) },
      );
      expect(listed.status).toBe(200);
      const listedBody = (await listed.json()) as {
        data: Array<{ id: string }>;
      };
      expect(Array.isArray(listedBody.data)).toBe(true);
      const updated = await viewByIdRoute.PATCH(
        request(
          `http://localhost/api/v1/reports/employee.directory/views/${createdBody.data.id}`,
          {
            method: "PATCH",
            body: { name: "Route view updated" },
            idempotencyKey: `route-view-patch-${runMarker}`,
          },
        ),
        {
          params: Promise.resolve({
            key: "employee.directory",
            viewId: createdBody.data.id,
          }),
        },
      );
      expect(updated.status).toBe(200);
      const deleted = await flatViewByIdRoute.DELETE(
        request(`http://localhost/api/v1/report-views/${createdBody.data.id}`, {
          method: "DELETE",
          body: { client_request_id: `route-view-del-${runMarker}` },
        }),
        {
          params: Promise.resolve({ viewId: createdBody.data.id }),
        },
      );
      expect(deleted.status).toBe(200);
      const deletedBody = (await deleted.json()) as {
        data: { id: string; deleted: boolean };
      };
      expect(deletedBody.data).toEqual({
        id: createdBody.data.id,
        deleted: true,
      });
      expect(routeState.idempotencyCalls.map((call) => call.scopeKey)).toEqual(
        expect.arrayContaining([
          "POST /api/v1/reports/employee.directory/views",
          `PATCH /api/v1/reports/employee.directory/views/${createdBody.data.id}`,
          `DELETE /api/v1/report-views/${createdBody.data.id}`,
        ]),
      );
      const flatList = await flatViewsRoute.GET(
        request(
          "http://localhost/api/v1/report-views?reportKey=employee.directory",
        ),
      );
      expect(flatList.status).toBe(200);
    });
  });
});
