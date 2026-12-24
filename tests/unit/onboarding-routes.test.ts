import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";

const state = vi.hoisted(() => ({
  actor: null as unknown,
  calls: [] as Array<{ name: string; args: unknown[] }>,
  idempotency: [] as Array<Record<string, unknown>>,
  nextError: null as unknown,
}));

vi.mock("@/lib/identity/actor", () => ({
  getActor: async () => state.actor,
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
      state.idempotency.push(params);
      const result = await handler({} as Prisma.TransactionClient);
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

vi.mock("@/lib/onboarding/templates", () => {
  const record =
    (name: string, result: unknown) =>
    async (...args: unknown[]) => {
      state.calls.push({ name, args });
      if (state.nextError) {
        const error = state.nextError;
        state.nextError = null;
        throw error;
      }
      return result;
    };
  return {
    upsertOnboardingTemplate: record("upsertOnboardingTemplate", {
      id: "tpl-1",
      name: "Onboarding",
      active: true,
      tasks: [],
    }),
    listOnboardingTemplates: record("listOnboardingTemplates", []),
    getOnboardingTemplate: record("getOnboardingTemplate", {
      id: "tpl-1",
      name: "Onboarding",
      tasks: [],
    }),
    archiveOnboardingTemplate: record("archiveOnboardingTemplate", {
      id: "tpl-1",
      active: false,
    }),
  };
});

vi.mock("@/lib/onboarding/tasks", () => {
  const record =
    (name: string, result: unknown) =>
    async (...args: unknown[]) => {
      state.calls.push({ name, args });
      if (state.nextError) {
        const error = state.nextError;
        state.nextError = null;
        throw error;
      }
      return result;
    };
  return {
    listOnboardingTasks: record("listOnboardingTasks", []),
    generateOnboardingTasks: record("generateOnboardingTasks", {
      employeeId: "emp-1",
      created: 1,
      tasks: [],
    }),
    updateOnboardingTask: record("updateOnboardingTask", {
      id: "task-1",
      status: "IN_PROGRESS",
    }),
    completeOnboardingTask: record("completeOnboardingTask", {
      id: "task-1",
      status: "COMPLETED",
    }),
    waiveOnboardingTask: record("waiveOnboardingTask", {
      id: "task-1",
      status: "WAIVED",
    }),
  };
});

vi.mock("@/lib/people/employment-status", () => ({
  changeEmploymentStatus: async (...args: unknown[]) => {
    state.calls.push({ name: "changeEmploymentStatus", args });
    return { employeeId: "emp-1", status: "ACTIVE" };
  },
}));

import * as templatesRoute from "@/app/api/v1/onboarding-templates/route";
import * as templateRoute from "@/app/api/v1/onboarding-templates/[templateId]/route";
import * as tasksRoute from "@/app/api/v1/employees/[employeeId]/onboarding-tasks/route";
import * as taskRoute from "@/app/api/v1/employees/[employeeId]/onboarding-tasks/[taskId]/route";
import * as completeRoute from "@/app/api/v1/employees/[employeeId]/onboarding-tasks/[taskId]/complete/route";
import * as waiveRoute from "@/app/api/v1/employees/[employeeId]/onboarding-tasks/[taskId]/waive/route";
import * as statusRoute from "@/app/api/v1/employees/[employeeId]/status/route";

function makeActor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(["hris.onboarding.manage"]),
    scopes: [],
    impersonation: null,
    requestId: "req-1",
    ...overrides,
  };
}

function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  idempotencyKey = "key-1",
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-request-id": "req-route",
  };
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  state.actor = makeActor();
  state.calls = [];
  state.idempotency = [];
  state.nextError = null;
});

