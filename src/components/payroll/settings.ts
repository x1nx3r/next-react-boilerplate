import { z } from "zod";

export const PAYROLL_SETTING_KEYS = [
  "proration_method",
  "tax_method",
  "monthlyization_method",
  "variance_threshold",
  "bpjs_rates",
  "ptkp_table",
  "ter_table",
  "payslip_password_policy",
  "payment_enabled",
] as const;
export type PayrollSettingKey = (typeof PAYROLL_SETTING_KEYS)[number];

export const PRORATION_METHODS = ["WORKING_DAYS", "CALENDAR_DAYS"] as const;
export type ProrationMethod = (typeof PRORATION_METHODS)[number];

export const TAX_METHODS = ["TER_MONTHLY", "ANNUALIZED"] as const;
export type TaxMethod = (typeof TAX_METHODS)[number];

export const MONTHLYIZATION_METHODS = [
  "MONTHLY",
  "ANNUAL_DIV_12",
  "ANNUAL",
] as const;
export type MonthlyizationMethod = (typeof MONTHLYIZATION_METHODS)[number];

export const BPJS_FORM_CATEGORIES = ["kesehatan", "jht", "jp"] as const;
export type BpjsFormCategory = (typeof BPJS_FORM_CATEGORIES)[number];

export const PTKP_FORM_STATUSES = [
  "TK/0",
  "TK/1",
  "TK/2",
  "TK/3",
  "K/0",
  "K/1",
  "K/2",
  "K/3",
] as const;
export type PtkpFormStatus = (typeof PTKP_FORM_STATUSES)[number];

export type BpjsCategoryFormValues = {
  employee: string;
  employer: string;
  cap: string;
};

export type TerBracketFormValues = {
  min: string;
  max: string;
  rate: string;
};

export type PayrollSettingsFields = {
  proration_method: ProrationMethod;
  tax_method: TaxMethod;
  monthlyization_method: MonthlyizationMethod;
  variance_threshold: string;
  bpjs_rates: Record<BpjsFormCategory, BpjsCategoryFormValues>;
  ptkp_table: Record<PtkpFormStatus, string>;
  ter_table: TerBracketFormValues[];
  payslip_password_policy: string;
  payment_enabled: boolean;
};

export type PayrollSettingsFormValues = PayrollSettingsFields & {
  companyId: string | null;
  effectiveFrom: string;
  reason: string;
};

export type PayrollSettingsConfigValues = {
  proration_method: ProrationMethod;
  tax_method: TaxMethod;
  monthlyization_method: MonthlyizationMethod;
  variance_threshold: number;
  bpjs_rates: Record<
    BpjsFormCategory,
    { employee: number; employer: number; cap: number | null }
  >;
  ptkp_table: Record<string, number>;
  ter_table: Array<{ min: number; max: number | null; rate: number }>;
  payslip_password_policy: string;
  payment_enabled: boolean;
};

const DEFAULT_BPJS_FORM: Record<BpjsFormCategory, BpjsCategoryFormValues> = {
  kesehatan: { employee: "1", employer: "4", cap: "12000000" },
  jht: { employee: "2", employer: "3.7", cap: "" },
  jp: { employee: "1", employer: "2", cap: "10000000" },
};

const DEFAULT_PTKP_FORM: Record<PtkpFormStatus, string> = {
  "TK/0": "54000000",
  "TK/1": "58500000",
  "TK/2": "63000000",
  "TK/3": "67500000",
  "K/0": "58500000",
  "K/1": "63000000",
  "K/2": "67500000",
  "K/3": "72000000",
};

const DEFAULT_TER_FORM: TerBracketFormValues[] = [
  { min: "0", max: "5400000", rate: "0" },
  { min: "5400001", max: "5650000", rate: "0.25" },
  { min: "5650001", max: "15000000", rate: "2" },
  { min: "15000001", max: "50000000", rate: "5" },
  { min: "50000001", max: "", rate: "7" },
];

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatNumber(value: number, decimals = 4): string {
  return String(Number(value.toFixed(decimals)));
}

function formatRatioPercent(ratio: number): string {
  return formatNumber(ratio * 100, 4);
}

function ratioFromPercent(value: string): number {
  return Number((Number(value) / 100).toFixed(6));
}

function defaultPayrollSettingsFields(): PayrollSettingsFields {
  return {
    proration_method: "WORKING_DAYS",
    tax_method: "TER_MONTHLY",
    monthlyization_method: "MONTHLY",
    variance_threshold: "10",
    bpjs_rates: {
      kesehatan: { ...DEFAULT_BPJS_FORM.kesehatan },
      jht: { ...DEFAULT_BPJS_FORM.jht },
      jp: { ...DEFAULT_BPJS_FORM.jp },
    },
    ptkp_table: { ...DEFAULT_PTKP_FORM },
    ter_table: DEFAULT_TER_FORM.map((row) => ({ ...row })),
    payslip_password_policy: "LAST4_NIK",
    payment_enabled: false,
  };
}

