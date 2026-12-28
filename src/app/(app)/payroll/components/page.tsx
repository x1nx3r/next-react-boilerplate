import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  formatMoney,
  parseSalaryComponentStatusFilter,
  type SalaryComponentStatusFilter,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import { SalaryComponentDialog } from "@/components/payroll/salary-component-dialog";
import { SalaryComponentStatusButton } from "@/components/payroll/salary-component-status-button";
import type { SalaryComponentView } from "@/components/payroll/types";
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
import { listSalaryComponents } from "@/lib/payroll/salary-components";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUS_FILTERS: SalaryComponentStatusFilter[] = [
  "ACTIVE",
  "ARCHIVED",
  "ALL",
];

function filterHref(status: SalaryComponentStatusFilter): Route {
  if (status === "ACTIVE") return "/payroll/components" as Route;
  if (status === "ARCHIVED")
    return "/payroll/components?status=archived" as Route;
  return "/payroll/components?status=all" as Route;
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
  const canManage = can(actor, "hris.payroll.component.manage");
  const statusFilter = parseSalaryComponentStatusFilter(query.status);
  const [t, tAll, locale] = await Promise.all([
    getTranslations("payroll.components"),
    getTranslations(),
    getLocale(),
  ]);
  let components: SalaryComponentView[] = [];
  try {
    const result = await listSalaryComponents(actor, {
      status: statusFilter === "ALL" ? undefined : statusFilter,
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
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={canManage ? <SalaryComponentDialog mode="create" /> : null}
      />
      <div
        role="group"
        className="flex flex-wrap gap-2"
        aria-label={t("filterStatus")}
      >
        {STATUS_FILTERS.map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? "outline" : "ghost"}
            size="sm"
            asChild
          >
            <Link
              href={filterHref(status)}
              aria-current={statusFilter === status ? "page" : undefined}
            >
              {status === "ALL" ? tAll("common.all") : t(`statuses.${status}`)}
            </Link>
          </Button>
        ))}
      </div>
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
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.code")}</TableHead>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead>{t("table.type")}</TableHead>
                <TableHead>{t("table.taxable")}</TableHead>
                <TableHead className="text-right">
                  {t("table.defaultAmount")}
                </TableHead>
                <TableHead>{t("table.mapping")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                {canManage ? (
                  <TableHead className="text-right">
                    {tAll("common.actions")}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {components.map((component) => (
                <TableRow key={component.id}>
                  <TableCell className="font-mono text-xs">
                    {component.code}
                  </TableCell>
                  <TableCell className="font-medium">
                    {component.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {t(`types.${component.type}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {component.taxable ? t("yes") : t("no")}
                  </TableCell>
                  <TableCell className="text-right text-sm whitespace-nowrap tabular-nums">
                    {component.defaultAmount === null
                      ? "—"
                      : formatMoney(component.defaultAmount, "IDR", locale)}
                  </TableCell>
                  <TableCell>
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
                      {!component.pph21Flag &&
                      component.bpjsCategory !== "KESEHATAN" &&
                      component.bpjsCategory !== "JHT" &&
                      component.bpjsCategory !== "JP"
                        ? "—"
                        : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        component.status === "ACTIVE" ? "default" : "secondary"
                      }
                    >
                      {t(`statuses.${component.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <SalaryComponentDialog
                          mode="edit"
                          component={component}
                        />
                        <SalaryComponentStatusButton component={component} />
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
