import { afterEach, describe, expect, it, vi } from "vitest";
import CorrectionDecisionPage from "@/app/(app)/corrections/[correctionId]/decision/page";
import type { ActorContext } from "@/lib/identity/actor-core";
import { PermissionError } from "@/lib/identity/authorize";
import { DomainError } from "@/lib/platform/errors";

const routeState = vi.hoisted(() => ({
  actor: null as unknown,
  getCorrection: null as unknown as () => Promise<unknown>,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const error = new Error(`NEXT_REDIRECT:${url}`);
    (error as { digest?: string }).digest = `NEXT_REDIRECT;replace;${url};303;`;
    throw error;
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => "en",
}));
vi.mock("@/lib/identity/actor", () => ({
  requireActor: async () => routeState.actor,
}));
vi.mock("@/components/attendance/queries", () => ({
  getApprovalDisplayDirectory: async () => ({
    employees: new Map([["employee-1", "Employee One"]]),
    users: new Map([["manager-1", "Manager One"]]),
  }),
  getEmployeeTimezones: async () => new Map([["employee-1", "Asia/Jakarta"]]),
}));
vi.mock("@/lib/attendance/queries", () => ({
  getAttendanceCorrection: () => routeState.getCorrection(),
}));
vi.mock("@/lib/attendance/corrections", () => ({
  decideCorrection: vi.fn(),
}));

function makeActor(): ActorContext {
  return {
    userId: "manager-1",
    tenantId: "tenant-1",
    companyIds: ["company-1"],
    permissions: new Set(["hris.attendance.correction.approve"]),
    scopes: [
      {
        scopeType: "DIRECT_REPORTS",
        companyId: "company-1",
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req_decision_page_test",
  };
}

async function renderPage(): Promise<unknown> {
  return CorrectionDecisionPage({
    params: Promise.resolve({ correctionId: "correction-1" }),
    searchParams: Promise.resolve({}),
  });
}

afterEach(() => {
  routeState.actor = null;
  routeState.getCorrection = null as unknown as () => Promise<unknown>;
});

describe("correction decision page access mapping", () => {
  it("redirects out-of-scope managers to /403 for PermissionError", async () => {
    routeState.actor = makeActor();
    routeState.getCorrection = async () => {
      throw new PermissionError("FORBIDDEN_SCOPE");
    };
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/403");
  });

  it("redirects FORBIDDEN_SCOPE and TENANT_SCOPE_VIOLATION DomainErrors to /403", async () => {
    routeState.actor = makeActor();
    routeState.getCorrection = async () => {
      throw new DomainError("FORBIDDEN_SCOPE");
    };
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/403");
    routeState.getCorrection = async () => {
      throw new DomainError("TENANT_SCOPE_VIOLATION");
    };
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/403");
  });

  it("keeps NOT_FOUND mapped to notFound()", async () => {
    routeState.actor = makeActor();
    routeState.getCorrection = async () => {
      throw new DomainError("NOT_FOUND");
    };
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
