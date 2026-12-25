import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { domainError } from "@/lib/platform/errors";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

type IdemParams = {
  tenantId: string;
  scopeKey: string;
  key: string;
  requestHash: string;
};
type IdemHandler = (
  tx: Prisma.TransactionClient,
) => Promise<{ status: number; body: unknown } | unknown>;
const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  actorEmployeeId: "emp-1" as string | null,
  calls: [] as IdemParams[],
  store: new Map<
    string,
    { requestHash: string; status: number; body: unknown }
  >(),
  commands: {} as Record<string, number>,
  payloads: {} as Record<string, unknown>,
}));
function bump(name: string) {
  routeState.commands[name] = (routeState.commands[name] ?? 0) + 1;
}
vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => routeState.actor,
}));
vi.mock("@/lib/identity/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/identity/scope")>();
  return {
    ...actual,
    resolveActorEmployeeId: async () => routeState.actorEmployeeId,
  };
});
vi.mock("@/lib/platform/idempotency", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/platform/idempotency")>();
  return {
    ...actual,
    withIdempotency: async (
      _client: unknown,
      params: IdemParams,
      handler: IdemHandler,
    ) => {
      routeState.calls.push(params);
      const mapKey = `${params.tenantId}:${params.scopeKey}:${params.key}`;
      const existing = routeState.store.get(mapKey);
      if (existing) {
        if (existing.requestHash !== params.requestHash) {
          throw domainError("IDEMPOTENCY_CONFLICT");
        }
        return {
          replayed: true,
          status: existing.status,
          body: existing.body,
        };
      }
      const raw = await handler({} as Prisma.TransactionClient);
      const wrapped =
        raw && typeof raw === "object" && "status" in raw && "body" in raw
          ? (raw as { status: number; body: unknown })
          : { status: 200, body: raw };
      routeState.store.set(mapKey, {
        requestHash: params.requestHash,
        status: wrapped.status,
        body: wrapped.body,
      });
      return { replayed: false, status: wrapped.status, body: wrapped.body };
    },
  };
});
vi.mock("@/lib/platform/config", () => ({
  getConfig: async () => null,
  isConfigArea: () => true,
  listConfig: async () => ({ data: [], nextCursor: null }),
  setConfig: async (_actor: unknown, input: Record<string, unknown>) => {
    bump("setConfig");
    routeState.payloads.setConfig = input;
    return { id: "cfg-1", ...input };
  },
}));
vi.mock("@/lib/documents/documents", () => ({
  createDocument: async (_actor: unknown, input: Record<string, unknown>) => {
    bump("createDocument");
    routeState.payloads.createDocument = input;
    return { id: "doc-1", ...(input as object) };
  },
  listDocuments: async () => ({ data: [], nextCursor: null }),
  archiveDocument: async (_actor: unknown, id: string) => {
    bump("archiveDocument");
    return { id, archivedAt: "2026-01-01T00:00:00.000Z" };
  },
  addDocumentVersion: async (_actor: unknown, id: string, input: object) => {
    bump("addDocumentVersion");
    return { id: "ver-1", documentId: id, ...input };
  },
}));
vi.mock("@/lib/documents/download", () => ({
  createDownloadToken: async (_actor: unknown, id: string) => {
    bump("createDownloadToken");
    return {
      url: `/api/v1/files/token-${id}.sig`,
      expiresAt: "2026-01-01T00:00:00.000Z",
    };
  },
}));
vi.mock("@/lib/notifications/notify", () => ({
  notify: async () => {
    bump("notify");
    return { created: 1, sent: 1, failed: 0, skipped: 0 };
  },
}));
vi.mock("@/lib/notifications/queries", () => ({
  listNotifications: async () => ({ data: [], nextCursor: null }),
  markNotificationRead: async (_actor: unknown, id: string) => {
    bump("markNotificationRead");
    return { id, status: "READ" };
  },
  markAllNotificationsRead: async () => {
    bump("markAllNotificationsRead");
    return { updated: 1 };
  },
}));
vi.mock("@/lib/notifications/templates", () => ({
  listTemplates: async () => [],
  upsertTemplate: async (_actor: unknown, input: Record<string, unknown>) => {
    bump("upsertTemplate");
    routeState.payloads.upsertTemplate = input;
    return { id: "tpl-1", ...input };
  },
}));
vi.mock("@/lib/people/employees", () => ({
  updateEmployeeProfile: async (
    _actor: unknown,
    employeeId: string,
    patch: unknown,
  ) => {
    bump("updateEmployeeProfile");
    return { employeeId, ...(patch as object) };
  },
  updateSelfProfile: async (_actor: unknown, patch: unknown) => {
    bump("updateSelfProfile");
    return { employeeId: "emp-1", ...(patch as object) };
  },
}));
vi.mock("@/lib/people/employee-queries", () => ({
  getEmployee: async (_actor: unknown, id: string) => ({ id }),
}));
vi.mock("@/lib/workflow", () => ({
  endDelegation: async (_actor: unknown, id: string) => {
    bump("endDelegation");
    return { id, ended: true };
  },
}));

