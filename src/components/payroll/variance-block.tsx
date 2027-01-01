import { getTranslations } from "next-intl/server";
import type { Route } from "next";
import Link from "next/link";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, type TableRawSearchParams } from "@/lib/table/query";
import {
  MASKED_VALUE,
  formatMoney,
  formatPercentPoints,
  formatThreshold,
} from "./helpers";
import type {
  PayrollEmployeeLabel,
  VarianceRowView,
  VarianceView,
} from "./types";

function rowIsMasked(row: VarianceRowView): boolean {
  return (
    row.current === null &&
    row.previous === null &&
    row.delta === null &&
    row.deltaPct === null &&
    row.flagged === null
  );
}

type VarianceTableRow = VarianceRowView & {
  rowKey: string;
  employeeLabel: string;
};

function numericOrNull(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export async function VarianceBlock({
  variance,
  employeeLabels,
  currency,
  locale,
  tableParams = {},
}: {
  variance: VarianceView;
  employeeLabels: Map<string, PayrollEmployeeLabel>;
  currency: string;
  locale: string;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("payroll.runs.variance");
  const maskedCount = variance.rows.filter(rowIsMasked).length;
  const maskedAny = maskedCount > 0;
  const rows: VarianceTableRow[] = variance.rows.map((row) => {
    const employee = employeeLabels.get(row.employeeId);
    return {
      ...row,
      rowKey: `${row.employeeId}-${row.componentCode}`,
      employeeLabel: employee
        ? `${employee.employeeCode} — ${employee.name}`
        : "—",
    };
  });
  const columns: DataTableColumn<VarianceTableRow>[] = [
    {
      key: "employee",
      header: t("columns.employee"),
      type: "text",
      sortKey: "employee",
      render: (row) => row.employeeLabel,
    },
    {
      key: "component",
      header: t("columns.component"),
      type: "code",
      sortKey: "componentCode",
      render: (row) => row.componentCode,
    },
    {
      key: "current",
      header: t("columns.current"),
      type: "currency",
      sortKey: "current",
      align: "right",
      masked: maskedAny,
      render: (row) =>
        rowIsMasked(row)
          ? MASKED_VALUE
          : formatMoney(row.current, currency, locale),
    },
    {
      key: "previous",
      header: t("columns.previous"),
      type: "currency",
      sortKey: "previous",
      align: "right",
      masked: maskedAny,
      render: (row) =>
        rowIsMasked(row)
          ? MASKED_VALUE
          : formatMoney(row.previous, currency, locale),
    },
    {
      key: "delta",
      header: t("columns.delta"),
      type: "currency",
      sortKey: "delta",
      align: "right",
      masked: maskedAny,
      render: (row) =>
        rowIsMasked(row)
          ? MASKED_VALUE
          : formatMoney(row.delta, currency, locale),
    },
    {
      key: "deltaPct",
      header: t("columns.deltaPct"),
      type: "number",
      sortKey: "deltaPct",
      align: "right",
      masked: maskedAny,
      render: (row) =>
        rowIsMasked(row)
          ? MASKED_VALUE
          : row.deltaPct === null
            ? "—"
            : formatPercentPoints(row.deltaPct, locale),
    },
    {
      key: "flag",
      header: t("columns.flag"),
      type: "enum",
      sortKey: "flagged",
      masked: maskedAny,
      filter: {
        kind: "enum",
        options: [
          { value: "flagged", label: t("flagged") },
          { value: "clear", label: t("clear") },
        ],
      },
      render: (row) =>
        rowIsMasked(row) ? (
          MASKED_VALUE
        ) : row.flagged ? (
          <Badge variant="destructive">{t("flagged")}</Badge>
        ) : (
          <Badge variant="secondary">{t("clear")}</Badge>
        ),
    },
  ];
  const tableQuery = parseTableQuery(tableParams, columns);
  const filteredRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return row.employeeLabel;
        case "component":
        case "componentCode":
          return row.componentCode;
        case "current":
          return numericOrNull(row.current);
        case "previous":
          return numericOrNull(row.previous);
        case "delta":
          return numericOrNull(row.delta);
        case "deltaPct":
          return row.deltaPct;
        case "flag":
        case "flagged":
          return rowIsMasked(row) ? null : row.flagged ? "flagged" : "clear";
        default:
          return null;
      }
    },
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>
          {variance.previousRunId ? t("description") : t("noPrevious")}{" "}
          {t("threshold", {
            threshold: formatThreshold(variance.threshold, locale),
          })}
        </CardDescription>
        {variance.previousRunId ? (
          <Link
            className="text-sm text-primary underline-offset-4 hover:underline"
            href={`/payroll/runs/${variance.previousRunId}` as Route}
          >
            {t("previousRun")}
          </Link>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {maskedCount > 0 && variance.rows.length > 0 ? (
          <p className="text-sm text-muted-foreground">{t("masked")}</p>
        ) : null}
        {variance.rows.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>{t("empty")}</EmptyTitle>
              <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <DataTable
            columns={columns}
            rows={filteredRows}
            rowKey={(row) => row.rowKey}
            query={tableQuery}
            label={t("title")}
            resultCount={filteredRows.length}
          />
        )}
      </CardContent>
    </Card>
  );
}
