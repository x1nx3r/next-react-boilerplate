/**
 * Single source of truth for sensitive keys redacted from audit snapshots and
 * structured logs. Keys from the serializer field groups
 * (docs/hris/02-identity-rbac.md §5), payroll amounts, assessment values and
 * offer/candidate identity fields are included. Matching ignores case, spaces
 * and separators so snake_case and kebab-case payloads are covered too.
 */
export const REDACTED_VALUE = "[REDACTED]";

export const SENSITIVE_AUDIT_KEYS = [
  // Identity
  "legalName",
  "preferredName",
  "fullName",
  "candidateName",
  "candidateFullName",
  "firstName",
  "lastName",
  "middleName",
  "motherMaidenName",
  "employeeName",
  "personName",
  "dateOfBirth",
  "gender",
  "religion",
  "photo",
  "photoDocumentId",
  "cvDocumentId",
  "profile",
  // Contact
  "personalEmail",
  "email",
  "candidateEmail",
  "workEmail",
  "companyEmail",
  "contactEmail",
  "phone",
  "phoneNumber",
  "mobile",
  "mobilePhone",
  "contactPhone",
  "address",
  // Family / emergency / education
  "maritalStatus",
  "dependents",
  "emergencyContact",
  "education",
  // Statutory
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
  // Bank
  "bankAccountNumber",
  "bankAccountHolder",
  "bankName",
  // Payroll / compensation
  "baseSalary",
  "basicSalary",
  "defaultAmount",
  "salary",
  "gross",
  "net",
  "grossPay",
  "netPay",
  "totalGross",
  "totalNet",
  "totalEmployerCost",
  "totalAllowances",
  "totalDeductions",
  "totalEarnings",
  "allowances",
  "deductions",
  "earnings",
  "employerContributions",
  "compensation",
  "compensationPackage",
  "grossAmount",
  "netAmount",
  "amount",
  "takeHomePay",
  "taxableIncome",
  "taxAmount",
  "pph21",
  "pph21Amount",
  "bonus",
  "overtimePay",
  // Assessment
  "overallRating",
  "calibratedRating",
  "calibratedScore",
  "weightedScore",
  "overallScore",
  "scores",
  "score",
  "ratings",
  "rating",
  "finalRating",
  "comments",
  "reviewComments",
  "reviewNotes",
  "assessmentNotes",
  "scorecardNotes",
  "interviewNotes",
  "calibrationNotes",
  "evaluation",
  "evaluationNote",
  "evaluationNotes",
  "evaluationComment",
  "evaluationComments",
  "developmentNote",
  "developmentNotes",
  "careerNotes",
  "planNotes",
  "successMeasure",
  "competencyLevels",
  "proficiency",
  "proficiencyLevel",
  "currentLevel",
  "expectedLevel",
  "gap",
  "recommendation",
  "feedback",
  "assessment",
  "assessments",
  "selfAssessment",
  "managerAssessment",
  // Offer
  "offeredSalary",
  "offerSalary",
  "offeredBaseSalary",
  "proposedSalary",
  "offeredAmount",
  "offerAmount",
  "offerValue",
  "offerValues",
  "totalCompensation",
  "offerFields",
  "offerDetails",
  "offerPayload",
] as const;

export type SensitiveAuditKey = (typeof SENSITIVE_AUDIT_KEYS)[number];

export function normalizeRedactionKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

const SENSITIVE_KEY_SET: ReadonlySet<string> = new Set(
  SENSITIVE_AUDIT_KEYS.map(normalizeRedactionKey),
);

export function isSensitiveAuditKey(key: string): boolean {
  return SENSITIVE_KEY_SET.has(normalizeRedactionKey(key));
}

function redactValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(redactValue);
  if (typeof value !== "object") return value;
  const withToJson = value as { toJSON?: unknown };
  if (typeof withToJson.toJSON === "function") {
    return redactValue((withToJson.toJSON as () => unknown).call(value));
  }
  const entries: Array<[string, unknown]> = [];
  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    entries.push([
      key,
      SENSITIVE_KEY_SET.has(normalizeRedactionKey(key))
        ? REDACTED_VALUE
        : redactValue(nested),
    ]);
  }
  return Object.fromEntries(entries);
}

/**
 * Deep-clones a JSON-like payload, replacing sensitive keys with
 * "[REDACTED]". Used by audit snapshots and redacted error logging.
 */
export function redactSensitiveFields(value: unknown): unknown {
  return redactValue(value);
}

/** Typed alias kept for the identity/mask module consumers. */
export function redactForAudit<T>(value: T): T {
  return redactValue(value) as T;
}
