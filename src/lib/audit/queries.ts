import type { AuditEvent, Prisma } from "@/generated/prisma/client";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

export type AuditQueryActor = {
  tenantId: string;
  permissions: ReadonlySet<string> | Set<string>;
};

export type ListAuditEventsFilters = {
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  from?: Date | string;
  to?: Date | string;
  cursor?: string;
  limit?: number;
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parseDateFilter(
  value: Date | string | undefined,
  field: "from" | "to",
): Date | undefined {
  if (value === undefined || value === null) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw domainError("VALIDATION_FAILED", { [field]: "invalid_date" });
  }
  return date;
}

function resolveLimit(limit?: number): number {
  if (limit === undefined || limit === null) return DEFAULT_LIMIT;
  if (!Number.isFinite(limit)) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  const truncated = Math.trunc(limit);
  if (truncated < 1) {
    throw domainError("VALIDATION_FAILED", {
      limit: "must_be_positive_integer",
    });
  }
  return Math.min(truncated, MAX_LIMIT);
}

export async function listAuditEvents(
  actor: AuditQueryActor,
  filters: ListAuditEventsFilters = {},
  client?: Prisma.TransactionClient,
): Promise<{ data: AuditEvent[]; nextCursor: string | null }> {
  const prisma: Prisma.TransactionClient = client ?? getPlatformPrisma();
  if (!actor.permissions.has("hris.audit.read")) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Missing permission hris.audit.read.",
    );
  }

  const limit = resolveLimit(filters.limit);
  const where: Prisma.AuditEventWhereInput = { tenantId: actor.tenantId };

  if (filters.actorUserId) where.actorUserId = filters.actorUserId;
  if (filters.action) where.action = filters.action;
  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.entityId) where.entityId = filters.entityId;

  const from = parseDateFilter(filters.from, "from");
  const to = parseDateFilter(filters.to, "to");
  if (from || to) {
    where.occurredAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  if (filters.cursor) {
    const cursorRow = await prisma.auditEvent.findFirst({
      where: { id: filters.cursor, tenantId: actor.tenantId },
      select: { id: true, occurredAt: true },
    });
    if (!cursorRow) {
      throw domainError("VALIDATION_FAILED", { cursor: "invalid_cursor" });
    }
    where.OR = [
      { occurredAt: { lt: cursorRow.occurredAt } },
      { occurredAt: cursorRow.occurredAt, id: { lt: cursorRow.id } },
    ];
  }

  const rows = await prisma.auditEvent.findMany({
    where,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? data[data.length - 1].id : null;
  return { data, nextCursor };
}
