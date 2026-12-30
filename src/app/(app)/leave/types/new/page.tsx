import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { LeaveTypeForm } from "@/components/attendance/leave-type-form";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listMasterValues } from "@/lib/people/org-queries";

export default async function NewLeaveTypePage() {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.policy.manage")) {
    redirect("/403");
  }
  const [t, tAll, masters] = await Promise.all([
    getTranslations("attendance.leaveTypes"),
    getTranslations("common"),
    can(actor, "hris.master.read")
      ? listMasterValues(actor, {
          type: "EMPLOYMENT_TYPE",
          active: true,
        }).catch(() => [])
      : Promise.resolve([]),
  ]);
  const employmentTypes = masters.map((value) => ({
    code: value.code,
    name: value.name,
  }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("createTitle")}
        description={t("createDescription")}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/leave/types" as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <LeaveTypeForm mode="create" employmentTypes={employmentTypes} />
    </div>
  );
}
