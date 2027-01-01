import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { PageSizeSelector } from "@/components/data-table/page-size-selector";
import { CompensationDialog } from "@/components/payroll/compensation-dialog";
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
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  listCompensations,
  type CompensationSortKey,
} from "@/lib/payroll/compensations";
import type { DataTableColumn } from "@/lib/table/columns";
import { parseTablePageSize } from "@/lib/table/pagination";
import {
  getTableDateRangeFilter,
  getTableListFilter,
  getTableNumberRangeFilter,
  hasActiveTableFilters,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_PAGE_SIZE = 50;

type CompensationRow = {
  id: string;
  employeeId: string;
  employeeLabel: string;
  companyName: string;
  currency: string;
  timezone?: string;
  effectiveDate: string;
  baseSalary: string | null;
  allowances: Array<{ code: string; amount: string }> | null;
  createdAt: string;
  masked: boolean;
};

function firstParam(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  const trimmed = candidate?.trim();
  return trimmed ? trimmed : null;
}

function rawList(value: string | string[] | undefined): string[] {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))].slice(
    0,
    50,
  );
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

function legacyCompensationsRedirect(params: SearchParams): string | null {
  const employeeId = firstParam(params.employeeId);
  const companyId = firstParam(params.companyId);
  if (!employeeId && !companyId) return null;
  const search = toSearchParams(params);
  search.delete("employeeId");
  search.delete("companyId");
  search.delete("cursor");
  if (employeeId && !search.has("f.employee")) {
    search.set("f.employee", employeeId);
  }
  if (companyId && !search.has("f.company")) {
    search.set("f.company", companyId);
  }
  const query = search.toString();
  return query ? `/payroll/compensations?${query}` : "/payroll/compensations";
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
  const legacyRedirect = legacyCompensationsRedirect(query);
  if (legacyRedirect) redirect(legacyRedirect as Route);
  const canManage = can(actor, "hris.payroll.compensation.manage");
  const canViewSalary = can(actor, "hris.salary.view", {
    tenantId: actor.tenantId,
  });
  const cursor = firstParam(query.cursor);
  const pageSize = parseTablePageSize(query.pageSize, DEFAULT_PAGE_SIZE);
  const [t, locale, companyMap, employeesResult] = await Promise.all([
    getTranslations("payroll.compensations"),
    getLocale(),
    getPayrollCompanyMap(actor),
    listPayrollCompensationEmployees(actor),
  ]);
  const employeeOptions = employeesResult.map((employee) => ({
    value: employee.id,
    label: employee.label,
  }));
  const knownEmployeeIds = new Set(
    employeeOptions.map((option) => option.value),
  );
  for (const value of rawList(query["f.employee"])) {
    if (!knownEmployeeIds.has(value)) {
      knownEmployeeIds.add(value);
      employeeOptions.push({ value, label: value });
    }
  }
  const companies = [...companyMap.values()].sort((left, right) =>
    left.code.localeCompare(right.code),
  );
  const columnBase: DataTableColumn<CompensationRow>[] = [
    {
      key: "employee",
      header: t("table.employee"),
      type: "reference",
      sortKey: "employee",
      filter: {
        kind: "reference",
        options: employeeOptions,
        searchable: true,
      },
      className: "font-medium",
      render: (row) => row.employeeLabel,
    },
    {
      key: "company",
      header: t("table.company"),
      type: "reference",
      sortKey: "company",
      filter: {
        kind: "reference",
        options: companies.map((company) => ({
          value: company.id,
          label: `${company.code} — ${company.name}`,
        })),
        searchable: true,
      },
      render: (row) => row.companyName,
    },
    {
      key: "effectiveDate",
      header: t("table.effectiveDate"),
      type: "date",
      sortKey: "effectiveDate",
      render: (row) => formatDateOnly(row.effectiveDate, locale),
    },
    {
      key: "baseSalary",
      header: t("table.baseSalary"),
      type: "currency",
      sortKey: "baseSalary",
      align: "right",
      masked: !canViewSalary,
      render: (row) =>
        row.masked || row.baseSalary === null
          ? MASKED_VALUE
          : formatMoney(row.baseSalary, row.currency, locale),
    },
    {
      key: "allowances",
      header: t("table.allowances"),
      type: "longText",
      sortKey: null,
      filter: false,
      masked: !canViewSalary,
      render: (row) =>
        row.masked ? (
          <Badge variant="secondary">{MASKED_VALUE}</Badge>
        ) : row.allowances && row.allowances.length > 0 ? (
          <div className="flex flex-col gap-1 text-xs">
            {row.allowances.map((allowance) => (
              <span key={allowance.code}>
                <span className="font-mono text-muted-foreground">
                  {allowance.code}
                </span>
                : {formatMoney(allowance.amount, row.currency, locale)}
              </span>
            ))}
          </div>
        ) : (
          "—"
        ),
    },
    {
      key: "createdAt",
      header: t("table.createdAt"),
      type: "datetime",
      sortKey: "createdAt",
      render: (row) => formatDateTime(row.createdAt, locale, row.timezone),
    },
  ];
  const tableQuery = parseTableQuery(query, columnBase);
  const employeeIds = [...getTableListFilter(tableQuery, "employee")];
  const companyIds = [...getTableListFilter(tableQuery, "company")];
  const effectiveDate = getTableDateRangeFilter(tableQuery, "effectiveDate");
  const createdAt = getTableDateRangeFilter(tableQuery, "createdAt");
  const baseSalary = getTableNumberRangeFilter(tableQuery, "baseSalary");
  const sort = tableQuery.sort
    ? {
        key: tableQuery.sort.key as CompensationSortKey,
        direction: tableQuery.sort.direction,
      }
    : undefined;
  let result: Awaited<ReturnType<typeof listCompensations>>;
  try {
    result = await listCompensations(actor, {
      employeeIds: employeeIds.length > 0 ? employeeIds : undefined,
      companyIds: companyIds.length > 0 ? companyIds : undefined,
      effectiveDateFrom: effectiveDate?.from,
      effectiveDateTo: effectiveDate?.to,
      createdAtFrom: createdAt?.from,
      createdAtTo: createdAt?.to,
      baseSalaryMin: baseSalary?.min,
      baseSalaryMax: baseSalary?.max,
      sort,
      limit: pageSize,
      cursor: cursor ?? undefined,
    });
  } catch (error) {
    handlePayrollPageError(error);
  }
  const rows = result.data;
  const employeeLabelMap = new Map(
    employeesResult.map((employee) => [employee.id, employee.label]),
  );
  const employeeCompanyMap = new Map(
    employeesResult.map((employee) => [employee.id, employee.companyId]),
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
  const anyMasked = rows.some((row) => {
    const maskedFields = (row as { maskedFields?: string[] }).maskedFields;
    return Boolean(maskedFields && maskedFields.length > 0);
  });
  const viewRows: CompensationRow[] = rows.map((row) => {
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
  const hasTableControl =
    hasActiveTableFilters(tableQuery) || tableQuery.sort !== null;
  const baseQuery = toSearchParams(query);
  baseQuery.delete("cursor");
  baseQuery.delete("history");
  function compensationHref(targetCursor: string | null): Route {
    const search = new URLSearchParams(baseQuery);
    if (targetCursor) search.set("cursor", targetCursor);
    const params = search.toString();
    return (
      params ? `/payroll/compensations?${params}` : "/payroll/compensations"
    ) as Route;
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canManage ? <CompensationDialog employees={employeesResult} /> : null
        }
      />
      {anyMasked ? (
        <p className="text-sm text-muted-foreground">{t("maskedHint")}</p>
      ) : null}
      {viewRows.length === 0 && !hasTableControl ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage && employeesResult.length > 0 ? (
            <EmptyContent>
              <CompensationDialog employees={employeesResult} />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DataTable
          columns={columnBase}
          rows={viewRows}
          rowKey={(row) => row.id}
          query={tableQuery}
          label={t("title")}
          resultCount={viewRows.length}
        />
      )}
      {viewRows.length > 0 || cursor || result.nextCursor ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSizeSelector
            pageSize={pageSize}
            defaultPageSize={DEFAULT_PAGE_SIZE}
            basePath="/payroll/compensations"
            baseSearch={baseQuery.toString()}
          />
          <div className="flex items-center gap-2">
            {cursor ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={compensationHref(null)}>
                  {t("pagination.first")}
                </Link>
              </Button>
            ) : null}
            {result.nextCursor ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={compensationHref(result.nextCursor)}>
                  {t("pagination.next")}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
