import type { Prisma } from "@/generated/prisma/client";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";

export const REDACTED_VALUE = "[REDACTED]";

export const SENSITIVE_AUDIT_KEYS = [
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

export type WriteAuditInput = {
  tenantId: string;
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
 * Appends an AuditEvent on the caller's transaction client. The table is
 * append-only (enforced by a database trigger); this module exposes no update
 * or delete path.
 */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  input: WriteAuditInput,
) {
  const tenantId = requireNonEmpty(input.tenantId, "tenantId");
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

  return tx.auditEvent.create({
    data: {
      tenantId,
      companyId: input.companyId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorScope:
        input.actorScope === undefined || input.actorScope === null
          ? undefined
          : toJsonValue(input.actorScope),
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
      requestId: input.requestId ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      sensitive: input.sensitive ?? false,
    },
  });
}
