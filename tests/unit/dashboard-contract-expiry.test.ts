import "dotenv/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorContext } from "@/lib/identity/actor-core";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  can: vi.fn(),
  getConfig: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: { employee: { findMany: mocks.findMany } },
}));
vi.mock("@/lib/identity/scope", () => ({
  employeeScopeWhere: async () => ({ tenantId: "tenant-1" }),
}));
vi.mock("@/lib/identity/authorize", () => ({
  can: (...args: unknown[]) => mocks.can(...args),
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: (...args: unknown[]) => mocks.getConfig(...args),
}));

import { getContractExpirySummary } from "@/lib/dashboard/queries";

function actor(): ActorContext {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    companyIds: ["company-a", "company-b"],
    permissions: new Set(["hris.report.view"]),
    scopes: [],
    impersonation: null,
    requestId: "req-contract-test",
  };
}

function row(input: {
  id: string;
  companyId: string;
  contractEndDate: string;
  legalName?: string;
}) {
  return {
    id: input.id,
    employeeCode: `EMP-${input.id}`,
    companyId: input.companyId,
    person: { legalName: input.legalName ?? `Employee ${input.id}` },
    company: {
      name: `Company ${input.companyId}`,
      timezone: "Asia/Jakarta",
    },
    employment: {
      contractEndDate: new Date(`${input.contractEndDate}T00:00:00.000Z`),
    },
  };
}

describe("getContractExpirySummary", () => {
  beforeEach(() => {
    mocks.findMany.mockReset();
    mocks.can.mockReset();
    mocks.getConfig.mockReset();
    mocks.can.mockReturnValue(true);
    mocks.getConfig.mockImplementation(
      async (_tenantId: string, companyId: string | null) => {
        if (companyId === "company-a") return { amount: 1, unit: "WEEKS" };
        return { amount: 30, unit: "DAYS" };
      },
    );
  });

  it("counts expiring and expired contracts using per-company alert windows", async () => {
    mocks.findMany.mockResolvedValue([
      row({
        id: "expired",
        companyId: "company-a",
        contractEndDate: "2026-12-29",
      }),
      row({
        id: "soon-a",
        companyId: "company-a",
        contractEndDate: "2027-01-05",
      }),
      row({
        id: "late-a",
        companyId: "company-a",
        contractEndDate: "2027-01-10",
      }),
      row({
        id: "soon-b",
        companyId: "company-b",
        contractEndDate: "2027-01-10",
      }),
      row({
        id: "late-b",
        companyId: "company-b",
        contractEndDate: "2027-02-20",
      }),
    ]);
    const summary = await getContractExpirySummary(
      actor(),
      new Date("2026-12-31T01:00:00.000Z"),
    );
    expect(summary).not.toBeNull();
    expect(summary?.windowDays).toBe(30);
    expect(summary?.expiringCount).toBe(2);
    expect(summary?.expiredCount).toBe(1);
    expect(summary?.items.map((item) => item.employeeId)).toEqual([
      "expired",
      "soon-a",
      "soon-b",
    ]);
    expect(summary?.items[0]).toMatchObject({
      state: "EXPIRED",
      daysRemaining: -2,
      contractEndDate: "2026-12-29",
    });
    expect(summary?.items[1]).toMatchObject({
      state: "EXPIRING",
      daysRemaining: 5,
    });
  });

  it("returns null when the actor cannot view employees or reports", async () => {
    mocks.can.mockReturnValue(false);
    await expect(getContractExpirySummary(actor())).resolves.toBeNull();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});
