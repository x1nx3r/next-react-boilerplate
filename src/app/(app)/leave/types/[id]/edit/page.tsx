import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import { PageHeader } from "@/components/common/page-header";
import { LeaveTypeForm } from "@/components/attendance/leave-type-form";
import type { LeaveTypeView } from "@/components/attendance/types";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getLeaveType } from "@/lib/attendance/leave-types";
import { listMasterValues } from "@/lib/people/org-queries";
import { DomainError } from "@/lib/platform/errors";

export default async function EditLeaveTypePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.policy.manage")) {
    redirect("/403");
  }
  const { id } = await params;
  let row;
  try {
    row = await getLeaveType(actor, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") notFound();
    throw error;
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
  const policy =
    row.expiryPolicy &&
    typeof row.expiryPolicy === "object" &&
    !Array.isArray(row.expiryPolicy)
      ? (row.expiryPolicy as Record<string, unknown>)
      : {};
  const leaveType: LeaveTypeView = {
    id: row.id,
    code: row.code,
    name: row.name,
    unit: row.unit as LeaveTypeView["unit"],
    paid: row.paid,
    accrualMethod: row.accrualMethod as LeaveTypeView["accrualMethod"],
    annualQuota: row.annualQuota === null ? null : String(row.annualQuota),
    carryForwardCap:
      row.carryForwardCap === null ? null : String(row.carryForwardCap),
    expiryCarryForwardPct:
      typeof policy.carryForwardPct === "number"
        ? String(policy.carryForwardPct)
        : null,
    expiryMonthDay: typeof policy.expiry === "string" ? policy.expiry : null,
    attachmentOverDays:
      typeof policy.attachmentRequiredOverDays === "number"
        ? String(policy.attachmentRequiredOverDays)
        : null,
    requiresAttachment: row.requiresAttachment,
    payrollImpact: row.payrollImpact,
    eligibleEmploymentTypes: row.eligibleEmploymentTypes,
    active: row.active,
  };
  const employmentTypes = masters.map((value) => ({
    code: value.code,
    name: value.name,
  }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("editTitle")}
        description={leaveType.name}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/leave/types" as Route}>
              <ArrowLeftIcon />
              {tAll("back")}
            </Link>
          </Button>
        }
      />
      <LeaveTypeForm
        mode="edit"
        leaveType={leaveType}
        employmentTypes={employmentTypes}
      />
    </div>
  );
}
