import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { listAuditEvents } from "@/lib/audit/queries";
import { redactSensitiveFields } from "@/lib/audit/write";
import { domainError } from "@/lib/platform/errors";
import type { ReportPageRequest } from "@/lib/reporting/pagination";
import {
  reportBoolean,
  reportDateTimeRange,
  reportSort,
  reportText,
} from "@/lib/reporting/query";
import type { TableQueryState } from "@/lib/table/query";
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
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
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
  let requestedLimit = 200;
  if (rawLimit !== undefined) {
    if (!/^\d+$/.test(rawLimit)) {
      throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
    }
    requestedLimit = Number(rawLimit);
    if (
      !Number.isSafeInteger(requestedLimit) ||
      requestedLimit < 1 ||
      requestedLimit > 200
    ) {
      throw domainError("VALIDATION_FAILED", { limit: "invalid_limit" });
    }
  }
  const limit = page ? Math.min(requestedLimit, page.limit) : requestedLimit;
  const rawLimitProvided = rawLimit !== undefined;
  if (page && rawLimitProvided && page.offset >= requestedLimit) {
    return {
      rows: [],
      total: requestedLimit,
      asOf: new Date().toISOString(),
    };
  }
  let from = filterString(filters, "from", "dateFrom");
  let to = filterString(filters, "to", "dateTo");
  const occurredRange = reportDateTimeRange(tableQuery, "occurredAt");
  if (occurredRange?.from) {
    const typedFrom = occurredRange.from.toISOString();
    from = from
      ? new Date(from).getTime() >= occurredRange.from.getTime()
        ? from
        : typedFrom
      : typedFrom;
  }
  if (occurredRange?.to) {
    const typedTo = occurredRange.to.toISOString();
    to = to
      ? new Date(to).getTime() <= occurredRange.to.getTime()
        ? to
        : typedTo
      : typedTo;
  }
  const sort = reportSort(tableQuery);
  const result = await listAuditEvents(
    actor,
    {
      actorUserId: filterString(filters, "actorUserId", "actor"),
      action: filterString(filters, "action"),
      actionContains: reportText(tableQuery, "action"),
      entityType: filterString(filters, "entityType", "entity"),
      entityTypeContains: reportText(tableQuery, "entityType"),
      entityId: filterString(filters, "entityId"),
      sensitive: reportBoolean(tableQuery, "sensitive"),
      from,
      to,
      ...(sort ? { sort: `${sort.key}:${sort.direction}` } : {}),
      limit,
      ...(page ? { offset: page.offset, withTotal: true } : {}),
    },
    tx,
  );
  const limitedData =
    page && rawLimitProvided
      ? result.data.slice(0, Math.max(0, requestedLimit - page.offset))
      : result.data;
  const rows = limitedData.map((event) => ({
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
  const fullTotal = result.total ?? rows.length;
  const total = page
    ? rawLimitProvided
      ? Math.min(fullTotal, requestedLimit)
      : fullTotal
    : rows.length;
  return {
    rows,
    total,
    asOf: new Date().toISOString(),
  };
}
