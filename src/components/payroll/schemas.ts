import { z } from "zod";

const requiredId = z.string().trim().min(1, "payroll.field.required");
const clientRequestId = z
  .string()
  .trim()
  .min(1, "payroll.field.required")
  .max(128, "payroll.field.tooLong");
const optionalText = (max: number) =>
  z.string().trim().max(max, "payroll.field.tooLong");
const nonNegativeInt = z
  .number({ error: "payroll.field.invalidValue" })
  .int("payroll.field.invalidValue")
  .min(0, "payroll.field.invalidValue");
const moneyString = z
  .string()
  .trim()
  .min(1, "payroll.field.required")
  .refine((value) => /^\d+(\.\d{1,2})?$/.test(value), {
    message: "payroll.field.invalidMoney",
  });

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export const openPeriodFormSchema = z.object({
  companyId: requiredId,
  periodMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "payroll.field.invalidMonth"),
  cutOffDate: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || isValidDateOnly(value),
      "payroll.field.invalidDate",
    ),
  timezone: optionalText(100),
  clientRequestId,
});
export type OpenPeriodFormValues = z.infer<typeof openPeriodFormSchema>;

export const closePeriodFormSchema = z.object({
  periodId: requiredId,
  clientRequestId,
});
export type ClosePeriodFormValues = z.infer<typeof closePeriodFormSchema>;

export const createRunFormSchema = z
  .object({
    periodId: requiredId,
    runType: z.enum(["REGULAR", "SPECIAL"], {
      message: "payroll.field.invalidValue",
    }),
    reason: optionalText(500),
    clientRequestId,
  })
  .superRefine((values, ctx) => {
    if (values.runType === "SPECIAL" && values.reason.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "payroll.field.reasonRequired",
      });
    }
  });
export type CreateRunFormValues = z.infer<typeof createRunFormSchema>;

export const runActionFormSchema = z.object({
  runId: requiredId,
  clientRequestId,
});
export type RunActionFormValues = z.infer<typeof runActionFormSchema>;

export const verifyRunFormSchema = z.object({
  runId: requiredId,
  notes: optionalText(500),
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type VerifyRunFormValues = z.infer<typeof verifyRunFormSchema>;

export const approveRunFormSchema = z.object({
  runId: requiredId,
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type ApproveRunFormValues = z.infer<typeof approveRunFormSchema>;

export const financeSignOffFormSchema = z.object({
  runId: requiredId,
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type FinanceSignOffFormValues = z.infer<typeof financeSignOffFormSchema>;

export const finalizeRunFormSchema = z.object({
  runId: requiredId,
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type FinalizeRunFormValues = z.infer<typeof finalizeRunFormSchema>;

const PAYMENT_ATTEMPT_OUTCOMES = ["SUCCEEDED", "FAILED", "RETURNED"] as const;

export const payoutFormSchema = z.object({
  runId: requiredId,
  paidAmount: moneyString,
  paymentRef: z
    .string()
    .trim()
    .min(1, "payroll.field.required")
    .max(128, "payroll.field.tooLong"),
  attemptStatus: z
    .enum(PAYMENT_ATTEMPT_OUTCOMES, {
      message: "payroll.field.invalidValue",
    })
    .optional(),
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type PayoutFormValues = z.infer<typeof payoutFormSchema>;
export type PaymentAttemptStatusValue =
  (typeof PAYMENT_ATTEMPT_OUTCOMES)[number];

export const ADJUSTMENT_TYPES = ["EARNING", "DEDUCTION"] as const;
export type AdjustmentTypeValue = (typeof ADJUSTMENT_TYPES)[number];

export const adjustmentFormSchema = z.object({
  runId: requiredId,
  employeeId: requiredId,
  adjustmentType: z.enum(ADJUSTMENT_TYPES, {
    message: "payroll.field.invalidValue",
  }),
  amount: moneyString.refine((value) => Number(value) > 0, {
    message: "payroll.field.mustBePositive",
  }),
  reason: z
    .string()
    .trim()
    .min(1, "payroll.field.required")
    .max(500, "payroll.field.tooLong"),
  expectedVersion: nonNegativeInt,
  clientRequestId,
});
export type AdjustmentFormValues = z.infer<typeof adjustmentFormSchema>;

export const SALARY_COMPONENT_TYPE_VALUES = [
  "EARNING",
  "DEDUCTION",
  "EMPLOYER_COST",
] as const;
export type SalaryComponentTypeFormValue =
  (typeof SALARY_COMPONENT_TYPE_VALUES)[number];

export const SALARY_COMPONENT_STATUS_VALUES = ["ACTIVE", "ARCHIVED"] as const;
export type SalaryComponentStatusValue =
  (typeof SALARY_COMPONENT_STATUS_VALUES)[number];

export const BPJS_CATEGORY_FORM_VALUES = [
  "NONE",
  "KESEHATAN",
  "JHT",
  "JP",
] as const;
export type BpjsCategoryFormValue = (typeof BPJS_CATEGORY_FORM_VALUES)[number];

export const salaryComponentFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "payroll.field.required")
    .max(64, "payroll.field.tooLong")
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9_]+$/.test(value), {
      message: "payroll.field.invalidCode",
    }),
  name: z
    .string()
    .trim()
    .min(1, "payroll.field.required")
    .max(160, "payroll.field.tooLong"),
  type: z.enum(SALARY_COMPONENT_TYPE_VALUES, {
    message: "payroll.field.invalidValue",
  }),
  taxable: z.boolean(),
  defaultAmount: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value), {
      message: "payroll.field.invalidMoney",
    }),
  bpjsCategory: z.enum(BPJS_CATEGORY_FORM_VALUES, {
    message: "payroll.field.invalidValue",
  }),
  pph21Flag: z.boolean(),
  clientRequestId,
});
export type SalaryComponentFormValues = z.infer<
  typeof salaryComponentFormSchema
>;

export const updateSalaryComponentFormSchema = salaryComponentFormSchema.extend(
  {
    componentId: requiredId,
  },
);

export const setSalaryComponentStatusFormSchema = z.object({
  componentId: requiredId,
  status: z.enum(SALARY_COMPONENT_STATUS_VALUES, {
    message: "payroll.field.invalidValue",
  }),
  clientRequestId,
});

const allowanceRowFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "payroll.field.required")
    .max(64, "payroll.field.tooLong")
    .refine((value) => /^[A-Za-z0-9_]+$/.test(value), {
      message: "payroll.field.invalidCode",
    }),
  amount: moneyString,
});

export const compensationFormSchema = z
  .object({
    employeeId: requiredId,
    effectiveDate: z
      .string()
      .trim()
      .refine(isValidDateOnly, "payroll.field.invalidDate"),
    baseSalary: moneyString.refine((value) => Number(value) > 0, {
      message: "payroll.field.mustBePositive",
    }),
    allowances: z.array(allowanceRowFormSchema).max(50),
    clientRequestId,
  })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.allowances.forEach((row, index) => {
      const key = row.code.trim().toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["allowances", index, "code"],
          message: "payroll.field.duplicateAllowance",
        });
      }
      seen.add(key);
    });
  });
export type CompensationFormValues = z.infer<typeof compensationFormSchema>;
