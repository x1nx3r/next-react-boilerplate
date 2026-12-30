import { sharedActionErrorKey } from "@/lib/platform/error-message-keys";
import { z } from "zod";
import {
  encodeCursorHistory,
  parseCursorHistory,
} from "@/lib/identity/schemas";
import {
  EMPLOYMENT_STATUS_VALUES,
  GENDER_OPTIONS,
  GENDER_VALUES,
  type CreateEmployeeInput,
} from "@/lib/people/employee-schemas";

export const MASKED_PLACEHOLDER = "••••";
export { GENDER_OPTIONS, GENDER_VALUES };
export type GenderValue = (typeof GENDER_VALUES)[number];
export type GenderOptionValue = (typeof GENDER_OPTIONS)[number];

export function isGenderValue(value: string): value is GenderValue {
  return (GENDER_VALUES as readonly string[]).includes(value);
}

export function isGenderOption(value: string): value is GenderOptionValue {
  return (GENDER_OPTIONS as readonly string[]).includes(value);
}

export const EMPLOYEE_PROFILE_FIELDS = [
  "legalName",
  "preferredName",
  "personalEmail",
  "phone",
  "dateOfBirth",
  "gender",
  "religion",
  "maritalStatus",
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
  "address",
  "emergencyContact",
  "education",
] as const;

export const SELF_PROFILE_SUPPORTED_FIELDS = [
  "phone",
  "personalEmail",
  "preferredName",
  "religion",
  "maritalStatus",
  "address",
  "emergencyContact",
  "education",
] as const;

export type PeopleSearchFilters = {
  q: string;
  orgUnitId: string;
  status: string;
  cursor: string | null;
  history: string[];
  invalidCursor: boolean;
};

type RawSearchParams = Record<string, string | string[] | undefined>;
const ORG_UNIT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const CURSOR_MAX_LENGTH = 1024;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

/**
 * Whitelists directory search params: q is trimmed, orgUnitId must look like
 * an id, status must be a known employment status and cursor/history reuse
 * the audit cursor stack encoding. Unknown values are dropped, not forwarded.
 */
function decodeDirectoryCursor(cursor: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  try {
    const standard = cursor.replace(/-/g, "+").replace(/_/g, "/");
    const padded = standard.padEnd(
      standard.length + ((4 - (standard.length % 4)) % 4),
      "=",
    );
    const parsed = JSON.parse(atob(padded)) as { id?: unknown };
    if (typeof parsed.id === "string" && parsed.id.trim().length > 0) {
      return parsed.id.trim();
    }
  } catch {
    // Fall through to invalid.
  }
  return null;
}

export function parsePeopleSearchParams(
  params: RawSearchParams,
): PeopleSearchFilters {
  const q = firstParam(params.q).slice(0, 120);
  const rawOrgUnitId = firstParam(params.orgUnitId);
  const orgUnitId = ORG_UNIT_ID_PATTERN.test(rawOrgUnitId) ? rawOrgUnitId : "";
  const rawStatus = firstParam(params.status);
  const status = (EMPLOYMENT_STATUS_VALUES as readonly string[]).includes(
    rawStatus,
  )
    ? rawStatus
    : "";
  const rawCursor =
    firstParam(params.cursor).slice(0, CURSOR_MAX_LENGTH) || null;
  const invalidCursor =
    rawCursor !== null && decodeDirectoryCursor(rawCursor) === null;
  const cursor = rawCursor !== null && !invalidCursor ? rawCursor : null;
  const history = parseCursorHistory(firstParam(params.history));
  return { q, orgUnitId, status, cursor, history, invalidCursor };
}

export function buildPeopleHref(input: {
  q?: string;
  orgUnitId?: string;
  status?: string;
  cursor?: string | null;
  history?: readonly string[];
}): string {
  const search = new URLSearchParams();
  const q = input.q?.trim();
  if (q) search.set("q", q);
  const orgUnitId = input.orgUnitId?.trim();
  if (orgUnitId) search.set("orgUnitId", orgUnitId);
  const status = input.status?.trim();
  if (status) search.set("status", status);
  if (input.cursor) search.set("cursor", input.cursor);
  const encodedHistory = encodeCursorHistory(input.history ?? []);
  if (encodedHistory) search.set("history", encodedHistory);
  const query = search.toString();
  return query ? `/people?${query}` : "/people";
}

