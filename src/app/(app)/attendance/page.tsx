import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AttendanceArchiveButton } from "@/components/attendance/archive-dialogs";
import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import {
  attendanceDayKey,
  formatShiftRange,
  parseAttendanceTab,
} from "@/components/attendance/helpers";
import {
  listAttendanceCompanies,
  listAttendanceEmployees,
  listAttendanceOrgUnits,
} from "@/components/attendance/queries";
import { ScheduleDialog } from "@/components/attendance/schedule-dialog";
import { ShiftDialog } from "@/components/attendance/shift-dialog";
import { SiteDialog } from "@/components/attendance/site-dialog";
import type { AttendanceTab } from "@/components/attendance/types";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { listSchedules, listShifts, listSites } from "@/lib/attendance/queries";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.attendance.read")) {
    redirect("/403");
  }
  const tab = parseAttendanceTab(params.tab);
  const canManageSites = can(actor, "hris.attendance.site.manage");
  const canManageSchedules = can(actor, "hris.attendance.schedule.manage");
  const t = await getTranslations("attendance");
  const tabs: { value: AttendanceTab; label: string }[] = [
    { value: "sites", label: t("tabs.sites") },
    { value: "shifts", label: t("tabs.shifts") },
    { value: "schedules", label: t("tabs.schedules") },
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={"/attendance/days" as Route}>
                {t("daysPage.title")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={"/attendance/corrections" as Route}>
                {t("correctionsPage.title")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={"/attendance/exceptions" as Route}>
                {t("exceptionsPage.title")}
              </Link>
            </Button>
          </div>
        }
      />
      <AttendanceTabs tab={tab} tabs={tabs} />
      {tab === "sites" ? <SitesTab canManageSites={canManageSites} /> : null}
      {tab === "shifts" ? (
        <ShiftsTab canManageSchedules={canManageSchedules} />
      ) : null}
      {tab === "schedules" ? (
        <SchedulesTab canManageSchedules={canManageSchedules} />
      ) : null}
    </div>
  );
}

