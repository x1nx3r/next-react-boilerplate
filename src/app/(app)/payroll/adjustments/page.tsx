import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { AdjustmentDialog } from "@/components/payroll/adjustment-dialog";
import {
  MASKED_VALUE,
  formatDateTime,
  formatMoney,
  periodMonthLabel,
  statusBadgeVariant,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import {
  getPayrollCompanyMap,
  getPayrollEmployeeLabels,
  getPayrollRunLabelMap,
  listAdjustableRunOptions,
} from "@/components/payroll/queries";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listAdjustments } from "@/lib/payroll/adjustments";
import type { PayrollAdjustmentView } from "@/components/payroll/types";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { hasActiveTableFilters, parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

type AdjustmentRow = PayrollAdjustmentView & {
  runLabel: string;
  employeeLabel: string;
  currency: string;
  timezone?: string;
};

export default async function PayrollAdjustmentsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const canRead = can(actor, "hris.payroll.adjustment.read");
  const canAdjust = can(actor, "hris.payroll.adjust");
  if (!canRead && !canAdjust) {
    redirect("/403");
  }
  const canReadRuns = can(actor, "hris.payroll.run.read");
  const [t, tp, locale, companyMap, runOptions] = await Promise.all([
    getTranslations("payroll"),
    getTranslations("payroll") as unknown as Promise<
      (key: string, values?: Record<string, string | number>) => string
    >,
    getLocale(),
    getPayrollCompanyMap(actor),
    canAdjust ? listAdjustableRunOptions(actor) : Promise.resolve([]),
  ]);
  let adjustmentRows: PayrollAdjustmentView[] = [];
  if (canRead) {
    try {
      const result = await listAdjustments(actor, { limit: 100 });
      adjustmentRows = result.data.map((row) => ({
        id: row.id,
        runId: row.runId,
        employeeId: row.employeeId,
        adjustmentType: row.adjustmentType,
        amount:
          row.amount === null || row.amount === undefined
            ? null
            : row.amount.toFixed(2),
        reason: row.reason,
        status: row.status,
        requestedBy: row.requestedBy,
        createdAt: row.createdAt.toISOString(),
        appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
      }));
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  const [employeeLabels, runLabels] = await Promise.all([
    getPayrollEmployeeLabels(
      actor,
      adjustmentRows.map((row) => row.employeeId),
    ),
    getPayrollRunLabelMap(
      actor,
      adjustmentRows.map((row) => row.runId),
    ),
  ]);
  const rows: AdjustmentRow[] = adjustmentRows.map((row) => {
    const employee = employeeLabels.get(row.employeeId);
    const run = runLabels.get(row.runId);
    const currency = run
      ? (companyMap.get(run.companyId)?.currency ?? "IDR")
      : "IDR";
    const timezone = run ? companyMap.get(run.companyId)?.timezone : undefined;
    return {
      ...row,
      runLabel: run
        ? `${periodMonthLabel(run.periodMonth, locale)} · ${run.companyName}`
        : "—",
      employeeLabel: employee
        ? `${employee.employeeCode} — ${employee.name}`
        : "—",
      currency,
      timezone,
    };
  });
  const amountMasked = rows.some((row) => row.amount === null);
  const columns: DataTableColumn<AdjustmentRow>[] = [
    {
      key: "run",
      header: t("adjustments.columns.run"),
      type: "text",
      sortKey: "runLabel",
      render: (row) =>
        canReadRuns && runLabels.has(row.runId) ? (
          <Link
            className="text-primary underline-offset-4 hover:underline"
            href={`/payroll/runs/${row.runId}` as Route}
          >
            {row.runLabel}
          </Link>
        ) : (
          row.runLabel
        ),
    },
    {
      key: "employee",
      header: t("adjustments.columns.employee"),
      type: "text",
      sortKey: "employeeLabel",
      render: (row) => row.employeeLabel,
    },
    {
      key: "type",
      header: t("adjustments.columns.type"),
      type: "enum",
      sortKey: "adjustmentType",
      filter: {
        kind: "enum",
        options: (["EARNING", "DEDUCTION"] as const).map((value) => ({
          value,
          label: tp(`adjustmentTypes.${value}`),
        })),
      },
      render: (row) => tp(`adjustmentTypes.${row.adjustmentType}`),
    },
    {
      key: "amount",
      header: t("adjustments.columns.amount"),
      type: "currency",
      sortKey: "amount",
      align: "right",
      masked: amountMasked,
      render: (row) =>
        row.amount === null
          ? MASKED_VALUE
          : formatMoney(row.amount, row.currency, locale),
    },
    {
      key: "reason",
      header: t("adjustments.columns.reason"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs truncate",
      render: (row) => row.reason,
    },
    {
      key: "status",
      header: t("adjustments.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          ["PENDING_APPROVAL", "APPROVED", "REJECTED", "APPLIED"] as const
        ).map((value) => ({
          value,
          label: tp(`statuses.${value}`),
        })),
      },
      render: (row) => (
        <Badge variant={statusBadgeVariant(row.status)}>
          {tp(`statuses.${row.status}`)}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: t("adjustments.columns.createdAt"),
      type: "datetime",
      sortKey: "createdAt",
      render: (row) => formatDateTime(row.createdAt, locale, row.timezone),
    },
    {
      key: "appliedAt",
      header: t("adjustments.columns.appliedAt"),
      type: "datetime",
      sortKey: "appliedAt",
      render: (row) => formatDateTime(row.appliedAt, locale, row.timezone),
    },
  ];
  const tableQuery = parseTableQuery(query, columns);
  const filteredRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "run":
          return row.runLabel;
        case "runLabel":
          return row.runLabel;
        case "employee":
        case "employeeLabel":
          return row.employeeLabel;
        case "type":
        case "adjustmentType":
          return row.adjustmentType;
        case "amount":
          return row.amount === null ? null : Number(row.amount);
        case "reason":
          return row.reason;
        case "status":
          return row.status;
        case "createdAt":
          return row.createdAt;
        case "appliedAt":
          return row.appliedAt;
        default:
          return null;
      }
    },
  });
  const hasTableControl =
    hasActiveTableFilters(tableQuery) || tableQuery.sort !== null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("adjustments.title")}
        description={t("adjustments.description")}
        actions={
          canAdjust ? (
            <AdjustmentDialog runs={runOptions} locale={locale} />
          ) : undefined
        }
      />
      {canAdjust && runOptions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("adjustments.emptyNoRuns")}
        </p>
      ) : null}
      {canRead ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">
                {t("sections.adjustments")}
              </h2>
            </CardTitle>
            <CardDescription>
              {t("adjustments.listDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {adjustmentRows.length === 0 && !hasTableControl ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("adjustments.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("adjustments.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={columns}
                rows={filteredRows}
                rowKey={(row) => row.id}
                query={tableQuery}
                label={t("adjustments.title")}
                resultCount={filteredRows.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
