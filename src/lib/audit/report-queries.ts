import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { listAuditEvents } from "@/lib/audit/queries";
import { redactSensitiveFields } from "@/lib/audit/write";
import { domainError } from "@/lib/platform/errors";
type DbClient = Prisma.TransactionClient;
type FilterInput = Record<string, unknown>;
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
export async function auditEventsReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.audit.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const rawLimit = filterString(filters, "limit");
  let limit = 200;
  if (rawLimit !== undefined) {
    if (!/^\d+$/.test(rawLimit)) {
      throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
    }
    limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
      throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
    }
  }
  const result = await listAuditEvents(
    actor,
    {
      actorUserId: filterString(filters, "actorUserId", "actor"),
      action: filterString(filters, "action"),
      entityType: filterString(filters, "entityType", "entity"),
      entityId: filterString(filters, "entityId"),
      from: filterString(filters, "from", "dateFrom"),
      to: filterString(filters, "to", "dateTo"),
      limit,
    },
    tx,
  );
  const rows = result.data.map((event) => ({
    auditEventId: event.id,
    occurredAt: event.occurredAt.toISOString(),
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    actorUserId: event.actorUserId,
    companyId: event.companyId,
    requestId: event.requestId,
    sensitive: event.sensitive,
    before: redactSensitiveFields(event.before),
    after: redactSensitiveFields(event.after),
  }));
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