import * as configRoute from "@/app/api/v1/config/route";
import * as documentsRoute from "@/app/api/v1/documents/route";
import * as archiveRoute from "@/app/api/v1/documents/[id]/archive/route";
import * as versionsRoute from "@/app/api/v1/documents/[id]/versions/route";
import * as documentTokenRoute from "@/app/api/v1/documents/[id]/download-token/route";
import * as templatesRoute from "@/app/api/v1/notification-templates/route";
import * as notificationsRoute from "@/app/api/v1/notifications/route";
import * as notificationReadRoute from "@/app/api/v1/notifications/[id]/read/route";
import * as notificationsReadAllRoute from "@/app/api/v1/notifications/read-all/route";
import * as employeeRoute from "@/app/api/v1/employees/[employeeId]/route";
import * as delegationRoute from "@/app/api/v1/delegations/[id]/route";

function makeActor(permissions: string[]) {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(permissions),
    scopes: [],
    impersonation: null,
    requestId: "req-test",
  };
}
const FULL_ACTOR = makeActor([
  "hris.employee.update",
  "hris.self.update",
  "hris.notification.template.manage",
]);
function jsonRequest(
  url: string,
  method: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  const absolute = url.startsWith("/") ? `http://localhost${url}` : url;
  return new Request(absolute, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
const UPLOAD_JSON = {
  fileName: "cv.pdf",
  mimeType: "application/pdf",
  bytesBase64: Buffer.from([1, 2, 3]).toString("base64"),
  documentTypeCode: "CONTRACT",
  entityType: "EMPLOYEE",
  entityId: "emp-1",
};
type RouteCase = {
  name: string;
  scopeKey: string;
  call: (
    headers: Record<string, string>,
    bodyKey?: boolean,
  ) => Promise<Response>;
};
const CASES: RouteCase[] = [
  {
    name: "config",
    scopeKey: "POST /api/v1/config",
    call: (headers, bodyKey) =>
      configRoute.POST(
        jsonRequest(
          "/api/v1/config",
          "POST",
          {
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
            area: "DOCUMENTS",
            key: "max_upload_mb",
            value: 5,
          },
          headers,
        ),
      ),
  },
  {
    name: "documents upload",
    scopeKey: "POST /api/v1/documents",
    call: (headers, bodyKey) =>
      documentsRoute.POST(
        jsonRequest(
          "/api/v1/documents",
          "POST",
          {
            ...UPLOAD_JSON,
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
          },
          headers,
        ),
      ),
  },
  {
    name: "documents archive",
    scopeKey: "POST /api/v1/documents/doc-1/archive",
    call: (headers) =>
      archiveRoute.POST(
        jsonRequest(
          "/api/v1/documents/doc-1/archive",
          "POST",
          undefined,
          headers,
        ),
        {
          params: Promise.resolve({ id: "doc-1" }),
        },
      ),
  },
  {
    name: "documents versions",
    scopeKey: "POST /api/v1/documents/doc-1/versions",
    call: (headers, bodyKey) =>
      versionsRoute.POST(
        jsonRequest(
          "/api/v1/documents/doc-1/versions",
          "POST",
          {
            ...UPLOAD_JSON,
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
          },
          headers,
        ),
        { params: Promise.resolve({ id: "doc-1" }) },
      ),
  },
  {
    name: "documents download token",
    scopeKey: "POST /api/v1/documents/doc-1/download-token",
    call: (headers) =>
      documentTokenRoute.POST(
        jsonRequest(
          "/api/v1/documents/doc-1/download-token",
          "POST",
          undefined,
          headers,
        ),
        { params: Promise.resolve({ id: "doc-1" }) },
      ),
  },
  {
    name: "notification templates",
    scopeKey: "POST /api/v1/notification-templates",
    call: (headers, bodyKey) =>
      templatesRoute.POST(
        jsonRequest(
          "/api/v1/notification-templates",
          "POST",
          {
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
            code: "leave.submitted",
            channel: "IN_APP",
            locale: "en",
            body: "Hello",
          },
          headers,
        ),
      ),
  },
  {
    name: "notifications send",
    scopeKey: "POST /api/v1/notifications",
    call: (headers, bodyKey) =>
      notificationsRoute.POST(
        jsonRequest(
          "/api/v1/notifications",
          "POST",
          {
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
            templateCode: "leave.submitted",
            userIds: ["user-1"],
          },
          headers,
        ),
      ),
  },
  {
    name: "notification read",
    scopeKey: "POST /api/v1/notifications/notif-1/read",
    call: (headers) =>
      notificationReadRoute.POST(
        jsonRequest(
          "/api/v1/notifications/notif-1/read",
          "POST",
          undefined,
          headers,
        ),
        { params: Promise.resolve({ id: "notif-1" }) },
      ),
  },
  {
    name: "notifications read all",
    scopeKey: "POST /api/v1/notifications/read-all",
    call: (headers) =>
      notificationsReadAllRoute.POST(
        jsonRequest(
          "/api/v1/notifications/read-all",
          "POST",
          undefined,
          headers,
        ),
      ),
  },
  {
    name: "employee profile patch",
    scopeKey: "PATCH /api/v1/employees/emp-1",
    call: (headers, bodyKey) =>
      employeeRoute.PATCH(
        jsonRequest(
          "/api/v1/employees/emp-1",
          "PATCH",
          {
            ...(bodyKey ? { client_request_id: "body-key" } : {}),
            jobTitle: "Engineer",
          },
          headers,
        ),
        { params: Promise.resolve({ employeeId: "emp-1" }) },
      ),
  },
];

beforeEach(() => {
  routeState.actor = FULL_ACTOR;
  routeState.actorEmployeeId = "emp-1";
  routeState.calls = [];
  routeState.store = new Map();
  routeState.commands = {};
  routeState.payloads = {};
  resetRateLimitStore();
});
afterEach(() => {
  resetRateLimitStore();
});

describe("W8.A mutating route idempotency coverage", () => {
  it("requires Idempotency-Key header or body client_request_id on every mutating route", async () => {
    for (const routeCase of CASES) {
      const response = await routeCase.call({});
      expect(response.status, routeCase.name).toBe(422);
      const body = (await response.json()) as {
        error: { code: string; fields?: Record<string, string> };
      };
      expect(body.error.code, routeCase.name).toBe("VALIDATION_FAILED");
      expect(body.error.fields?.idempotencyKey, routeCase.name).toBe(
        "required",
      );
      expect(body.error.fields?.client_request_id, routeCase.name).toBe(
        "required",
      );
      expect(routeState.calls, routeCase.name).toHaveLength(0);
    }
  });
  it("accepts the Idempotency-Key header and records the route scope key", async () => {
    for (const routeCase of CASES) {
      routeState.calls = [];
      routeState.store = new Map();
      const response = await routeCase.call({
        "idempotency-key": "header-key",
      });
      expect([200, 201], routeCase.name).toContain(response.status);
      const call = routeState.calls.at(-1);
      expect(call, routeCase.name).toMatchObject({
        tenantId: "tenant-1",
        scopeKey: routeCase.scopeKey,
        key: "header-key",
      });
      expect(call?.requestHash, routeCase.name).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it("accepts body client_request_id as the idempotency key", async () => {
    const bodyKeyCases = CASES.filter((c) =>
      [
        "config",
        "documents upload",
        "documents versions",
        "notification templates",
        "notifications send",
        "employee profile patch",
      ].includes(c.name),
    );
    for (const routeCase of bodyKeyCases) {
      routeState.calls = [];
      routeState.store = new Map();
      const response = await routeCase.call({}, true);
      expect([200, 201], routeCase.name).toContain(response.status);
      expect(routeState.calls.at(-1)?.key, routeCase.name).toBe("body-key");
    }
  });
  it("replays identical requests and rejects changed payloads with IDEMPOTENCY_CONFLICT", async () => {
    const first = await configRoute.POST(
      jsonRequest(
        "/api/v1/config",
        "POST",
        {
          area: "DOCUMENTS",
          key: "max_upload_mb",
          value: 5,
        },
        { "idempotency-key": "cfg-key" },
      ),
    );
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    const replay = await configRoute.POST(
      jsonRequest(
        "/api/v1/config",
        "POST",
        {
          area: "DOCUMENTS",
          key: "max_upload_mb",
          value: 5,
        },
        { "idempotency-key": "cfg-key" },
      ),
    );
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(firstBody);
    expect(routeState.commands.setConfig).toBe(1);
    const conflict = await configRoute.POST(
      jsonRequest(
        "/api/v1/config",
        "POST",
        {
          area: "DOCUMENTS",
          key: "max_upload_mb",
          value: 9,
        },
        { "idempotency-key": "cfg-key" },
      ),
    );
    expect(conflict.status).toBe(409);
    const conflictBody = (await conflict.json()) as { error: { code: string } };
    expect(conflictBody.error.code).toBe("IDEMPOTENCY_CONFLICT");

    const uploadOne = await documentsRoute.POST(
      jsonRequest("/api/v1/documents", "POST", UPLOAD_JSON, {
        "idempotency-key": "doc-key",
      }),
    );
    expect(uploadOne.status).toBe(201);
    const uploadReplay = await documentsRoute.POST(
      jsonRequest("/api/v1/documents", "POST", UPLOAD_JSON, {
        "idempotency-key": "doc-key",
      }),
    );
    expect(uploadReplay.status).toBe(201);
    expect(await uploadReplay.json()).toEqual(await uploadOne.json());
    expect(routeState.commands.createDocument).toBe(1);
    const uploadConflict = await documentsRoute.POST(
      jsonRequest(
        "/api/v1/documents",
        "POST",
        {
          ...UPLOAD_JSON,
          bytesBase64: Buffer.from([4, 5, 6]).toString("base64"),
        },
        { "idempotency-key": "doc-key" },
      ),
    );
    expect(uploadConflict.status).toBe(409);
    expect(
      ((await uploadConflict.json()) as { error: { code: string } }).error.code,
    ).toBe("IDEMPOTENCY_CONFLICT");
  });
  it("blocks cross-origin mutating calls before idempotency handling", async () => {
    const response = await configRoute.POST(
      jsonRequest(
        "/api/v1/config",
        "POST",
        {
          area: "DOCUMENTS",
          key: "max_upload_mb",
          value: 5,
        },
        {
          "idempotency-key": "origin-key",
          origin: "https://evil.example",
        },
      ),
    );
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN_SCOPE");
    expect(routeState.calls).toHaveLength(0);
  });
  it("routes self-service profile updates through the idempotency wrapper", async () => {
    routeState.actor = makeActor(["hris.self.update"]);
    const response = await employeeRoute.PATCH(
      jsonRequest(
        "/api/v1/employees/emp-1",
        "PATCH",
        {
          jobTitle: "Engineer",
        },
        { "idempotency-key": "self-key" },
      ),
      { params: Promise.resolve({ employeeId: "emp-1" }) },
    );
    expect(response.status).toBe(200);
    expect(routeState.calls.at(-1)?.scopeKey).toBe(
      "PATCH /api/v1/employees/emp-1",
    );
    expect(routeState.commands.updateSelfProfile).toBe(1);
    routeState.actorEmployeeId = "emp-other";
    const denied = await employeeRoute.PATCH(
      jsonRequest(
        "/api/v1/employees/emp-1",
        "PATCH",
        {
          jobTitle: "Engineer",
        },
        { "idempotency-key": "self-key-2" },
      ),
      { params: Promise.resolve({ employeeId: "emp-1" }) },
    );
    expect(denied.status).toBe(403);
    expect(
      ((await denied.json()) as { error: { code: string } }).error.code,
    ).toBe("FORBIDDEN_SCOPE");
  });
  it("accepts a body client_request_id on DELETE routes that mutate state", async () => {
    const response = await delegationRoute.DELETE(
      jsonRequest(
        "/api/v1/delegations/del-1",
        "DELETE",
        { client_request_id: "delete-body-key" },
        {},
      ),
      { params: Promise.resolve({ id: "del-1" }) },
    );
    expect(response.status).toBe(200);
    expect(routeState.calls.at(-1)).toMatchObject({
      scopeKey: "DELETE /api/v1/delegations/del-1",
      key: "delete-body-key",
    });
    expect(routeState.commands.endDelegation).toBe(1);
  });
  it("rejects prototype keys in JSON bodies across module readers", async () => {
    const response = await configRoute.POST(
      new Request("http://localhost/api/v1/config", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "proto-key",
        },
        body: '{"__proto__":{"polluted":true},"area":"DOCUMENTS"}',
      }),
    );
    expect(response.status).toBe(422);
    const body = (await response.json()) as {
      error: { code: string; fields?: Record<string, string> };
    };
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.fields?.__proto__).toBe("invalid_key");
  });
});
