import { z } from "zod";
import {
  WFH_QUOTA_PERIODS,
  normalizeWfhQuotaPeriod,
  type WfhQuotaPeriodValue,
} from "@/lib/attendance/wfh-quota";

export const ATTENDANCE_POLICY_KEYS = [
  "late_tolerance_minutes",
  "photo_required",
  "geofence_radius_m",
  "correction_window_days",
  "wfh_enabled",
  "wfh_quota_period",
  "wfh_monthly_quota_days",
  "wfh_weekly_quota_days",
  "holidays",
  "offline_enabled",
  "device_registry",
] as const;
export type AttendancePolicyKey = (typeof ATTENDANCE_POLICY_KEYS)[number];

export const LEAVE_POLICY_KEYS = [
  "approval_tiers",
  "carry_forward_default_pct",
  "carry_forward_expiry",
  "allow_backdated",
] as const;
export type LeavePolicyKey = (typeof LEAVE_POLICY_KEYS)[number];

export const LEAVE_APPROVAL_TIERS = ["MANAGER", "HRD", "HR_HEAD"] as const;
export type LeaveApprovalTier = (typeof LEAVE_APPROVAL_TIERS)[number];

export type AttendancePolicyFields = {
  late_tolerance_minutes: string;
  photo_required: boolean;
  geofence_radius_m: string;
  correction_window_days: string;
  wfh_enabled: boolean;
  wfh_quota_period: WfhQuotaPeriodValue;
  wfh_monthly_quota_days: string;
  wfh_weekly_quota_days: string;
  holidays: Array<{ date: string }>;
  offline_enabled: boolean;
  device_registry: Array<{ deviceId: string }>;
};

export type AttendancePolicyFormValues = AttendancePolicyFields & {
  companyId: string | null;
  effectiveFrom: string;
  reason: string;
};

export type AttendancePolicyConfigValues = {
  late_tolerance_minutes: number;
  photo_required: boolean;
  geofence_radius_m: number;
  correction_window_days: number;
  wfh_enabled: boolean;
  wfh_quota_period: WfhQuotaPeriodValue;
  wfh_monthly_quota_days: number;
  wfh_weekly_quota_days: number;
  holidays: string[];
  offline_enabled: boolean;
  device_registry: string[];
};

export type LeavePolicyFields = {
  approval_tiers: Array<{ tier: LeaveApprovalTier }>;
  carry_forward_default_pct: string;
  carry_forward_expiry: string;
  allow_backdated: boolean;
};

export type LeavePolicyFormValues = LeavePolicyFields & {
  companyId: string | null;
  effectiveFrom: string;
  reason: string;
};

export type LeavePolicyConfigValues = {
  approval_tiers: LeaveApprovalTier[];
  carry_forward_default_pct: number;
  carry_forward_expiry: string;
  allow_backdated: boolean;
};

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function isValidMonthDay(value: string): boolean {
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12) return false;
  const maxDay = new Date(Date.UTC(2024, month, 0)).getUTCDate();
  return day >= 1 && day <= maxDay;
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function attendancePolicyFieldsFromConfig(
  raw: Partial<Record<AttendancePolicyKey, unknown>>,
): AttendancePolicyFields {
  const integer = (value: unknown, fallback: number): string => {
    const parsed = parseFiniteNumber(value);
    return parsed === null ? String(fallback) : String(Math.trunc(parsed));
  };
  const holidays = stringArray(raw.holidays) ?? [];
  const devices = stringArray(raw.device_registry) ?? [];
  return {
    late_tolerance_minutes: integer(raw.late_tolerance_minutes, 0),
    photo_required: raw.photo_required !== false,
    geofence_radius_m: integer(raw.geofence_radius_m, 150),
    correction_window_days: integer(raw.correction_window_days, 7),
    wfh_enabled: raw.wfh_enabled !== false,
    wfh_quota_period: normalizeWfhQuotaPeriod(raw.wfh_quota_period),
    wfh_monthly_quota_days: integer(raw.wfh_monthly_quota_days, 4),
    wfh_weekly_quota_days: integer(raw.wfh_weekly_quota_days, 1),
    holidays: holidays.map((date) => ({ date })),
    offline_enabled: raw.offline_enabled === true,
    device_registry: devices.map((deviceId) => ({ deviceId })),
  };
}

export function attendancePolicyConfigValuesFromFields(
  values: AttendancePolicyFields,
): AttendancePolicyConfigValues {
  return {
    late_tolerance_minutes: Number(values.late_tolerance_minutes),
    photo_required: values.photo_required,
    geofence_radius_m: Number(values.geofence_radius_m),
    correction_window_days: Number(values.correction_window_days),
    wfh_enabled: values.wfh_enabled,
    wfh_quota_period: normalizeWfhQuotaPeriod(values.wfh_quota_period),
    wfh_monthly_quota_days: Number(values.wfh_monthly_quota_days),
    wfh_weekly_quota_days: Number(values.wfh_weekly_quota_days),
    holidays: [
      ...new Set(
        values.holidays
          .map((row) => row.date.trim())
          .filter((value) => value.length > 0),
      ),
    ].sort(),
    offline_enabled: values.offline_enabled,
    device_registry: [
      ...new Set(
        values.device_registry
          .map((row) => row.deviceId.trim())
          .filter((value) => value.length > 0),
      ),
    ].sort(),
  };
}

