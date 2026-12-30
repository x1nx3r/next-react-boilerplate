import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { LeaveRequestForm } from "@/components/attendance/leave-request-form";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  getOwnAttendanceContext,
  listOwnLeaveBalances,
  listOwnLeaveTypeOptions,
} from "@/components/attendance/queries";
import {
  normalizeLeaveHolidays,
  normalizeWorkingWeek,
} from "@/lib/attendance/leave-request-policy";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";

export default async function NewLeaveRequestPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.leave.request")) {
    redirect("/403");
  }
  const [t, context] = await Promise.all([
    getTranslations("me.leave.form"),
    getOwnAttendanceContext(actor),
  ]);
  const canManageTypes = can(actor, "hris.leave.policy.manage");
  if (!context) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={t("title")}
          description={t("description")}
          actions={
            <Button asChild variant="outline">
              <Link href={"/me/leave" as Route}>{t("back")}</Link>
            </Button>
          }
        />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noEmployeeTitle")}</EmptyTitle>
            <EmptyDescription>{t("noEmployeeHelper")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }
  const [leaveTypes, balances, workingWeekValue, holidaysValue] =
    await Promise.all([
      listOwnLeaveTypeOptions(actor),
      listOwnLeaveBalances(actor),
      getConfig<unknown>(
        actor.tenantId,
        context.companyId,
        "EMPLOYMENT",
        "working_week",
      ),
      getConfig<unknown>(
        actor.tenantId,
        context.companyId,
        "ATTENDANCE",
        "holidays",
      ),
    ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            {canManageTypes ? (
              <Button asChild variant="outline">
                <Link href={"/leave/types" as Route}>{t("manageTypes")}</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={"/me/leave" as Route}>{t("back")}</Link>
            </Button>
          </div>
        }
      />
      {leaveTypes.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noTypesTitle")}</EmptyTitle>
            <EmptyDescription>{t("noTypesHelper")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline" size="sm">
              <Link href={"/me/leave" as Route}>{t("back")}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <LeaveRequestForm
          leaveTypes={leaveTypes}
          balances={balances}
          workingWeek={normalizeWorkingWeek(workingWeekValue)}
          holidays={normalizeLeaveHolidays(holidaysValue)}
          today={context.today}
        />
      )}
    </div>
  );
}
