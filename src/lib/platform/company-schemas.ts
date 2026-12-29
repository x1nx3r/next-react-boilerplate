import { z } from "zod";

export const COMPANY_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type CompanyStatusValue = (typeof COMPANY_STATUSES)[number];

const COMPANY_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;

export function isValidCompanyTimeZone(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function normalizeCompanyCode(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeCompanyCurrency(value: string): string {
  return value.trim().toUpperCase();
}

const companyCodeSchema = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(32, "validation.maxLength")
  .refine(
    (value) => COMPANY_CODE_PATTERN.test(value),
    "validation.invalidCompanyCode",
  );

const companyNameSchema = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(200, "validation.maxLength");

const companyTimeZoneSchema = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(100, "validation.maxLength")
  .refine(isValidCompanyTimeZone, "validation.invalidTimeZone");

const companyCurrencySchema = z
  .string()
  .trim()
  .min(1, "validation.required")
  .max(3, "validation.maxLength")
  .refine(
    (value) => CURRENCY_PATTERN.test(value),
    "validation.invalidCurrency",
  );

export const companyFormSchema = z.object({
  code: companyCodeSchema,
  name: companyNameSchema,
  timezone: companyTimeZoneSchema,
  currency: companyCurrencySchema,
});
export type CompanyFormValues = z.infer<typeof companyFormSchema>;

export const companyFormDefaults: CompanyFormValues = {
  code: "",
  name: "",
  timezone: "Asia/Jakarta",
  currency: "IDR",
};

export const createCompanySchema = companyFormSchema;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;

export const updateCompanySchema = z.object({
  companyId: z.string().trim().min(1, "validation.required"),
  name: companyNameSchema,
  timezone: companyTimeZoneSchema,
  currency: companyCurrencySchema,
});
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;

export const setCompanyStatusSchema = z.object({
  companyId: z.string().trim().min(1, "validation.required"),
  status: z.enum(COMPANY_STATUSES, { error: "validation.invalidStatus" }),
});
export type SetCompanyStatusInput = z.infer<typeof setCompanyStatusSchema>;
