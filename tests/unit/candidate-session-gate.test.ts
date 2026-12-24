import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentSession } from "@/lib/identity/session";
import { PermissionError } from "@/lib/identity/authorize";
import { resetRateLimitStore } from "@/lib/hiring/rate-limit";
const state = vi.hoisted(() => ({ session: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/identity/session", () => ({
  getSession: async () => state.session,
}));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-request-id": "req_candidate_gate",
      "x-forwarded-for": "198.51.100.1",
    }),
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    userRole: { findMany: async () => [] },
    accessScope: { findMany: async () => [] },
    impersonationSession: { findFirst: async () => null },
    tenant: {
      findUnique: async () => ({
        groupId: "group-1",
        companies: [{ id: "company-1" }],
      }),
    },
    company: { findMany: async () => [] },
  },
}));
import { getActor } from "@/lib/identity/actor";
import { requirePortalCandidateSession } from "@/lib/hiring/portal-session";
import * as approvalsRoute from "@/app/api/v1/approvals/route";
import * as filesRoute from "@/app/api/v1/files/[token]/route";
import * as hiringVacanciesRoute from "@/app/api/v1/hiring/vacancies/route";
import * as markReadRoute from "@/app/api/v1/notifications/[id]/read/route";
import * as notificationsRoute from "@/app/api/v1/notifications/route";
import * as readAllRoute from "@/app/api/v1/notifications/read-all/route";
import * as publicVacanciesRoute from "@/app/api/v1/public/[tenantCode]/vacancies/route";
function makeSession(
  overrides: Partial<CurrentSession["user"]> = {},
): CurrentSession {
  const now = new Date();
  return {
    session: {
      id: "sess-1",
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      ipAddress: null,
      userAgent: null,
    },
    user: {
      id: "user-1",
      name: "Candidate User",
      email: "candidate@example.com",
      emailVerified: false,
      image: null,
      status: "ACTIVE",
      accountType: "CANDIDATE",
      tenantId: "tenant-1",
      phoneNumber: null,
      jobTitle: null,
      twoFactorEnabled: false,
      roles: [],
      role: null,
      permissions: [],
      ...overrides,
    },
  };
}
async function capturePermissionError(
  promise: Promise<unknown>,
): Promise<PermissionError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PermissionError) return error;
    throw error;
  }
  throw new Error("Expected PermissionError");
}
afterEach(() => {
  state.session = null;
  resetRateLimitStore();
});
describe("candidate account internal endpoint gate", () => {
  it("rejects candidate sessions centrally in getActor with FORBIDDEN_SCOPE", async () => {
    state.session = makeSession();
    const error = await capturePermissionError(getActor());
    expect(error.code).toBe("FORBIDDEN_SCOPE");
    expect(error.status).toBe(403);
    const portal = await requirePortalCandidateSession();
    expect(portal).toEqual({
      userId: "user-1",
      tenantId: "tenant-1",
      email: "candidate@example.com",
      name: "Candidate User",
    });
  });
  it("returns 403 FORBIDDEN_SCOPE on internal routes without permission checks", async () => {
    state.session = makeSession();
    const requests: Array<Promise<Response>> = [
      notificationsRoute.GET(
        new Request("http://localhost/api/v1/notifications"),
      ),
      approvalsRoute.GET(new Request("http://localhost/api/v1/approvals")),
      readAllRoute.POST(
        new Request("http://localhost/api/v1/notifications/read-all", {
          method: "POST",
        }),
      ),
      markReadRoute.POST(
        new Request("http://localhost/api/v1/notifications/notif-1/read", {
          method: "POST",
        }),
        { params: Promise.resolve({ id: "notif-1" }) },
      ),
      hiringVacanciesRoute.GET(
        new Request("http://localhost/api/v1/hiring/vacancies"),
      ),
      filesRoute.GET(
        new Request("http://localhost/api/v1/files/signed-token"),
        { params: Promise.resolve({ token: "signed-token" }) },
      ),
    ];
    const responses = await Promise.all(requests);
    for (const response of responses) {
      expect(response.status).toBe(403);
      const body = (await response.json()) as {
        error: { code: string; message: string; requestId: string };
      };
      expect(body.error.code).toBe("FORBIDDEN_SCOPE");
      expect(body.error.requestId).toBeTruthy();
    }
  });
  it("keeps public career portal endpoints available to candidate sessions", async () => {
    state.session = makeSession();
    const response = await publicVacanciesRoute.GET(
      new Request("http://localhost/api/v1/public/STC/vacancies"),
      { params: Promise.resolve({ tenantCode: "STC" }) },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: unknown[];
      nextCursor: string | null;
    };
    expect(Array.isArray(body.data)).toBe(true);
  });
  it("preserves staff actor resolution and anonymous sessions", async () => {
    state.session = null;
    expect(await getActor()).toBeNull();
    state.session = makeSession({
      accountType: "HRD",
      name: "HR Admin",
      email: "hr@example.com",
    });
    const actor = await getActor();
    expect(actor).toMatchObject({
      userId: "user-1",
      tenantId: "tenant-1",
      requestId: "req_candidate_gate",
    });
    expect(actor?.permissions.size).toBe(0);
  });
});
