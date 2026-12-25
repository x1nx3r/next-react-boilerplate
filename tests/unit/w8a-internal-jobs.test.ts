import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitStore } from "@/lib/platform/rate-limit";

vi.mock("@/lib/platform/jobs", () => ({
  runDueJobs: async () => ({
    processed: 1,
    skipped: 0,
    failed: 0,
  }),
}));
import * as internalJobsRoute from "@/app/api/internal/jobs/run/route";

const TOKEN = "internal-token-w8a-secret";
function request(token?: string) {
  return new Request("http://localhost/api/internal/jobs/run", {
    method: "POST",
    headers: token ? { "x-internal-job-token": token } : {},
  });
}

beforeEach(() => {
  process.env.INTERNAL_JOB_TOKEN = TOKEN;
  resetRateLimitStore();
});
afterEach(() => {
  resetRateLimitStore();
});

describe("W8.A internal job runner rate limit", () => {
  it("does not let wrong-token probes exhaust the valid runner bucket", async () => {
    for (let i = 0; i < 120; i += 1) {
      const bad = await internalJobsRoute.POST(request(`wrong-${i}`));
      expect(bad.status).toBe(401);
    }
    const valid = await internalJobsRoute.POST(request(TOKEN));
    expect(valid.status).toBe(200);
    const body = (await valid.json()) as { processed: number };
    expect(body.processed).toBe(1);
  });
});