async function SitesTab({ canManageSites }: { canManageSites: boolean }) {
  const actor = await requireActor();
  const [t, tAll, companies, sites] = await Promise.all([
    getTranslations("attendance"),
    getTranslations(),
    listAttendanceCompanies(actor),
    listSites(actor),
  ]);
  const companyLabelById = new Map(
    companies.map((company) => [company.id, company.name]),
  );
  return (
    <div className="flex flex-col gap-4">
      {sites.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("sites.empty")}</EmptyTitle>
            <EmptyDescription>{t("sites.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManageSites ? (
            <EmptyContent>
              <SiteDialog mode="create" companies={companies} />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <>
          {canManageSites ? (
            <div className="flex justify-end">
              <SiteDialog mode="create" companies={companies} />
            </div>
          ) : null}
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sites.columns.name")}</TableHead>
                  <TableHead>{t("sites.columns.company")}</TableHead>
                  <TableHead>{t("sites.columns.address")}</TableHead>
                  <TableHead>{t("sites.columns.timezone")}</TableHead>
                  <TableHead>{t("sites.columns.geofence")}</TableHead>
                  <TableHead>{t("sites.columns.status")}</TableHead>
                  {canManageSites ? (
                    <TableHead className="text-right">
                      {tAll("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sites.map((site) => (
                  <TableRow key={site.id}>
                    <TableCell className="font-medium">{site.name}</TableCell>
                    <TableCell className="text-sm">
                      {companyLabelById.get(site.companyId) ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-sm">
                      {site.address ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">{site.timezone}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {site.latitude !== null && site.longitude !== null
                        ? `${site.latitude.toFixed(5)}, ${site.longitude.toFixed(5)} · ${site.radiusM} m`
                        : t("sites.noGeofence")}
                    </TableCell>
                    <TableCell>
                      <Badge variant={site.active ? "default" : "secondary"}>
                        {site.active
                          ? t("statuses.active")
                          : t("statuses.archived")}
                      </Badge>
                    </TableCell>
                    {canManageSites ? (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <SiteDialog
                            key={site.id}
                            mode="edit"
                            site={site}
                            companies={companies}
                          />
                          {site.active ? (
                            <AttendanceArchiveButton
                              target={{
                                kind: "site",
                                id: site.id,
                                name: site.name,
                              }}
                            />
                          ) : null}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

async function ShiftsTab({
  canManageSchedules,
}: {
  canManageSchedules: boolean;
}) {
  const actor = await requireActor();
  const [t, tAll, companies, shifts] = await Promise.all([
    getTranslations("attendance"),
    getTranslations(),
    listAttendanceCompanies(actor),
    listShifts(actor),
  ]);
  const companyLabelById = new Map(
    companies.map((company) => [company.id, company.name]),
  );
  return (
    <div className="flex flex-col gap-4">
      {shifts.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("shifts.empty")}</EmptyTitle>
            <EmptyDescription>{t("shifts.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManageSchedules ? (
            <EmptyContent>
              <ShiftDialog mode="create" companies={companies} />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <>
          {canManageSchedules ? (
            <div className="flex justify-end">
              <ShiftDialog mode="create" companies={companies} />
            </div>
          ) : null}
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("shifts.columns.code")}</TableHead>
                  <TableHead>{t("shifts.columns.name")}</TableHead>
                  <TableHead>{t("shifts.columns.company")}</TableHead>
                  <TableHead>{t("shifts.columns.time")}</TableHead>
                  <TableHead>{t("shifts.columns.break")}</TableHead>
                  <TableHead>{t("shifts.columns.lateTolerance")}</TableHead>
                  <TableHead>{t("shifts.columns.status")}</TableHead>
                  {canManageSchedules ? (
                    <TableHead className="text-right">
                      {tAll("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shifts.map((shift) => (
                  <TableRow key={shift.id}>
                    <TableCell className="font-mono text-xs">
                      {shift.code}
                    </TableCell>
                    <TableCell className="font-medium">{shift.name}</TableCell>
                    <TableCell className="text-sm">
                      {shift.companyId
                        ? (companyLabelById.get(shift.companyId) ?? "—")
                        : "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatShiftRange(shift)}
                      {shift.crossesMidnight
                        ? ` (${t("shifts.crossesMidnight")})`
                        : ""}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {t("shifts.minutesValue", { count: shift.breakMinutes })}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {t("shifts.minutesValue", {
                        count: shift.lateToleranceMinutes,
                      })}
                    </TableCell>
                    <TableCell>
                      <Badge variant={shift.active ? "default" : "secondary"}>
                        {shift.active
                          ? t("statuses.active")
                          : t("statuses.archived")}
                      </Badge>
                    </TableCell>
                    {canManageSchedules ? (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <ShiftDialog
                            key={shift.id}
                            mode="edit"
                            shift={shift}
                            companies={companies}
                          />
                          {shift.active ? (
                            <AttendanceArchiveButton
                              target={{
                                kind: "shift",
                                id: shift.id,
                                name: shift.name,
                              }}
                            />
                          ) : null}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

async function SchedulesTab({
  canManageSchedules,
}: {
  canManageSchedules: boolean;
}) {
  const actor = await requireActor();
  const [t, tAll, tDays, schedules, companies, employees, orgUnits, shifts] =
    await Promise.all([
      getTranslations("attendance"),
      getTranslations(),
      getTranslations("attendance.days"),
      listSchedules(actor),
      listAttendanceCompanies(actor),
      listAttendanceEmployees(actor),
      listAttendanceOrgUnits(actor),
      listShifts(actor),
    ]);
  const employeeLabelById = new Map(
    employees.map((employee) => [employee.id, employee.label]),
  );
  const companyLabelById = new Map(
    companies.map((company) => [
      company.id,
      `${company.code} — ${company.name}`,
    ]),
  );
  const shiftLabelById = new Map(
    shifts.map((shift) => [shift.id, `${shift.code} — ${shift.name}`]),
  );
  function scheduleScopeLabel(schedule: (typeof schedules)[number]) {
    if (schedule.scopeType === "EMPLOYEE" && schedule.employeeId) {
      return employeeLabelById.get(schedule.employeeId) ?? "—";
    }
    if (schedule.scopeType === "ORG_UNIT") {
      return schedule.orgUnits.length > 0
        ? schedule.orgUnits.map((unit) => unit.name).join(", ")
        : "—";
    }
    return t("schedules.companyWide");
  }
  return (
    <div className="flex flex-col gap-4">
      {schedules.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("schedules.empty")}</EmptyTitle>
            <EmptyDescription>{t("schedules.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManageSchedules ? (
            <EmptyContent>
              <ScheduleDialog
                mode="create"
                companies={companies}
                employees={employees}
                orgUnits={orgUnits}
                shifts={shifts}
              />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <>
          {canManageSchedules ? (
            <div className="flex justify-end">
              <ScheduleDialog
                mode="create"
                companies={companies}
                employees={employees}
                orgUnits={orgUnits}
                shifts={shifts}
              />
            </div>
          ) : null}
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("schedules.columns.company")}</TableHead>
                  <TableHead>{t("schedules.columns.appliesTo")}</TableHead>
                  <TableHead>{t("schedules.columns.scope")}</TableHead>
                  <TableHead>{t("schedules.columns.shift")}</TableHead>
                  <TableHead>{t("schedules.columns.effectiveFrom")}</TableHead>
                  <TableHead>{t("schedules.columns.effectiveTo")}</TableHead>
                  <TableHead>{t("schedules.columns.workDays")}</TableHead>
                  <TableHead>{t("schedules.columns.status")}</TableHead>
                  {canManageSchedules ? (
                    <TableHead className="text-right">
                      {tAll("common.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => (
                  <TableRow key={schedule.id}>
                    <TableCell className="text-sm">
                      {companyLabelById.get(schedule.companyId) ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-xs text-sm font-medium">
                      {scheduleScopeLabel(schedule)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`schedules.scopes.${schedule.scopeType}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {schedule.shiftId
                        ? (shiftLabelById.get(schedule.shiftId) ?? "—")
                        : "—"}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {schedule.effectiveFrom}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {schedule.effectiveTo ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {schedule.workDays
                        .map((day) => tDays(attendanceDayKey(day)))
                        .join(", ")}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={schedule.active ? "default" : "secondary"}
                      >
                        {schedule.active
                          ? t("statuses.active")
                          : t("statuses.archived")}
                      </Badge>
                    </TableCell>
                    {canManageSchedules ? (
                      <TableCell className="text-right">
                        <ScheduleDialog
                          key={schedule.id}
                          mode="change"
                          schedule={schedule}
                          companies={companies}
                          employees={employees}
                          orgUnits={orgUnits}
                          shifts={shifts}
                        />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
