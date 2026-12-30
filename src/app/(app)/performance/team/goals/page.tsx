import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  firstSearchParam,
  selectDefaultCycle,
} from "@/components/performance/helpers";
import {
  listPerformanceCycles,
  listPerformanceEmployeeOptions,
} from "@/components/performance/queries";
import { SetGoalsForm } from "@/components/performance/set-goals-form";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can, hasAny } from "@/lib/identity/authorize";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PerformanceSetGoalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (
    !can(actor, "hris.performance.cycle.read") ||
    !hasAny(actor, [
      "hris.performance.assessment.manager",
      "hris.performance.goal.manage",
    ]) ||
    !can(actor, "hris.performance.goal.manage")
  ) {
    redirect("/403");
  }
  const [tRaw, tAll, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations("common"),
    listPerformanceCycles(actor, { includeDraft: false }).catch(
      redirectPerformancePageError,
    ),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const requestedCycleId = firstSearchParam(params.cycleId);
  const selectedCycle = requestedCycleId
    ? cycles.find((cycle) => cycle.id === requestedCycleId)
    : selectDefaultCycle(cycles);
  if (!selectedCycle) {
    redirect("/performance/team");
  }
  const employeeOptions = await listPerformanceEmployeeOptions(actor, {
    companyId: selectedCycle.companyId,
    limit: 1000,
  });
  const requestedEmployeeId = firstSearchParam(params.employeeId);
  const fixedEmployee = requestedEmployeeId
    ? employeeOptions.find((employee) => employee.id === requestedEmployeeId)
    : undefined;
  if (requestedEmployeeId && !fixedEmployee) {
    redirect("/403");
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("goals.setTitle")}
        description={t("goals.setDescription")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link
              href={
                `/performance/team?cycleId=${encodeURIComponent(selectedCycle.id)}` as Route
              }
            >
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <SetGoalsForm
        cycleId={selectedCycle.id}
        ratingScale={selectedCycle.ratingScale}
        employees={employeeOptions}
        fixedEmployee={fixedEmployee}
      />
    </div>
  );
}
