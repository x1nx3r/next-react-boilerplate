import { z } from "zod";
import { domainError } from "@/lib/platform/errors";

const SALARY_COMPONENT_TYPES = [
  "EARNING",
  "DEDUCTION",
  "EMPLOYER_COST",
] as const;
export type SalaryComponentTypeValue = (typeof SALARY_COMPONENT_TYPES)[number];

const SALARY_COMPONENT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;

const BPJS_CATEGORY_VALUES = ["KESEHATAN", "JHT", "JP"] as const;

const PAYROLL_RUN_TYPES = ["REGULAR", "SPECIAL"] as const;

const PERIOD_MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

function dateOnlyString() {
  return z
    .string()
    .trim()
    .refine((value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    }, "validation.date")
    .transform((value) => new Date(`${value}T00:00:00.000Z`));
}

const dateOnlySchema = z.union([
  dateOnlyString(),
  z
    .date()
    .transform(
      (value) =>
        new Date(
          Date.UTC(
            value.getUTCFullYear(),
            value.getUTCMonth(),
            value.getUTCDate(),
          ),
        ),
    ),
]);

const moneyInput = z
  .union([z.string().trim(), z.number()])
  .transform((value) => String(value))
  .refine((value) => /^\d+(\.\d+)?$/.test(value), "validation.invalid_money");

const positiveMoney = moneyInput.refine(
  (value) => Number(value) > 0,
  "validation.must_be_positive",
);
const nonNegativeMoney = moneyInput.refine(
  (value) => Number(value) >= 0,
  "validation.must_be_positive",
);

const requiredString = (max: number) =>
  z.string().trim().min(1, "validation.required").max(max, "validation.max");
const optionalNullableString = (max: number) =>
  z.string().trim().max(max, "validation.max").nullable().optional();
const optionalCompanyId = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(64)
  .nullable()
  .optional();

const codeField = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(64, "validation.max")
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[A-Z0-9_]+$/.test(value), "validation.invalid_code");

const componentFields = {
  name: requiredString(160),
  type: z.enum(SALARY_COMPONENT_TYPES, {
    message: "validation.invalid_type",
  }),
  taxable: z.boolean().optional(),
  defaultAmount: nonNegativeMoney.nullable().optional(),
  bpjsCategory: z
    .enum(BPJS_CATEGORY_VALUES, { message: "validation.invalid_category" })
    .nullable()
    .optional(),
  pph21Flag: z.boolean().optional(),
  status: z.enum(SALARY_COMPONENT_STATUSES).optional(),
  companyId: optionalCompanyId,
};

export const upsertSalaryComponentSchema = z.strictObject({
  code: codeField,
  ...componentFields,
});
export type UpsertSalaryComponentInput = z.input<
  typeof upsertSalaryComponentSchema
>;

export const updateSalaryComponentSchema = z
  .strictObject({
    name: requiredString(160).optional(),
    type: z
      .enum(SALARY_COMPONENT_TYPES, { message: "validation.invalid_type" })
      .optional(),
    taxable: z.boolean().optional(),
    defaultAmount: nonNegativeMoney.nullable().optional(),
    bpjsCategory: z
      .enum(BPJS_CATEGORY_VALUES, { message: "validation.invalid_category" })
      .nullable()
      .optional(),
    pph21Flag: z.boolean().optional(),
    status: z.enum(SALARY_COMPONENT_STATUSES).optional(),
    companyId: optionalCompanyId,
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });
export type UpdateSalaryComponentInput = z.input<
  typeof updateSalaryComponentSchema
>;

const FORBIDDEN_ALLOWANCE_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);
const allowanceRecordSchema = z.record(z.string(), nonNegativeMoney).refine(
  (value) =>
    Object.keys(value).every((key) => {
      const trimmed = key.trim();
      return (
        trimmed.length > 0 &&
        trimmed.length <= 64 &&
        key === trimmed &&
        !FORBIDDEN_ALLOWANCE_KEYS.has(trimmed.toLowerCase())
      );
    }),
  "validation.invalid_allowances",
);
const allowanceEntrySchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.max")
    .optional(),
  amount: nonNegativeMoney,
  taxable: z.boolean().optional(),
});
const allowanceArraySchema = z.array(allowanceEntrySchema).max(100);

function collectRawAllowanceKeyErrors(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  const errors: string[] = [];
  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
      for (const key of Object.keys(entry as Record<string, unknown>)) {
        if (FORBIDDEN_ALLOWANCE_KEYS.has(key.trim().toLowerCase())) {
          errors.push(`${index}.${key}`);
        }
      }
    });
    return errors;
  }
  if (typeof value === "object") {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      const trimmed = key.trim();
      if (
        trimmed.length === 0 ||
        trimmed.length > 64 ||
        key !== trimmed ||
        FORBIDDEN_ALLOWANCE_KEYS.has(trimmed.toLowerCase())
      ) {
        errors.push(key);
      }
    }
  }
  return errors;
}