export function payrollSettingsFieldsFromConfig(
  raw: Partial<Record<PayrollSettingKey, unknown>>,
): PayrollSettingsFields {
  const defaults = defaultPayrollSettingsFields();
  const proration_method =
    raw.proration_method === "CALENDAR_DAYS" ? "CALENDAR_DAYS" : "WORKING_DAYS";
  const tax_method =
    raw.tax_method === "ANNUALIZED" ? "ANNUALIZED" : "TER_MONTHLY";
  const monthlyization_method =
    raw.monthlyization_method === "ANNUAL_DIV_12" ||
    raw.monthlyization_method === "ANNUAL"
      ? raw.monthlyization_method
      : "MONTHLY";

  const varianceRaw = parseFiniteNumber(raw.variance_threshold);
  const variance_threshold =
    varianceRaw === null
      ? defaults.variance_threshold
      : varianceRaw > 1
        ? formatNumber(varianceRaw, 4)
        : formatRatioPercent(varianceRaw);

  const rawBpjs =
    raw.bpjs_rates &&
    typeof raw.bpjs_rates === "object" &&
    !Array.isArray(raw.bpjs_rates)
      ? (raw.bpjs_rates as Record<string, unknown>)
      : {};
  const bpjs_rates = {} as Record<BpjsFormCategory, BpjsCategoryFormValues>;
  for (const category of BPJS_FORM_CATEGORIES) {
    const source = rawBpjs[category] ?? rawBpjs[category.toUpperCase()];
    if (source && typeof source === "object" && !Array.isArray(source)) {
      const record = source as Record<string, unknown>;
      const employee = parseFiniteNumber(record.employee);
      const employer = parseFiniteNumber(record.employer);
      const cap = parseFiniteNumber(record.cap);
      bpjs_rates[category] = {
        employee:
          employee === null
            ? DEFAULT_BPJS_FORM[category].employee
            : formatRatioPercent(employee),
        employer:
          employer === null
            ? DEFAULT_BPJS_FORM[category].employer
            : formatRatioPercent(employer),
        cap: cap === null ? "" : formatNumber(cap, 2),
      };
    } else {
      bpjs_rates[category] = { ...DEFAULT_BPJS_FORM[category] };
    }
  }

  const rawPtkp =
    raw.ptkp_table &&
    typeof raw.ptkp_table === "object" &&
    !Array.isArray(raw.ptkp_table)
      ? (raw.ptkp_table as Record<string, unknown>)
      : {};
  const ptkp_table = {} as Record<PtkpFormStatus, string>;
  for (const status of PTKP_FORM_STATUSES) {
    const value = parseFiniteNumber(rawPtkp[status]);
    ptkp_table[status] =
      value === null ? DEFAULT_PTKP_FORM[status] : formatNumber(value, 2);
  }

  let ter_table = defaults.ter_table;
  if (Array.isArray(raw.ter_table) && raw.ter_table.length > 0) {
    const parsed = raw.ter_table
      .map((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          return null;
        }
        const record = entry as Record<string, unknown>;
        const min = parseFiniteNumber(record.min);
        const max = parseFiniteNumber(record.max);
        const rate = parseFiniteNumber(record.rate);
        if (min === null || rate === null) return null;
        return {
          min: formatNumber(min, 2),
          max: max === null ? "" : formatNumber(max, 2),
          rate: formatRatioPercent(rate),
        };
      })
      .filter((row): row is TerBracketFormValues => row !== null);
    if (parsed.length > 0) {
      ter_table = parsed.sort(
        (left, right) => Number(left.min) - Number(right.min),
      );
    }
  }

  return {
    proration_method,
    tax_method,
    monthlyization_method,
    variance_threshold,
    bpjs_rates,
    ptkp_table,
    ter_table,
    payslip_password_policy:
      typeof raw.payslip_password_policy === "string" &&
      raw.payslip_password_policy.trim().length > 0
        ? raw.payslip_password_policy.trim()
        : defaults.payslip_password_policy,
    payment_enabled: raw.payment_enabled === true,
  };
}