const MASKED_FIELD_LABEL_KEYS: Record<string, string> = {
  legalName: "legalName",
  preferredName: "preferredName",
  dateOfBirth: "dateOfBirth",
  gender: "gender",
  religion: "religion",
  personalEmail: "personalEmail",
  phone: "phone",
  address: "address",
  maritalStatus: "maritalStatus",
  dependents: "dependents",
  emergencyContact: "emergencyContact",
  education: "education",
  photoDocumentId: "photoDocumentId",
  nik: "nik",
  npwp: "npwp",
  bpjsKesehatanNo: "bpjsKesehatanNo",
  bpjsTkNo: "bpjsTkNo",
  bankName: "bankName",
  bankAccountNumber: "bankAccountNumber",
  bankAccountHolder: "bankAccountHolder",
  employeeCode: "employeeCode",
  companyId: "companyId",
  orgUnitId: "orgUnit",
  positionId: "position",
  status: "status",
};

export function maskedFieldLabelKey(field: string): string | null {
  return MASKED_FIELD_LABEL_KEYS[field] ?? null;
}

export function photoStatusMessageKey(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0
    ? "people.photoAvailable"
    : "people.photoMissing";
}

export function isMaskedField(
  maskedFields: readonly string[] | undefined,
  field: string,
): boolean {
  return maskedFields !== undefined && maskedFields.includes(field);
}

export function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? "—"
      : value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : "—";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => formatDetailValue(item))
      .filter((part) => part !== "—");
    return parts.length > 0 ? parts.join("; ") : "—";
  }
  if (typeof value === "object") {
    const parts = Object.values(value as Record<string, unknown>)
      .map((item) => formatDetailValue(item))
      .filter((part) => part !== "—");
    return parts.length > 0 ? parts.join(", ") : "—";
  }
  return String(value);
}

export function displayFieldValue(
  value: unknown,
  maskedFields: readonly string[] | undefined,
  field: string,
): string {
  if (isMaskedField(maskedFields, field)) return MASKED_PLACEHOLDER;
  return formatDetailValue(value);
}

function textValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return "";
}

function dateInputValue(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
    return trimmed;
  }
  return "";
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

type AddressFormValue = {
  line: string;
  city: string;
  province: string;
  postalCode: string;
};

function readAddressForm(value: unknown): AddressFormValue {
  if (typeof value === "string") {
    return { line: value, city: "", province: "", postalCode: "" };
  }
  const record = asRecord(value);
  return {
    line: textValue(record.line ?? record.street),
    city: textValue(record.city),
    province: textValue(record.province),
    postalCode: textValue(record.postalCode ?? record.postal_code),
  };
}

function compactRecord(
  entries: readonly (readonly [string, string])[],
): Record<string, string> | null {
  const output: Record<string, string> = {};
  for (const [key, rawValue] of entries) {
    const value = rawValue.trim();
    if (value.length > 0) output[key] = value;
  }
  return Object.keys(output).length > 0 ? output : null;
}

function buildAddressJson(
  value: AddressFormValue,
): Record<string, string> | null {
  return compactRecord([
    ["line", value.line],
    ["city", value.city],
    ["province", value.province],
    ["postalCode", value.postalCode],
  ]);
}

type EmergencyContactFormValue = {
  name: string;
  phone: string;
};

function readEmergencyContactForm(value: unknown): EmergencyContactFormValue {
  if (typeof value === "string") return { name: value, phone: "" };
  const record = asRecord(value);
  return {
    name: textValue(record.name),
    phone: textValue(record.phone),
  };
}

function buildEmergencyContactJson(
  value: EmergencyContactFormValue,
): Record<string, string> | null {
  return compactRecord([
    ["name", value.name],
    ["phone", value.phone],
  ]);
}

type EducationFormValue = {
  school: string;
  level: string;
  year: string;
};

function readEducationForm(value: unknown): EducationFormValue {
  if (typeof value === "string") {
    return { school: value, level: "", year: "" };
  }
  const source = Array.isArray(value) ? value[0] : value;
  const record = asRecord(source);
  return {
    school: textValue(record.school),
    level: textValue(record.level ?? record.degree),
    year: textValue(record.year),
  };
}

