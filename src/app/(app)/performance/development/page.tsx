import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import {
  CloseDevelopmentPlanDialog,
  SubmitPlanDialog,
} from "@/components/performance/development-dialogs";
import type { TranslateFn } from "@/components/performance/helpers";
import { parseDevelopmentPlanItems } from "@/components/performance/helpers";
import {
  getPerformanceSelfEmployee,
  listPerformanceEmployeeLabels,
  listPerformanceEmployeeOptions,
  listPerformanceCycles,
} from "@/components/performance/queries";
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
import { listDevelopmentPlans } from "@/lib/performance/queries";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceDevelopmentPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, params] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.developmentplan.manage")) {
    redirect("/403");
  }
  const [tRaw, tAllRaw, self, options, cycles, plansPage] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    getPerformanceSelfEmployee(actor),
    listPerformanceEmployeeOptions(actor, { limit: 1000 }).catch(() => []),
    can(actor, "hris.performance.cycle.read")
      ? listPerformanceCycles(actor, { includeDraft: false }).catch(() => [])
      : Promise.resolve([]),
    listDevelopmentPlans(actor, { limit: 100 }).catch(
      redirectPerformancePageError,
    ),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const plans = plansPage.data;
  const employees = [
    ...(self ? [self] : []),
    ...options.filter((option) => !self || option.id !== self.id),
  ].sort((left, right) => left.label.localeCompare(right.label));
  const extraLabels = await listPerformanceEmployeeLabels(
    actor,
    plans.map((plan) => plan.employeeId),
  );
  const employeeLabels = new Map<string, string>(Object.entries(extraLabels));
  for (const employee of employees)
    employeeLabels.set(employee.id, employee.label);
  const cycleName = new Map(cycles.map((cycle) => [cycle.id, cycle.name]));
  const labelFor = (employeeId: string) =>
    employeeLabels.get(employeeId) ?? "—";
  const columns: DataTableColumn<(typeof plans)[number]>[] = [
    {
      key: "employee",
      header: t("cycles.employee"),
      type: "text",
      sortKey: "employee",
      className: "font-medium",
      render: (plan) => labelFor(plan.employeeId),
    },
    {
      key: "status",
      header: t("development.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["DRAFT", "ACTIVE", "COMPLETED", "CLOSED"] as const).map(
          (value) => ({
            value,
            label: t(`enums.planStatus.${value}`),
          }),
        ),
      },
      render: (plan) => {
        const pendingApproval =
          plan.status === "DRAFT" && Boolean(plan.workflowInstanceId);
        return (
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant="secondary">
              {t(`enums.planStatus.${plan.status}`)}
            </Badge>
            {pendingApproval ? (
              <Badge variant="outline">
                {t("development.pendingApproval")}
              </Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "items",
      header: t("development.items"),
      type: "longText",
      sortKey: null,
      className: "max-w-md",
      render: (plan) => {
        const items = parseDevelopmentPlanItems(plan.items);
        return (
          <ul className="flex flex-col gap-1">
            {items.map((item, index) => (
              <li key={`${plan.id}-item-${index}`}>
                <span className="font-medium">{item.action}</span>
                {" · "}
                {item.type}
                {item.targetDate ? ` · ${item.targetDate}` : ""}
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      key: "cycle",
      header: t("development.cycle"),
      type: "text",
      sortKey: "cycle",
      render: (plan) =>
        plan.cycleId ? (cycleName.get(plan.cycleId) ?? "—") : "—",
    },
    {
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (plan) => {
        const canEdit = plan.status === "DRAFT";
        const canSubmit = plan.status === "DRAFT";
        const canClose =
          plan.status === "ACTIVE" || plan.status === "COMPLETED";
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
                <Link
                  href={`/performance/development/${plan.id}/edit` as Route}
                >
                  {tAll("common.edit")}
                </Link>
              </Button>
            ) : null}
            {canSubmit ? <SubmitPlanDialog plan={plan} /> : null}
            {canClose ? <CloseDevelopmentPlanDialog plan={plan} /> : null}
          </div>
        );
      },
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const filteredPlans = filterAndSortTableRows(plans, {
    query: tableQuery,
    columns,
    getValue: (plan, key) => {
      switch (key) {
        case "employee":
          return labelFor(plan.employeeId);
        case "status":
          return plan.status;
        case "items":
          return parseDevelopmentPlanItems(plan.items)
            .map(
              (item) =>
                `${item.action} ${item.type} ${item.targetDate ?? ""} ${item.successMeasure}`,
            )
            .join(" ");
        case "cycle":
          return plan.cycleId ? (cycleName.get(plan.cycleId) ?? "—") : "—";
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("development.title")}
        description={t("development.description")}
        actions={
          employees.length > 0 ? (
            <Button asChild size="sm">
              <Link href={"/performance/development/new" as Route}>
                <PlusIcon />
                {t("development.create")}
              </Link>
            </Button>
          ) : null
        }
      />
      {plans.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("development.empty")}</EmptyTitle>
            <EmptyDescription>{t("development.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {employees.length > 0 ? (
            <EmptyContent>
              <Button asChild size="sm">
                <Link href={"/performance/development/new" as Route}>
                  <PlusIcon />
                  {t("development.create")}
                </Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredPlans}
          rowKey={(plan) => plan.id}
          query={tableQuery}
          label={t("development.title")}
          resultCount={filteredPlans.length}
        />
      )}
    </div>
  );
}
