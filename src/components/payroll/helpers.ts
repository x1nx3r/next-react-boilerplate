import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { sharedActionErrorKey } from "@/lib/platform/error-message-keys";
import {
  evaluateRunSeparationOfDuties,
  type RunSeparationAction,
  type RunSeparationViolation,
} from "@/lib/payroll/lifecycle-policy";
import type { PayrollRunStepState, RunReviewItem } from "./types";

export const MASKED_VALUE = "••••";

export const PAYROLL_TABS = ["runs", "periods"] as const;
export type PayrollTab = (typeof PAYROLL_TABS)[number];

function payrollSearchParam(
  value: string | string[] | undefined,
): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : undefined;
}

export function parsePayrollTab(
  value: string | string[] | undefined,
): PayrollTab {
  const candidate = payrollSearchParam(value);
  return candidate && (PAYROLL_TABS as readonly string[]).includes(candidate)
    ? (candidate as PayrollTab)
    : "runs";
}

const PAYROLL_RUN_TABS = [
  "review",
  "population",
  "variance",
  "monthly",
  "adjustments",
] as const;
export type PayrollRunTab = (typeof PAYROLL_RUN_TABS)[number];

export function parsePayrollRunTab(
  value: string | string[] | undefined,
): PayrollRunTab {
  const candidate = payrollSearchParam(value);
  return candidate &&
    (PAYROLL_RUN_TABS as readonly string[]).includes(candidate)
    ? (candidate as PayrollRunTab)
    : "review";
}

const SALARY_COMPONENT_STATUS_FILTERS = ["ACTIVE", "ARCHIVED", "ALL"] as const;
export type SalaryComponentStatusFilter =
  (typeof SALARY_COMPONENT_STATUS_FILTERS)[number];

export function parseSalaryComponentStatusFilter(
  value: string | string[] | undefined,
): SalaryComponentStatusFilter {
  const candidate = payrollSearchParam(value)?.toUpperCase();
  return candidate &&
    (SALARY_COMPONENT_STATUS_FILTERS as readonly string[]).includes(candidate)
    ? (candidate as SalaryComponentStatusFilter)
    : "ACTIVE";
}

export type PayrollRunStepAction =
  | "calculate"
  | "verify"
  | "approve"
  | "financeSignOff"
  | "finalize"
  | "recordPayout";

export type PayrollRunStepAvailability = {
  action: PayrollRunStepAction;
  requiredPermission: string;
  statusApplicable: boolean;
  visible: boolean;
  enabled: boolean;
  blockedReason: RunSeparationViolation | null;
};

const STEP_DEFINITIONS: Record<
  PayrollRunStepAction,
  {
    permission: string;
    separationAction?: RunSeparationAction;
    applicable: (run: PayrollRunStepState) => boolean;
  }
> = {
  calculate: {
    permission: "hris.payroll.run.execute",
    applicable: (run) => run.status === "DRAFT",
  },
  verify: {
    permission: "hris.payroll.run.verify",
    separationAction: "VERIFY",
    applicable: (run) => run.status === "REVIEW",
  },
  approve: {
    permission: "hris.payroll.run.approve",
    separationAction: "APPROVE",
    applicable: (run) => run.status === "VERIFIED",
  },
  financeSignOff: {
    permission: "hris.payroll.finance.signoff",
    separationAction: "FINANCE_SIGN_OFF",
    applicable: (run) =>
      run.status === "APPROVED" && run.financeSignOffAt === null,
  },
  finalize: {
    permission: "hris.payroll.finalize",
    separationAction: "FINALIZE",
    applicable: (run) =>
      run.status === "APPROVED" && run.financeSignOffAt !== null,
  },
  recordPayout: {
    permission: "hris.payroll.paid",
    applicable: (run) => run.status === "FINALIZED",
  },
};

function permissionSet(
  permissions: readonly string[] | ReadonlySet<string>,
): ReadonlySet<string> {
  return permissions instanceof Set
    ? permissions
    : new Set(permissions as readonly string[]);
}

