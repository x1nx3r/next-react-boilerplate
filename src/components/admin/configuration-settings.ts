import { z } from "zod";

export const CONFIG_DOMAINS = [
  "organization",
  "employment",
  "performance",
  "documents",
  "notification",
] as const;
export type ConfigDomain = (typeof CONFIG_DOMAINS)[number];

export const CONFIG_AREA_BY_DOMAIN: Record<
  ConfigDomain,
  "ORGANIZATION" | "EMPLOYMENT" | "PERFORMANCE" | "DOCUMENTS" | "NOTIFICATION"
> = {
  organization: "ORGANIZATION",
  employment: "EMPLOYMENT",
  performance: "PERFORMANCE",
  documents: "DOCUMENTS",
  notification: "NOTIFICATION",
};

export const CONFIG_KEYS_BY_DOMAIN: Record<ConfigDomain, readonly string[]> = {
  organization: ["max_org_depth"],
  employment: [
    "probation_default_days",
    "contract_alert_window",
    "working_week",
    "self_service_fields",
    "onboarding_gate_activation",
    "allowed_email_domains",
  ],
  performance: [
    "rating_scale",
    "default_weights",
    "calibration_enabled",
    "enable_360",
    "allow_ten_point_scale",
    "peer_anonymous",
  ],
  documents: [
    "max_upload_mb",
    "export_retention_hours",
    "reusable_document_types",
  ],
  notification: ["email_enabled"],
};

export const SELF_SERVICE_FIELD_OPTIONS = [
  "phone",
  "address",
  "emergencyContact",
  "education",
  "photo",
] as const;
export type SelfServiceField = (typeof SELF_SERVICE_FIELD_OPTIONS)[number];

export const CONTRACT_ALERT_UNITS = ["DAYS", "WEEKS", "MONTHS"] as const;
export type ContractAlertUnit = (typeof CONTRACT_ALERT_UNITS)[number];

export type ConfigMetaFields = {
  companyId: string | null;
  effectiveFrom: string;
  reason: string;
};

export type OrganizationFields = { max_org_depth: string };
export type EmploymentFields = {
  probation_default_days: string;
  contract_alert_amount: string;
  contract_alert_unit: ContractAlertUnit;
  working_week: number[];
  self_service_fields: SelfServiceField[];
  onboarding_gate_activation: boolean;
  allowed_email_domains: Array<{ domain: string }>;
};
export type PerformanceFields = {
  rating_scale: string;
  default_kpi_weight: string;
  default_competency_weight: string;
  calibration_enabled: boolean;
  enable_360: boolean;
  allow_ten_point_scale: boolean;
  peer_anonymous: boolean;
};
export type DocumentsFields = {
  max_upload_mb: string;
  export_retention_hours: string;
  reusable_document_types: Array<{ code: string }>;
};
export type NotificationFields = { email_enabled: boolean };

export type OrganizationFormValues = OrganizationFields & ConfigMetaFields;
export type EmploymentFormValues = EmploymentFields & ConfigMetaFields;
export type PerformanceFormValues = PerformanceFields & ConfigMetaFields;
export type DocumentsFormValues = DocumentsFields & ConfigMetaFields;
export type NotificationFormValues = NotificationFields & ConfigMetaFields;

function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function organizationFieldsFromConfig(
  raw: Record<string, unknown>,
): OrganizationFields {
  const value = parseFiniteNumber(raw.max_org_depth);
  return {
    max_org_depth:
      value === null || value < 1 ? "5" : String(Math.trunc(value)),
  };
}

export function organizationConfigValuesFromFields(
  fields: OrganizationFields,
): Record<string, unknown> {
  return { max_org_depth: Number(fields.max_org_depth) };
}

