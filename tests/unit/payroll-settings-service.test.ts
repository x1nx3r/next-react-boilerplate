import { beforeEach, describe, expect, it, vi } from "vitest";
import { payrollSettingsFieldsFromConfig } from "@/components/payroll/settings";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  invalidateConfigCache: vi.fn(),
  companyFindFirst: vi.fn(),
  transaction: vi.fn(),
  requirePermission: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/identity/authorize", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: mocks.getConfig,
  setConfig: mocks.setConfig,
  invalidateConfigCache: mocks.invalidateConfigCache,
}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    company: { findFirst: mocks.companyFindFirst },
    $transaction: mocks.transaction,
  }),
}));

import { savePayrollSettings } from "@/lib/payroll/settings";

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.config.manage"]),
  scopes: [],
  impersonation: null,
  requestId: "req-1",
};

function settingsInput(overrides: Record<string, unknown> = {}) {
  return {
    ...payrollSettingsFieldsFromConfig({}),
    companyId: null,
    effectiveFrom: "2026-12-28",
    reason: "Annual policy update",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setConfig.mockResolvedValue({});
  mocks.transaction.mockImplementation(async (run) => run({}));
  mocks.getConfig.mockImplementation(
    async (_tenantId, _companyId, _area, key) => {
      return (
        {
          proration_method: "WORKING_DAYS",
          tax_method: "TER_MONTHLY",
          monthlyization_method: "MONTHLY",
          variance_threshold: 0.1,
          bpjs_rates: {
            kesehatan: { employee: 0.01, employer: 0.04, cap: 12000000 },
            jht: { employee: 0.02, employer: 0.037 },
            jp: { employee: 0.01, employer: 0.02, cap: 10000000 },
          },
          ptkp_table: {
            "TK/0": 54000000,
            "TK/1": 58500000,
            "TK/2": 63000000,
            "TK/3": 67500000,
            "K/0": 58500000,
            "K/1": 63000000,
            "K/2": 67500000,
            "K/3": 72000000,
          },
          ter_table: [
            { min: 0, max: 5400000, rate: 0 },
            { min: 5400001, max: 5650000, rate: 0.0025 },
            { min: 5650001, max: 15000000, rate: 0.02 },
            { min: 15000001, max: 50000000, rate: 0.05 },
            { min: 50000001, max: null, rate: 0.07 },
          ],
          payslip_password_policy: "LAST4_NIK",
          payment_enabled: false,
        } as Record<string, unknown>
      )[key];
    },
  );
});

describe("savePayrollSettings", () => {
  it("writes only the keys whose canonical values changed", async () => {
    const input = settingsInput({ tax_method: "ANNUALIZED" });
    const result = await savePayrollSettings(actor, input);
    expect(result.saved).toBe(1);
    expect(result.savedKeys).toEqual(["tax_method"]);
    expect(mocks.setConfig).toHaveBeenCalledTimes(1);
    expect(mocks.setConfig).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        area: "PAYROLL",
        key: "tax_method",
        value: "ANNUALIZED",
        companyId: null,
        effectiveFrom: "2026-12-28",
        reason: "Annual policy update",
      }),
      {},
    );
    expect(mocks.invalidateConfigCache).toHaveBeenCalledWith("tenant-1");
  });

  it("does not write when the form still matches effective config", async () => {
    const result = await savePayrollSettings(actor, settingsInput());
    expect(result).toEqual({ saved: 0, savedKeys: [] });
    expect(mocks.setConfig).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("writes company overrides when a company scope is selected", async () => {
    mocks.companyFindFirst.mockResolvedValue({ id: "company-1" });
    const input = settingsInput({
      companyId: "company-1",
      tax_method: "ANNUALIZED",
    });
    await savePayrollSettings(actor, input);
    expect(mocks.companyFindFirst).toHaveBeenCalledWith({
      where: { id: "company-1", tenantId: "tenant-1" },
      select: { id: true },
    });
    expect(mocks.setConfig).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ companyId: "company-1" }),
      {},
    );
  });
});