function buildEducationJson(
  value: EducationFormValue,
): Array<Record<string, string>> | null {
  const record = compactRecord([
    ["school", value.school],
    ["level", value.level],
    ["year", value.year],
  ]);
  return record ? [record] : null;
}

export type OrgTreeOptionNode = {
  orgUnitId: string;
  name: string;
  code: string;
  status: string;
  children: readonly OrgTreeOptionNode[];
};

export type OrgUnitSelectOption = {
  id: string;
  name: string;
  code: string;
  depth: number;
};

export function flattenOrgTreeOptions(
  nodes: readonly OrgTreeOptionNode[],
  depth = 0,
): OrgUnitSelectOption[] {
  const options: OrgUnitSelectOption[] = [];
  for (const node of nodes) {
    if (node.status === "ACTIVE") {
      options.push({
        id: node.orgUnitId,
        name: node.name,
        code: node.code,
        depth,
      });
    }
    options.push(...flattenOrgTreeOptions(node.children, depth + 1));
  }
  return options;
}

const dateOnlyFormSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "validation.date");

function optionalText(max: number) {
  return z
    .union([z.literal(""), z.string().trim().max(max, "validation.max")])
    .optional();
}

function optionalDate() {
  return z.union([z.literal(""), dateOnlyFormSchema]).optional();
}

const optionalEmailSchema = z
  .union([z.literal(""), z.email("validation.email")])
  .optional();
const optionalNikSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(/^\d{16}$/, "validation.nik"),
  ])
  .optional();
const optionalNpwpSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(
        /^(?:\d{15,16}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3})$/,
        "validation.npwp",
      ),
  ])
  .optional();
const optionalBankAccountSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(/^\d+$/, "validation.bankAccountNumber")
      .max(34, "validation.max"),
  ])
  .optional();
const optionalGenderSchema = z
  .union([
    z.literal(""),
    z.enum(GENDER_OPTIONS, { message: "validation.invalidStatus" }),
  ])
  .optional();

export const createEmployeeFormSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(200, "validation.max"),
  preferredName: optionalText(120),
  personalEmail: optionalEmailSchema,
  phone: optionalText(40),
  dateOfBirth: optionalDate(),
  gender: optionalGenderSchema,
  religion: optionalText(80),
  nik: optionalNikSchema,
  npwp: optionalNpwpSchema,
  bankName: optionalText(120),
  bankAccountNumber: optionalBankAccountSchema,
  bankAccountHolder: optionalText(160),
  employmentTypeId: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.max"),
  orgUnitId: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.max"),
  positionId: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(64, "validation.max"),
  startDate: dateOnlyFormSchema,
  probationEndDate: optionalDate(),
});
export type CreateEmployeeFormInput = z.infer<typeof createEmployeeFormSchema>;

export const employeeProfileFormSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(200, "validation.max"),
  preferredName: optionalText(120),
  personalEmail: optionalEmailSchema,
  phone: optionalText(40),
  dateOfBirth: optionalDate(),
  gender: optionalGenderSchema,
  religion: optionalText(80),
  maritalStatus: optionalText(80),
  nik: optionalNikSchema,
  npwp: optionalNpwpSchema,
  bpjsKesehatanNo: optionalText(32),
  bpjsTkNo: optionalText(32),
  bankName: optionalText(120),
  bankAccountNumber: optionalBankAccountSchema,
  bankAccountHolder: optionalText(160),
  addressLine: optionalText(200),
  addressCity: optionalText(120),
  addressProvince: optionalText(120),
  addressPostalCode: optionalText(20),
  emergencyName: optionalText(160),
  emergencyPhone: optionalText(40),
  educationSchool: optionalText(200),
  educationLevel: optionalText(120),
  educationYear: optionalText(20),
});
export type EmployeeProfileFormInput = z.infer<
  typeof employeeProfileFormSchema
>;