export function employmentFieldsFromConfig(
  raw: Record<string, unknown>,
): EmploymentFields {
  const probation = parseFiniteNumber(raw.probation_default_days);
  const alertRaw =
    raw.contract_alert_window &&
    typeof raw.contract_alert_window === "object" &&
    !Array.isArray(raw.contract_alert_window)
      ? (raw.contract_alert_window as Record<string, unknown>)
      : {};
  const alertAmount = parseFiniteNumber(alertRaw.amount);
  const alertUnit =
    typeof alertRaw.unit === "string" &&
    (CONTRACT_ALERT_UNITS as readonly string[]).includes(alertRaw.unit)
      ? (alertRaw.unit as ContractAlertUnit)
      : "DAYS";
  const week = Array.isArray(raw.working_week)
    ? [
        ...new Set(
          raw.working_week.filter(
            (item): item is number =>
              typeof item === "number" &&
              Number.isInteger(item) &&
              item >= 1 &&
              item <= 7,
          ),
        ),
      ].sort((a, b) => a - b)
    : [1, 2, 3, 4, 5];
  const rawFields = Array.isArray(raw.self_service_fields)
    ? raw.self_service_fields
        .filter((item): item is string => typeof item === "string")
        .map((item) => (item === "photoDocumentId" ? "photo" : item))
        .filter((item): item is SelfServiceField =>
          (SELF_SERVICE_FIELD_OPTIONS as readonly string[]).includes(item),
        )
    : [...SELF_SERVICE_FIELD_OPTIONS];
  const domains = stringArray(raw.allowed_email_domains) ?? [];
  return {
    probation_default_days:
      probation === null || probation < 0
        ? "90"
        : String(Math.trunc(probation)),
    contract_alert_amount:
      alertAmount === null || alertAmount <= 0
        ? "30"
        : String(Math.trunc(alertAmount)),
    contract_alert_unit: alertUnit,
    working_week: week.length > 0 ? week : [1, 2, 3, 4, 5],
    self_service_fields: [...new Set(rawFields)],
    onboarding_gate_activation: raw.onboarding_gate_activation === true,
    allowed_email_domains: domains.map((domain) => ({ domain })),
  };
}

export function employmentConfigValuesFromFields(
  fields: EmploymentFields,
): Record<string, unknown> {
  return {
    probation_default_days: Number(fields.probation_default_days),
    contract_alert_window: {
      amount: Number(fields.contract_alert_amount),
      unit: fields.contract_alert_unit,
    },
    working_week: [...new Set(fields.working_week)].sort((a, b) => a - b),
    self_service_fields: SELF_SERVICE_FIELD_OPTIONS.filter((field) =>
      fields.self_service_fields.includes(field),
    ),
    onboarding_gate_activation: fields.onboarding_gate_activation,
    allowed_email_domains: [
      ...new Set(
        fields.allowed_email_domains
          .map((row) => row.domain.trim().toLowerCase())
          .filter((domain) => domain.length > 0),
      ),
    ].sort(),
  };
}

export function performanceFieldsFromConfig(
  raw: Record<string, unknown>,
): PerformanceFields {
  const rating = parseFiniteNumber(raw.rating_scale);
  const weightsRaw =
    raw.default_weights &&
    typeof raw.default_weights === "object" &&
    !Array.isArray(raw.default_weights)
      ? (raw.default_weights as Record<string, unknown>)
      : {};
  const kpi = parseFiniteNumber(weightsRaw.kpi);
  const competency = parseFiniteNumber(weightsRaw.competency);
  return {
    rating_scale:
      rating === null || rating < 1 ? "5" : String(Math.trunc(rating)),
    default_kpi_weight: kpi === null ? "70" : String(Number(kpi.toFixed(2))),
    default_competency_weight:
      competency === null ? "30" : String(Number(competency.toFixed(2))),
    calibration_enabled: raw.calibration_enabled === true,
    enable_360: raw.enable_360 === true,
    allow_ten_point_scale: raw.allow_ten_point_scale === true,
    peer_anonymous: raw.peer_anonymous !== false,
  };
}

export function performanceConfigValuesFromFields(
  fields: PerformanceFields,
): Record<string, unknown> {
  return {
    rating_scale: Number(fields.rating_scale),
    default_weights: {
      kpi: Number(fields.default_kpi_weight),
      competency: Number(fields.default_competency_weight),
    },
    calibration_enabled: fields.calibration_enabled,
    enable_360: fields.enable_360,
    allow_ten_point_scale: fields.allow_ten_point_scale,
    peer_anonymous: fields.peer_anonymous,
  };
}

const DEFAULT_REUSABLE_DOCUMENT_TYPES = ["CV", "CERTIFICATE", "OFFER_LETTER"];

export function documentsFieldsFromConfig(
  raw: Record<string, unknown>,
): DocumentsFields {
  const maxUpload = parseFiniteNumber(raw.max_upload_mb);
  const retention = parseFiniteNumber(raw.export_retention_hours);
  const types =
    stringArray(raw.reusable_document_types) ?? DEFAULT_REUSABLE_DOCUMENT_TYPES;
  return {
    max_upload_mb:
      maxUpload === null || maxUpload <= 0
        ? "10"
        : String(Math.trunc(maxUpload)),
    export_retention_hours:
      retention === null || retention <= 0
        ? "24"
        : String(Math.trunc(retention)),
    reusable_document_types: types.map((code) => ({
      code: code.toUpperCase(),
    })),
  };
}

export function documentsConfigValuesFromFields(
  fields: DocumentsFields,
): Record<string, unknown> {
  return {
    max_upload_mb: Number(fields.max_upload_mb),
    export_retention_hours: Number(fields.export_retention_hours),
    reusable_document_types: [
      ...new Set(
        fields.reusable_document_types
          .map((row) => row.code.trim().toUpperCase())
          .filter((code) => code.length > 0),
      ),
    ].sort(),
  };
}