export const allowancesSchema = z.preprocess(
  (value, ctx) => {
    for (const key of collectRawAllowanceKeyErrors(value)) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: "validation.invalid_allowances",
      });
    }
    return value;
  },
  z.union([allowanceRecordSchema, allowanceArraySchema]).nullable().optional(),
);

export const createCompensationSchema = z.strictObject({
  employeeId: requiredString(64),
  effectiveDate: dateOnlySchema,
  baseSalary: positiveMoney,
  allowances: allowancesSchema,
  companyId: optionalCompanyId,
});
export type CreateCompensationInput = z.input<typeof createCompensationSchema>;

export const openPeriodSchema = z.strictObject({
  companyId: requiredString(64),
  periodMonth: z
    .string()
    .trim()
    .regex(PERIOD_MONTH_PATTERN, "validation.period_month"),
  cutOffDate: dateOnlySchema.optional(),
  timezone: optionalNullableString(64),
  periodType: optionalNullableString(32),
});
export type OpenPeriodInput = z.input<typeof openPeriodSchema>;

export const createRunSchema = z.strictObject({
  periodId: requiredString(64),
  runType: z
    .enum(PAYROLL_RUN_TYPES, { message: "validation.invalid_type" })
    .optional(),
  reason: optionalNullableString(500),
  employeeIds: z.array(requiredString(64)).max(1000).optional(),
  companyId: optionalCompanyId,
});
export type CreateRunInput = z.input<typeof createRunSchema>;

export const closePeriodSchema = z.strictObject({});
export const calculateRunSchema = z.strictObject({});
const nonNegativeInt = z
  .number()
  .int("validation.integer")
  .min(0, "validation.min");
const PAYMENT_ATTEMPT_OUTCOMES = ["SUCCEEDED", "FAILED", "RETURNED"] as const;
const ADJUSTMENT_TYPES = ["EARNING", "DEDUCTION"] as const;
export const verifyRunSchema = z.strictObject({
  notes: optionalNullableString(500),
  expectedVersion: nonNegativeInt.optional(),
});
export type VerifyRunInput = z.input<typeof verifyRunSchema>;
export const approveRunSchema = z.strictObject({
  expectedVersion: nonNegativeInt.optional(),
});
export type ApproveRunInput = z.input<typeof approveRunSchema>;
export const financeSignOffSchema = z.strictObject({
  expectedVersion: nonNegativeInt.optional(),
});
export type FinanceSignOffInput = z.input<typeof financeSignOffSchema>;
export const finalizeRunSchema = z.strictObject({
  expectedVersion: nonNegativeInt,
});
export type FinalizeRunInput = z.input<typeof finalizeRunSchema>;
export const recordPayoutSchema = z.strictObject({
  paidAmount: nonNegativeMoney,
  paymentRef: requiredString(128),
  attemptStatus: z
    .enum(PAYMENT_ATTEMPT_OUTCOMES, { message: "validation.invalid_status" })
    .optional(),
  expectedVersion: nonNegativeInt.optional(),
  reason: optionalNullableString(500),
});
export type RecordPayoutInput = z.input<typeof recordPayoutSchema>;
export const createAdjustmentSchema = z.strictObject({
  employeeId: requiredString(64),
  adjustmentType: z.enum(ADJUSTMENT_TYPES, {
    message: "validation.invalid_type",
  }),
  amount: positiveMoney,
  reason: requiredString(500),
  documentId: optionalNullableString(64),
  expectedVersion: nonNegativeInt,
});
export type CreateAdjustmentInput = z.input<typeof createAdjustmentSchema>;

export function parsePayrollInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
  fallbackKey = "body",
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key =
        issue.path.length > 0
          ? issue.path.map((part) => String(part)).join(".")
          : fallbackKey;
      if (fields[key]) continue;
      fields[key] = issue.message.startsWith("validation.")
        ? issue.message
        : "validation.invalid";
    }
    throw domainError("VALIDATION_FAILED", fields);
  }
  return parsed.data;
}

/** Parses YYYY-MM into the UTC midnight bounds of the calendar month. */
export function periodBounds(periodMonth: string): {
  start: Date;
  end: Date;
} {
  const match = PERIOD_MONTH_PATTERN.exec(periodMonth.trim());
  if (!match) {
    throw domainError("VALIDATION_FAILED", {
      periodMonth: "validation.period_month",
    });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 0)),
  };
}
