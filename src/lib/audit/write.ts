import type { Prisma } from "@/generated/prisma/client";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";

export const REDACTED_VALUE = "[REDACTED]";

/**
 * Sensitive keys from the serializer masking groups (02-identity-rbac §5) and
 * payroll amounts. Snapshots never persist these values; they are replaced
 * recursively with "[REDACTED]".
 */
export const SENSITIVE_AUDIT_KEYS = [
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
  "defaultAmount",
  "salary",
  "gross",
  "net",
  "totalGross",
  "totalNet",
  "totalEmployerCost",
  "allowances",
  "deductions",
  "compensation",
  "grossAmount",
  "netAmount",
  "amount",
  "takeHomePay",
  "taxableIncome",
  "pph21",
  "bonus",
  "overtimePay",
  // Identity
  "legalName",
  "preferredName",
  "fullName",
  "dateOfBirth",
  "gender",
  "photo",
  "photoDocumentId",
  "candidateName",
  // Contact
  "personalEmail",
  "email",
  "phone",
  "phoneNumber",
  "address",
  // Family / emergency / education
  "maritalStatus",
  "dependents",
  "emergencyContact",
  "education",
  // Assessment
  "overallRating",
  "calibratedRating",
  "weightedScore",
  "scores",
  "rating",
  "comments",
  "calibrationNotes",
  // Offer
  "offeredSalary",
] as const;

const SENSITIVE_KEY_SET = new Set<string>(
  SENSITIVE_AUDIT_KEYS.map((key) => normalizeKey(key)),
);

const SCREAMING_SNAKE_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

function normalizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

function redactValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(redactValue);
  const maybeToJson = value as { toJSON?: () => unknown };
  if (typeof maybeToJson.toJSON === "function") return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_SET.has(normalizeKey(key))) {
      result[key] = REDACTED_VALUE;
    } else {
      result[key] = redactValue(item);
    }
  }
  return result;
}

/** Recursively replaces sensitive keys in an audit snapshot with "[REDACTED]". */
export function redactSensitiveFields(value: unknown): unknown {
  return redactValue(value);
}

export type AuditActorContext = {
  tenantId: string;
  userId?: string;
  companyId?: string | null;
  companyIds?: string[];
  permissions?: ReadonlySet<string> | Set<string>;
  scopes?: unknown;
  impersonation?: unknown;
  actorScope?: unknown;
  requestId?: string;
  ip?: string | null;
  userAgent?: string | null;
  [key: string]: unknown;
};

export type WriteAuditInput = {
  /** Flat tenant id (slice contract). Ignored when ctx supplies it. */
  tenantId?: string;
  /** Documented ctx-based call shape from 03-platform §1. */
  ctx?: AuditActorContext;
  companyId?: string | null;
  actorUserId?: string | null;
  actorScope?: unknown;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  requestId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  sensitive?: boolean;
};

function requireNonEmpty(value: string | undefined, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", {
      [field]: "must_not_be_empty",
    });
  }
  return value;
}

/**
 * Appends an AuditEvent on the caller's transaction client. Accepts either the
 * flat input from the W0.3 prompt or the documented `{ ctx, ... }` shape.
 * The table is append-only (enforced by a database trigger); this module
 * exposes no update or delete path.
 */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  input: WriteAuditInput,
) {
  const tenantId = requireNonEmpty(
    input.tenantId ?? input.ctx?.tenantId,
    "tenantId",
  );
  const entityType = requireNonEmpty(input.entityType, "entityType");
  const entityId = requireNonEmpty(input.entityId, "entityId");
  if (
    typeof input.action !== "string" ||
    !SCREAMING_SNAKE_CASE.test(input.action)
  ) {
    throw domainError("VALIDATION_FAILED", {
      action: "must_be_screaming_snake_case",
    });
  }

  const companyId =
    input.companyId ??
    (typeof input.ctx?.companyId === "string" ? input.ctx.companyId : null);
  const actorUserId = input.actorUserId ?? input.ctx?.userId ?? null;
  const actorScope =
    input.actorScope !== undefined
      ? input.actorScope
      : (input.ctx?.scopes ?? input.ctx?.actorScope ?? null);
  const requestId = input.requestId ?? input.ctx?.requestId ?? null;
  const ip = input.ip ?? input.ctx?.ip ?? null;
  const userAgent = input.userAgent ?? input.ctx?.userAgent ?? null;

  return tx.auditEvent.create({
    data: {
      tenantId,
      companyId,
      actorUserId,
      actorScope:
        actorScope === null || actorScope === undefined
          ? undefined
          : toJsonValue(actorScope),
      action: input.action,
      entityType,
      entityId,
      before:
        input.before === undefined || input.before === null
          ? undefined
          : toJsonValue(redactSensitiveFields(input.before)),
      after:
        input.after === undefined || input.after === null
          ? undefined
          : toJsonValue(redactSensitiveFields(input.after)),
      reason: input.reason ?? null,
      requestId,
      ip,
      userAgent,
      sensitive: input.sensitive ?? false,
    },
  });
}