/** Resolves permission, status and SoD gating for every run step control. */
export function resolveRunStepAvailability(input: {
  run: PayrollRunStepState;
  actorUserId: string;
  permissions: readonly string[] | ReadonlySet<string>;
}): Record<PayrollRunStepAction, PayrollRunStepAvailability> {
  const permissions = permissionSet(input.permissions);
  const result = {} as Record<PayrollRunStepAction, PayrollRunStepAvailability>;
  for (const action of Object.keys(
    STEP_DEFINITIONS,
  ) as PayrollRunStepAction[]) {
    const definition = STEP_DEFINITIONS[action];
    const hasPermission = permissions.has(definition.permission);
    const statusApplicable = definition.applicable(input.run);
    const visible = hasPermission && statusApplicable;
    let blockedReason: RunSeparationViolation | null = null;
    if (visible && definition.separationAction) {
      blockedReason = evaluateRunSeparationOfDuties({
        action: definition.separationAction,
        actorUserId: input.actorUserId,
        actors: {
          createdBy: input.run.createdBy,
          verifiedBy: input.run.verifiedBy,
          approvedBy: input.run.approvedBy,
          financeSignOffBy: input.run.financeSignOffBy,
          finalizedBy: input.run.finalizedBy,
        },
      });
    }
    result[action] = {
      action,
      requiredPermission: definition.permission,
      statusApplicable,
      visible,
      enabled: visible && blockedReason === null,
      blockedReason,
    };
  }
  return result;
}

export function formatMoney(
  value: string | number | null | undefined,
  currency: string,
  locale: string,
): string {
  if (value === null || value === undefined || value === "") {
    return MASKED_VALUE;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return MASKED_VALUE;
  const formatter = new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    style: "currency",
    currency: currency || "IDR",
    minimumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return formatter.format(numeric);
}

export function formatRunMoney(
  value: string | null | undefined,
  currency: string,
  locale: string,
  canViewAmounts: boolean,
): string {
  if (!canViewAmounts && value !== null && value !== undefined) {
    return MASKED_VALUE;
  }
  if (value === null || value === undefined) return "—";
  return formatMoney(value, currency, locale);
}

export function parsePayslipDeductions(
  value: unknown,
): Array<{ componentCode: string; amount: string }> | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value)) return null;
  const rows: Array<{ componentCode: string; amount: string }> = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (
      typeof record.componentCode !== "string" ||
      typeof record.amount !== "string"
    ) {
      continue;
    }
    rows.push({ componentCode: record.componentCode, amount: record.amount });
  }
  return rows;
}

export function formatPercentPoints(
  value: number | null | undefined,
  locale: string,
): string {
  if (value === null || value === undefined) return MASKED_VALUE;
  if (!Number.isFinite(value)) return MASKED_VALUE;
  return `${new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function formatThreshold(
  value: string | number | null | undefined,
  locale: string,
): string {
  if (value === null || value === undefined || value === "") {
    return MASKED_VALUE;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return MASKED_VALUE;
  const ratio = numeric > 1 ? numeric / 100 : numeric;
  return formatPercentPoints(ratio * 100, locale);
}

export function formatDateOnly(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return "—";
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value,
  );
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(
  value: string | null | undefined,
  locale: string,
  timeZone?: string,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const resolvedTimeZone = timeZone?.trim() || APP_TIME_ZONE;
  try {
    return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: resolvedTimeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: APP_TIME_ZONE,
    }).format(date);
  }
}

export type PayrollPeriodOptionLabelInput = {
  periodMonth: string;
  companyName: string;
  status: string;
};
/** Formats a period select option without exposing raw status enum codes. */
export function formatPayrollPeriodOptionLabel(
  period: PayrollPeriodOptionLabelInput,
  locale: string,
  translatePayroll: (key: string) => string,
): string {
  const status = translatePayroll(`statuses.${period.status}`);
  return `${periodMonthLabel(period.periodMonth, locale)} · ${period.companyName} · ${status}`;
}
export type AdjustableRunLabelInput = {
  periodMonth: string;
  companyName: string;
  runType: string;
  status: string;
};
/** Formats an adjustable run option with translated period, type and status. */
export function formatAdjustableRunOptionLabel(
  run: AdjustableRunLabelInput,
  locale: string,
  translatePayroll: (key: string) => string,
): string {
  const runType = translatePayroll(`runTypes.${run.runType}`);
  const status = translatePayroll(`statuses.${run.status}`);
  return `${periodMonthLabel(run.periodMonth, locale)} · ${run.companyName} · ${runType} · ${status}`;
}
export function periodMonthLabel(periodMonth: string, locale: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodMonth.trim());
  if (!match) return periodMonth;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function currentPeriodMonth(now: Date = new Date()): string {
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}`;
}

