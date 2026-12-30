import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon as ArrowLeft } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { EditEmployeeForm } from "@/components/people/edit-employee-form";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can, PermissionError } from "@/lib/identity/authorize";
import { getEmployee } from "@/lib/people/employee-queries";
import { employeeProfileFormDefaults } from "@/lib/people/ui-helpers";
import { DomainError } from "@/lib/platform/errors";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [actor, { id }] = await Promise.all([requireActor(), params]);
  if (!can(actor, "hris.employee.update")) {
    redirect("/403");
  }
  const [t, tDetail] = await Promise.all([
    getTranslations("people.edit"),
    getTranslations("people.detail"),
  ]);
  let detail;
  try {
    detail = await getEmployee(actor, id);
  } catch (error) {
    if (error instanceof PermissionError) redirect("/403");
    if (error instanceof DomainError) {
      if (error.code === "NOT_FOUND") notFound();
      if (
        error.code === "FORBIDDEN_SCOPE" ||
        error.code === "TENANT_SCOPE_VIOLATION"
      ) {
        redirect("/403");
      }
    }
    throw error;
  }
  const person = detail.person;
  const legalName =
    typeof person.legalName === "string" && person.legalName.trim().length > 0
      ? person.legalName
      : detail.employeeCode;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={`${legalName} · ${detail.employeeCode}`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/people/${detail.employeeId}` as Route}>
              <ArrowLeft />
              {tDetail("back")}
            </Link>
          </Button>
        }
      />
      <EditEmployeeForm
        employeeId={detail.employeeId}
        initialValues={employeeProfileFormDefaults(person)}
        maskedFields={detail.maskedFields}
      />
    </div>
  );
}
