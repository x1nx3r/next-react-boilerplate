import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon as ArrowLeft } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { CreateEmployeeForm } from "@/components/people/create-employee-form";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  getOrgTree,
  listMasterValues,
  listPositions,
} from "@/lib/people/org-queries";
import { flattenOrgTreeOptions } from "@/lib/people/ui-helpers";

export default async function NewEmployeePage() {
  const actor = await requireActor();
  if (!can(actor, "hris.employee.create")) {
    redirect("/403");
  }
  const canReadOrg = can(actor, "hris.org.read");
  const canReadMasters = can(actor, "hris.master.read");
  const canReadPositions = can(actor, "hris.position.read");
  const [t, masters, orgTree, positions] = await Promise.all([
    getTranslations("people.create"),
    canReadMasters
      ? listMasterValues(actor, { type: "EMPLOYMENT_TYPE", active: true })
      : Promise.resolve([]),
    canReadOrg ? getOrgTree(actor) : Promise.resolve([]),
    canReadPositions
      ? listPositions(actor, { status: "ACTIVE" })
      : Promise.resolve([]),
  ]);
  const orgUnits = flattenOrgTreeOptions(orgTree);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/people" as Route}>
              <ArrowLeft />
              {t("back")}
            </Link>
          </Button>
        }
      />
      <CreateEmployeeForm
        employmentTypes={masters.map((master) => ({
          id: master.id,
          name: master.name,
          code: master.code,
        }))}
        orgUnits={orgUnits}
        positions={positions.map((position) => ({
          id: position.positionId,
          title: position.title,
          orgUnitId: position.orgUnitId,
        }))}
      />
    </div>
  );
}
