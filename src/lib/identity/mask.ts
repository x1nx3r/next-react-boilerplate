import { can, type AuthorizeActor } from "@/lib/identity/authorize";

/**
 * Field groups and masking rules (docs/hris/02-identity-rbac.md §5).
 * Names follow the Person/Employee/Employment and payroll schema fields.
 */
export const FIELD_GROUPS = {
  IDENTITY: [
    "legalName",
    "preferredName",
    "dateOfBirth",
    "gender",
    "photoDocumentId",
  ],
  CONTACT: ["personalEmail", "phone", "address"],
  FAMILY_EMERGENCY_EDUCATION: [
    "maritalStatus",
    "dependents",
    "emergencyContact",
    "education",
  ],
  ADMINISTRATIVE: [
    "employeeCode",
    "companyId",
    "orgUnitId",
    "positionId",
    "status",
  ],
  STATUTORY: ["nik", "npwp", "bpjsKesehatanNo", "bpjsTkNo"],
  BANK: ["bankName", "bankAccountNumber", "bankAccountHolder"],
  PAYROLL: ["baseSalary", "salary", "allowances", "gross", "deductions", "net"],
  ASSESSMENT: [
    "scores",
    "comments",
    "overallRating",
    "weightedScore",
    "calibratedRating",
    "calibrationNotes",
  ],
} as const;

export type FieldGroup = keyof typeof FIELD_GROUPS;

/** Managers only see the name subset of the IDENTITY group. */
export const IDENTITY_NAME_FIELDS: readonly string[] = [
  "legalName",
  "preferredName",
];

export type MaskViewContext = {
  subjectEmployeeId?: string | null;
  actorEmployeeId?: string | null;
  isSelf?: boolean;
  isHr?: boolean;
  isManager?: boolean;
  /** Caller-resolved assessment visibility configuration. */
  assessmentVisible?: boolean;
};

type ResolvedViewContext = {
  subjectEmployeeId: string | null;
  isSelf: boolean;
  isHr: boolean;
  isManager: boolean;
  assessmentVisible: boolean;
};

function resolveViewContext(
  context: string | null | MaskViewContext | undefined,
  flags?: Omit<MaskViewContext, "subjectEmployeeId">,
): ResolvedViewContext {
  const base: MaskViewContext =
    typeof context === "string" || context == null
      ? { subjectEmployeeId: context ?? null }
      : context;
  const merged: MaskViewContext = { ...base, ...flags };
  const isSelf =
    merged.isSelf ??
    (merged.actorEmployeeId != null &&
      merged.subjectEmployeeId != null &&
      merged.actorEmployeeId === merged.subjectEmployeeId);
  return {
    subjectEmployeeId: merged.subjectEmployeeId ?? null,
    isSelf,
    isHr: merged.isHr ?? false,
    isManager: merged.isManager ?? false,
    assessmentVisible: merged.assessmentVisible ?? false,
  };
}

/**
 * Group-level visibility. HR/self/manager flags are resolved by the caller;
 * the actor is still required (fail-closed) and token groups check the
 * permission registry through `can`. OWN scope for PAYROLL is expressed by
 * `isSelf` (the subject is the actor's own employee record). IDENTITY returns
 * true for a manager, and the masking layer narrows managers to name fields.
 */
export function canViewGroup(
  actor: AuthorizeActor | null | undefined,
  group: FieldGroup,
  context: string | null | MaskViewContext = {},
  flags?: Omit<MaskViewContext, "subjectEmployeeId">,
): boolean {
  if (!actor) return false;
  if (!Object.prototype.hasOwnProperty.call(FIELD_GROUPS, group)) return false;
  const view = resolveViewContext(context, flags);
  switch (group) {
    case "STATUTORY":
    case "BANK":
      return can(actor, "hris.statutory.view");
    case "PAYROLL":
      return (
        can(actor, "hris.salary.view") ||
        (view.isSelf && can(actor, "hris.payroll.payslip.read"))
      );
    // Assessment visibility is configuration-driven: a scope flag plus a
    // performance read/assessment token, or an explicit caller config flag.
    case "CONTACT":
    case "FAMILY_EMERGENCY_EDUCATION":
      return view.isHr || view.isSelf;
    case "IDENTITY":
      return view.isHr || view.isSelf || view.isManager;
    case "ADMINISTRATIVE":
      return view.isHr || view.isManager || view.isSelf;
    case "ASSESSMENT":
      return (
        view.assessmentVisible ||
        ((view.isHr || view.isSelf || view.isManager) &&
          (can(actor, "hris.performance.cycle.read") ||
            can(actor, "hris.performance.assessment.manager") ||
            can(actor, "hris.performance.assessment.self") ||
            can(actor, "hris.performance.assessment.peer")))
      );
  }
}

