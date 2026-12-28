import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { CompensationDialog } from "@/components/payroll/compensation-dialog";
import { CompensationFilters } from "@/components/payroll/compensation-filters";
import {
  MASKED_VALUE,
  formatDateOnly,
  formatDateTime,
  formatMoney,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import {
  getPayrollCompanyMap,
  getPayrollEmployeeLabels,
  listPayrollCompensationEmployees,
} from "@/components/payroll/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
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
import { listCompensations } from "@/lib/payroll/compensations";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : null;
}

function parseAllowances(
  value: unknown,
): Array<{ code: string; amount: string }> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .map(([code, amount]) => ({
      code,
      amount:
        typeof amount === "string" || typeof amount === "number"
          ? String(amount)
          : "",
    }))
    .filter((row) => row.amount.length > 0)
    .sort((left, right) => left.code.localeCompare(right.code));
}

function compensationHref(params: {
  employeeId: string | null;
  companyId: string | null;
  cursor: string | null;
}): Route {
  const search = new URLSearchParams();
  if (params.employeeId) search.set("employeeId", params.employeeId);
  if (params.companyId) search.set("companyId", params.companyId);
  if (params.cursor) search.set("cursor", params.cursor);
  const query = search.toString();
  return (
    query ? `/payroll/compensations?${query}` : "/payroll/compensations"
  ) as Route;
}

export default async function PayrollCompensationsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.payroll.compensation.read")) {
    redirect("/403");
  }
  const canManage = can(actor, "hris.payroll.compensation.manage");
  const employeeId = firstParam(query.employeeId);
  const companyId = firstParam(query.companyId);
  const cursor = firstParam(query.cursor);
  const [t, locale, companyMap, employeeOptions] = await Promise.all([
    getTranslations("payroll.compensations"),
    getLocale(),
    getPayrollCompanyMap(actor),
    listPayrollCompensationEmployees(actor),
  ]);
  let result: Awaited<ReturnType<typeof listCompensations>>;
  try {
    result = await listCompensations(actor, {
      employeeId: employeeId ?? undefined,
      companyId: companyId ?? undefined,
      limit: 50,
      cursor: cursor ?? undefined,
    });
  } catch (error) {
    handlePayrollPageError(error);
  }
  const rows = result.data;
  const employeeLabelMap = new Map(
    employeeOptions.map((employee) => [employee.id, employee.label]),
  );
  const employeeCompanyMap = new Map(
    employeeOptions.map((employee) => [employee.id, employee.companyId]),
  );
  const missingEmployeeIds = [
    ...new Set(
      rows
        .map((row) => row.employeeId)
        .filter((id) => !employeeLabelMap.has(id)),
    ),
  ];
  if (missingEmployeeIds.length > 0) {
    try {
      const extra = await getPayrollEmployeeLabels(actor, missingEmployeeIds);
      for (const [id, label] of Object.entries(extra)) {
        employeeLabelMap.set(id, `${label.employeeCode} — ${label.name}`);
      }
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  const companies = [...companyMap.values()].sort((left, right) =>
    left.code.localeCompare(right.code),
  );
  const anyMasked = rows.some((row) => {
    const maskedFields = (row as { maskedFields?: string[] }).maskedFields;
    return Boolean(maskedFields && maskedFields.length > 0);
  });
  const viewRows = rows.map((row) => {
    const companyIdForRow = employeeCompanyMap.get(row.employeeId) ?? null;
    const company = companyIdForRow
      ? companyMap.get(companyIdForRow)
      : undefined;
    const maskedFields = (row as { maskedFields?: string[] }).maskedFields;
    const masked = Boolean(maskedFields && maskedFields.length > 0);
    return {
      id: row.id,
      employeeId: row.employeeId,
      employeeLabel: employeeLabelMap.get(row.employeeId) ?? row.employeeId,
      companyName: company?.name ?? "—",
      currency: company?.currency ?? "IDR",
      timezone: company?.timezone,
      effectiveDate: row.effectiveDate.toISOString().slice(0, 10),
      baseSalary: row.baseSalary === null ? null : row.baseSalary.toFixed(2),
      allowances: masked ? null : parseAllowances(row.allowances),
      createdAt: row.createdAt.toISOString(),
      masked,
    };
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canManage ? <CompensationDialog employees={employeeOptions} /> : null
        }
      />
      <CompensationFilters
        employees={employeeOptions.map((employee) => ({
          id: employee.id,
          label: employee.label,
        }))}
        companies={companies.map((company) => ({
          id: company.id,
          code: company.code,
          name: company.name,
        }))}
        employeeId={employeeId}
        companyId={companyId}
      />
      {anyMasked ? (
        <p className="text-sm text-muted-foreground">{t("maskedHint")}</p>
      ) : null}
      {viewRows.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage && employeeOptions.length > 0 ? (
            <EmptyContent>
              <CompensationDialog employees={employeeOptions} />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.employee")}</TableHead>
                <TableHead>{t("table.company")}</TableHead>
                <TableHead>{t("table.effectiveDate")}</TableHead>
                <TableHead className="text-right">
                  {t("table.baseSalary")}
                </TableHead>
                <TableHead>{t("table.allowances")}</TableHead>
                <TableHead>{t("table.createdAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {viewRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {row.employeeLabel}
                  </TableCell>
                  <TableCell className="text-sm">{row.companyName}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatDateOnly(row.effectiveDate, locale)}
                  </TableCell>
                  <TableCell className="text-right text-sm whitespace-nowrap tabular-nums">
                    {row.masked || row.baseSalary === null
                      ? MASKED_VALUE
                      : formatMoney(row.baseSalary, row.currency, locale)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.masked ? (
                      <Badge variant="secondary">{MASKED_VALUE}</Badge>
                    ) : row.allowances && row.allowances.length > 0 ? (
                      <div className="flex flex-col gap-1 text-xs">
                        {row.allowances.map((allowance) => (
                          <span key={allowance.code}>
                            <span className="font-mono text-muted-foreground">
                              {allowance.code}
                            </span>
                            :{" "}
                            {formatMoney(
                              allowance.amount,
                              row.currency,
                              locale,
                            )}
                          </span>
                        ))}
                      </div>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatDateTime(row.createdAt, locale, row.timezone)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {cursor || result.nextCursor ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {cursor ? (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={compensationHref({
                    employeeId,
                    companyId,
                    cursor: null,
                  })}
                >
                  {t("pagination.first")}
                </Link>
              </Button>
            ) : null}
          </div>
          {result.nextCursor ? (
            <Button variant="outline" size="sm" asChild>
              <Link
                href={compensationHref({
                  employeeId,
                  companyId,
                  cursor: result.nextCursor,
                })}
              >
                {t("pagination.next")}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
