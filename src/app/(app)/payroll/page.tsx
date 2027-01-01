import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { DataTable } from "@/components/data-table/data-table";
import { ClosePeriodDialog } from "@/components/payroll/close-period-dialog";
import { CreateRunDialog } from "@/components/payroll/create-run-dialog";
import {
  formatDateOnly,
  formatDateTime,
  formatRunMoney,
  parsePayrollTab,
  periodMonthLabel,
  statusBadgeVariant,
  type PayrollTab,
} from "@/components/payroll/helpers";
import { OpenPeriodDialog } from "@/components/payroll/open-period-dialog";
import {
  getPayrollCompanyMap,
  listPayrollCompanies,
  listPayrollPeriodOptions,
} from "@/components/payroll/queries";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import type {
  PayrollPeriodOption,
  PayrollRunRow,
} from "@/components/payroll/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { listPeriods } from "@/lib/payroll/periods";
import { listRuns } from "@/lib/payroll/runs";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function toNumberOrNull(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export default async function PayrollPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const canReadPeriods = can(actor, "hris.payroll.period.read");
  const canReadRuns = can(actor, "hris.payroll.run.read");
  if (!canReadPeriods && !canReadRuns) {
    redirect("/403");
  }
  const canManagePeriods = can(actor, "hris.payroll.period.manage");
  const canExecuteRuns = can(actor, "hris.payroll.run.execute");
  const canViewSalary = can(actor, "hris.salary.view", {
    tenantId: actor.tenantId,
  });
  const requestedTab = parsePayrollTab(query.tab);
  const tab: PayrollTab =
    canReadRuns && canReadPeriods
      ? requestedTab
      : canReadRuns
        ? "runs"
        : "periods";
  const [t, tCommon, tp, locale, companyMap, companies, periodOptions] =
    await Promise.all([
      getTranslations("payroll"),
      getTranslations("common"),
      getTranslations("payroll") as unknown as Promise<
        (key: string, values?: Record<string, string | number>) => string
      >,
      getLocale(),
      getPayrollCompanyMap(actor),
      canManagePeriods ? listPayrollCompanies(actor) : Promise.resolve([]),
      listPayrollPeriodOptions(actor),
    ]);
  let periodRows: PayrollPeriodOption[] = [];
  if (canReadPeriods) {
    try {
      const result = await listPeriods(actor, { limit: 100 });
      periodRows = result.data.map((period) => ({
        id: period.id,
        companyId: period.companyId,
        companyName: companyMap.get(period.companyId)?.name ?? period.companyId,
        periodMonth: period.periodMonth,
        status: period.status,
        cutOffDate: period.cutOffDate.toISOString().slice(0, 10),
        closedAt: period.closedAt ? period.closedAt.toISOString() : null,
      }));
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  let runRows: PayrollRunRow[] = [];
  if (canReadRuns) {
    try {
      const result = await listRuns(actor, { limit: 100 });
      runRows = result.data.map((run) => ({
        id: run.id,
        companyId: run.companyId,
        companyName: companyMap.get(run.companyId)?.name ?? run.companyId,
        periodId: run.periodId,
        periodMonth:
          periodOptions.find((period) => period.id === run.periodId)
            ?.periodMonth ?? run.periodId,
        runType: run.runType,
        status: run.status,
        version: run.version,
        employeeCount: run.employeeCount,
        totalGross: run.totalGross ? run.totalGross.toFixed(2) : null,
        totalNet: run.totalNet ? run.totalNet.toFixed(2) : null,
        createdAt: run.createdAt.toISOString(),
        paidAt: run.paidAt ? run.paidAt.toISOString() : null,
      }));
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  const periodColumns: DataTableColumn<PayrollPeriodOption>[] = [
    {
      key: "company",
      header: t("periods.columns.company"),
      type: "text",
      sortKey: "company",
      render: (period) => period.companyName,
    },
    {
      key: "periodMonth",
      header: t("periods.columns.periodMonth"),
      type: "code",
      sortKey: "periodMonth",
      render: (period) => periodMonthLabel(period.periodMonth, locale),
    },
    {
      key: "cutOffDate",
      header: t("periods.columns.cutOffDate"),
      type: "date",
      sortKey: "cutOffDate",
      render: (period) => formatDateOnly(period.cutOffDate, locale),
    },
    {
      key: "status",
      header: t("periods.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["OPEN", "CLOSED"] as const).map((value) => ({
          value,
          label: tp(`statuses.${value}`),
        })),
      },
      render: (period) => (
        <Badge variant={statusBadgeVariant(period.status)}>
          {tp(`statuses.${period.status}`)}
        </Badge>
      ),
    },
    {
      key: "closedAt",
      header: t("periods.columns.closedAt"),
      type: "datetime",
      sortKey: "closedAt",
      render: (period) => {
        const timezone = companyMap.get(period.companyId)?.timezone;
        return formatDateTime(period.closedAt, locale, timezone);
      },
    },
    {
      key: "actions",
      header: tCommon("actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (period) =>
        period.status === "OPEN" && canManagePeriods ? (
          <ClosePeriodDialog
            periodId={period.id}
            periodMonth={periodMonthLabel(period.periodMonth, locale)}
          />
        ) : (
          "—"
        ),
    },
  ];
  const runColumns: DataTableColumn<PayrollRunRow>[] = [
    {
      key: "period",
      header: t("runs.columns.period"),
      type: "code",
      sortKey: "periodMonth",
      render: (run) => periodMonthLabel(run.periodMonth, locale),
    },
    {
      key: "company",
      header: t("runs.columns.company"),
      type: "text",
      sortKey: "company",
      render: (run) => run.companyName,
    },
    {
      key: "runType",
      header: t("runs.columns.type"),
      type: "enum",
      sortKey: "runType",
      filter: {
        kind: "enum",
        options: (["REGULAR", "SPECIAL"] as const).map((value) => ({
          value,
          label: tp(`runTypes.${value}`),
        })),
      },
      render: (run) => tp(`runTypes.${run.runType}`),
    },
    {
      key: "status",
      header: t("runs.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          [
            "DRAFT",
            "CALCULATING",
            "REVIEW",
            "VERIFIED",
            "APPROVED",
            "FINALIZED",
            "PAID",
          ] as const
        ).map((value) => ({
          value,
          label: tp(`statuses.${value}`),
        })),
      },
      render: (run) => (
        <Badge variant={statusBadgeVariant(run.status)}>
          {tp(`statuses.${run.status}`)}
        </Badge>
      ),
    },
    {
      key: "version",
      header: t("runs.columns.version"),
      type: "number",
      sortKey: "version",
      align: "right",
      render: (run) => run.version,
    },
    {
      key: "employees",
      header: t("runs.columns.employees"),
      type: "number",
      sortKey: "employeeCount",
      align: "right",
      render: (run) => run.employeeCount ?? "—",
    },
    {
      key: "gross",
      header: t("runs.columns.gross"),
      type: "currency",
      sortKey: "totalGross",
      align: "right",
      masked: !canViewSalary,
      render: (run) => {
        const currency = companyMap.get(run.companyId)?.currency ?? "IDR";
        return formatRunMoney(run.totalGross, currency, locale, canViewSalary);
      },
    },
    {
      key: "net",
      header: t("runs.columns.net"),
      type: "currency",
      sortKey: "totalNet",
      align: "right",
      masked: !canViewSalary,
      render: (run) => {
        const currency = companyMap.get(run.companyId)?.currency ?? "IDR";
        return formatRunMoney(run.totalNet, currency, locale, canViewSalary);
      },
    },
    {
      key: "actions",
      header: tCommon("actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (run) => (
        <Button asChild size="sm" variant="outline">
          <Link href={`/payroll/runs/${run.id}` as Route}>
            {t("actions.viewRun")}
          </Link>
        </Button>
      ),
    },
  ];
  const periodQuery = parseTableQuery(query, periodColumns);
  const runQuery = parseTableQuery(query, runColumns);
  const filteredPeriods = filterAndSortTableRows(periodRows, {
    query: periodQuery,
    columns: periodColumns,
    getValue: (period, key) =>
      key === "company"
        ? period.companyName
        : key === "periodMonth"
          ? period.periodMonth
          : key === "cutOffDate"
            ? period.cutOffDate
            : key === "status"
              ? period.status
              : key === "closedAt"
                ? period.closedAt
                : null,
  });
  const filteredRuns = filterAndSortTableRows(runRows, {
    query: runQuery,
    columns: runColumns,
    getValue: (run, key) => {
      switch (key) {
        case "period":
          return `${run.periodMonth} ${periodMonthLabel(run.periodMonth, locale)}`;
        case "periodMonth":
          return run.periodMonth;
        case "company":
          return run.companyName;
        case "runType":
          return run.runType;
        case "status":
          return run.status;
        case "version":
          return run.version;
        case "employees":
        case "employeeCount":
          return run.employeeCount;
        case "gross":
        case "totalGross":
          return toNumberOrNull(run.totalGross);
        case "net":
        case "totalNet":
          return toNumberOrNull(run.totalNet);
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {canReadRuns && canReadPeriods ? (
        <RouteTabs
          tab={tab}
          ariaLabel={t("title")}
          tabs={[
            {
              value: "runs",
              label: t("tabs.runs"),
              href: "/payroll",
            },
            {
              value: "periods",
              label: t("tabs.periods"),
              href: "/payroll?tab=periods",
            },
          ]}
        />
      ) : null}
      {tab === "periods" && canReadPeriods ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <CardTitle>
                <h2 className="text-lg font-medium">{t("sections.periods")}</h2>
              </CardTitle>
              <CardDescription>{t("periods.description")}</CardDescription>
            </div>
            {canManagePeriods && companies.length > 0 ? (
              <OpenPeriodDialog companies={companies} />
            ) : null}
          </CardHeader>
          <CardContent>
            {periodRows.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("periods.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("periods.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={periodColumns}
                rows={filteredPeriods}
                rowKey={(period) => period.id}
                query={periodQuery}
                label={t("periods.description")}
                resultCount={filteredPeriods.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "runs" && canReadRuns ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <CardTitle>
                <h2 className="text-lg font-medium">{t("sections.runs")}</h2>
              </CardTitle>
              <CardDescription>{t("runs.description")}</CardDescription>
            </div>
            {canExecuteRuns ? (
              <CreateRunDialog periods={periodOptions} locale={locale} />
            ) : null}
          </CardHeader>
          <CardContent>
            {runRows.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("runs.empty")}</EmptyTitle>
                  <EmptyDescription>{t("runs.emptyHelper")}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={runColumns}
                rows={filteredRuns}
                rowKey={(run) => run.id}
                query={runQuery}
                label={t("runs.description")}
                resultCount={filteredRuns.length}
                rowHref={(run) => `/payroll/runs/${run.id}`}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