/** Full redaction for NIK and bank account values. */
export function maskNik(value: unknown): null {
  void value;
  return null;
}

export function maskBankAccountNumber(value: unknown): null {
  void value;
  return null;
}

function maskFieldValue(field: string, value: unknown): null {
  if (field === "nik") return maskNik(value);
  if (field === "bankAccountNumber") return maskBankAccountNumber(value);
  return null;
}

export type MaskPersonResult<T> = {
  data: T;
  maskedFields: string[];
};

/**
 * Returns a shallow copy of the record with every field in a non-viewable
 * group set to null. Masked field names are reported in group order; the
 * input object is never mutated. IDENTITY is narrowed to name fields for a
 * manager who is neither HR nor the subject.
 */
export function maskPersonFields<T extends object>(
  data: T,
  actor: AuthorizeActor | null | undefined,
  context: string | null | MaskViewContext = {},
  flags?: Omit<MaskViewContext, "subjectEmployeeId">,
): MaskPersonResult<T> {
  const view = resolveViewContext(context, flags);
  const source = data as Record<string, unknown>;
  const output: Record<string, unknown> = { ...source };
  const maskedFields: string[] = [];

  for (const group of Object.keys(FIELD_GROUPS) as FieldGroup[]) {
    const groupVisible = canViewGroup(actor, group, view);
    for (const field of FIELD_GROUPS[group]) {
      if (!Object.prototype.hasOwnProperty.call(source, field)) continue;
      let fieldVisible = groupVisible;
      if (
        group === "IDENTITY" &&
        view.isManager &&
        !view.isHr &&
        !view.isSelf
      ) {
        fieldVisible = IDENTITY_NAME_FIELDS.includes(field);
      }
      if (fieldVisible) continue;
      output[field] = maskFieldValue(field, source[field]);
      maskedFields.push(field);
    }
  }

  return { data: output as T, maskedFields };
}

export const AUDIT_REDACTED_KEYS = [
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  "bankAccountNumber",
  "bankAccountHolder",
  "bankName",
  "baseSalary",
  "salary",
  "gross",
  "net",
  "allowances",
  "deductions",
] as const;

const AUDIT_REDACTED = "[REDACTED]";

function normalizeAuditKey(key: string): string {
  return key.replace(/[_\-\s]/g, "").toLowerCase();
}

const SENSITIVE_AUDIT_KEYS: ReadonlySet<string> = new Set(
  AUDIT_REDACTED_KEYS.map(normalizeAuditKey),
);

function redactValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(redactValue);
  if (typeof value !== "object") return value;
  const withToJson = value as { toJSON?: unknown };
  if (typeof withToJson.toJSON === "function") {
    return redactValue((withToJson.toJSON as () => unknown).call(value));
  }
  const source = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(source)) {
    output[key] = SENSITIVE_AUDIT_KEYS.has(normalizeAuditKey(key))
      ? AUDIT_REDACTED
      : redactValue(nested);
  }
  return output;
}

/**
 * Deep-clones a JSON-like audit payload and replaces sensitive statutory,
 * bank and payroll keys with "[REDACTED]". Key matching ignores case, spaces,
 * underscores and hyphens so snake_case payloads are covered too.
 */
export function redactForAudit<T>(value: T): T {
  return redactValue(value) as T;
}
