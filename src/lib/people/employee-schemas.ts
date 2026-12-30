import { z } from "zod";

export const DEFAULT_SELF_SERVICE_FIELDS = [
  "phone",
  "address",
  "emergencyContact",
  "education",
  "photo",
] as const;

export const EMPLOYMENT_CONTROLLED_FIELDS = [
  "employeeCode",
  "status",
  "orgUnitId",
  "positionId",
  "companyId",
] as const;

export const EMPLOYMENT_STATUS_VALUES = [
  "PREBOARDING",
  "PROBATION",
  "ACTIVE",
  "NOTICE_PERIOD",
  "TERMINATED",
  "ARCHIVED",
] as const;

export const GENDER_OPTIONS = ["MALE", "FEMALE"] as const;
export const GENDER_VALUES = [
  ...GENDER_OPTIONS,
  "OTHER",
  "UNSPECIFIED",
] as const;

function canonicalSelfServiceField(field: string): string {
  const trimmed = field.trim();
  return trimmed === "photo" ? "photoDocumentId" : trimmed;
}

/**
 * Resolves EMPLOYMENT.self_service_fields into canonical Person field names.
 * Null/undefined or a non-array value falls back to the documented default;
 * an explicit empty array denies all self-service fields. The config alias
 * "photo" maps to Person.photoDocumentId.
 */
export function resolveSelfServiceFields(configValue: unknown): string[] {
  const source = Array.isArray(configValue)
    ? configValue
    : [...DEFAULT_SELF_SERVICE_FIELDS];
  if (
    configValue !== null &&
    configValue !== undefined &&
    !Array.isArray(configValue)
  ) {
    return [
      ...new Set(DEFAULT_SELF_SERVICE_FIELDS.map(canonicalSelfServiceField)),
    ];
  }
  const fields = source
    .filter((item): item is string => typeof item === "string")
    .map(canonicalSelfServiceField)
    .filter((item) => item.length > 0);
  return [...new Set(fields)];
}

/**
 * Returns raw patch keys that are outside the self-service whitelist. The
 * "photo" alias is accepted when photoDocumentId is allowed.
 */
export function findRestrictedSelfFields(
  patch: Record<string, unknown>,
  allowedFields: readonly string[],
): string[] {
  const allowed = new Set(allowedFields.map(canonicalSelfServiceField));
  const restricted: string[] = [];
  for (const key of Object.keys(patch)) {
    if (!allowed.has(canonicalSelfServiceField(key))) {
      restricted.push(key);
    }
  }
  return restricted;
}

const requiredString = (max: number) =>
  z.string().trim().min(1, "validation.required").max(max, "validation.max");

const optionalNullableString = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.max")
    .nullable()
    .optional();

const dateOnlyString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "validation.date");

const dateOnlySchema = z.union([
  dateOnlyString.transform((value) => new Date(`${value}T00:00:00.000Z`)),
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

const nullableDateSchema = dateOnlySchema.nullable().optional();

const nikSchema = z
  .string()
  .trim()
  .regex(/^\d{16}$/, "validation.nik")
  .nullable()
  .optional();

const npwpSchema = z
  .string()
  .trim()
  .regex(
    /^(?:\d{15,16}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3})$/,
    "validation.npwp",
  )
  .nullable()
  .optional();

const bankAccountNumberSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "validation.bankAccountNumber")
  .max(34, "validation.max")
  .nullable()
  .optional();

const jsonSchema = z.json().nullable().optional();

const profileFields = {
  legalName: requiredString(200),
  preferredName: optionalNullableString(120),
  dateOfBirth: nullableDateSchema,
  gender: z
    .enum(GENDER_OPTIONS, { message: "validation.invalidStatus" })
    .nullable()
    .optional(),
  religion: optionalNullableString(80),
  personalEmail: z.email("validation.email").nullable().optional(),
  phone: optionalNullableString(40),
  address: jsonSchema,
  maritalStatus: optionalNullableString(80),
  dependents: jsonSchema,
  emergencyContact: jsonSchema,
  education: jsonSchema,
  photoDocumentId: optionalNullableString(64),
  nik: nikSchema,
  npwp: npwpSchema,
  bpjsKesehatanNo: optionalNullableString(32),
  bpjsTkNo: optionalNullableString(32),
  bankName: optionalNullableString(120),
  bankAccountNumber: bankAccountNumberSchema,
  bankAccountHolder: optionalNullableString(160),
};

export const createEmployeeSchema = z.strictObject({
  ...profileFields,
  employmentTypeId: requiredString(64),
  startDate: dateOnlySchema,
  orgUnitId: requiredString(64),
  positionId: requiredString(64),
  probationEndDate: nullableDateSchema,
});

export const rehireEmployeeSchema = z.strictObject({
  employmentTypeId: requiredString(64),
  startDate: dateOnlySchema,
  orgUnitId: requiredString(64),
  positionId: requiredString(64),
  probationEndDate: nullableDateSchema,
});

export const employeeProfilePatchSchema = z
  .strictObject({
    ...profileFields,
    legalName: requiredString(200).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "validation.required",
  });

export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type CreateEmployeeParsed = z.output<typeof createEmployeeSchema>;
export type RehireEmployeeInput = z.input<typeof rehireEmployeeSchema>;
export type RehireEmployeeParsed = z.output<typeof rehireEmployeeSchema>;
export type EmployeeProfilePatch = z.input<typeof employeeProfilePatchSchema>;
export type EmployeeProfilePatchParsed = z.output<
  typeof employeeProfilePatchSchema
>;
