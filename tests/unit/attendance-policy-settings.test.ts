import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  attendancePolicyConfigValuesFromFields,
  attendancePolicyFieldsFromConfig,
  attendancePolicyFormSchema,
  leavePolicyConfigValuesFromFields,
  leavePolicyFieldsFromConfig,
  leavePolicyFormSchema,
} from "@/components/attendance/policy-settings";
import {
  adjustLeaveBalanceFormSchema,
  leaveTypeFormSchema,
} from "@/components/attendance/schemas";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  invalidateConfigCache: vi.fn(),
  companyFindFirst: vi.fn(),
  transaction: vi.fn(),
  requireConfigPermission: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform/config", () => ({
  getConfig: mocks.getConfig,
  setConfig: mocks.setConfig,
  invalidateConfigCache: mocks.invalidateConfigCache,
  requireConfigPermission: mocks.requireConfigPermission,
}));
vi.mock("@/lib/platform/db", () => ({
  getPlatformPrisma: () => ({
    company: { findFirst: mocks.companyFindFirst },
    $transaction: mocks.transaction,
  }),
}));

import {
  saveAttendancePolicySettings,
  saveLeavePolicySettings,
} from "@/lib/attendance/policy-settings";

const actor = {
  userId: "user-1",
  tenantId: "tenant-1",
  companyIds: ["company-1"],
  permissions: new Set(["hris.config.manage"]),
  scopes: [],
  impersonation: null,
  requestId: "req-1",
};

const attendanceDefaults = {
  late_tolerance_minutes: 0,
  photo_required: true,
  geofence_radius_m: 150,
  correction_window_days: 7,
  wfh_enabled: true,
  wfh_quota_period: "MONTHLY",
  wfh_monthly_quota_days: 4,
  wfh_weekly_quota_days: 1,
  holidays: [] as string[],
  offline_enabled: false,
  device_registry: [] as string[],
};
const leaveDefaults = {
  approval_tiers: ["MANAGER", "HRD"],
  carry_forward_default_pct: 50,
  carry_forward_expiry: "03-31",
  allow_backdated: true,
};

function attendanceInput(overrides: Record<string, unknown> = {}) {
  const defaults = attendancePolicyFieldsFromConfig(attendanceDefaults);
  return {
    ...defaults,
    companyId: null,
    effectiveFrom: "2026-12-28",
    reason: "Attendance policy update",
    ...overrides,
  };
}

function leaveInput(overrides: Record<string, unknown> = {}) {
  const defaults = leavePolicyFieldsFromConfig(leaveDefaults);
  return {
    ...defaults,
    companyId: null,
    effectiveFrom: "2026-12-28",
    reason: "Leave policy update",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setConfig.mockResolvedValue({});
  mocks.transaction.mockImplementation(async (run) => run({}));
  mocks.getConfig.mockImplementation(
    async (
      _tenantId: string,
      _companyId: string | null,
      area: string,
      key: string,
    ) => {
      const source = area === "ATTENDANCE" ? attendanceDefaults : leaveDefaults;
      return (source as Record<string, unknown>)[key];
    },
  );
});

