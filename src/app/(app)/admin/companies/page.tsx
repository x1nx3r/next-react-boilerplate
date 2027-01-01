import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { CompanyFormDialog } from "@/components/admin/company-form-dialog";
import { CompanyStatusButton } from "@/components/admin/company-status-button";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listAdminCompanies } from "@/lib/platform/companies";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

type CompanyRow = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  currency: string;
  status: string;
  employeeCount: number;
  orgUnitCount: number;
};

export default async function AdminCompaniesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.config.manage")) {
    redirect("/403");
  }
  const [companies, t] = await Promise.all([
    listAdminCompanies(actor),
    getTranslations("admin.companies"),
  ]);
  const rows: CompanyRow[] = companies.map((company) => ({
    id: company.id,
    code: company.code,
    name: company.name,
    timezone: company.timezone,
    currency: company.currency,
    status: company.status,
    employeeCount: company._count.employees,
    orgUnitCount: company._count.organizationUnits,
  }));
  const activeCount = rows.filter((row) => row.status === "ACTIVE").length;
  const columns: DataTableColumn<CompanyRow>[] = [
    {
      key: "code",
      header: t("columns.code"),
      type: "code",
      sortKey: "code",
      render: (row) => (
        <span className="font-mono text-xs font-medium">{row.code}</span>
      ),
    },
    {
      key: "name",
      header: t("columns.name"),
      type: "text",
      sortKey: "name",
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: "timezone",
      header: t("columns.timezone"),
      type: "text",
      sortKey: "timezone",
      render: (row) => (
        <span className="text-sm text-muted-foreground">{row.timezone}</span>
      ),
    },
    {
      key: "currency",
      header: t("columns.currency"),
      type: "code",
      sortKey: "currency",
      render: (row) => (
        <span className="font-mono text-xs">{row.currency}</span>
      ),
    },
    {
      key: "status",
      header: t("columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: [
          { value: "ACTIVE", label: t("statuses.ACTIVE") },
          { value: "INACTIVE", label: t("statuses.INACTIVE") },
        ],
      },
      render: (row) => (
        <Badge variant={row.status === "ACTIVE" ? "default" : "outline"}>
          {t(`statuses.${row.status === "ACTIVE" ? "ACTIVE" : "INACTIVE"}`)}
        </Badge>
      ),
    },
    {
      key: "employees",
      header: t("columns.employees"),
      type: "number",
      sortKey: "employees",
      align: "right",
      render: (row) => row.employeeCount,
    },
    {
      key: "orgUnits",
      header: t("columns.orgUnits"),
      type: "number",
      sortKey: "orgUnits",
      align: "right",
      render: (row) => row.orgUnitCount,
    },
    {
      key: "actions",
      header: t("columns.actions"),
      type: "actions",
      sortKey: null,
      filter: false,
      align: "right",
      render: (row) => {
        const isLastActive = row.status === "ACTIVE" && activeCount <= 1;
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <CompanyFormDialog mode="edit" company={row} />
            <CompanyStatusButton company={row} disabled={isLastActive} />
          </div>
        );
      },
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const visibleRows = filterAndSortTableRows(rows, {
    query: tableQuery,
    columns,
    getValue: (row, key) => {
      switch (key) {
        case "code":
          return row.code;
        case "name":
          return row.name;
        case "timezone":
          return row.timezone;
        case "currency":
          return row.currency;
        case "status":
          return row.status;
        case "employees":
          return row.employeeCount;
        case "orgUnits":
          return row.orgUnitCount;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<CompanyFormDialog mode="create" />}
      />
      <DataTable
        columns={columns}
        rows={visibleRows}
        rowKey={(row) => row.id}
        query={tableQuery}
        label={t("title")}
        resultCount={visibleRows.length}
        emptyState={t("empty")}
      />
    </div>
  );
}