describe("onboarding template routes", () => {
  it("wraps template CRUD in the standard envelope with idempotency", async () => {
    state.actor = makeActor();
    const listResponse = await templatesRoute.GET(
      new Request("http://localhost/api/v1/onboarding-templates?active=true", {
        headers: { "x-request-id": "req-list" },
      }),
    );
    expect(listResponse.status).toBe(200);
    expect(listResponse.headers.get("X-Request-Id")).toBe("req-list");
    expect(await listResponse.json()).toEqual({ data: [], nextCursor: null });

    const createResponse = await templatesRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/onboarding-templates",
        "POST",
        { name: "Onboarding", tasks: [] },
        "create-key",
      ),
    );
    expect(createResponse.status).toBe(201);
    expect(await createResponse.json()).toMatchObject({
      data: { id: "tpl-1" },
    });
    expect(state.idempotency[0]).toMatchObject({
      tenantId: "tenant-1",
      scopeKey: "POST /api/v1/onboarding-templates",
      key: "create-key",
    });

    const patchResponse = await templateRoute.PATCH(
      jsonRequest(
        "http://localhost/api/v1/onboarding-templates/tpl-1",
        "PATCH",
        { name: "Updated" },
        "patch-key",
      ),
      { params: Promise.resolve({ templateId: "tpl-1" }) },
    );
    expect(patchResponse.status).toBe(200);
    expect(state.idempotency[1]).toMatchObject({
      scopeKey: "PATCH /api/v1/onboarding-templates/tpl-1",
      key: "patch-key",
    });
    const patchCall = state.calls
      .filter((call) => call.name === "upsertOnboardingTemplate")
      .at(-1);
    expect(patchCall?.args[1]).toMatchObject({
      templateId: "tpl-1",
      name: "Updated",
    });

    const deleteResponse = await templateRoute.DELETE(
      jsonRequest(
        "http://localhost/api/v1/onboarding-templates/tpl-1",
        "DELETE",
        undefined,
        "delete-key",
      ),
      { params: Promise.resolve({ templateId: "tpl-1" }) },
    );
    expect(deleteResponse.status).toBe(200);
    expect(await deleteResponse.json()).toMatchObject({
      data: { id: "tpl-1", active: false },
    });

    const getResponse = await templateRoute.GET(
      new Request("http://localhost/api/v1/onboarding-templates/tpl-1"),
      { params: Promise.resolve({ templateId: "tpl-1" }) },
    );
    expect(getResponse.status).toBe(200);
    expect(await getResponse.json()).toMatchObject({
      data: { id: "tpl-1" },
    });
  });

  it("requires an idempotency key and maps authorization errors", async () => {
    const missingKey = await templatesRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/onboarding-templates",
        "POST",
        { name: "Onboarding" },
        "",
      ),
    );
    expect(missingKey.status).toBe(422);
    const missingBody = await missingKey.json();
    expect(missingBody.error.code).toBe("VALIDATION_FAILED");

    state.actor = null;
    const unauthorized = await templatesRoute.GET(
      new Request("http://localhost/api/v1/onboarding-templates"),
    );
    expect(unauthorized.status).toBe(401);
    expect((await unauthorized.json()).error.code).toBe("UNAUTHORIZED");

    state.actor = makeActor();
    state.nextError = new PermissionError(
      "FORBIDDEN_SCOPE",
      "Missing permission",
    );
    const forbidden = await templatesRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/onboarding-templates",
        "POST",
        { name: "Onboarding" },
        "denied-key",
      ),
    );
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe("FORBIDDEN_SCOPE");
  });
});

describe("onboarding task and activation routes", () => {
  it("lists, generates, updates, completes and waives tasks with idempotency", async () => {
    const listResponse = await tasksRoute.GET(
      new Request("http://localhost/api/v1/employees/emp-1/onboarding-tasks"),
      { params: Promise.resolve({ employeeId: "emp-1" }) },
    );
    expect(listResponse.status).toBe(200);
    expect(await listResponse.json()).toEqual({ data: [], nextCursor: null });

    const generateResponse = await tasksRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/employees/emp-1/onboarding-tasks",
        "POST",
        {},
        "gen-key",
      ),
      { params: Promise.resolve({ employeeId: "emp-1" }) },
    );
    expect(generateResponse.status).toBe(200);
    expect(await generateResponse.json()).toMatchObject({
      data: { employeeId: "emp-1", created: 1 },
    });
    expect(state.idempotency[0]).toMatchObject({
      scopeKey: "POST /api/v1/employees/emp-1/onboarding-tasks",
      key: "gen-key",
    });

    const patchResponse = await taskRoute.PATCH(
      jsonRequest(
        "http://localhost/api/v1/employees/emp-1/onboarding-tasks/task-1",
        "PATCH",
        { status: "IN_PROGRESS" },
        "patch-task-key",
      ),
      { params: Promise.resolve({ employeeId: "emp-1", taskId: "task-1" }) },
    );
    expect(patchResponse.status).toBe(200);
    expect(state.idempotency[1]).toMatchObject({
      scopeKey: "PATCH /api/v1/employees/emp-1/onboarding-tasks/task-1",
      key: "patch-task-key",
    });

    const completeResponse = await completeRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/employees/emp-1/onboarding-tasks/task-1/complete",
        "POST",
        {},
        "complete-key",
      ),
      { params: Promise.resolve({ employeeId: "emp-1", taskId: "task-1" }) },
    );
    expect(completeResponse.status).toBe(200);
    expect(await completeResponse.json()).toMatchObject({
      data: { status: "COMPLETED" },
    });

    const waiveResponse = await waiveRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/employees/emp-1/onboarding-tasks/task-1/waive",
        "POST",
        { reason: "Not applicable" },
        "waive-key",
      ),
      { params: Promise.resolve({ employeeId: "emp-1", taskId: "task-1" }) },
    );
    expect(waiveResponse.status).toBe(200);
    expect(await waiveResponse.json()).toMatchObject({
      data: { status: "WAIVED" },
    });

    const statusResponse = await statusRoute.POST(
      jsonRequest(
        "http://localhost/api/v1/employees/emp-1/status",
        "POST",
        { status: "ACTIVE" },
        "status-key",
      ),
      { params: Promise.resolve({ employeeId: "emp-1" }) },
    );
    expect(statusResponse.status).toBe(200);
    expect(await statusResponse.json()).toMatchObject({
      data: { employeeId: "emp-1", status: "ACTIVE" },
    });
    expect(state.idempotency.at(-1)).toMatchObject({
      scopeKey: "POST /api/v1/employees/emp-1/status",
      key: "status-key",
    });
  });
});
