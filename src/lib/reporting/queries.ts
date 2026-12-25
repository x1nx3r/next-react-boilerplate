import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, hasAny, PermissionError } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import {
  getReportDefinition,
  listReportDefinitions,
} from "@/lib/reporting/catalog";
import { normalizeReportFilters } from "@/lib/reporting/filters";
import type {
  ReportCatalogEntry,
  ReportColumn,
  ReportDefinition,
  ReportResult,
} from "@/lib/reporting/types";
export function canViewReport(
  actor: ActorContext | null | undefined,
  definition: ReportDefinition,
): boolean {
  if (!actor?.tenantId) return false;
  const resource = { tenantId: actor.tenantId };
  if (definition.anyPermissions && definition.anyPermissions.length > 0) {
    return hasAny(actor, definition.anyPermissions, resource);
  }
  return can(actor, definition.permission, resource);
}
export function visibleReportColumns(
  actor: ActorContext,
  definition: ReportDefinition,
): { columns: ReportColumn[]; maskedFields: string[] } {
  const columns: ReportColumn[] = [];
  const maskedFields: string[] = [];
  for (const column of definition.columns) {
    const allowed =
      !column.permission ||
      can(actor, column.permission, { tenantId: actor.tenantId });
    if (allowed) columns.push(column);
    else maskedFields.push(column.key);
  }
  return { columns, maskedFields };
}
export function listReportCatalog(
  actor: ActorContext | null | undefined,
): ReportCatalogEntry[] {
  if (!actor?.tenantId) return [];
  return listReportDefinitions()
    .filter((definition) => canViewReport(actor, definition))
    .map(({ query: _query, ...entry }) => {
      void _query;
      return entry;
    });
}
export async function runReport(
  actor: ActorContext,
  reportKey: string,
  rawFilters: unknown = {},
  options: { tx?: Prisma.TransactionClient } = {},
): Promise<ReportResult> {
  if (!actor?.tenantId) throw domainError("UNAUTHORIZED");
  if (typeof reportKey !== "string" || reportKey.trim().length === 0) {
    throw domainError("REPORT_NOT_FOUND");
  }
  const definition = getReportDefinition(reportKey);
  if (!definition) throw domainError("REPORT_NOT_FOUND");
  if (!canViewReport(actor, definition)) {
    throw new PermissionError(
      "FORBIDDEN_SCOPE",
      `Missing permission: ${definition.permission}`,
    );
  }
  const filters = normalizeReportFilters(definition, rawFilters);
  const queryResult = await definition.query(actor, filters, options.tx);
  const { columns, maskedFields: columnMasked } = visibleReportColumns(
    actor,
    definition,
  );
  const rows = (queryResult.rows ?? []).map((row) => {
    const projected: Record<string, unknown> = {};
    for (const column of columns) {
      const value = row[column.key];
      projected[column.key] = value === undefined ? null : value;
    }
    return projected;
  });
  const maskedFields = [
    ...new Set([...columnMasked, ...(queryResult.maskedFields ?? [])]),
  ].sort();
  const rawAsOf = queryResult.asOf ?? new Date();
  const asOf =
    rawAsOf instanceof Date ? rawAsOf.toISOString() : String(rawAsOf);
  return {
    key: definition.key,
    title: definition.title,
    columns,
    rows,
    total: queryResult.total ?? rows.length,
    asOf,
    maskedFields,
    filters,
  };
}
