import { getLocale, getTranslations } from "next-intl/server";
import type { Route } from "next";
import Link from "next/link";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  periodMonthLabel,
  statusBadgeVariant,
} from "./helpers";

export type PayslipTableRow = {
  id: string;
  payslipNumber: string | null;
  employeeLabel: string;
  periodMonth: string;
  companyName: string;
  status: string;
  gross: string | null;
  net: string | null;
  currency: string;
  maskedFields?: string[];
};

const PAYSLIP_STATUSES = [
  "GENERATED",
  "ISSUED",
  "PAID",
  "FAILED",
  "REVOKED",
] as const;

function numericOrNull(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export async function PayslipsTable({
  rows,
  emptyHelper,
  showCompany = true,
  tableParams = {},
}: {
  rows: PayslipTableRow[];
  emptyHelper?: string;
  showCompany?: boolean;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("payroll.payslips");
  const tStatuses = (await getTranslations("payroll.statuses")) as unknown as (
    key: string,
  ) => string;
  const locale = await getLocale();
  const maskedCount = rows.filter(
    (row) => row.maskedFields && row.maskedFields.length > 0,
  ).length;
  if (rows.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("empty")}</EmptyTitle>
          <EmptyDescription>{emptyHelper ?? t("emptyHelper")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const grossMasked = rows.some((row) => row.maskedFields?.includes("gross"));
  const netMasked = rows.some((row) => row.maskedFields?.includes("net"));
  const columns: DataTableColumn<PayslipTableRow>[] = [
    {
      key: "number",
      header: t("columns.number"),
      type: "code",
      sortKey: "payslipNumber",
      render: (row) => row.payslipNumber ?? "—",
    },
    {
      key: "employee",
      header: t("columns.employee"),
      type: "text",
      sortKey: "employeeLabel",
      render: (row) => row.employeeLabel,
    },
    {
      key: "period",
      header: t("columns.period"),
      type: "code",
      sortKey: "periodMonth",
      render: (row) => periodMonthLabel(row.periodMonth, locale),
    },
    ...(showCompany
      ? ([
          {
            key: "company",
            header: t("columns.company"),
            type: "text",
            sortKey: "companyName",
            render: (row: PayslipTableRow) => row.companyName,
          },
        ] satisfies DataTableColumn<PayslipTableRow>[])
      : []),
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: PAYSLIP_STATUSES.map((value) => ({
          value,
          label: tStatuses(value),
        })),
      },
      render: (row) => (
        <Badge variant={statusBadgeVariant(row.status)}>
          {tStatuses(row.status)}
        </Badge>
      ),
    },
    {
      key: "gross",
      header: t("columns.gross"),
      type: "currency",
      sortKey: "gross",
      align: "right",
      masked: grossMasked,
      render: (row) =>
        row.gross === null
          ? MASKED_VALUE
          : formatMoney(row.gross, row.currency, locale),
    },
    {
      key: "net",
      header: t("columns.net"),
      type: "currency",
      sortKey: "net",
      align: "right",
      masked: netMasked,
      render: (row) =>
        row.net === null
          ? MASKED_VALUE
          : formatMoney(row.net, row.currency, locale),
    },
    {
      key: "actions",
      header: t("columns.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={`/payroll/payslips/${row.id}` as Route}>
              {t("actions.view")}
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/payslips/${row.id}` as Route}>
              {t("actions.print")}
            </Link>
          </Button>
        </div>
      ),
    },
  ];
  const tableQuery = parseTableQuery(tableParams, columns);
  const visibleRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "number":
          return row.payslipNumber;
        case "payslipNumber":
          return row.payslipNumber;
        case "employee":
        case "employeeLabel":
          return row.employeeLabel;
        case "period":
          return `${row.periodMonth} ${periodMonthLabel(row.periodMonth, locale)}`;
        case "periodMonth":
          return row.periodMonth;
        case "company":
        case "companyName":
          return row.companyName;
        case "status":
          return row.status;
        case "gross":
          return numericOrNull(row.gross);
        case "net":
          return numericOrNull(row.net);
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-3">
      {maskedCount > 0 ? (
        <p className="text-sm text-muted-foreground">{t("maskedNotice")}</p>
      ) : null}
      <DataTable
        columns={columns}
        rows={visibleRows}
        rowKey={(row) => row.id}
        query={tableQuery}
        label={t("title")}
        resultCount={visibleRows.length}
        rowHref={(row) => `/payroll/payslips/${row.id}`}
        mobileList={(list) => (
          <ul className="flex flex-col gap-3">
            {list.map((row) => {
              const netText =
                row.net === null
                  ? MASKED_VALUE
                  : formatMoney(row.net, row.currency, locale);
              const grossText =
                row.gross === null
                  ? MASKED_VALUE
                  : formatMoney(row.gross, row.currency, locale);
              return (
                <li
                  key={row.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        {t("columns.period")}
                      </span>
                      <span className="font-medium">
                        {periodMonthLabel(row.periodMonth, locale)}
                      </span>
                    </div>
                    <Badge variant={statusBadgeVariant(row.status)}>
                      {tStatuses(row.status)}
                    </Badge>
                  </div>
                  <div className="flex items-end justify-between gap-3 rounded-md bg-muted/30 p-3">
                    <span className="text-xs text-muted-foreground">
                      {t("columns.net")}
                    </span>
                    <span className="text-lg font-semibold tabular-nums">
                      {netText}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground">
                        {t("columns.gross")}
                      </dt>
                      <dd className="text-foreground tabular-nums">
                        {grossText}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground">
                        {t("columns.number")}
                      </dt>
                      <dd className="break-words text-foreground">
                        {row.payslipNumber ?? "—"}
                      </dd>
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <dt className="text-muted-foreground">
                        {t("columns.employee")}
                      </dt>
                      <dd className="break-words text-foreground">
                        {row.employeeLabel}
                      </dd>
                    </div>
                    {showCompany ? (
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <dt className="text-muted-foreground">
                          {t("columns.company")}
                        </dt>
                        <dd className="break-words text-foreground">
                          {row.companyName}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <div className="grid grid-cols-2 gap-2">
                    <Button asChild className="h-11 w-full" variant="outline">
                      <Link href={`/payroll/payslips/${row.id}` as Route}>
                        {t("actions.view")}
                      </Link>
                    </Button>
                    <Button asChild className="h-11 w-full" variant="outline">
                      <Link href={`/payslips/${row.id}` as Route}>
                        {t("actions.print")}
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      />
    </div>
  );
}