export function leavePolicyFieldsFromConfig(
  raw: Partial<Record<LeavePolicyKey, unknown>>,
): LeavePolicyFields {
  const rawTiers = Array.isArray(raw.approval_tiers)
    ? raw.approval_tiers
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().toUpperCase())
        .filter((item): item is LeaveApprovalTier =>
          (LEAVE_APPROVAL_TIERS as readonly string[]).includes(item),
        )
    : (["MANAGER", "HRD"] as LeaveApprovalTier[]);
  const uniqueTiers = [...new Set(rawTiers)];
  const pct = parseFiniteNumber(raw.carry_forward_default_pct);
  const expiry =
    typeof raw.carry_forward_expiry === "string" &&
    isValidMonthDay(raw.carry_forward_expiry.trim())
      ? raw.carry_forward_expiry.trim()
      : "03-31";
  return {
    approval_tiers: uniqueTiers.map((tier) => ({ tier })),
    carry_forward_default_pct:
      pct === null || pct < 0 || pct > 100
        ? "50"
        : String(Number(pct.toFixed(2))),
    carry_forward_expiry: expiry,
    allow_backdated: raw.allow_backdated !== false,
  };
}

export function leavePolicyConfigValuesFromFields(
  values: LeavePolicyFields,
): LeavePolicyConfigValues {
  const seen = new Set<string>();
  const approval_tiers: LeaveApprovalTier[] = [];
  for (const row of values.approval_tiers) {
    if (seen.has(row.tier)) continue;
    seen.add(row.tier);
    approval_tiers.push(row.tier);
  }
  return {
    approval_tiers,
    carry_forward_default_pct: Number(values.carry_forward_default_pct),
    carry_forward_expiry: values.carry_forward_expiry.trim(),
    allow_backdated: values.allow_backdated,
  };
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

export function policySettingValuesEqual(
  left: unknown,
  right: unknown,
): boolean {
  return stableStringify(left) === stableStringify(right);
}

const requiredText = z
  .string()
  .trim()
  .min(1, "attendance.policy.validation.required");
const integerText = requiredText.regex(
  /^\d+$/,
  "attendance.policy.validation.integer",
);
const positiveIntegerText = integerText.refine(
  (value) => Number(value) > 0,
  "attendance.policy.validation.positiveInteger",
);
const dateText = requiredText
  .regex(/^\d{4}-\d{2}-\d{2}$/, "attendance.policy.validation.invalidDate")
  .refine(isValidDateOnly, "attendance.policy.validation.invalidDate");
const monthDayText = requiredText.refine(
  isValidMonthDay,
  "attendance.policy.validation.invalidMonthDay",
);
const percentText = requiredText.refine(
  (value) =>
    /^\d+(\.\d{1,2})?$/.test(value) &&
    Number(value) >= 0 &&
    Number(value) <= 100,
  "attendance.policy.validation.invalidPercent",
);

const policyMetaShape = {
  companyId: z.string().trim().min(1).max(64).nullable(),
  effectiveFrom: dateText,
  reason: z
    .string()
    .trim()
    .min(1, "attendance.policy.validation.reasonRequired")
    .max(500, "validation.maxLength"),
};

const attendancePolicyFieldsShape = {
  late_tolerance_minutes: integerText,
  photo_required: z.boolean(),
  geofence_radius_m: positiveIntegerText,
  correction_window_days: integerText,
  wfh_enabled: z.boolean(),
  wfh_quota_period: z.enum(WFH_QUOTA_PERIODS, {
    message: "attendance.policy.validation.invalidQuotaPeriod",
  }),
  wfh_monthly_quota_days: integerText,
  wfh_weekly_quota_days: integerText,
  holidays: z.array(z.object({ date: dateText })),
  offline_enabled: z.boolean(),
  device_registry: z.array(
    z.object({
      deviceId: z
        .string()
        .trim()
        .min(1, "attendance.policy.validation.required")
        .max(128, "validation.maxLength"),
    }),
  ),
};

function validateAttendancePolicy(
  values: {
    holidays: Array<{ date: string }>;
    device_registry: Array<{ deviceId: string }>;
  },
  ctx: z.RefinementCtx,
) {
  const holidays = new Set<string>();
  values.holidays.forEach((row, index) => {
    const value = row.date.trim();
    if (holidays.has(value)) {
      ctx.addIssue({
        code: "custom",
        path: ["holidays", index, "date"],
        message: "attendance.policy.validation.duplicateHoliday",
      });
    }
    holidays.add(value);
  });
  const devices = new Set<string>();
  values.device_registry.forEach((row, index) => {
    const value = row.deviceId.trim();
    if (devices.has(value)) {
      ctx.addIssue({
        code: "custom",
        path: ["device_registry", index, "deviceId"],
        message: "attendance.policy.validation.duplicateDevice",
      });
    }
    devices.add(value);
  });
}

export const attendancePolicyFormSchema = z
  .object({ ...attendancePolicyFieldsShape, ...policyMetaShape })
  .superRefine(validateAttendancePolicy);

const leavePolicyFieldsShape = {
  approval_tiers: z.array(
    z.object({
      tier: z.enum(LEAVE_APPROVAL_TIERS, {
        message: "attendance.policy.validation.invalidTier",
      }),
    }),
  ),
  carry_forward_default_pct: percentText,
  carry_forward_expiry: monthDayText,
  allow_backdated: z.boolean(),
};

function validateLeavePolicy(
  values: { approval_tiers: Array<{ tier: string }> },
  ctx: z.RefinementCtx,
) {
  const tiers = new Set<string>();
  values.approval_tiers.forEach((row, index) => {
    if (tiers.has(row.tier)) {
      ctx.addIssue({
        code: "custom",
        path: ["approval_tiers", index, "tier"],
        message: "attendance.policy.validation.duplicateTier",
      });
    }
    tiers.add(row.tier);
  });
}

export const leavePolicyFormSchema = z
  .object({ ...leavePolicyFieldsShape, ...policyMetaShape })
  .superRefine(validateLeavePolicy);
