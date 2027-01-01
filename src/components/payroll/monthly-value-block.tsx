import { getTranslations } from "next-intl/server";
import { DataTable } from "@/components/data-table/data-table";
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
import { MASKED_VALUE, formatDateOnly, formatMoney } from "./helpers";
import type {
  MonthlyValueRowView,
  MonthlyValueView,
  PayrollEmployeeLabel,
} from "./types";

const MONTHLY_METHODS = ["MONTHLY", "ANNUAL_DIV_12", "ANNUAL"] as const;

type MonthlyTableRow = MonthlyValueRowView & {
  rowKey: string;
  employeeLabel: string;
};

function numericOrNull(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export async function MonthlyValueBlock({
  monthlyValue,
  employeeLabels,
  currency,
  locale,
  tableParams = {},
}: {
  monthlyValue: MonthlyValueView;
  employeeLabels: Map<string, PayrollEmployeeLabel>;
  currency: string;
  locale: string;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("payroll.runs.monthly");
  const tStatuses = (await getTranslations(
    "payroll.monthlyization",
  )) as unknown as (key: string) => string;
  const maskedRows = monthlyValue.rows.filter(
    (row) => row.amount === null,
  ).length;
  const maskedAny = maskedRows > 0;
  const rows: MonthlyTableRow[] = monthlyValue.rows.map((row) => {
    const employee = employeeLabels.get(row.employeeId);
    return {
      ...row,
      rowKey: `${row.companyId}-${row.employeeId}`,
      employeeLabel: employee
        ? `${employee.employeeCode} — ${employee.name}`
        : "—",
    };
  });
  const columns: DataTableColumn<MonthlyTableRow>[] = [
    {
      key: "employee",
      header: t("columns.employee"),
      type: "text",
      sortKey: "employee",
      render: (row) => row.employeeLabel,
    },
    {
      key: "effectiveDate",
      header: t("columns.effectiveDate"),
      type: "date",
      sortKey: "effectiveDate",
      render: (row) => formatDateOnly(row.effectiveDate, locale),
    },
    {
      key: "method",
      header: t("columns.method"),
      type: "enum",
      sortKey: "monthlyizationMethod",
      filter: {
        kind: "enum",
        options: MONTHLY_METHODS.map((value) => ({
          value,
          label: tStatuses(value),
        })),
      },
      render: (row) =>
        (MONTHLY_METHODS as readonly string[]).includes(
          row.monthlyizationMethod,
        )
          ? tStatuses(row.monthlyizationMethod)
          : row.monthlyizationMethod,
    },
    {
      key: "components",
      header: t("columns.components"),
      type: "longText",
      sortKey: null,
      filter: false,
      render: (row) => (
        <div className="flex flex-col gap-1 text-xs">
          {row.components.map((component) => (
            <span key={component.componentCode}>
              {component.componentCode}:{" "}
              {component.amount === null
                ? MASKED_VALUE
                : formatMoney(component.amount, currency, locale)}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "total",
      header: t("columns.total"),
      type: "currency",
      sortKey: "amount",
      align: "right",
      masked: maskedAny,
      render: (row) =>
        row.amount === null
          ? MASKED_VALUE
          : formatMoney(row.amount, currency, locale),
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
        case "effectiveDate":
          return row.effectiveDate;
        case "method":
        case "monthlyizationMethod":
          return row.monthlyizationMethod;
        case "total":
        case "amount":
          return numericOrNull(row.amount);
        default:
          return null;
      }
    },
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {maskedRows > 0 && monthlyValue.rows.length > 0 ? (
          <p className="text-sm text-muted-foreground">{t("masked")}</p>
        ) : null}
        {monthlyValue.rows.length === 0 ? (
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
