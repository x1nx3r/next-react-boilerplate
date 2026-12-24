import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  MASKED_VALUE,
  formatMoney,
  parsePayslipDeductions,
  periodMonthLabel,
  statusBadgeVariant,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import { PrintPayslipButton } from "@/components/payroll/print-payslip-button";
import {
  getPayrollCompanyMap,
  getPayrollEmployeeLabels,
} from "@/components/payroll/queries";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getPayslip } from "@/lib/payroll/payslips";

export default async function PrintablePayslipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  if (!can(actor, "hris.payroll.payslip.read")) {
    redirect("/403");
  }
  const { id } = await params;
  let payslip: Awaited<ReturnType<typeof getPayslip>>;
  try {
    payslip = await getPayslip(actor, id);
  } catch (error) {
    handlePayrollPageError(error);
  }
  const [t, tp, locale, employeeLabels, companyMap] = await Promise.all([
    getTranslations("payroll.payslips.print"),
    getTranslations("payroll") as unknown as Promise<
      (key: string, values?: Record<string, string | number>) => string
    >,
    getLocale(),
    getPayrollEmployeeLabels(actor, [payslip.employeeId]),
    getPayrollCompanyMap(actor),
  ]);
  const employee = employeeLabels.get(payslip.employeeId);
  const company = companyMap.get(payslip.run.companyId);
  const currency = company?.currency ?? "IDR";
  const periodLabel = periodMonthLabel(payslip.run.period.periodMonth, locale);
  const maskedFields = (payslip as unknown as { maskedFields?: string[] })
    .maskedFields;
  const isMasked =
    Boolean(maskedFields?.length) ||
    payslip.gross === null ||
    payslip.net === null;
  const deductions = isMasked
    ? null
    : parsePayslipDeductions(payslip.deductions);
  const gross = payslip.gross === null ? null : payslip.gross.toFixed(2);
  const net = payslip.net === null ? null : payslip.net.toFixed(2);
  const detailHref = `/payroll/payslips/${payslip.id}` as Route;
  return (
    <main className="mx-auto flex min-h-svh max-w-3xl flex-col gap-6 bg-background p-6 print:max-w-none print:p-0">
      <PageHeader
        title={t("title")}
        description={company?.name ?? payslip.run.companyId}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button asChild variant="outline" size="sm">
              <Link href={detailHref}>{t("back")}</Link>
            </Button>
            <PrintPayslipButton />
          </div>
        }
      />
      {isMasked ? (
        <p className="text-sm text-muted-foreground">{t("maskedNotice")}</p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-medium">
              {t("company")}: {company?.name ?? payslip.run.companyId}
            </h2>
          </CardTitle>
          <CardDescription>
            {periodLabel} · {payslip.payslipNumber ?? "—"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("employee")}</dt>
              <dd>
                {employee
                  ? `${employee.employeeCode} — ${employee.name}`
                  : payslip.employeeId}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("period")}</dt>
              <dd>{periodLabel}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("status")}</dt>
              <dd>
                <Badge variant={statusBadgeVariant(payslip.status)}>
                  {tp(`statuses.${payslip.status}`)}
                </Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">
                {t("payslipNumber")}
              </dt>
              <dd>{payslip.payslipNumber ?? "—"}</dd>
            </div>
          </dl>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("description")}</TableHead>
                  <TableHead className="text-right">{t("amount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">{t("gross")}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {gross === null
                      ? MASKED_VALUE
                      : formatMoney(gross, currency, locale)}
                  </TableCell>
                </TableRow>
                {deductions === null ? (
                  <TableRow>
                    <TableCell className="font-medium">
                      {t("deductions")}
                    </TableCell>
                    <TableCell className="text-right">{MASKED_VALUE}</TableCell>
                  </TableRow>
                ) : (
                  deductions.map((row) => (
                    <TableRow key={row.componentCode}>
                      <TableCell>{row.componentCode}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(row.amount, currency, locale)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
                <TableRow>
                  <TableCell className="font-medium">{t("net")}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {net === null
                      ? MASKED_VALUE
                      : formatMoney(net, currency, locale)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">{t("generatedNote")}</p>
        </CardContent>
      </Card>
    </main>
  );
}
