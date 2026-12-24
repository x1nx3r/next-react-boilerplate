import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DownloadPayslipDocumentButton } from "@/components/payroll/download-payslip-document-button";
import {
  MASKED_VALUE,
  formatDateTime,
  formatMoney,
  parsePayslipDeductions,
  periodMonthLabel,
  statusBadgeVariant,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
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

export default async function PayrollPayslipDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [actor, routeParams] = await Promise.all([requireActor(), params]);
  if (!can(actor, "hris.payroll.payslip.read")) {
    redirect("/403");
  }
  let payslip: Awaited<ReturnType<typeof getPayslip>>;
  try {
    payslip = await getPayslip(actor, routeParams.id);
  } catch (error) {
    handlePayrollPageError(error);
  }
  const [t, tp, locale, employeeLabels, companyMap] = await Promise.all([
    getTranslations("payroll.payslips.detail"),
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
  const timezone = company?.timezone;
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
  const canDownloadDocument =
    !isMasked &&
    Boolean(payslip.documentId) &&
    can(actor, "hris.document.read");
  const printHref = `/payslips/${payslip.id}` as Route;
  const backHref = "/payroll/payslips" as Route;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title", {
          number: payslip.payslipNumber ?? payslip.id,
        })}
        description={t("description", {
          employee: employee
            ? `${employee.employeeCode} — ${employee.name}`
            : payslip.employeeId,
          period: periodLabel,
        })}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={backHref}>{t("back")}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={printHref}>{t("print")}</Link>
            </Button>
            {canDownloadDocument && payslip.documentId ? (
              <DownloadPayslipDocumentButton documentId={payslip.documentId} />
            ) : null}
          </>
        }
      />
      {isMasked ? (
        <p className="text-sm text-muted-foreground">{t("maskedNotice")}</p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-medium">{t("summaryTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("summaryDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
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
              <dt className="text-xs text-muted-foreground">
                {t("payslipNumber")}
              </dt>
              <dd>{payslip.payslipNumber ?? "—"}</dd>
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
              <dt className="text-xs text-muted-foreground">{t("gross")}</dt>
              <dd className="tabular-nums">
                {gross === null
                  ? MASKED_VALUE
                  : formatMoney(gross, currency, locale)}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("net")}</dt>
              <dd className="tabular-nums">
                {net === null
                  ? MASKED_VALUE
                  : formatMoney(net, currency, locale)}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("issuedAt")}</dt>
              <dd>
                {formatDateTime(
                  payslip.issuedAt ? payslip.issuedAt.toISOString() : null,
                  locale,
                  timezone,
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{t("paidAt")}</dt>
              <dd>
                {formatDateTime(
                  payslip.paidAt ? payslip.paidAt.toISOString() : null,
                  locale,
                  timezone,
                )}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-medium">{t("deductionsTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("deductionsDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          {deductions === null ? (
            <p className="text-sm text-muted-foreground">{t("maskedField")}</p>
          ) : deductions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("deductionsEmpty")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("component")}</TableHead>
                    <TableHead className="text-right">{t("amount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deductions.map((row) => (
                    <TableRow key={row.componentCode}>
                      <TableCell>{row.componentCode}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(row.amount, currency, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
