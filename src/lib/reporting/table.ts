import {
  resolveColumnFilter,
  type DataTableColumnType,
  type DataTableFilter,
  type TableColumnContract,
} from "@/lib/table/columns";
import {
  filterAndSortTableRows,
  type InMemoryCellValue,
} from "@/lib/table/in-memory";
import type { TableQueryInput, TableQueryState } from "@/lib/table/query";
import { parseTableQuery } from "@/lib/table/query";
import type { ReportColumn } from "./types";

const NUMBER_KEYS = new Set([
  "applicationCount",
  "available",
  "carriedForward",
  "count",
  "currentLevel",
  "days",
  "daysRequested",
  "deltaPct",
  "employeeCount",
  "expectedLevel",
  "expired",
  "gap",
  "granted",
  "headcount",
  "lateMinutes",
  "opening",
  "pending",
  "periodYear",
  "rating",
  "used",
  "workedMinutes",
]);

const CURRENCY_KEYS = new Set([
  "baseSalary",
  "current",
  "deductions",
  "delta",
  "gross",
  "net",
  "previous",
]);

const BOOLEAN_KEYS = new Set(["expiring", "flagged", "sensitive"]);

const DATE_KEYS = new Set(["startDate", "endDate", "workDate"]);

const LONG_TEXT_KEYS = new Set([
  "before",
  "after",
  "roles",
  "scopes",
  "roleCodes",
  "scopeTypes",
]);

const ENUM_KEYS = new Set([
  "accountType",
  "applicationStatus",
  "currentStage",
  "dayStatus",
  "geofenceResult",
  "recordType",
  "source",
  "stage",
  "status",
  "workMode",
]);

export type ReportEnumFilterSpec = {
  values: readonly string[];
  labelPrefix: string;
};

const REPORT_ENUM_SPECS: Record<
  string,
  Record<string, ReportEnumFilterSpec>
> = {
  "employee.directory": {
    status: {
      values: [
        "PREBOARDING",
        "PROBATION",
        "ACTIVE",
        "NOTICE_PERIOD",
        "TERMINATED",
        "ARCHIVED",
      ],
      labelPrefix: "people.statuses",
    },
  },
  "employee.headcount": {
    status: {
      values: [
        "PREBOARDING",
        "PROBATION",
        "ACTIVE",
        "NOTICE_PERIOD",
        "TERMINATED",
        "ARCHIVED",
      ],
      labelPrefix: "people.statuses",
    },
  },
  "attendance.recap": {
    status: {
      values: [
        "PRESENT",
        "LATE",
        "ABSENT",
        "LEAVE",
        "HOLIDAY",
        "EXCEPTION",
        "PENDING",
      ],
      labelPrefix: "attendance.daysPage.statuses",
    },
    dayStatus: {
      values: [
        "PRESENT",
        "LATE",
        "ABSENT",
        "LEAVE",
        "HOLIDAY",
        "EXCEPTION",
        "PENDING",
        "SUMMARY",
      ],
      labelPrefix: "attendance.daysPage.statuses",
    },
  },
  "leave.recap": {
    status: {
      values: [
        "DRAFT",
        "SUBMITTED",
        "IN_REVIEW",
        "APPROVED",
        "REJECTED",
        "RETURNED",
        "COMPLETED",
        "CANCELLED",
      ],
      labelPrefix: "me.leave.statuses",
    },
  },
  "payroll.summary": {
    status: {
      values: ["FINALIZED", "PAID"],
      labelPrefix: "payroll.statuses",
    },
  },
  "hiring.pipeline": {
    status: {
      values: ["IN_PROGRESS", "HIRED", "REJECTED", "WITHDRAWN"],
      labelPrefix: "hiring.enums.applicationStatus",
    },
  },
  "hiring.candidates": {
    status: {
      values: ["ACTIVE", "ARCHIVED"],
      labelPrefix: "hiring.enums.candidateStatus",
    },
    applicationStatus: {
      values: ["IN_PROGRESS", "HIRED", "REJECTED", "WITHDRAWN"],
      labelPrefix: "hiring.enums.applicationStatus",
    },
  },
  "performance.competency_gap": {
    status: {
      values: ["OPEN", "ACKNOWLEDGED", "RESOLVED"],
      labelPrefix: "performance.enums.gapStatus",
    },
  },
  "identity.access_review": {
    status: {
      values: ["PENDING_ACTIVATION", "ACTIVE", "SUSPENDED", "REVOKED"],
      labelPrefix: "enums.userStatuses",
    },
    accountType: {
      values: [
        "PLATFORM_ADMIN",
        "TENANT_ADMIN",
        "HRD",
        "PAYROLL",
        "RECRUITER",
        "HIRING_MANAGER",
        "MANAGER",
        "EMPLOYEE",
        "FINANCE",
        "ATTENDANCE_ADMIN",
        "AUDITOR",
        "CANDIDATE",
      ],
      labelPrefix: "enums.accountTypes",
    },
  },
};

