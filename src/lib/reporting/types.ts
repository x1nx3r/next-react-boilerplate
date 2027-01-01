import type { Prisma } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import type { ReportPageRequest } from "@/lib/reporting/pagination";
import type { DataTableColumnType, DataTableFilter } from "@/lib/table/columns";
import type { TableQueryState } from "@/lib/table/query";
export type FilterInput = Record<string, unknown>;
export function isDatabaseIdColumnKey(key: string): boolean {
  return (
    key === "id" ||
    key.endsWith("Id") ||
    key.endsWith("Ids") ||
    key.endsWith("ID") ||
    key.endsWith("IDs")
  );
}

export type ReportFormat = "XLSX" | "HTML";
export type ReportColumn = {
  key: string;
  label: string;
  sensitive?: boolean;
  permission?: string;
  /** Extra permission required to filter/sort on a row-masked column. */
  queryPermission?: string;
  type?: DataTableColumnType;
  sortKey?: string | null;
  filter?: DataTableFilter | false | null;
};
export type ReportQueryResult = {
  rows: Array<Record<string, unknown>>;
  total?: number;
  asOf?: Date | string;
  maskedFields?: string[];
};
export type ReportDefinition = {
  key: string;
  title: string;
  ownerModule: string;
  permission: string;
  anyPermissions?: string[];
  filters: string[];
  columns: ReportColumn[];
  formats: ReportFormat[];
  exportPermission?: string;
  sensitive?: boolean;
  query: (
    ctx: ActorContext,
    filters: FilterInput,
    tx?: Prisma.TransactionClient,
    page?: ReportPageRequest,
    tableQuery?: TableQueryState,
  ) => Promise<ReportQueryResult>;
};
export type ReportResult = {
  key: string;
  title: string;
  columns: ReportColumn[];
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
  maskedFields: string[];
  filters: FilterInput;
  limit?: number;
  offset?: number;
  nextOffset?: number | null;
};
export type ReportCatalogEntry = Omit<ReportDefinition, "query">;
