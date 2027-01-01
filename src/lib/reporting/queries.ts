import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { can, hasAny, PermissionError } from "@/lib/identity/authorize";
import { domainError } from "@/lib/platform/errors";
import {
  getReportDefinition,
  listReportDefinitions,
} from "@/lib/reporting/catalog";
import { normalizeReportFilters } from "@/lib/reporting/filters";
import {
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_MAX_PAGE_SIZE,
  resolveReportPage,
  type ReportPageRequest,
} from "@/lib/reporting/pagination";
import {
  isDatabaseIdColumnKey,
  type ReportCatalogEntry,
  type ReportColumn,
  type ReportDefinition,
  type ReportResult,
} from "@/lib/reporting/types";
import {
  applyReportTableQuery,
  hasReportTableQuery,
  parseReportTableQuery,
  reportColumnContracts,
} from "@/lib/reporting/table";
import type { TableQueryInput } from "@/lib/table/query";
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
  options: {
    tx?: Prisma.TransactionClient;
    pagination?: Partial<ReportPageRequest>;
    tableQuery?: TableQueryInput;
  } = {},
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
  const page = resolveReportPage(options.pagination);
  const { columns, maskedFields: columnMasked } = visibleReportColumns(
    actor,
    definition,
  );
  const tableColumns = columns.filter(
    (column) => !isDatabaseIdColumnKey(column.key),
  );
  let queryResult: Awaited<ReturnType<ReportDefinition["query"]>>;
  if (options.tableQuery && hasReportTableQuery(options.tableQuery)) {
    const initialContracts = reportColumnContracts(
      definition.key,
      tableColumns,
    );
    const initialQuery = parseReportTableQuery(
      options.tableQuery,
      initialContracts,
    );
    const hasTypedControl =
      Object.keys(initialQuery.filters).length > 0 ||
      initialQuery.sort !== null;
    if (hasTypedControl) {
      const allRows = await definition.query(actor, filters, options.tx);
      const rowMasked = allRows.maskedFields ?? [];
      const effectiveContracts = reportColumnContracts(
        definition.key,
        tableColumns,
        rowMasked,
      );
      const effectiveQuery = parseReportTableQuery(
        options.tableQuery,
        effectiveContracts,
      );
      const hasEffectiveControl =
        Object.keys(effectiveQuery.filters).length > 0 ||
        effectiveQuery.sort !== null;
      const rows = hasEffectiveControl
        ? applyReportTableQuery(
            allRows.rows ?? [],
            effectiveQuery,
            effectiveContracts,
          )
        : (allRows.rows ?? []);
      queryResult = {
        ...allRows,
        rows: rows.slice(page.offset, page.offset + page.limit),
        total: rows.length,
      };
    } else {
      queryResult = await definition.query(actor, filters, options.tx, page);
    }
  } else {
    queryResult = await definition.query(actor, filters, options.tx, page);
  }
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
  const total = Math.max(
    queryResult.total ?? rows.length,
    page.offset + rows.length,
  );
  const nextOffset =
    rows.length > 0 && page.offset + rows.length < total
      ? page.offset + rows.length
      : null;
  return {
    key: definition.key,
    title: definition.title,
    columns: columns.filter((column) => !isDatabaseIdColumnKey(column.key)),
    rows,
    total,
    asOf,
    maskedFields,
    filters,
    limit: page.limit,
    offset: page.offset,
    nextOffset,
  };
}
export { REPORT_DEFAULT_PAGE_SIZE, REPORT_MAX_PAGE_SIZE };
export type { ReportPageRequest };
export async function runReportAllRows(
  actor: ActorContext,
  reportKey: string,
  rawFilters: unknown = {},
  options: { tx?: Prisma.TransactionClient } = {},
): Promise<ReportResult> {
  const rows: ReportResult["rows"] = [];
  let offset = 0;
  let result: ReportResult | null = null;
  for (;;) {
    const page = await runReport(actor, reportKey, rawFilters, {
      tx: options.tx,
      pagination: { limit: REPORT_MAX_PAGE_SIZE, offset },
    });
    result = page;
    rows.push(...page.rows);
    if (page.nextOffset === null || page.nextOffset === undefined) break;
    offset = page.nextOffset;
    if (offset <= (page.offset ?? 0)) break;
  }
  if (!result) {
    return runReport(actor, reportKey, rawFilters, {
      tx: options.tx,
      pagination: { limit: REPORT_MAX_PAGE_SIZE, offset: 0 },
    });
  }
  return {
    ...result,
    rows,
    total: Math.max(result.total ?? rows.length, rows.length),
    nextOffset: null,
  };
}
