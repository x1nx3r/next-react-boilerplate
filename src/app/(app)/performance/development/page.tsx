import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import {
  CloseDevelopmentPlanDialog,
  DevelopmentPlanDialog,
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
import { listCompetencies } from "@/lib/performance/queries";
import { listDevelopmentPlans } from "@/lib/performance/queries";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";

export default async function PerformanceDevelopmentPage() {
  const actor = await requireActor();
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
  const competencies =
    can(actor, "hris.competency.gap.read") ||
    can(actor, "hris.competency.framework.manage")
      ? await listCompetencies(actor, { limit: 100 })
          .then((page) => page.data)
          .catch(() => [])
      : [];
  const cycleName = new Map(cycles.map((cycle) => [cycle.id, cycle.name]));
  const labelFor = (employeeId: string) =>
    employeeLabels.get(employeeId) ?? employeeId;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("development.title")}
        description={t("development.description")}
        actions={
          employees.length > 0 ? (
            <DevelopmentPlanDialog
              mode="create"
              employees={employees}
              cycles={cycles}
              competencies={competencies}
            />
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
              <DevelopmentPlanDialog
                mode="create"
                employees={employees}
                cycles={cycles}
                competencies={competencies}
              />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("cycles.employee")}</TableHead>
                <TableHead>{t("development.status")}</TableHead>
                <TableHead>{t("development.items")}</TableHead>
                <TableHead>{t("development.cycle")}</TableHead>
                <TableHead className="text-right">
                  {tAll("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => {
                const items = parseDevelopmentPlanItems(plan.items);
                const pendingApproval =
                  plan.status === "DRAFT" && Boolean(plan.workflowInstanceId);
                const canEdit = plan.status === "DRAFT";
                const canSubmit = plan.status === "DRAFT";
                const canClose =
                  plan.status === "ACTIVE" || plan.status === "COMPLETED";
                return (
                  <TableRow key={plan.id}>
                    <TableCell className="font-medium">
                      {labelFor(plan.employeeId)}
                    </TableCell>
                    <TableCell className="text-sm">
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
                    </TableCell>
                    <TableCell className="max-w-md text-sm">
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
                    </TableCell>
                    <TableCell className="text-sm">
                      {plan.cycleId
                        ? (cycleName.get(plan.cycleId) ?? plan.cycleId)
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canEdit ? (
                          <DevelopmentPlanDialog
                            mode="edit"
                            plan={plan}
                            employees={employees}
                            cycles={cycles}
                            competencies={competencies}
                          />
                        ) : null}
                        {canSubmit ? <SubmitPlanDialog plan={plan} /> : null}
                        {canClose ? (
                          <CloseDevelopmentPlanDialog plan={plan} />
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