export function payrollSettingsConfigValuesFromFields(
  values: PayrollSettingsFields,
): PayrollSettingsConfigValues {
  const bpjs_rates = {} as PayrollSettingsConfigValues["bpjs_rates"];
  for (const category of BPJS_FORM_CATEGORIES) {
    const row = values.bpjs_rates[category];
    bpjs_rates[category] = {
      employee: ratioFromPercent(row.employee),
      employer: ratioFromPercent(row.employer),
      cap: row.cap.trim() === "" ? null : Number(row.cap),
    };
  }
  const ptkp_table: Record<string, number> = {};
  for (const status of PTKP_FORM_STATUSES) {
    ptkp_table[status] = Number(values.ptkp_table[status]);
  }
  const ter_table = values.ter_table
    .map((row) => ({
      min: Number(row.min),
      max: row.max.trim() === "" ? null : Number(row.max),
      rate: ratioFromPercent(row.rate),
    }))
    .sort((left, right) => left.min - right.min);
  return {
    proration_method: values.proration_method,
    tax_method: values.tax_method,
    monthlyization_method: values.monthlyization_method,
    variance_threshold: ratioFromPercent(values.variance_threshold),
    bpjs_rates,
    ptkp_table,
    ter_table,
    payslip_password_policy: values.payslip_password_policy.trim(),
    payment_enabled: values.payment_enabled,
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

export function payrollSettingValuesEqual(
  left: unknown,
  right: unknown,
): boolean {
  return stableStringify(left) === stableStringify(right);
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

const amountText = z
  .string()
  .trim()
  .min(1, "payroll.settings.validation.required")
  .regex(/^\d+(\.\d{1,2})?$/, "payroll.settings.validation.invalidAmount");

const optionalAmountText = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^\d+(\.\d{1,2})?$/.test(value),
    "payroll.settings.validation.invalidAmount",
  );

const percentText = z
  .string()
  .trim()
  .min(1, "payroll.settings.validation.required")
  .refine(
    (value) =>
      /^\d+(\.\d{1,4})?$/.test(value) &&
      Number(value) >= 0 &&
      Number(value) <= 100,
    "payroll.settings.validation.invalidPercent",
  );

const thresholdText = z
  .string()
  .trim()
  .min(1, "payroll.settings.validation.required")
  .refine(
    (value) => /^\d+(\.\d{1,4})?$/.test(value) && Number(value) >= 0,
    "payroll.settings.validation.invalidPercent",
  );

const categorySchema = z.object({
  employee: percentText,
  employer: percentText,
  cap: optionalAmountText,
});

const fieldsShape = {
  proration_method: z.enum(PRORATION_METHODS, {
    message: "payroll.settings.validation.required",
  }),
  tax_method: z.enum(TAX_METHODS, {
    message: "payroll.settings.validation.required",
  }),
  monthlyization_method: z.enum(MONTHLYIZATION_METHODS, {
    message: "payroll.settings.validation.required",
  }),
  variance_threshold: thresholdText,
  bpjs_rates: z.object({
    kesehatan: categorySchema,
    jht: categorySchema,
    jp: categorySchema,
  }),
  ptkp_table: z.object({
    "TK/0": amountText,
    "TK/1": amountText,
    "TK/2": amountText,
    "TK/3": amountText,
    "K/0": amountText,
    "K/1": amountText,
    "K/2": amountText,
    "K/3": amountText,
  }),
  ter_table: z
    .array(
      z.object({
        min: amountText,
        max: optionalAmountText,
        rate: percentText,
      }),
    )
    .min(1, "payroll.settings.validation.terRequired"),
  payslip_password_policy: z
    .string()
    .trim()
    .min(1, "payroll.settings.validation.required")
    .max(64, "payroll.field.tooLong")
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9_]+$/.test(value), {
      message: "payroll.field.invalidCode",
    }),
  payment_enabled: z.boolean(),
};

function validateTerTable(
  values: { ter_table: TerBracketFormValues[] },
  ctx: z.RefinementCtx,
) {
  const rows = values.ter_table.map((row, index) => ({
    index,
    min: Number(row.min),
    max: row.max.trim() === "" ? null : Number(row.max),
    rate: Number(row.rate),
  }));
  for (const row of rows) {
    if (row.max !== null && row.max < row.min) {
      ctx.addIssue({
        code: "custom",
        path: ["ter_table", row.index, "max"],
        message: "payroll.settings.validation.maxBelowMin",
      });
    }
  }
  const sorted = [...rows].sort(
    (left, right) => left.min - right.min || left.index - right.index,
  );
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    if (
      previous &&
      current &&
      (previous.max === null || current.min <= previous.max)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ter_table", current.index, "min"],
        message: "payroll.settings.validation.terOverlap",
      });
    }
  }
}

export const payrollSettingsFormSchema = z
  .object({
    ...fieldsShape,
    companyId: z.string().trim().min(1).max(64).nullable(),
    effectiveFrom: z
      .string()
      .trim()
      .refine(isValidDateOnly, "payroll.settings.validation.invalidDate"),
    reason: z
      .string()
      .trim()
      .min(1, "payroll.settings.validation.reasonRequired")
      .max(500, "payroll.field.tooLong"),
  })
  .superRefine(validateTerTable);
