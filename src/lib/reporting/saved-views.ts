import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import {
  can,
  requirePermission,
  PermissionError,
} from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import { toJsonValue } from "@/lib/platform/json";
import { getReportDefinition } from "@/lib/reporting/catalog";
import { normalizeReportFilters } from "@/lib/reporting/filters";
import {
  runReportingMutation,
  type ReportingMutationOptions,
} from "@/lib/reporting/mutation";
import { canViewReport } from "@/lib/reporting/queries";
type DbClient = Prisma.TransactionClient | PrismaClient;
type FilterInput = Record<string, unknown>;
export type SavedViewVisibility = "PRIVATE" | "SHARED";
export type SavedViewView = {
  id: string;
  userId: string;
  reportKey: string;
  name: string;
  filters: FilterInput;
  sort: unknown;
  visibility: SavedViewVisibility;
  createdAt: string;
  updatedAt: string;
};
export type CreateSavedViewInput = {
  reportKey: string;
  name: string;
  filters?: unknown;
  sort?: unknown;
  visibility?: string;
};
export type UpdateSavedViewInput = {
  name?: string;
  filters?: unknown;
  sort?: unknown;
  visibility?: string;
};
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
function normalizeName(raw: unknown): string {
  if (typeof raw !== "string") {
    throw domainError("VALIDATION_FAILED", { name: "must_be_a_string" });
  }
  const name = raw.trim();
  if (name.length === 0) {
    throw domainError("VALIDATION_FAILED", { name: "must_not_be_empty" });
  }
  if (name.length > 120) {
    throw domainError("VALIDATION_FAILED", { name: "too_long" });
  }
  return name;
}
function normalizeVisibility(
  raw: unknown,
  fallback: SavedViewVisibility,
): SavedViewVisibility {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== "string") {
    throw domainError("VALIDATION_FAILED", {
      visibility: "must_be_a_string",
    });
  }
  const value = raw.trim().toUpperCase();
  if (value !== "PRIVATE" && value !== "SHARED") {
    throw domainError("VALIDATION_FAILED", {
      visibility: "invalid_visibility",
    });
  }
  return value;
}
function assertNoPrototypeKeys(value: unknown): void {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) assertNoPrototypeKeys(item);
    return;
  }
  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (PROTOTYPE_KEYS.has(key)) {
      throw domainError("VALIDATION_FAILED", { [key]: "invalid_key" });
    }
    assertNoPrototypeKeys(nested);
  }
}
function normalizeSort(raw: unknown): unknown {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    if (Array.isArray(raw)) {
      assertNoPrototypeKeys(raw);
      return toJsonValue(raw);
    }
    throw domainError("VALIDATION_FAILED", { sort: "must_be_an_object" });
  }
  const record = raw as Record<string, unknown>;
  assertNoPrototypeKeys(record);
  return toJsonValue(record);
}
function auditFilterSummary(filters: FilterInput): FilterInput {
  const summary: FilterInput = {};
  for (const key of Object.keys(filters).sort()) {
    if (key === "q") {
      summary[key] = "[REDACTED]";
      continue;
    }
    const value = filters[key];
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      summary[key] = value;
    }
  }
  return summary;
}
function serializeView(row: {
  id: string;
  userId: string;
  reportKey: string;
  name: string;
  filters: Prisma.JsonValue;
  sort: Prisma.JsonValue;
  visibility: string;
  createdAt: Date;
  updatedAt: Date;
}): SavedViewView {
  return {
    id: row.id,
    userId: row.userId,
    reportKey: row.reportKey,
    name: row.name,
    filters:
      row.filters &&
      typeof row.filters === "object" &&
      !Array.isArray(row.filters)
        ? (row.filters as FilterInput)
        : {},
    sort: row.sort ?? null,
    visibility: row.visibility === "SHARED" ? "SHARED" : "PRIVATE",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
function requireReportAccess(actor: ActorContext, reportKey: string): void {
  const definition = getReportDefinition(reportKey);
  if (!definition) throw domainError("REPORT_NOT_FOUND");
  if (!canViewReport(actor, definition)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      `Missing permission: ${definition.permission}`,
    );
  }
}
function requireSharedPermission(actor: ActorContext): void {
  requirePermission(actor, "hris.report.catalog.manage", {
    tenantId: actor.tenantId,
  });
}
/**
 * A viewer may list a SHARED view only when the report catalog definition is
 * viewable by their current permissions/scope. Owners keep their own views and
 * tenant-level shared-view managers (hris.report.catalog.manage) retain their
 * existing visibility over shared views.
 */
function canListSharedView(actor: ActorContext, reportKey: string): boolean {
  const definition = getReportDefinition(reportKey);
  if (!definition) return false;
  if (canViewReport(actor, definition)) return true;
  return can(actor, "hris.report.catalog.manage", {
    tenantId: actor.tenantId,
  });
}
async function acquireViewLock(
  tx: DbClient,
  actor: ActorContext,
  reportKey: string,
  name: string,
): Promise<void> {
  const lockTx = tx as unknown as { $executeRawUnsafe?: unknown };
  if (typeof lockTx.$executeRawUnsafe === "function") {
    await tx.$executeRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      `report-view:${actor.tenantId}:${actor.userId}:${reportKey}:${name}`,
    );
  }
}
export async function listSavedViews(
  actor: ActorContext,
  options: {
    reportKey?: string;
    includeShared?: boolean;
    tx?: DbClient;
  } = {},
): Promise<SavedViewView[]> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  if (options.reportKey) {
    requireReportAccess(actor, options.reportKey);
  }
  const db = options.tx ?? getPlatformPrisma();
  const includeShared = options.includeShared ?? true;
  const rows = await db.savedReportView.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(options.reportKey ? { reportKey: options.reportKey } : {}),
      ...(includeShared
        ? {
            OR: [{ userId: actor.userId }, { visibility: "SHARED" }],
          }
        : { userId: actor.userId }),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });
  return rows
    .filter((row) => {
      if (row.userId === actor.userId) return true;
      if (!includeShared || row.visibility !== "SHARED") return false;
      return canListSharedView(actor, row.reportKey);
    })
    .map(serializeView);
}
export async function createSavedView(
  actor: ActorContext,
  input: CreateSavedViewInput,
  options: ReportingMutationOptions = {},
): Promise<SavedViewView> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  const reportKey =
    typeof input?.reportKey === "string" ? input.reportKey.trim() : "";
  if (reportKey.length === 0) {
    throw domainError("VALIDATION_FAILED", {
      reportKey: "must_not_be_empty",
    });
  }
  const definition = getReportDefinition(reportKey);
  if (!definition) throw domainError("REPORT_NOT_FOUND");
  requireReportAccess(actor, reportKey);
  const name = normalizeName(input.name);
  const filters = normalizeReportFilters(definition, input.filters ?? {});
  const sort = normalizeSort(input.sort);
  const visibility = normalizeVisibility(input.visibility, "PRIVATE");
  if (visibility === "SHARED") requireSharedPermission(actor);
  const payload = { reportKey, name, filters, sort, visibility };
  const run = async (tx: DbClient): Promise<SavedViewView> => {
    await acquireViewLock(tx, actor, reportKey, name);
    const existing = await tx.savedReportView.findUnique({
      where: {
        userId_reportKey_name: {
          userId: actor.userId,
          reportKey,
          name,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw domainError("REPORT_VIEW_CONFLICT", { name: "duplicate_name" });
    }
    const created = await tx.savedReportView.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        reportKey,
        name,
        filters: toJsonValue(filters),
        ...(sort === null ? {} : { sort: toJsonValue(sort) }),
        visibility,
      },
    });
    await writeAudit(tx, {
      ctx: actor,
      action: "REPORT_VIEW_CREATED",
      entityType: "SavedReportView",
      entityId: created.id,
      after: {
        viewId: created.id,
        reportKey,
        visibility,
        filters: auditFilterSummary(filters),
      },
    });
    return serializeView(created);
  };
  const result = await runReportingMutation(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `POST /api/v1/reports/${reportKey}/views`,
    payload,
    options,
    run,
    201,
  );
  return result;
}
export async function updateSavedView(
  actor: ActorContext,
  viewId: string,
  input: UpdateSavedViewInput,
  options: ReportingMutationOptions = {},
): Promise<SavedViewView> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  if (typeof viewId !== "string" || viewId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { viewId: "must_not_be_empty" });
  }
  const payload = {
    viewId: viewId.trim(),
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.filters !== undefined ? { filters: input.filters } : {}),
    ...(input.sort !== undefined ? { sort: input.sort } : {}),
    ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
  };
  const run = async (tx: DbClient): Promise<SavedViewView> => {
    const row = await tx.savedReportView.findUnique({
      where: { id: viewId.trim() },
    });
    if (!row) throw domainError("NOT_FOUND");
    if (row.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (row.userId !== actor.userId) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Saved view belongs to another user.",
      );
    }
    const definition = getReportDefinition(row.reportKey);
    if (!definition) throw domainError("REPORT_NOT_FOUND");
    requireReportAccess(actor, row.reportKey);
    const name =
      input.name !== undefined ? normalizeName(input.name) : row.name;
    const filters =
      input.filters !== undefined
        ? normalizeReportFilters(definition, input.filters)
        : row.filters &&
            typeof row.filters === "object" &&
            !Array.isArray(row.filters)
          ? (row.filters as FilterInput)
          : {};
    const sort =
      input.sort !== undefined ? normalizeSort(input.sort) : (row.sort ?? null);
    const visibility =
      input.visibility !== undefined
        ? normalizeVisibility(
            input.visibility,
            row.visibility as SavedViewVisibility,
          )
        : row.visibility === "SHARED"
          ? "SHARED"
          : "PRIVATE";
    if (visibility === "SHARED") requireSharedPermission(actor);
    await acquireViewLock(tx, actor, row.reportKey, name);
    if (name !== row.name) {
      const conflict = await tx.savedReportView.findUnique({
        where: {
          userId_reportKey_name: {
            userId: actor.userId,
            reportKey: row.reportKey,
            name,
          },
        },
        select: { id: true },
      });
      if (conflict && conflict.id !== row.id) {
        throw domainError("REPORT_VIEW_CONFLICT", { name: "duplicate_name" });
      }
    }
    const updated = await tx.savedReportView.update({
      where: { id: row.id },
      data: {
        name,
        filters: toJsonValue(filters),
        sort: toJsonValue(sort),
        visibility,
      },
    });
    await writeAudit(tx, {
      ctx: actor,
      action: "REPORT_VIEW_UPDATED",
      entityType: "SavedReportView",
      entityId: row.id,
      before: {
        viewId: row.id,
        reportKey: row.reportKey,
        visibility: row.visibility,
      },
      after: {
        viewId: row.id,
        reportKey: row.reportKey,
        visibility,
        filters: auditFilterSummary(filters),
      },
    });
    return serializeView(updated);
  };
  const result = await runReportingMutation(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `PATCH /api/v1/report-views/${viewId.trim()}`,
    payload,
    options,
    run,
  );
  return result;
}
export async function deleteSavedView(
  actor: ActorContext,
  viewId: string,
  options: ReportingMutationOptions = {},
): Promise<{ id: string; deleted: true }> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  if (typeof viewId !== "string" || viewId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { viewId: "must_not_be_empty" });
  }
  const payload = { viewId: viewId.trim() };
  const run = async (tx: DbClient): Promise<{ id: string; deleted: true }> => {
    const row = await tx.savedReportView.findUnique({
      where: { id: viewId.trim() },
    });
    if (!row) throw domainError("NOT_FOUND");
    if (row.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (row.userId !== actor.userId) {
      throw new PermissionError(
        "FORBIDDEN_SCOPE",
        "Saved view belongs to another user.",
      );
    }
    await tx.savedReportView.delete({ where: { id: row.id } });
    await writeAudit(tx, {
      ctx: actor,
      action: "REPORT_VIEW_DELETED",
      entityType: "SavedReportView",
      entityId: row.id,
      after: {
        viewId: row.id,
        reportKey: row.reportKey,
        visibility: row.visibility,
      },
    });
    return { id: row.id, deleted: true };
  };
  const result = await runReportingMutation(
    {
      tenantId: actor.tenantId,
      userId: actor.userId,
      requestId: actor.requestId,
    },
    `DELETE /api/v1/report-views/${viewId.trim()}`,
    payload,
    options,
    run,
  );
  return result;
}