export function notificationFieldsFromConfig(
  raw: Record<string, unknown>,
): NotificationFields {
  return { email_enabled: raw.email_enabled === true };
}

export function notificationConfigValuesFromFields(
  fields: NotificationFields,
): Record<string, unknown> {
  return { email_enabled: fields.email_enabled };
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

export function configValuesEqual(left: unknown, right: unknown): boolean {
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

const requiredText = z
  .string()
  .trim()
  .min(1, "admin.configuration.validation.required");
const integerText = requiredText.regex(
  /^\d+$/,
  "admin.configuration.validation.integer",
);
const positiveIntegerText = integerText.refine(
  (value) => Number(value) > 0,
  "admin.configuration.validation.positiveInteger",
);
const percentText = requiredText.refine(
  (value) =>
    /^\d+(\.\d{1,2})?$/.test(value) &&
    Number(value) >= 0 &&
    Number(value) <= 100,
  "admin.configuration.validation.invalidPercent",
);
const metaShape = {
  companyId: z.string().trim().min(1).max(64).nullable(),
  effectiveFrom: requiredText.refine(
    isValidDateOnly,
    "admin.configuration.validation.invalidDate",
  ),
  reason: requiredText.max(500, "validation.maxLength"),
};

export const organizationConfigFormSchema = z.object({
  max_org_depth: positiveIntegerText,
  ...metaShape,
});

const domainText = requiredText
  .max(253, "validation.maxLength")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i,
    "admin.configuration.validation.invalidDomain",
  );

export const employmentConfigFormSchema = z
  .object({
    probation_default_days: integerText,
    contract_alert_amount: positiveIntegerText,
    contract_alert_unit: z.enum(CONTRACT_ALERT_UNITS, {
      message: "admin.configuration.validation.required",
    }),
    working_week: z
      .array(z.number().int().min(1).max(7))
      .min(1, "admin.configuration.validation.weekRequired"),
    self_service_fields: z.array(
      z.enum(SELF_SERVICE_FIELD_OPTIONS, {
        message: "admin.configuration.validation.required",
      }),
    ),
    onboarding_gate_activation: z.boolean(),
    allowed_email_domains: z.array(z.object({ domain: domainText })),
    ...metaShape,
  })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.allowed_email_domains.forEach((row, index) => {
      const domain = row.domain.trim().toLowerCase();
      if (seen.has(domain)) {
        ctx.addIssue({
          code: "custom",
          path: ["allowed_email_domains", index, "domain"],
          message: "admin.configuration.validation.duplicateDomain",
        });
      }
      seen.add(domain);
    });
  });

export const performanceConfigFormSchema = z
  .object({
    rating_scale: positiveIntegerText.refine(
      (value) => Number(value) >= 1 && Number(value) <= 10,
      "admin.configuration.validation.ratingScale",
    ),
    default_kpi_weight: percentText,
    default_competency_weight: percentText,
    calibration_enabled: z.boolean(),
    enable_360: z.boolean(),
    allow_ten_point_scale: z.boolean(),
    peer_anonymous: z.boolean(),
    ...metaShape,
  })
  .superRefine((values, ctx) => {
    const total =
      Number(values.default_kpi_weight) +
      Number(values.default_competency_weight);
    if (Math.abs(total - 100) > 1e-6) {
      ctx.addIssue({
        code: "custom",
        path: ["default_competency_weight"],
        message: "admin.configuration.validation.weightsSum",
      });
    }
    if (Number(values.rating_scale) > 5 && !values.allow_ten_point_scale) {
      ctx.addIssue({
        code: "custom",
        path: ["rating_scale"],
        message: "admin.configuration.validation.ratingScaleFlag",
      });
    }
  });

const documentCodeText = requiredText
  .max(64, "validation.maxLength")
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[A-Z0-9][A-Z0-9_]*$/.test(value), {
    message: "admin.configuration.validation.invalidDocumentCode",
  });

export const documentsConfigFormSchema = z
  .object({
    max_upload_mb: positiveIntegerText,
    export_retention_hours: positiveIntegerText,
    reusable_document_types: z.array(z.object({ code: documentCodeText })),
    ...metaShape,
  })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.reusable_document_types.forEach((row, index) => {
      if (seen.has(row.code)) {
        ctx.addIssue({
          code: "custom",
          path: ["reusable_document_types", index, "code"],
          message: "admin.configuration.validation.duplicateDocumentType",
        });
      }
      seen.add(row.code);
    });
  });

export const notificationConfigFormSchema = z.object({
  email_enabled: z.boolean(),
  ...metaShape,
});
