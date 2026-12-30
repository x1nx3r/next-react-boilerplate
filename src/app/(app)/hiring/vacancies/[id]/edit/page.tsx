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
import { redirectHiringPageError } from "@/lib/hiring/ui-page";
import { getVacancy } from "@/lib/hiring/vacancy-queries";

export default async function EditVacancyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [actor, { id }] = await Promise.all([requireActor(), params]);
  if (!can(actor, "hris.hiring.vacancy.edit")) {
    redirect("/403");
  }
  const vacancy = await getVacancy(actor, id).catch(redirectHiringPageError);
  if (vacancy.status === "CLOSED" || vacancy.status === "ARCHIVED") {
    redirect(`/hiring/vacancies/${vacancy.vacancyId}` as Route);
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
        title={t("vacancies.editTitle")}
        description={vacancy.title}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/hiring/vacancies/${vacancy.vacancyId}` as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <VacancyForm
        mode="edit"
        vacancy={vacancy}
        options={{ companies, positions, orgUnits, employmentTypes, employees }}
        defaultPipeline={defaultPipeline}
      />
    </div>
  );
}
