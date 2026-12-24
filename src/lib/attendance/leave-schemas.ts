import { z } from "zod";
import { domainError } from "@/lib/platform/errors";
const LEAVE_UNITS = ["DAY", "HOUR"] as const;
const LEAVE_ACCRUAL_METHODS = ["ANNUAL_GRANT", "MONTHLY", "NONE"] as const;
function decimalAmountSchema(message: string) {
  return z
    .union([z.number(), z.string()])
    .transform((value) =>
      typeof value === "string" ? Number(value.trim()) : value,
    )
    .refine((value) => Number.isFinite(value), { message })
    .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6, {
      message: "validation.maxTwoDecimals",
    })
    .refine((value) => value >= 0, { message: "validation.min" });
}
const nonNegativeAmount = decimalAmountSchema("validation.number");
const nullableAmount = z.union([nonNegativeAmount, z.null()]);
const leaveTypeFields = {
  code: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.max")
    .regex(/^[A-Z0-9][A-Z0-9_-]*$/, "validation.invalidCode"),
  name: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(200, "validation.max"),
  unit: z.enum(LEAVE_UNITS, { message: "validation.invalidStatus" }),
  paid: z.boolean(),
  accrualMethod: z.enum(LEAVE_ACCRUAL_METHODS, {
    message: "validation.invalidStatus",
  }),
  annualQuota: nullableAmount,
  carryForwardCap: nullableAmount,
  expiryPolicy: z.json().nullable(),
  requiresAttachment: z.boolean(),
  payrollImpact: z.boolean(),
  eligibleEmploymentTypes: z
    .array(z.string().trim().min(1, "validation.required").max(64))
    .max(50),
  active: z.boolean(),
};
export const createLeaveTypeSchema = z.strictObject({
  ...leaveTypeFields,
  paid: leaveTypeFields.paid.default(true),
  annualQuota: leaveTypeFields.annualQuota.default(null),
  carryForwardCap: leaveTypeFields.carryForwardCap.default(null),
  expiryPolicy: leaveTypeFields.expiryPolicy.default(null),
  requiresAttachment: leaveTypeFields.requiresAttachment.default(false),
  payrollImpact: leaveTypeFields.payrollImpact.default(false),
  eligibleEmploymentTypes: leaveTypeFields.eligibleEmploymentTypes.default([]),
  active: leaveTypeFields.active.default(true),
});
export const updateLeaveTypeSchema = z
  .strictObject({
    code: leaveTypeFields.code.optional(),
    name: leaveTypeFields.name.optional(),
    unit: leaveTypeFields.unit.optional(),
    paid: leaveTypeFields.paid.optional(),
    accrualMethod: leaveTypeFields.accrualMethod.optional(),
    annualQuota: leaveTypeFields.annualQuota.optional(),
    carryForwardCap: leaveTypeFields.carryForwardCap.optional(),
    expiryPolicy: leaveTypeFields.expiryPolicy.optional(),
    requiresAttachment: leaveTypeFields.requiresAttachment.optional(),
    payrollImpact: leaveTypeFields.payrollImpact.optional(),
    eligibleEmploymentTypes: leaveTypeFields.eligibleEmploymentTypes.optional(),
    active: leaveTypeFields.active.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });
export const adjustLeaveBalanceSchema = z.strictObject({
  employeeId: z.string().trim().min(1, "validation.required"),
  leaveTypeId: z.string().trim().min(1, "validation.required"),
  periodYear: z
    .number()
    .int("validation.integer")
    .min(2000, "validation.min")
    .max(2100, "validation.max")
    .optional(),
  delta: z
    .union([z.number(), z.string()])
    .transform((value) =>
      typeof value === "string" ? Number(value.trim()) : value,
    )
    .refine((value) => Number.isFinite(value), {
      message: "validation.number",
    })
    .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6, {
      message: "validation.maxTwoDecimals",
    })
    .refine((value) => value !== 0, { message: "validation.nonZero" }),
  reason: z.string().optional(),
  expectedVersion: z.number().int("validation.integer").min(0).optional(),
});
export type CreateLeaveTypeInput = z.input<typeof createLeaveTypeSchema>;
export type UpdateLeaveTypeInput = z.input<typeof updateLeaveTypeSchema>;
export type AdjustLeaveBalanceInput = z.input<typeof adjustLeaveBalanceSchema>;
export type AdjustLeaveBalanceParsed = z.output<
  typeof adjustLeaveBalanceSchema
>;
export function zodValidationFields(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fallbackKey: string,
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => String(part)).join(".")
        : fallbackKey;
    if (Object.prototype.hasOwnProperty.call(fields, key)) continue;
    Object.defineProperty(fields, key, {
      value: issue.message.startsWith("validation.")
        ? issue.message
        : "validation.invalid",
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return fields;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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
/**
 * Validates the known expiryPolicy keys and returns a plain JSON object (or
 * null). Unknown keys are preserved because the column is documented as Json.
 */
export function normalizeExpiryPolicy(
  value: unknown,
): Record<string, unknown> | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) {
    throw domainError("VALIDATION_FAILED", {
      expiryPolicy: "must_be_an_object",
    });
  }
  if (value.carryForwardPct !== undefined) {
    const pct = value.carryForwardPct;
    if (
      typeof pct !== "number" ||
      !Number.isFinite(pct) ||
      pct < 0 ||
      pct > 100
    ) {
      throw domainError("VALIDATION_FAILED", {
        expiryPolicy: "carryForwardPct_must_be_0_to_100",
      });
    }
  }
  if (value.expiry !== undefined) {
    if (typeof value.expiry !== "string" || !isValidMonthDay(value.expiry)) {
      throw domainError("VALIDATION_FAILED", {
        expiryPolicy: "expiry_must_be_MM-DD",
      });
    }
  }
  if (value.attachmentRequiredOverDays !== undefined) {
    const over = value.attachmentRequiredOverDays;
    if (typeof over !== "number" || !Number.isInteger(over) || over < 0) {
      throw domainError("VALIDATION_FAILED", {
        expiryPolicy: "attachmentRequiredOverDays_must_be_non_negative_integer",
      });
    }
  }
  return value;
}
