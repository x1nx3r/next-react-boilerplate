import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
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
import type { PayrollAdjustmentView } from "@/components/payroll/types";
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
import { listAdjustments } from "@/lib/payroll/adjustments";

export default async function PayrollAdjustmentsPage() {
  const actor = await requireActor();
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
            {adjustmentRows.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("adjustments.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("adjustments.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("adjustments.columns.run")}</TableHead>
                      <TableHead>{t("adjustments.columns.employee")}</TableHead>
                      <TableHead>{t("adjustments.columns.type")}</TableHead>
                      <TableHead className="text-right">
                        {t("adjustments.columns.amount")}
                      </TableHead>
                      <TableHead>{t("adjustments.columns.reason")}</TableHead>
                      <TableHead>{t("adjustments.columns.status")}</TableHead>
                      <TableHead>
                        {t("adjustments.columns.createdAt")}
                      </TableHead>
                      <TableHead>
                        {t("adjustments.columns.appliedAt")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {adjustmentRows.map((row) => {
                      const employee = employeeLabels.get(row.employeeId);
                      const run = runLabels.get(row.runId);
                      const currency = run
                        ? (companyMap.get(run.companyId)?.currency ?? "IDR")
                        : "IDR";
                      const timezone = run
                        ? companyMap.get(run.companyId)?.timezone
                        : undefined;
                      const runLabel = run
                        ? `${periodMonthLabel(run.periodMonth, locale)} · ${run.companyName}`
                        : row.runId;
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            {canReadRuns && run ? (
                              <Link
                                className="text-primary underline-offset-4 hover:underline"
                                href={`/payroll/runs/${run.id}` as Route}
                              >
                                {runLabel}
                              </Link>
                            ) : (
                              runLabel
                            )}
                          </TableCell>
                          <TableCell>
                            {employee
                              ? `${employee.employeeCode} — ${employee.name}`
                              : row.employeeId}
                          </TableCell>
                          <TableCell>
                            {tp(`adjustmentTypes.${row.adjustmentType}`)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.amount === null
                              ? MASKED_VALUE
                              : formatMoney(row.amount, currency, locale)}
                          </TableCell>
                          <TableCell className="max-w-xs truncate">
                            {row.reason}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusBadgeVariant(row.status)}>
                              {tp(`statuses.${row.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {formatDateTime(row.createdAt, locale, timezone)}
                          </TableCell>
                          <TableCell>
                            {formatDateTime(row.appliedAt, locale, timezone)}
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
    </div>
  );
}