function cleanNullable(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function optionalValue(value: string | undefined): string | null {
  return cleanNullable(value) ?? null;
}

export function createEmployeeFormDefaults(): CreateEmployeeFormInput {
  return {
    legalName: "",
    preferredName: "",
    personalEmail: "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    religion: "",
    nik: "",
    npwp: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountHolder: "",
    employmentTypeId: "",
    orgUnitId: "",
    positionId: "",
    startDate: "",
    probationEndDate: "",
  };
}

export function employeeProfileFormDefaults(
  person: Record<string, unknown>,
): EmployeeProfileFormInput {
  const address = readAddressForm(person.address);
  const emergency = readEmergencyContactForm(person.emergencyContact);
  const education = readEducationForm(person.education);
  const rawGender = textValue(person.gender);
  const gender = isGenderOption(rawGender) ? rawGender : "";
  return {
    legalName: textValue(person.legalName),
    preferredName: textValue(person.preferredName),
    personalEmail: textValue(person.personalEmail),
    phone: textValue(person.phone),
    dateOfBirth: dateInputValue(person.dateOfBirth),
    gender,
    religion: textValue(person.religion),
    maritalStatus: textValue(person.maritalStatus),
    nik: textValue(person.nik),
    npwp: textValue(person.npwp),
    bpjsKesehatanNo: textValue(person.bpjsKesehatanNo),
    bpjsTkNo: textValue(person.bpjsTkNo),
    bankName: textValue(person.bankName),
    bankAccountNumber: textValue(person.bankAccountNumber),
    bankAccountHolder: textValue(person.bankAccountHolder),
    addressLine: address.line,
    addressCity: address.city,
    addressProvince: address.province,
    addressPostalCode: address.postalCode,
    emergencyName: emergency.name,
    emergencyPhone: emergency.phone,
    educationSchool: education.school,
    educationLevel: education.level,
    educationYear: education.year,
  };
}

function optionalGenderValue(
  value: string | undefined,
): GenderOptionValue | null {
  return value && isGenderOption(value) ? value : null;
}

export function buildCreateEmployeeInput(
  values: CreateEmployeeFormInput,
): CreateEmployeeInput {
  return {
    legalName: values.legalName.trim(),
    preferredName: optionalValue(values.preferredName),
    personalEmail: optionalValue(values.personalEmail),
    phone: optionalValue(values.phone),
    dateOfBirth: optionalValue(values.dateOfBirth),
    gender: optionalGenderValue(values.gender),
    religion: optionalValue(values.religion),
    nik: optionalValue(values.nik),
    npwp: optionalValue(values.npwp),
    bankName: optionalValue(values.bankName),
    bankAccountNumber: optionalValue(values.bankAccountNumber),
    bankAccountHolder: optionalValue(values.bankAccountHolder),
    employmentTypeId: values.employmentTypeId.trim(),
    orgUnitId: values.orgUnitId.trim(),
    positionId: values.positionId.trim(),
    startDate: values.startDate.trim(),
    probationEndDate: optionalValue(values.probationEndDate),
  };
}

export function buildEmployeeProfilePatch(
  values: EmployeeProfileFormInput,
  fieldNames: readonly string[],
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const field of fieldNames) {
    switch (field) {
      case "legalName":
        patch.legalName = values.legalName.trim();
        break;
      case "preferredName":
        patch.preferredName = optionalValue(values.preferredName);
        break;
      case "personalEmail":
        patch.personalEmail = optionalValue(values.personalEmail);
        break;
      case "phone":
        patch.phone = optionalValue(values.phone);
        break;
      case "dateOfBirth":
        patch.dateOfBirth = optionalValue(values.dateOfBirth);
        break;
      case "gender":
        patch.gender = optionalValue(values.gender);
        break;
      case "religion":
        patch.religion = optionalValue(values.religion);
        break;
      case "maritalStatus":
        patch.maritalStatus = optionalValue(values.maritalStatus);
        break;
      case "nik":
        patch.nik = optionalValue(values.nik);
        break;
      case "npwp":
        patch.npwp = optionalValue(values.npwp);
        break;
      case "bpjsKesehatanNo":
        patch.bpjsKesehatanNo = optionalValue(values.bpjsKesehatanNo);
        break;
      case "bpjsTkNo":
        patch.bpjsTkNo = optionalValue(values.bpjsTkNo);
        break;
      case "bankName":
        patch.bankName = optionalValue(values.bankName);
        break;
      case "bankAccountNumber":
        patch.bankAccountNumber = optionalValue(values.bankAccountNumber);
        break;
      case "bankAccountHolder":
        patch.bankAccountHolder = optionalValue(values.bankAccountHolder);
        break;
      case "address":
        patch.address = buildAddressJson({
          line: textValue(values.addressLine),
          city: textValue(values.addressCity),
          province: textValue(values.addressProvince),
          postalCode: textValue(values.addressPostalCode),
        });
        break;
      case "emergencyContact":
        patch.emergencyContact = buildEmergencyContactJson({
          name: textValue(values.emergencyName),
          phone: textValue(values.emergencyPhone),
        });
        break;
      case "education":
        patch.education = buildEducationJson({
          school: textValue(values.educationSchool),
          level: textValue(values.educationLevel),
          year: textValue(values.educationYear),
        });
        break;
      default:
        break;
    }
  }
  return patch;
}

