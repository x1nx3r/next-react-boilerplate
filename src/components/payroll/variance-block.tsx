import { getTranslations } from "next-intl/server";
import type { Route } from "next";
import Link from "next/link";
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
import {
  MASKED_VALUE,
  formatMoney,
  formatPercentPoints,
  formatThreshold,
} from "./helpers";
import type {
  PayrollEmployeeLabel,
  VarianceRowView,
  VarianceView,
} from "./types";

function rowIsMasked(row: VarianceRowView): boolean {
  return (
    row.current === null &&
    row.previous === null &&
    row.delta === null &&
    row.deltaPct === null &&
    row.flagged === null
  );
}

export async function VarianceBlock({
  variance,
  employeeLabels,
  currency,
  locale,
}: {
  variance: VarianceView;
  employeeLabels: Map<string, PayrollEmployeeLabel>;
  currency: string;
  locale: string;
}) {
  const t = await getTranslations("payroll.runs.variance");
  const maskedCount = variance.rows.filter(rowIsMasked).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>
          {variance.previousRunId ? t("description") : t("noPrevious")}{" "}
          {t("threshold", {
            threshold: formatThreshold(variance.threshold, locale),
          })}
        </CardDescription>
        {variance.previousRunId ? (
          <Link
            className="text-sm text-primary underline-offset-4 hover:underline"
            href={`/payroll/runs/${variance.previousRunId}` as Route}
          >
            {t("previousRun")}
          </Link>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {maskedCount > 0 && variance.rows.length > 0 ? (
          <p className="text-sm text-muted-foreground">{t("masked")}</p>
        ) : null}
        {variance.rows.length === 0 ? (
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
                  <TableHead>{t("columns.component")}</TableHead>
                  <TableHead className="text-right">
                    {t("columns.current")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("columns.previous")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("columns.delta")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("columns.deltaPct")}
                  </TableHead>
                  <TableHead>{t("columns.flag")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variance.rows.map((row) => {
                  const masked = rowIsMasked(row);
                  const employee = employeeLabels.get(row.employeeId);
                  return (
                    <TableRow key={`${row.employeeId}-${row.componentCode}`}>
                      <TableCell>
                        {employee
                          ? `${employee.employeeCode} — ${employee.name}`
                          : row.employeeId}
                      </TableCell>
                      <TableCell>{row.componentCode}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {masked
                          ? MASKED_VALUE
                          : formatMoney(row.current, currency, locale)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {masked
                          ? MASKED_VALUE
                          : formatMoney(row.previous, currency, locale)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {masked
                          ? MASKED_VALUE
                          : formatMoney(row.delta, currency, locale)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {masked
                          ? MASKED_VALUE
                          : row.deltaPct === null
                            ? "—"
                            : formatPercentPoints(row.deltaPct, locale)}
                      </TableCell>
                      <TableCell>
                        {masked ? (
                          MASKED_VALUE
                        ) : row.flagged ? (
                          <Badge variant="destructive">{t("flagged")}</Badge>
                        ) : (
                          <Badge variant="secondary">{t("clear")}</Badge>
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
  );
}