export type RunItemSummary = {
  earnings: number | null;
  deductions: number | null;
  employerCost: number | null;
  net: number | null;
  masked: boolean;
};

function toCents(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.round(numeric * 100);
}

/**
 * Aggregates payroll items per employee for the review table. Any masked or
 * malformed amount taints the whole employee row so partial totals never leak.
 */
export function summarizeRunItems(
  items: readonly Pick<RunReviewItem, "employeeId" | "type" | "amount">[],
): Map<string, RunItemSummary> {
  const buckets = new Map<
    string,
    {
      earnings: number;
      deductions: number;
      employerCost: number;
      masked: boolean;
    }
  >();
  for (const item of items) {
    let bucket = buckets.get(item.employeeId);
    if (!bucket) {
      bucket = { earnings: 0, deductions: 0, employerCost: 0, masked: false };
      buckets.set(item.employeeId, bucket);
    }
    const cents = toCents(item.amount);
    if (cents === null) {
      bucket.masked = true;
      continue;
    }
    if (item.type === "EARNING") bucket.earnings += cents;
    else if (item.type === "DEDUCTION") bucket.deductions += cents;
    else if (item.type === "EMPLOYER_COST") bucket.employerCost += cents;
  }
  const summaries = new Map<string, RunItemSummary>();
  for (const [employeeId, bucket] of buckets) {
    summaries.set(employeeId, {
      earnings: bucket.masked ? null : bucket.earnings / 100,
      deductions: bucket.masked ? null : bucket.deductions / 100,
      employerCost: bucket.masked ? null : bucket.employerCost / 100,
      net: bucket.masked ? null : (bucket.earnings - bucket.deductions) / 100,
      masked: bucket.masked,
    });
  }
  return summaries;
}

const PAYROLL_ERROR_CODES: readonly string[] = [
  "CONFLICT_STATE",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN_SCOPE",
  "TENANT_SCOPE_VIOLATION",
  "UNAUTHORIZED",
  "FIELD_RESTRICTED",
  "INTERNAL_ERROR",
  "INPUT_DATA_MISSING",
  "FINANCE_APPROVAL_REQUIRED",
  "AMOUNT_MISMATCH",
  "SELF_APPROVAL_FORBIDDEN",
  "SEPARATION_OF_DUTIES_VIOLATION",
  "ADJUSTMENT_ALREADY_EXISTS",
  "IDEMPOTENCY_CONFLICT",
  "COMPENSATION_EFFECTIVE_DATE_CONFLICT",
  "RATE_LIMITED",
  "EXPORT_EXPIRED",
];

export function resolvePayrollActionError(
  code: string | null | undefined,
): string {
  if (!code) return "errors.unexpected";
  if (code.startsWith("errors.") || code.startsWith("payroll.")) {
    return code;
  }
  const shared = sharedActionErrorKey(code);
  if (shared) return shared;
  if (PAYROLL_ERROR_CODES.includes(code)) return `errors.${code}`;
  return "errors.unexpected";
}

export function translatePayrollFieldError(
  message: string | undefined,
  translateValidation: (key: string) => string,
  translatePayroll: (key: string) => string,
): string | undefined {
  if (!message) return undefined;
  if (message.startsWith("validation.")) {
    return translateValidation(message.slice("validation.".length));
  }
  if (message.startsWith("payroll.")) {
    return translatePayroll(message.slice("payroll.".length));
  }
  return message;
}

export function generateClientRequestId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  return `payroll-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function statusBadgeVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (
    status === "PAID" ||
    status === "APPROVED" ||
    status === "CLOSED" ||
    status === "APPLIED" ||
    status === "ISSUED"
  ) {
    return "default";
  }
  if (status === "FAILED" || status === "REVOKED" || status === "REJECTED") {
    return "destructive";
  }
  if (
    status === "DRAFT" ||
    status === "OPEN" ||
    status === "GENERATED" ||
    status === "PENDING_APPROVAL"
  ) {
    return "outline";
  }
  return "secondary";
}
