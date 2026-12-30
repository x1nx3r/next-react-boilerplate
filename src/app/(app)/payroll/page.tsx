import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listPeriods } from "@/lib/payroll/periods";
import { listRuns } from "@/lib/payroll/runs";

type SearchParams = Record<string, string | string[] | undefined>;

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
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("periods.columns.company")}</TableHead>
                      <TableHead>{t("periods.columns.periodMonth")}</TableHead>
                      <TableHead>{t("periods.columns.cutOffDate")}</TableHead>
                      <TableHead>{t("periods.columns.status")}</TableHead>
                      <TableHead>{t("periods.columns.closedAt")}</TableHead>
                      <TableHead className="text-right">
                        {tCommon("actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {periodRows.map((period) => {
                      const timezone = companyMap.get(
                        period.companyId,
                      )?.timezone;
                      return (
                        <TableRow key={period.id}>
                          <TableCell>{period.companyName}</TableCell>
                          <TableCell>
                            {periodMonthLabel(period.periodMonth, locale)}
                          </TableCell>
                          <TableCell>
                            {formatDateOnly(period.cutOffDate, locale)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusBadgeVariant(period.status)}>
                              {tp(`statuses.${period.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {formatDateTime(period.closedAt, locale, timezone)}
                          </TableCell>
                          <TableCell className="text-right">
                            {period.status === "OPEN" && canManagePeriods ? (
                              <ClosePeriodDialog
                                periodId={period.id}
                                periodMonth={periodMonthLabel(
                                  period.periodMonth,
                                  locale,
                                )}
                              />
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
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
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("runs.columns.period")}</TableHead>
                      <TableHead>{t("runs.columns.company")}</TableHead>
                      <TableHead>{t("runs.columns.type")}</TableHead>
                      <TableHead>{t("runs.columns.status")}</TableHead>
                      <TableHead>{t("runs.columns.version")}</TableHead>
                      <TableHead>{t("runs.columns.employees")}</TableHead>
                      <TableHead className="text-right">
                        {t("runs.columns.gross")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("runs.columns.net")}
                      </TableHead>
                      <TableHead className="text-right">
                        {tCommon("actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {runRows.map((run) => {
                      const currency =
                        companyMap.get(run.companyId)?.currency ?? "IDR";
                      return (
                        <ClickableTableRow
                          key={run.id}
                          href={`/payroll/runs/${run.id}`}
                        >
                          <TableCell>
                            {periodMonthLabel(run.periodMonth, locale)}
                          </TableCell>
                          <TableCell>{run.companyName}</TableCell>
                          <TableCell>{tp(`runTypes.${run.runType}`)}</TableCell>
                          <TableCell>
                            <Badge variant={statusBadgeVariant(run.status)}>
                              {tp(`statuses.${run.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>{run.version}</TableCell>
                          <TableCell>{run.employeeCount ?? "—"}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRunMoney(
                              run.totalGross,
                              currency,
                              locale,
                              canViewSalary,
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRunMoney(
                              run.totalNet,
                              currency,
                              locale,
                              canViewSalary,
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button asChild size="sm" variant="outline">
                              <Link href={`/payroll/runs/${run.id}` as Route}>
                                {t("actions.viewRun")}
                              </Link>
                            </Button>
                          </TableCell>
                        </ClickableTableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
