import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  db: {
    company: { findMany: vi.fn() },
    position: { findMany: vi.fn() },
    organizationUnit: { findMany: vi.fn() },
    masterValue: { findMany: vi.fn() },
    employee: { findFirst: vi.fn() },
  },
  listEmployees: vi.fn(),
  getConfig: vi.fn(),
  assertEmployeeInScope: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => state.db,
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: (...args: unknown[]) => state.getConfig(...args),
}));
vi.mock("@/lib/identity/scope", () => ({
  assertEmployeeInScope: (...args: unknown[]) =>
    state.assertEmployeeInScope(...args),
}));
vi.mock("@/lib/people/employee-queries", () => ({
  listEmployees: (...args: unknown[]) => state.listEmployees(...args),
}));
vi.mock("@/lib/documents/documents", () => ({
  listDocuments: vi.fn(),
}));

import { PermissionError } from "@/lib/identity/authorize";
import {
  getOnboardingActivationGateInfo,
  listEmploymentEventOptions,
} from "@/lib/people/ui-record-queries";

function makeActor(permissions: string[]) {
  return {
    userId: "user-1",
    tenantId: "tenant-a",
    companyIds: ["company-a", "company-b", "company-c"],
    permissions: new Set(permissions),
    scopes: [
      {
        scopeType: "GROUP" as const,
        companyId: null,
        orgUnitId: null,
        effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
        effectiveTo: null,
      },
    ],
    impersonation: null,
    requestId: "req-options-test",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.db.company.findMany.mockResolvedValue([
    { id: "company-a", code: "A", name: "Alpha", tenantId: "tenant-a" },
    { id: "company-b", code: "B", name: "Beta", tenantId: "tenant-b" },
    { id: "company-c", code: "C", name: "Gamma", tenantId: "tenant-a" },
  ]);
  state.db.position.findMany.mockResolvedValue([
    {
      id: "pos-a",
      title: "Engineer",
      companyId: "company-a",
      tenantId: "tenant-a",
    },
  ]);
  state.db.organizationUnit.findMany.mockResolvedValue([
    { id: "unit-a", name: "Engineering", code: "ENG", companyId: "company-a" },
  ]);
  state.db.masterValue.findMany.mockResolvedValue([
    { id: "type-a", name: "Full time", code: "FT", tenantId: "tenant-a" },
  ]);
  state.db.employee.findFirst.mockResolvedValue({
    status: "PROBATION",
    companyId: "company-a",
    employment: { status: "ACTIVE", companyId: "company-a" },
  });
  state.listEmployees.mockResolvedValue({
    data: [
      {
        employeeId: "emp-2",
        legalName: "Budi",
        employeeCode: "EMP-002",
      },
    ],
    nextCursor: null,
  });
  state.getConfig.mockResolvedValue(true);
  state.assertEmployeeInScope.mockResolvedValue(undefined);
});

describe("profile event options without extra read permissions", () => {
  it("loads COMPANY_CHANGE options with hris.event.create but no hris.master.read", async () => {
    const actor = makeActor(["hris.event.create", "hris.employee.read"]);
    const options = await listEmploymentEventOptions(actor, "emp-1");
    expect(options.companies).toEqual([
      { id: "company-a", label: "A · Alpha", tenantId: "tenant-a" },
    ]);
    expect(options.orgUnits).toEqual([
      { id: "unit-a", label: "Engineering (ENG)", companyId: "company-a" },
    ]);
    expect(options.positions).toEqual([
      {
        id: "pos-a",
        label: "Engineer",
        companyId: "company-a",
        tenantId: "tenant-a",
      },
    ]);
    expect(options.employmentTypes).toEqual([
      { id: "type-a", label: "Full time (FT)", tenantId: "tenant-a" },
    ]);
    expect(options.managers).toEqual([
      { id: "emp-2", label: "Budi (EMP-002)" },
    ]);
  });

  it("returns no options and skips queries without hris.event.create", async () => {
    const actor = makeActor(["hris.employee.read"]);
    const options = await listEmploymentEventOptions(actor, "emp-1");
    expect(options).toEqual({
      positions: [],
      orgUnits: [],
      managers: [],
      companies: [],
      employmentTypes: [],
    });
    expect(state.db.company.findMany).not.toHaveBeenCalled();
  });
});

describe("authoritative onboarding gate info", () => {
  it("uses the unmasked database employment status and company config", async () => {
    const actor = makeActor(["hris.employee.read", "hris.onboarding.read"]);
    const info = await getOnboardingActivationGateInfo(actor, "emp-1");
    expect(info).toEqual({ enabled: true, employmentStatus: "ACTIVE" });
    expect(state.assertEmployeeInScope).toHaveBeenCalledWith(
      actor,
      "emp-1",
      expect.anything(),
    );
    expect(state.getConfig).toHaveBeenCalledWith(
      "tenant-a",
      "company-a",
      "EMPLOYMENT",
      "onboarding_gate_activation",
    );
  });

  it("reports disabled when the company gate config is off", async () => {
    state.getConfig.mockResolvedValue(false);
    const actor = makeActor(["hris.employee.read", "hris.onboarding.read"]);
    const info = await getOnboardingActivationGateInfo(actor, "emp-1");
    expect(info).toEqual({ enabled: false, employmentStatus: "ACTIVE" });
  });

  it("fails closed without hris.employee.read", async () => {
    const actor = makeActor(["hris.onboarding.read"]);
    await expect(
      getOnboardingActivationGateInfo(actor, "emp-1"),
    ).rejects.toBeInstanceOf(PermissionError);
    expect(state.db.employee.findFirst).not.toHaveBeenCalled();
  });
});
