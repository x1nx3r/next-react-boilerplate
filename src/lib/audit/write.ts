import type { Prisma } from "@/generated/prisma/client";
import { domainError } from "@/lib/platform/errors";
import { redactSensitiveFields } from "@/lib/platform/redaction";
import { toJsonValue } from "@/lib/platform/json";

export {
  REDACTED_VALUE,
  SENSITIVE_AUDIT_KEYS,
  redactSensitiveFields,
} from "@/lib/platform/redaction";

const SCREAMING_SNAKE_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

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
