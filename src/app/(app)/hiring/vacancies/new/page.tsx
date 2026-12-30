import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { VacancyForm } from "@/components/hiring/vacancy-form";
import {
  listHiringCompanies,
  listHiringDefaultPipeline,
  listHiringEmployees,
  listHiringEmploymentTypes,
  listHiringOrgUnits,
  listHiringPositions,
} from "@/components/hiring/queries";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

export default async function NewVacancyPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.hiring.vacancy.edit")) {
    redirect("/403");
  }
  const [
    t,
    tAll,
    companies,
    positions,
    orgUnits,
    employmentTypes,
    employees,
    defaultPipeline,
  ] = await Promise.all([
    getTranslations("hiring"),
    getTranslations("common"),
    listHiringCompanies(actor),
    listHiringPositions(actor),
    listHiringOrgUnits(actor),
    listHiringEmploymentTypes(actor),
    listHiringEmployees(actor),
    listHiringDefaultPipeline(actor),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("vacancies.createTitle")}
        description={t("vacancies.createDescription")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/hiring/vacancies" as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <VacancyForm
        mode="create"
        options={{ companies, positions, orgUnits, employmentTypes, employees }}
        defaultPipeline={defaultPipeline}
      />
    </div>
  );
}
