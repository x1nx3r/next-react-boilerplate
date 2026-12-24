import { getTranslations } from "next-intl/server";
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
import { MASKED_VALUE, formatDateOnly, formatMoney } from "./helpers";
import type { MonthlyValueView, PayrollEmployeeLabel } from "./types";

export async function MonthlyValueBlock({
  monthlyValue,
  employeeLabels,
  currency,
  locale,
}: {
  monthlyValue: MonthlyValueView;
  employeeLabels: Map<string, PayrollEmployeeLabel>;
  currency: string;
  locale: string;
}) {
  const t = await getTranslations("payroll.runs.monthly");
  const tStatuses = await getTranslations("payroll.monthlyization");
  const maskedRows = monthlyValue.rows.filter(
    (row) => row.amount === null,
  ).length;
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
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.employee")}</TableHead>
                  <TableHead>{t("columns.effectiveDate")}</TableHead>
                  <TableHead>{t("columns.method")}</TableHead>
                  <TableHead>{t("columns.components")}</TableHead>
                  <TableHead className="text-right">
                    {t("columns.total")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlyValue.rows.map((row) => {
                  const employee = employeeLabels.get(row.employeeId);
                  const methodKey = row.monthlyizationMethod;
                  return (
                    <TableRow key={`${row.companyId}-${row.employeeId}`}>
                      <TableCell>
                        {employee
                          ? `${employee.employeeCode} — ${employee.name}`
                          : row.employeeId}
                      </TableCell>
                      <TableCell>
                        {formatDateOnly(row.effectiveDate, locale)}
                      </TableCell>
                      <TableCell>
                        {methodKey === "MONTHLY" ||
                        methodKey === "ANNUAL_DIV_12" ||
                        methodKey === "ANNUAL"
                          ? tStatuses(methodKey)
                          : methodKey}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 text-xs">
                          {row.components.map((component) => (
                            <span key={component.componentCode}>
                              {component.componentCode}:{" "}
                              {component.amount === null
                                ? MASKED_VALUE
                                : formatMoney(
                                    component.amount,
                                    currency,
                                    locale,
                                  )}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.amount === null
                          ? MASKED_VALUE
                          : formatMoney(row.amount, currency, locale)}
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
  );
}