export function inferReportColumnType(key: string): DataTableColumnType {
  if (CURRENCY_KEYS.has(key)) return "currency";
  if (NUMBER_KEYS.has(key)) return "number";
  if (BOOLEAN_KEYS.has(key)) return "boolean";
  if (key.endsWith("At")) return "datetime";
  if (DATE_KEYS.has(key)) return "date";
  if (LONG_TEXT_KEYS.has(key)) return "longText";
  if (ENUM_KEYS.has(key)) return "enum";
  if (
    key.endsWith("Code") ||
    key === "month" ||
    key === "periodMonth" ||
    key === "action"
  ) {
    return "code";
  }
  return "text";
}

export function reportColumnType(column: ReportColumn): DataTableColumnType {
  return column.type ?? inferReportColumnType(column.key);
}

export function reportEnumFilterSpec(
  reportKey: string,
  columnKey: string,
): ReportEnumFilterSpec | null {
  return REPORT_ENUM_SPECS[reportKey]?.[columnKey] ?? null;
}

export function reportColumnSortKey(column: ReportColumn): string | null {
  if (column.sortKey !== undefined) {
    return column.sortKey?.trim() ? column.sortKey.trim() : null;
  }
  const type = reportColumnType(column);
  if (
    type === "longText" ||
    type === "computed" ||
    type === "actions" ||
    type === "masked"
  ) {
    return null;
  }
  return column.key;
}

/**
 * Builds a filter definition for report columns. Catalog columns carry no
 * translations, so enum option labels are represented by a labelKey here and
 * translated by the report table; the parser only uses option values.
 */
export function reportColumnFilterSpec(
  reportKey: string,
  column: ReportColumn,
  masked: boolean,
): DataTableFilter | null {
  if (masked) return null;
  const type = reportColumnType(column);
  if (type === "masked" || type === "actions") return null;
  if (column.filter === false || column.filter === null) return null;
  if (column.filter) return column.filter;
  if (type === "longText") return { kind: "text" };
  if (type === "enum" || type === "reference") {
    const spec = reportEnumFilterSpec(reportKey, column.key);
    if (spec) {
      return {
        kind: "enum",
        options: spec.values.map((value) => ({ value, label: value })),
      };
    }
    return { kind: "text" };
  }
  return resolveColumnFilter({
    type,
    filter: column.filter,
    masked,
  });
}

export function reportColumnContract(
  reportKey: string,
  column: ReportColumn,
  masked: boolean,
): TableColumnContract {
  const type = reportColumnType(column);
  return {
    key: column.key,
    type,
    sortKey: masked ? null : reportColumnSortKey(column),
    filter: reportColumnFilterSpec(reportKey, column, masked),
    masked,
  };
}

export function reportColumnContracts(
  reportKey: string,
  columns: readonly ReportColumn[],
  maskedFields: readonly string[] = [],
): TableColumnContract[] {
  const masked = new Set(maskedFields);
  return columns.map((column) =>
    reportColumnContract(reportKey, column, masked.has(column.key)),
  );
}

/**
 * Translates enum option labels for the report table's filter controls while
 * keeping the allowlisted option values identical to the server parser.
 */
export function translateReportColumnFilter(
  reportKey: string,
  column: ReportColumn,
  translate: (key: string) => string,
): DataTableFilter | false | null {
  const spec = reportColumnFilterSpec(reportKey, column, false);
  if (!spec) return null;
  if (spec.kind !== "enum") return spec;
  const enumSpec = reportEnumFilterSpec(reportKey, column.key);
  if (!enumSpec) return spec;
  return {
    kind: "enum",
    options: enumSpec.values.map((value) => ({
      value,
      label: translate(`${enumSpec.labelPrefix}.${value}`),
    })),
  };
}

export function hasReportTableQuery(raw: TableQueryInput): boolean {
  const entries =
    raw instanceof URLSearchParams ? Array.from(raw.keys()) : Object.keys(raw);
  return entries.some((key) => key.startsWith("f.") || key === "sort");
}

function reportCellValue(
  value: unknown,
  type: DataTableColumnType | undefined,
): InMemoryCellValue {
  if (value === null || value === undefined) return null;
  if (type === "number" || type === "currency") {
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() !== "") {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) return numeric;
    }
  }
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(String);
  return String(value);
}

export function applyReportTableQuery(
  rows: readonly Record<string, unknown>[],
  query: TableQueryState,
  contracts: readonly TableColumnContract[],
): Record<string, unknown>[] {
  if (Object.keys(query.filters).length === 0 && query.sort === null) {
    return [...rows];
  }
  const typeByKey = new Map(
    contracts.map((column) => [column.key, column.type]),
  );
  return filterAndSortTableRows(rows, {
    query,
    columns: contracts,
    getValue: (row, key) => reportCellValue(row[key], typeByKey.get(key)),
  });
}

export function parseReportTableQuery(
  raw: TableQueryInput,
  contracts: readonly TableColumnContract[],
): TableQueryState {
  return parseTableQuery(raw, contracts);
}

export function reportColumnIsDisplayed(column: { key: string }): boolean {
  return !(
    column.key === "id" ||
    column.key.endsWith("Id") ||
    column.key.endsWith("Ids") ||
    column.key.endsWith("ID") ||
    column.key.endsWith("IDs")
  );
}
