import type { AuditEvent, Prisma } from "@/generated/prisma/client";
import { isEffective } from "@/lib/identity/actor-core";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { TABLE_PAGE_SIZE_MAX } from "@/lib/table/pagination";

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
  actorUserIds?: readonly string[];
  action?: string;
  actionContains?: string;
  entityType?: string;
  entityTypeContains?: string;
  entityId?: string;
  entityContains?: string;
  sensitive?: boolean;
  from?: Date | string;
  to?: Date | string;
  sort?: string;
  cursor?: string;
  limit?: number;
  offset?: number;
  withTotal?: boolean;
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = TABLE_PAGE_SIZE_MAX;

export type AuditSortField =
  "occurredAt" | "action" | "entityType" | "sensitive";
function parseAuditSort(sort: string | undefined): {
  field: AuditSortField;
  direction: "asc" | "desc";
} {
  if (!sort || !sort.trim()) {
    return { field: "occurredAt", direction: "desc" };
  }
  const trimmed = sort.trim();
  const separator = trimmed.lastIndexOf(":");
  const field = separator > 0 ? trimmed.slice(0, separator).trim() : "";
  const direction = separator > 0 ? trimmed.slice(separator + 1).trim() : "";
  if (
    !["occurredAt", "action", "entityType", "sensitive"].includes(field) ||
    (direction !== "asc" && direction !== "desc")
  ) {
    throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
  }
  return {
    field: field as AuditSortField,
    direction: direction as "asc" | "desc",
  };
}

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
  const auditSort = parseAuditSort(filters.sort);
  const sortDirection = auditSort.direction;
  const companyFilter = resolveAuditCompanyFilter(actor, new Date());
  const where: Prisma.AuditEventWhereInput = { tenantId: actor.tenantId };
  if (companyFilter !== null) where.companyId = { in: companyFilter };

  if (filters.actorUserIds && filters.actorUserIds.length > 0) {
    where.actorUserId = { in: [...filters.actorUserIds] };
  } else if (filters.actorUserId) {
    where.actorUserId = filters.actorUserId;
  }
  if (filters.action) where.action = filters.action;
  if (filters.actionContains?.trim()) {
    const actionContains = {
      contains: filters.actionContains.trim().slice(0, 120),
      mode: "insensitive" as const,
    };
    if (filters.action) {
      const existing = Array.isArray(where.AND)
        ? where.AND
        : where.AND
          ? [where.AND]
          : [];
      where.AND = [...existing, { action: actionContains }];
    } else {
      where.action = actionContains;
    }
  }
  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.entityTypeContains?.trim()) {
    const needle = filters.entityTypeContains.trim().slice(0, 120);
    const existing = Array.isArray(where.AND)
      ? where.AND
      : where.AND
        ? [where.AND]
        : [];
    where.AND = [
      ...existing,
      { entityType: { contains: needle, mode: "insensitive" } },
    ];
  }
  if (filters.entityId) where.entityId = filters.entityId;
  if (filters.sensitive !== undefined) where.sensitive = filters.sensitive;
  if (filters.entityContains?.trim()) {
    const needle = filters.entityContains.trim().slice(0, 120);
    const entityOr: Prisma.AuditEventWhereInput = {
      OR: [
        { entityType: { contains: needle, mode: "insensitive" } },
        { entityId: { contains: needle, mode: "insensitive" } },
      ],
    };
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), entityOr];
  }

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
    if (auditSort.field !== "occurredAt") {
      throw domainError("VALIDATION_FAILED", { sort: "not_allowed" });
    }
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
    const occurredAtCondition =
      sortDirection === "asc"
        ? { gt: cursorRow.occurredAt }
        : { lt: cursorRow.occurredAt };
    const idCondition =
      sortDirection === "asc" ? { gt: cursorRow.id } : { lt: cursorRow.id };
    const cursorOr: Prisma.AuditEventWhereInput = {
      OR: [
        { occurredAt: occurredAtCondition },
        { occurredAt: cursorRow.occurredAt, id: idCondition },
      ],
    };
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), cursorOr];
  }

  const [rows, total] = await Promise.all([
    prisma.auditEvent.findMany({
      where,
      orderBy: [
        { [auditSort.field]: sortDirection },
        { id: sortDirection },
      ] as Prisma.AuditEventOrderByWithRelationInput[],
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
