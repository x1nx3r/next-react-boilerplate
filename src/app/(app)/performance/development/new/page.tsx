import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { DevelopmentPlanForm } from "@/components/performance/development-plan-form";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  getPerformanceSelfEmployee,
  listPerformanceEmployeeOptions,
  listPerformanceCycles,
} from "@/components/performance/queries";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listCompetencies } from "@/lib/performance/queries";

export default async function NewDevelopmentPlanPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.developmentplan.manage")) {
    redirect("/403");
  }
  const [tRaw, tAll, self, options, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations("common"),
    getPerformanceSelfEmployee(actor),
    listPerformanceEmployeeOptions(actor, { limit: 1000 }).catch(() => []),
    can(actor, "hris.performance.cycle.read")
      ? listPerformanceCycles(actor, { includeDraft: false }).catch(() => [])
      : Promise.resolve([]),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const employees = [
    ...(self ? [self] : []),
    ...options.filter((option) => !self || option.id !== self.id),
  ].sort((left, right) => left.label.localeCompare(right.label));
  const competencies =
    can(actor, "hris.competency.gap.read") ||
    can(actor, "hris.competency.framework.manage")
      ? await listCompetencies(actor, { limit: 100 })
          .then((page) => page.data)
          .catch(() => [])
      : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("development.createTitle")}
        description={t("development.createDescription")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/performance/development" as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <DevelopmentPlanForm
        mode="create"
        employees={employees}
        cycles={cycles}
        competencies={competencies}
      />
    </div>
  );
}
