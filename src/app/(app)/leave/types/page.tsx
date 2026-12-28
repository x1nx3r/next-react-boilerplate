import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { LeaveTypeDialog } from "@/components/attendance/leave-type-dialog";
import { LeaveTypeStatusButton } from "@/components/attendance/leave-type-status-button";
import type { LeaveTypeView } from "@/components/attendance/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { listLeaveTypes } from "@/lib/attendance/leave-types";
import { listMasterValues } from "@/lib/people/org-queries";

type SearchParams = Record<string, string | string[] | undefined>;
type StatusFilter = "ACTIVE" | "ARCHIVED" | "ALL";

function parseStatusFilter(value: string | string[] | undefined): StatusFilter {
  const candidate = Array.isArray(value) ? value[0] : value;
  const normalized = candidate?.trim().toUpperCase();
  return normalized === "ARCHIVED" || normalized === "ALL"
    ? normalized
    : "ACTIVE";
}

function filterHref(status: StatusFilter): Route {
  if (status === "ACTIVE") return "/leave/types" as Route;
  if (status === "ARCHIVED") return "/leave/types?status=archived" as Route;
  return "/leave/types?status=all" as Route;
}

export default async function LeaveTypesPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, query] = await Promise.all([
    requireActor(),
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  const canManage = can(actor, "hris.leave.policy.manage");
  if (!canManage && !can(actor, "hris.leave.read")) {
    redirect("/403");
  }
  const statusFilter = parseStatusFilter(query.status);
  const [t, tAll, list, masterValues] = await Promise.all([
    getTranslations("attendance.leaveTypes"),
    getTranslations(),
    listLeaveTypes(actor, {
      active: statusFilter === "ALL" ? undefined : statusFilter === "ACTIVE",
      limit: 200,
    }),
    can(actor, "hris.master.read")
      ? listMasterValues(actor, {
          type: "EMPLOYMENT_TYPE",
          active: true,
        }).catch(() => [])
      : Promise.resolve([]),
  ]);
  const employmentTypes = masterValues.map((value) => ({
    code: value.code,
    name: value.name,
  }));
  const leaveTypes: LeaveTypeView[] = list.data.map((row) => {
    const policy =
      row.expiryPolicy &&
      typeof row.expiryPolicy === "object" &&
      !Array.isArray(row.expiryPolicy)
        ? (row.expiryPolicy as Record<string, unknown>)
        : {};
    return {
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
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={"/attendance/settings?tab=leave" as Route}>
                  {tAll("attendance.policy.tabs.leave")}
                </Link>
              </Button>
              <LeaveTypeDialog
                mode="create"
                employmentTypes={employmentTypes}
              />
            </div>
          ) : null
        }
      />
      <div
        role="group"
        className="flex flex-wrap gap-2"
        aria-label={t("filterStatus")}
      >
        {(
          [
            ["ACTIVE", t("statuses.ACTIVE")],
            ["ARCHIVED", t("statuses.ARCHIVED")],
            ["ALL", tAll("common.all")],
          ] as Array<[StatusFilter, string]>
        ).map(([status, label]) => (
          <Button
            key={status}
            variant={statusFilter === status ? "outline" : "ghost"}
            size="sm"
            asChild
          >
            <Link
              href={filterHref(status)}
              aria-current={statusFilter === status ? "page" : undefined}
            >
              {label}
            </Link>
          </Button>
        ))}
      </div>
      {leaveTypes.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage ? (
            <EmptyContent>
              <LeaveTypeDialog
                mode="create"
                employmentTypes={employmentTypes}
              />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.code")}</TableHead>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead>{t("table.unit")}</TableHead>
                <TableHead>{t("table.accrualMethod")}</TableHead>
                <TableHead className="text-right">
                  {t("table.annualQuota")}
                </TableHead>
                <TableHead className="text-right">
                  {t("table.carryForwardCap")}
                </TableHead>
                <TableHead>{t("table.attachment")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                {canManage ? (
                  <TableHead className="text-right">
                    {tAll("common.actions")}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaveTypes.map((leaveType) => (
                <TableRow key={leaveType.id}>
                  <TableCell className="font-mono text-xs">
                    {leaveType.code}
                  </TableCell>
                  <TableCell className="font-medium">
                    {leaveType.name}
                  </TableCell>
                  <TableCell className="text-sm">
                    {t(`units.${leaveType.unit}`)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {t(`accrualMethods.${leaveType.accrualMethod}`)}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {leaveType.annualQuota ?? "—"}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {leaveType.carryForwardCap ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {leaveType.requiresAttachment ? t("yes") : t("no")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={leaveType.active ? "default" : "secondary"}>
                      {leaveType.active
                        ? t("statuses.ACTIVE")
                        : t("statuses.ARCHIVED")}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <LeaveTypeDialog
                          mode="edit"
                          leaveType={leaveType}
                          employmentTypes={employmentTypes}
                        />
                        <LeaveTypeStatusButton leaveType={leaveType} />
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
