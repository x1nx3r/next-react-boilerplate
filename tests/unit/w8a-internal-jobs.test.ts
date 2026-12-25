import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

type IdemParams = {
  tenantId: string;
  scopeKey: string;
  key: string;
  requestHash: string;
};
const state = vi.hoisted(() => ({
  runCalls: 0,
  calls: [] as IdemParams[],
  store: new Map<
    string,
    { requestHash: string; status: number; body: unknown }
  >(),
}));

vi.mock("@/lib/platform/jobs", () => ({
  runDueJobs: async () => {
    state.runCalls += 1;
    return {
      startedAt: "2026-12-25T00:00:00.000Z",
      finishedAt: "2026-12-25T00:00:01.000Z",
      jobs: [],
      succeeded: 0,
      failed: 0,
      run: state.runCalls,
    };
  },
}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    tenant: {
      findFirst: async () => ({ id: "tenant-platform" }),
    },
  }),
}));
vi.mock("@/lib/platform/idempotency", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/platform/idempotency")>();
  return {
    ...actual,
    withIdempotency: async (
      _client: unknown,
      params: IdemParams,
      handler: (tx: unknown) => Promise<{ status: number; body: unknown }>,
    ) => {
      state.calls.push(params);
      const mapKey = `${params.tenantId}:${params.scopeKey}:${params.key}`;
      const existing = state.store.get(mapKey);
      if (existing) {
        if (existing.requestHash !== params.requestHash) {
          const { domainError } = await import("@/lib/platform/errors");
          throw domainError("IDEMPOTENCY_CONFLICT");
        }
        return {
          replayed: true,
          status: existing.status,
          body: existing.body,
        };
      }
      const response = await handler({});
      const wrapped =
        response && typeof response === "object" && "status" in response
          ? response
          : { status: 200, body: response };
      state.store.set(mapKey, {
        requestHash: params.requestHash,
        status: wrapped.status,
        body: wrapped.body,
      });
      return { replayed: false, status: wrapped.status, body: wrapped.body };
    },
  };
});

import * as internalJobsRoute from "@/app/api/internal/jobs/run/route";

const TOKEN = "internal-token-w8a-secret";
function request(
  options: {
    token?: string;
    key?: string;
    body?: Record<string, unknown>;
  } = {},
) {
  const body = options.body;
  return new Request("http://localhost/api/internal/jobs/run", {
    method: "POST",
    headers: {
      ...(options.token ? { "x-internal-job-token": options.token } : {}),
      ...(options.key ? { "idempotency-key": options.key } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  process.env.INTERNAL_JOB_TOKEN = TOKEN;
  state.runCalls = 0;
  state.calls = [];
  state.store = new Map();
  resetRateLimitStore();
});
afterEach(() => {
  resetRateLimitStore();
});

describe("W8.A internal job runner idempotency and rate limit", () => {
  it("does not let wrong-token probes exhaust the valid runner bucket", async () => {
    for (let i = 0; i < 120; i += 1) {
      const bad = await internalJobsRoute.POST(
        request({ token: `wrong-${i}` }),
      );
      expect(bad.status).toBe(401);
    }
    const valid = await internalJobsRoute.POST(
      request({ token: TOKEN, key: "internal-ok" }),
    );
    expect(valid.status).toBe(200);
    const body = (await valid.json()) as { processed?: number; run: number };
    expect(body.run).toBe(1);
  });
  it("requires an Idempotency-Key header or body client_request_id", async () => {
    const response = await internalJobsRoute.POST(request({ token: TOKEN }));
    expect(response.status).toBe(422);
    const body = (await response.json()) as {
      error: { code: string; fields?: Record<string, string> };
    };
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.fields?.idempotencyKey).toBe("required");
    expect(state.runCalls).toBe(0);
  });
  it("accepts body client_request_id and replays the stored result", async () => {
    const first = await internalJobsRoute.POST(
      request({
        token: TOKEN,
        body: { client_request_id: "body-internal-key" },
      }),
    );
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(state.runCalls).toBe(1);
    expect(state.calls.at(-1)).toMatchObject({
      tenantId: "tenant-platform",
      scopeKey: "POST /api/internal/jobs/run",
      key: "body-internal-key",
    });
    const replay = await internalJobsRoute.POST(
      request({
        token: TOKEN,
        body: { client_request_id: "body-internal-key" },
      }),
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(firstBody);
    expect(state.runCalls).toBe(1);
  });
  it("returns IDEMPOTENCY_CONFLICT for a changed payload under the same key", async () => {
    const first = await internalJobsRoute.POST(
      request({
        token: TOKEN,
        key: "internal-conflict",
        body: { note: "first" },
      }),
    );
    expect(first.status).toBe(200);
    const conflict = await internalJobsRoute.POST(
      request({
        token: TOKEN,
        key: "internal-conflict",
        body: { note: "second" },
      }),
    );
    expect(conflict.status).toBe(409);
    const body = (await conflict.json()) as { error: { code: string } };
    expect(body.error.code).toBe("IDEMPOTENCY_CONFLICT");
    expect(state.runCalls).toBe(1);
  });
});
