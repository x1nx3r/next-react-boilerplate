import type { AuditEvent, Prisma } from "@/generated/prisma/client";
import { isEffective } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";

type AuditQueryScope = {
  scopeType: string;
  companyId?: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};
export type AuditQueryActor = {
  tenantId: string;
  permissions: ReadonlySet<string> | Set<string>;
  companyIds?: readonly string[];
  scopes?: readonly AuditQueryScope[];
};
/**
 * Company boundary for audit reads when the caller supplies scope metadata.
 * TENANT/GROUP scopes are tenant-wide; COMPANY and narrower scopes are limited
 * to resolved companyIds (fail-closed when none). Legacy callers without
 * scope metadata retain tenant-wide reads.
 */
function resolveAuditCompanyFilter(
  actor: AuditQueryActor,
  now: Date,
): string[] | null {
  if (!actor.scopes) return null;
  const effective = actor.scopes.filter((scope) => isEffective(scope, now));
  if (effective.length === 0) return [];
  if (
    effective.some(
      (scope) => scope.scopeType === "TENANT" || scope.scopeType === "GROUP",
    )
  ) {
    return null;
  }
  const ids = new Set<string>(actor.companyIds ?? []);
  for (const scope of effective) {
    if (scope.companyId) ids.add(scope.companyId);
  }
  return [...ids].sort();
}

export type ListAuditEventsFilters = {
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  from?: Date | string;
  to?: Date | string;
  cursor?: string;
  limit?: number;
  offset?: number;
  withTotal?: boolean;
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
): Promise<{
  data: AuditEvent[];
  nextCursor: string | null;
  total?: number;
}> {
  const prisma: Prisma.TransactionClient = client ?? getPlatformPrisma();
  if (!actor.permissions.has("hris.audit.read")) {
    throw domainError(
      "FORBIDDEN_SCOPE",
      undefined,
      "Missing permission hris.audit.read.",
    );
  }

  const limit = resolveLimit(filters.limit);
  const offset = filters.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0) {
    throw domainError("VALIDATION_FAILED", {
      offset: "must_be_non_negative_integer",
    });
  }
  const companyFilter = resolveAuditCompanyFilter(actor, new Date());
  const where: Prisma.AuditEventWhereInput = { tenantId: actor.tenantId };
  if (companyFilter !== null) where.companyId = { in: companyFilter };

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

  const countWhere: Prisma.AuditEventWhereInput = { ...where };
  if (filters.cursor) {
    const cursorRow = await prisma.auditEvent.findFirst({
      where: {
        id: filters.cursor,
        tenantId: actor.tenantId,
        ...(companyFilter !== null ? { companyId: { in: companyFilter } } : {}),
      },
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

  const [rows, total] = await Promise.all([
    prisma.auditEvent.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: limit + 1,
    }),
    filters.withTotal
      ? prisma.auditEvent.count({ where: countWhere })
      : Promise.resolve(undefined),
  ]);

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? data[data.length - 1].id : null;
  return {
    data,
    nextCursor,
    ...(total !== undefined ? { total } : {}),
  };
}