const KNOWN_ERROR_CODES = new Set([
  "EMPLOYEE_DUPLICATE",
  "IDENTITY_ALREADY_REGISTERED",
  "EMPLOYEE_CODE_CONFLICT",
  "EMPLOYEE_CODE_TEMPLATE_MISSING",
  "FIELD_RESTRICTED",
  "CONFLICT_STATE",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "IDEMPOTENCY_CONFLICT",
  "EVENT_DOCUMENT_REQUIRED",
  "EFFECTIVE_DATE_INVALID",
  "ACTIVE_EMPLOYMENT_EXISTS",
  "ASSIGNMENT_CONFLICT",
  "MANAGER_INACTIVE",
  "SELF_MANAGER_INVALID",
  "ORG_CYCLE_DETECTED",
  "ORG_DEPTH_EXCEEDED",
  "ORG_UNIT_CODE_CONFLICT",
  "MASTER_IN_USE",
  "ONBOARDING_INCOMPLETE",
  "APPROVAL_REQUIRED",
  "DOCUMENT_TYPE_NOT_ALLOWED",
  "URL_EXPIRED",
  "EXPORT_EXPIRED",
  "EXPORT_FORMAT_UNSUPPORTED",
  "IMPORT_FORMAT_UNSUPPORTED",
  "RATE_LIMITED",
  "AUDIT_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export function serverErrorMessageKey(code: string | undefined): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.")) return code;
  const shared = sharedActionErrorKey(code);
  if (shared) return shared;
  if (KNOWN_ERROR_CODES.has(code)) return `errors.${code}`;
  return "errors.unexpected";
}

const FIELD_VALUE_MESSAGE_KEYS: Record<string, string> = {
  identity_already_registered: "errors.IDENTITY_ALREADY_REGISTERED",
  employee_duplicate: "errors.EMPLOYEE_DUPLICATE",
  field_restricted: "errors.FIELD_RESTRICTED",
  employment_controlled: "errors.CONFLICT_STATE",
  conflict: "errors.EMPLOYEE_CODE_CONFLICT",
  invalid_or_inactive: "validation.invalid",
  must_not_be_empty: "validation.required",
  must_be_an_object: "validation.invalid",
  not_found: "errors.notFound",
  invalid_cursor: "errors.INVALID_CURSOR",
  required: "validation.required",
  too_old: "errors.EFFECTIVE_DATE_INVALID",
  invalid_date: "validation.date",
  archived: "errors.CONFLICT_STATE",
  invalid_status: "validation.invalidStatus",
  not_allowed: "errors.VALIDATION_FAILED",
  file_required: "validation.required",
  file_too_large: "errors.VALIDATION_FAILED",
  invalid_base64: "errors.VALIDATION_FAILED",
  document_type_not_allowed: "errors.DOCUMENT_TYPE_NOT_ALLOWED",
  invalid_transition: "errors.CONFLICT_STATE",
  not_cancellable: "errors.CONFLICT_STATE",
  waiver_requires_approval: "errors.APPROVAL_REQUIRED",
  incomplete: "errors.ONBOARDING_INCOMPLETE",
};

export function serverFieldMessageKey(
  value: string | undefined,
  code: string | undefined,
): string {
  if (!value) return serverErrorMessageKey(code);
  if (value.startsWith("validation.")) return value;
  const mapped = FIELD_VALUE_MESSAGE_KEYS[value];
  if (mapped) return mapped;
  return serverErrorMessageKey(code);
}