describe("attendance and leave policy mapping", () => {
  it("normalizes raw config to form values and back", () => {
    const attendanceFields = attendancePolicyFieldsFromConfig({
      ...attendanceDefaults,
      late_tolerance_minutes: 5,
      holidays: ["2026-01-01"],
      device_registry: ["device-a"],
    });
    expect(attendanceFields.late_tolerance_minutes).toBe("5");
    expect(attendanceFields.wfh_quota_period).toBe("MONTHLY");
    expect(attendanceFields.wfh_weekly_quota_days).toBe("1");
    expect(attendanceFields.holidays).toEqual([{ date: "2026-01-01" }]);
    expect(
      attendancePolicyConfigValuesFromFields(attendanceFields),
    ).toMatchObject({
      late_tolerance_minutes: 5,
      geofence_radius_m: 150,
      holidays: ["2026-01-01"],
      device_registry: ["device-a"],
    });

    const leaveFields = leavePolicyFieldsFromConfig({
      ...leaveDefaults,
      approval_tiers: ["MANAGER", "HR_HEAD"],
    });
    expect(leaveFields.approval_tiers).toEqual([
      { tier: "MANAGER" },
      { tier: "HR_HEAD" },
    ]);
    expect(leavePolicyConfigValuesFromFields(leaveFields)).toEqual({
      approval_tiers: ["MANAGER", "HR_HEAD"],
      carry_forward_default_pct: 50,
      carry_forward_expiry: "03-31",
      allow_backdated: true,
    });
  });

  it("validates policy forms and leave requests", () => {
    expect(
      attendancePolicyFormSchema.safeParse(
        attendanceInput({ device_registry: [{ deviceId: "device-a" }] }),
      ).success,
    ).toBe(true);
    expect(
      attendancePolicyFormSchema.safeParse(
        attendanceInput({
          wfh_quota_period: "WEEKLY",
          wfh_weekly_quota_days: "2",
        }),
      ).success,
    ).toBe(true);
    expect(
      attendancePolicyFormSchema.safeParse(
        attendanceInput({ wfh_quota_period: "DAILY" }),
      ).success,
    ).toBe(false);
    expect(
      attendancePolicyFormSchema.safeParse(
        attendanceInput({
          holidays: [{ date: "2026-01-01" }, { date: "2026-01-01" }],
        }),
      ).success,
    ).toBe(false);
    expect(
      attendancePolicyFormSchema.safeParse(
        attendanceInput({ geofence_radius_m: "0" }),
      ).success,
    ).toBe(false);
    expect(
      leavePolicyFormSchema.safeParse(
        leaveInput({
          approval_tiers: [{ tier: "MANAGER" }, { tier: "MANAGER" }],
        }),
      ).success,
    ).toBe(false);
    expect(
      leavePolicyFormSchema.safeParse(
        leaveInput({ carry_forward_expiry: "13-40" }),
      ).success,
    ).toBe(false);
    expect(
      leaveTypeFormSchema.safeParse({
        code: "annual",
        name: "Annual leave",
        unit: "DAY",
        paid: true,
        accrualMethod: "ANNUAL_GRANT",
        annualQuota: "12",
        carryForwardCap: "5",
        expiryCarryForwardPct: "50",
        expiryMonthDay: "03-31",
        attachmentOverDays: "",
        requiresAttachment: false,
        payrollImpact: false,
        eligibleEmploymentTypes: ["FULL_TIME"],
        clientRequestId: "req-1",
      }).success,
    ).toBe(true);
    expect(
      leaveTypeFormSchema.safeParse({
        code: "annual",
        name: "Annual leave",
        unit: "DAY",
        paid: true,
        accrualMethod: "MONTHLY",
        annualQuota: "",
        carryForwardCap: "",
        expiryCarryForwardPct: "",
        expiryMonthDay: "",
        attachmentOverDays: "",
        requiresAttachment: false,
        payrollImpact: false,
        eligibleEmploymentTypes: [],
        clientRequestId: "req-2",
      }).success,
    ).toBe(false);
    expect(
      adjustLeaveBalanceFormSchema.safeParse({
        employeeId: "emp-1",
        leaveTypeId: "type-1",
        periodYear: "2026",
        delta: "-1.5",
        reason: "Correction",
        clientRequestId: "req-3",
      }).success,
    ).toBe(true);
    expect(
      adjustLeaveBalanceFormSchema.safeParse({
        employeeId: "emp-1",
        leaveTypeId: "type-1",
        periodYear: "2026",
        delta: "0",
        reason: "Correction",
        clientRequestId: "req-4",
      }).success,
    ).toBe(false);
  });
});

describe("policy settings save", () => {
  it("writes only changed attendance keys", async () => {
    const result = await saveAttendancePolicySettings(
      actor,
      attendanceInput({ wfh_enabled: false }),
    );
    expect(result).toMatchObject({ saved: 1, savedKeys: ["wfh_enabled"] });
    expect(mocks.setConfig).toHaveBeenCalledTimes(1);
    expect(mocks.setConfig).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        area: "ATTENDANCE",
        key: "wfh_enabled",
        value: false,
      }),
      {},
    );
    expect(mocks.invalidateConfigCache).toHaveBeenCalledWith("tenant-1");
  });

  it("saves weekly WFH quota settings alongside the quota period", async () => {
    const result = await saveAttendancePolicySettings(
      actor,
      attendanceInput({
        wfh_quota_period: "WEEKLY",
        wfh_weekly_quota_days: "2",
      }),
    );
    expect(result).toMatchObject({
      saved: 2,
      savedKeys: ["wfh_quota_period", "wfh_weekly_quota_days"],
    });
  });

  it("writes only changed leave keys and supports no-op saves", async () => {
    const unchanged = await saveLeavePolicySettings(actor, leaveInput());
    expect(unchanged).toEqual({ saved: 0, savedKeys: [] });
    expect(mocks.setConfig).not.toHaveBeenCalled();

    const changed = await saveLeavePolicySettings(
      actor,
      leaveInput({ allow_backdated: false }),
    );
    expect(changed).toMatchObject({ saved: 1, savedKeys: ["allow_backdated"] });
    expect(mocks.setConfig).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        area: "LEAVE",
        key: "allow_backdated",
        value: false,
      }),
      {},
    );
  });
});
