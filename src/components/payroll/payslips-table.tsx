import { getLocale, getTranslations } from "next-intl/server";
import type { Route } from "next";
import Link from "next/link";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export async function PayslipsTable({
  rows,
  emptyHelper,
  showCompany = true,
}: {
  rows: PayslipTableRow[];
  emptyHelper?: string;
  showCompany?: boolean;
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
  return (
    <div className="flex flex-col gap-3">
      {maskedCount > 0 ? (
        <p className="text-sm text-muted-foreground">{t("maskedNotice")}</p>
      ) : null}
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => {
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
                  <dd className="text-foreground tabular-nums">{grossText}</dd>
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
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.number")}</TableHead>
              <TableHead>{t("columns.employee")}</TableHead>
              <TableHead>{t("columns.period")}</TableHead>
              {showCompany ? (
                <TableHead>{t("columns.company")}</TableHead>
              ) : null}
              <TableHead>{t("columns.status")}</TableHead>
              <TableHead className="text-right">{t("columns.gross")}</TableHead>
              <TableHead className="text-right">{t("columns.net")}</TableHead>
              <TableHead className="text-right">
                {t("columns.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <ClickableTableRow
                key={row.id}
                href={`/payroll/payslips/${row.id}`}
              >
                <TableCell>{row.payslipNumber ?? "—"}</TableCell>
                <TableCell>{row.employeeLabel}</TableCell>
                <TableCell>
                  {periodMonthLabel(row.periodMonth, locale)}
                </TableCell>
                {showCompany ? <TableCell>{row.companyName}</TableCell> : null}
                <TableCell>
                  <Badge variant={statusBadgeVariant(row.status)}>
                    {tStatuses(row.status)}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.gross === null
                    ? MASKED_VALUE
                    : formatMoney(row.gross, row.currency, locale)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.net === null
                    ? MASKED_VALUE
                    : formatMoney(row.net, row.currency, locale)}
                </TableCell>
                <TableCell className="text-right">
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
                </TableCell>
              </ClickableTableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
