import { getLocale, getTranslations } from "next-intl/server";
import type { Route } from "next";
import Link from "next/link";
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
      <div className="overflow-x-auto rounded-lg border">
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
              <TableRow key={row.id}>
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
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
