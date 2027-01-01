import type { Route } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { formatMoney } from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import { SalaryComponentDialog } from "@/components/payroll/salary-component-dialog";
import { SalaryComponentStatusButton } from "@/components/payroll/salary-component-status-button";
import type { SalaryComponentView } from "@/components/payroll/types";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listSalaryComponents } from "@/lib/payroll/salary-components";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, toSearchParams } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function legacyComponentsRedirect(params: SearchParams): string | null {
  if (params.status === undefined) return null;
  const raw = params.status;
  const candidate = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  const search = toSearchParams(params);
  search.delete("status");
  if (!search.has("f.status")) {
    if (candidate === "active") search.set("f.status", "ACTIVE");
    else if (candidate === "archived") search.set("f.status", "ARCHIVED");
  }
  search.delete("cursor");
  search.delete("history");
  const query = search.toString();
  return query ? `/payroll/components?${query}` : "/payroll/components";
}

export default async function PayrollComponentsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.payroll.component.read")) {
    redirect("/403");
  }
  const legacyRedirect = legacyComponentsRedirect(query);
  if (legacyRedirect) redirect(legacyRedirect as Route);
  const canManage = can(actor, "hris.payroll.component.manage");
  const [t, tAll, locale] = await Promise.all([
    getTranslations("payroll.components"),
    getTranslations(),
    getLocale(),
  ]);
  let components: SalaryComponentView[] = [];
  try {
    const result = await listSalaryComponents(actor, {
      limit: 200,
    });
    components = result.data.map((component) => ({
      id: component.id,
      code: component.code,
      name: component.name,
      type: component.type as SalaryComponentView["type"],
      taxable: component.taxable,
      defaultAmount:
        component.defaultAmount === null
          ? null
          : component.defaultAmount.toFixed(2),
      bpjsCategory: component.bpjsCategory,
      pph21Flag: component.pph21Flag,
      status: component.status as SalaryComponentView["status"],
    }));
  } catch (error) {
    handlePayrollPageError(error);
  }
  const mappingText = (component: SalaryComponentView): string => {
    const parts: string[] = [];
    if (component.pph21Flag) parts.push("PPh 21");
    if (
      component.bpjsCategory === "KESEHATAN" ||
      component.bpjsCategory === "JHT" ||
      component.bpjsCategory === "JP"
    ) {
      parts.push(t(`bpjsCategories.${component.bpjsCategory}`));
    }
    return parts.join(" ");
  };
  const columns: DataTableColumn<SalaryComponentView>[] = [
    {
      key: "code",
      header: t("table.code"),
      type: "code",
      sortKey: "code",
      className: "font-mono text-xs",
      render: (component) => component.code,
    },
    {
      key: "name",
      header: t("table.name"),
      type: "text",
      sortKey: "name",
      className: "font-medium",
      render: (component) => component.name,
    },
    {
      key: "type",
      header: t("table.type"),
      type: "enum",
      sortKey: "type",
      filter: {
        kind: "enum",
        options: (["EARNING", "DEDUCTION", "EMPLOYER_COST"] as const).map(
          (value) => ({
            value,
            label: t(`types.${value}`),
          }),
        ),
      },
      render: (component) => (
        <Badge variant="outline">{t(`types.${component.type}`)}</Badge>
      ),
    },
    {
      key: "taxable",
      header: t("table.taxable"),
      type: "boolean",
      sortKey: "taxable",
      render: (component) => (
        <span className="text-sm">
          {component.taxable ? t("yes") : t("no")}
        </span>
      ),
    },
    {
      key: "defaultAmount",
      header: t("table.defaultAmount"),
      type: "currency",
      sortKey: "defaultAmount",
      align: "right",
      render: (component) =>
        component.defaultAmount === null
          ? "—"
          : formatMoney(component.defaultAmount, "IDR", locale),
    },
    {
      key: "mapping",
      header: t("table.mapping"),
      type: "text",
      sortKey: null,
      render: (component) => {
        const mapping = mappingText(component);
        if (mapping) {
          return (
            <div className="flex flex-wrap gap-1">
              {component.pph21Flag ? (
                <Badge variant="secondary">PPh 21</Badge>
              ) : null}
              {component.bpjsCategory === "KESEHATAN" ||
              component.bpjsCategory === "JHT" ||
              component.bpjsCategory === "JP" ? (
                <Badge variant="secondary">
                  {t(`bpjsCategories.${component.bpjsCategory}`)}
                </Badge>
              ) : null}
            </div>
          );
        }
        return "—";
      },
    },
    {
      key: "status",
      header: t("table.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["ACTIVE", "ARCHIVED"] as const).map((value) => ({
          value,
          label: t(`statuses.${value}`),
        })),
      },
      render: (component) => (
        <Badge
          variant={component.status === "ACTIVE" ? "default" : "secondary"}
        >
          {t(`statuses.${component.status}`)}
        </Badge>
      ),
    },
  ];
  if (canManage) {
    columns.push({
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (component) => (
        <div className="flex flex-wrap justify-end gap-2">
          <SalaryComponentDialog mode="edit" component={component} />
          <SalaryComponentStatusButton component={component} />
        </div>
      ),
    });
  }
  const tableQuery = parseTableQuery(query, columns);
  const filteredComponents = filterAndSortTableRows(components, {
    query: tableQuery,
    columns,
    getValue: (component, key) => {
      switch (key) {
        case "code":
          return component.code;
        case "name":
          return component.name;
        case "type":
          return component.type;
        case "taxable":
          return component.taxable;
        case "defaultAmount":
          return component.defaultAmount === null
            ? null
            : Number(component.defaultAmount);
        case "mapping":
          return mappingText(component);
        case "status":
          return component.status;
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
        actions={canManage ? <SalaryComponentDialog mode="create" /> : null}
      />
      {components.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage ? (
            <EmptyContent>
              <SalaryComponentDialog mode="create" />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredComponents}
          rowKey={(component) => component.id}
          query={tableQuery}
          label={t("title")}
          resultCount={filteredComponents.length}
        />
      )}
    </div>
  );
}
