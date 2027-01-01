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
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listSchedules, listShifts, listSites } from "@/lib/attendance/queries";
import type {
  ScheduleView,
  ShiftView,
  SiteView,
} from "@/lib/attendance/serialize";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  filterAndSortTableRows,
  type InMemoryCellValue,
} from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

const ACTIVE_FILTER_OPTIONS = (
  t: (key: "statuses.active" | "statuses.archived") => string,
) => [
  { value: "ACTIVE", label: t("statuses.active") },
  { value: "ARCHIVED", label: t("statuses.archived") },
];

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
      {tab === "sites" ? (
        <SitesTab canManageSites={canManageSites} params={params} />
      ) : null}
      {tab === "shifts" ? (
        <ShiftsTab canManageSchedules={canManageSchedules} params={params} />
      ) : null}
      {tab === "schedules" ? (
        <SchedulesTab canManageSchedules={canManageSchedules} params={params} />
      ) : null}
    </div>
  );
}

async function SitesTab({
  canManageSites,
  params,
}: {
  canManageSites: boolean;
  params: SearchParams;
}) {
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
  const companyOptions = companies.map((company) => ({
    value: company.id,
    label: `${company.code} · ${company.name}`,
  }));
  const columns: DataTableColumn<SiteView>[] = [
    {
      key: "name",
      header: t("sites.columns.name"),
      type: "text",
      sortKey: "name",
      render: (site) => <span className="font-medium">{site.name}</span>,
    },
    {
      key: "company",
      header: t("sites.columns.company"),
      type: "reference",
      sortKey: "companyName",
      filter:
        companyOptions.length > 0
          ? { kind: "reference", options: companyOptions }
          : false,
      render: (site) => (
        <span className="text-sm">
          {companyLabelById.get(site.companyId) ?? "—"}
        </span>
      ),
    },
    {
      key: "address",
      header: t("sites.columns.address"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs",
      render: (site) => (
        <span className="truncate text-sm">{site.address ?? "—"}</span>
      ),
    },
    {
      key: "timezone",
      header: t("sites.columns.timezone"),
      type: "text",
      sortKey: "timezone",
      render: (site) => <span className="text-sm">{site.timezone}</span>,
    },
    {
      key: "geofence",
      header: t("sites.columns.geofence"),
      type: "boolean",
      sortKey: "geofence",
      render: (site) => (
        <span className="text-sm whitespace-nowrap">
          {site.latitude !== null && site.longitude !== null
            ? `${site.latitude.toFixed(5)}, ${site.longitude.toFixed(5)} · ${site.radiusM} m`
            : t("sites.noGeofence")}
        </span>
      ),
    },
    {
      key: "status",
      header: t("sites.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: ACTIVE_FILTER_OPTIONS(t),
      },
      render: (site) => (
        <Badge variant={site.active ? "default" : "secondary"}>
          {site.active ? t("statuses.active") : t("statuses.archived")}
        </Badge>
      ),
    },
    ...(canManageSites
      ? [
          {
            key: "actions",
            header: tAll("common.actions"),
            type: "actions" as const,
            sortKey: null,
            filter: false as const,
            align: "right" as const,
            render: (site: SiteView) => (
              <div className="flex justify-end gap-2">
                <SiteDialog
                  key={site.id}
                  mode="edit"
                  site={site}
                  companies={companies}
                />
                {site.active ? (
                  <AttendanceArchiveButton
                    target={{ kind: "site", id: site.id, name: site.name }}
                  />
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];
  const tableQuery = parseTableQuery(params, columns);
  const rows = filterAndSortTableRows(sites, {
    query: tableQuery,
    columns,
    getValue: (site, key): InMemoryCellValue => {
      switch (key) {
        case "name":
          return site.name;
        case "company":
          return site.companyId;
        case "companyName":
          return companyLabelById.get(site.companyId) ?? null;
        case "address":
          return site.address ?? "";
        case "timezone":
          return site.timezone;
        case "geofence":
          return site.latitude !== null && site.longitude !== null;
        case "status":
          return site.active ? "ACTIVE" : "ARCHIVED";
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-4">
      {canManageSites ? (
        <div className="flex justify-end">
          <SiteDialog mode="create" companies={companies} />
        </div>
      ) : null}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(site) => site.id}
        query={tableQuery}
        label={t("tabs.sites")}
        resultCount={rows.length}
        emptyState={t("sites.empty")}
      />
    </div>
  );
}

async function ShiftsTab({
  canManageSchedules,
  params,
}: {
  canManageSchedules: boolean;
  params: SearchParams;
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
  const companyOptions = companies.map((company) => ({
    value: company.id,
    label: `${company.code} · ${company.name}`,
  }));
  const columns: DataTableColumn<ShiftView>[] = [
    {
      key: "code",
      header: t("shifts.columns.code"),
      type: "code",
      sortKey: "code",
      render: (shift) => (
        <span className="font-mono text-xs">{shift.code}</span>
      ),
    },
    {
      key: "name",
      header: t("shifts.columns.name"),
      type: "text",
      sortKey: "name",
      render: (shift) => <span className="font-medium">{shift.name}</span>,
    },
    {
      key: "company",
      header: t("shifts.columns.company"),
      type: "reference",
      sortKey: "companyName",
      filter:
        companyOptions.length > 0
          ? { kind: "reference", options: companyOptions }
          : false,
      render: (shift) => (
        <span className="text-sm">
          {shift.companyId
            ? (companyLabelById.get(shift.companyId) ?? "—")
            : "—"}
        </span>
      ),
    },
    {
      key: "time",
      header: t("shifts.columns.time"),
      type: "text",
      sortKey: "startMinute",
      render: (shift) => (
        <span className="text-sm whitespace-nowrap">
          {formatShiftRange(shift)}
          {shift.crossesMidnight ? ` (${t("shifts.crossesMidnight")})` : ""}
        </span>
      ),
    },
    {
      key: "break",
      header: t("shifts.columns.break"),
      type: "number",
      sortKey: "breakMinutes",
      align: "right",
      render: (shift) => (
        <span className="text-sm whitespace-nowrap">
          {t("shifts.minutesValue", { count: shift.breakMinutes })}
        </span>
      ),
    },
    {
      key: "lateTolerance",
      header: t("shifts.columns.lateTolerance"),
      type: "number",
      sortKey: "lateToleranceMinutes",
      align: "right",
      render: (shift) => (
        <span className="text-sm whitespace-nowrap">
          {t("shifts.minutesValue", {
            count: shift.lateToleranceMinutes,
          })}
        </span>
      ),
    },
    {
      key: "status",
      header: t("shifts.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: ACTIVE_FILTER_OPTIONS(t),
      },
      render: (shift) => (
        <Badge variant={shift.active ? "default" : "secondary"}>
          {shift.active ? t("statuses.active") : t("statuses.archived")}
        </Badge>
      ),
    },
    ...(canManageSchedules
      ? [
          {
            key: "actions",
            header: tAll("common.actions"),
            type: "actions" as const,
            sortKey: null,
            filter: false as const,
            align: "right" as const,
            render: (shift: ShiftView) => (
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
            ),
          },
        ]
      : []),
  ];
  const tableQuery = parseTableQuery(params, columns);
  const rows = filterAndSortTableRows(shifts, {
    query: tableQuery,
    columns,
    getValue: (shift, key): InMemoryCellValue => {
      switch (key) {
        case "code":
          return shift.code;
        case "name":
          return shift.name;
        case "company":
          return shift.companyId ?? null;
        case "companyName":
          return shift.companyId
            ? (companyLabelById.get(shift.companyId) ?? null)
            : null;
        case "time":
          return formatShiftRange(shift);
        case "startMinute":
          return shift.startMinute;
        case "break":
        case "breakMinutes":
          return shift.breakMinutes;
        case "lateTolerance":
        case "lateToleranceMinutes":
          return shift.lateToleranceMinutes;
        case "status":
          return shift.active ? "ACTIVE" : "ARCHIVED";
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-4">
      {canManageSchedules ? (
        <div className="flex justify-end">
          <ShiftDialog mode="create" companies={companies} />
        </div>
      ) : null}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(shift) => shift.id}
        query={tableQuery}
        label={t("tabs.shifts")}
        resultCount={rows.length}
        emptyState={t("shifts.empty")}
      />
    </div>
  );
}

async function SchedulesTab({
  canManageSchedules,
  params,
}: {
  canManageSchedules: boolean;
  params: SearchParams;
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
  const companyOptions = companies.map((company) => ({
    value: company.id,
    label: `${company.code} — ${company.name}`,
  }));
  const shiftOptions = shifts.map((shift) => ({
    value: shift.id,
    label: `${shift.code} — ${shift.name}`,
  }));
  function scheduleScopeLabel(schedule: ScheduleView) {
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
  const columns: DataTableColumn<ScheduleView>[] = [
    {
      key: "company",
      header: t("schedules.columns.company"),
      type: "reference",
      sortKey: "companyLabel",
      filter:
        companyOptions.length > 0
          ? { kind: "reference", options: companyOptions }
          : false,
      render: (schedule) => (
        <span className="text-sm">
          {companyLabelById.get(schedule.companyId) ?? "—"}
        </span>
      ),
    },
    {
      key: "appliesTo",
      header: t("schedules.columns.appliesTo"),
      type: "text",
      sortKey: "appliesTo",
      className: "max-w-xs",
      render: (schedule) => (
        <span className="text-sm font-medium">
          {scheduleScopeLabel(schedule)}
        </span>
      ),
    },
    {
      key: "scope",
      header: t("schedules.columns.scope"),
      type: "enum",
      sortKey: "scopeType",
      filter: {
        kind: "enum",
        options: (["COMPANY", "ORG_UNIT", "EMPLOYEE"] as const).map(
          (value) => ({
            value,
            label: t(`schedules.scopes.${value}`),
          }),
        ),
      },
      render: (schedule) => (
        <Badge variant="secondary">
          {t(`schedules.scopes.${schedule.scopeType}`)}
        </Badge>
      ),
    },
    {
      key: "shift",
      header: t("schedules.columns.shift"),
      type: "reference",
      sortKey: "shiftLabel",
      filter:
        shiftOptions.length > 0
          ? { kind: "reference", options: shiftOptions }
          : false,
      render: (schedule) => (
        <span className="text-sm">
          {schedule.shiftId
            ? (shiftLabelById.get(schedule.shiftId) ?? "—")
            : "—"}
        </span>
      ),
    },
    {
      key: "effectiveFrom",
      header: t("schedules.columns.effectiveFrom"),
      type: "date",
      sortKey: "effectiveFrom",
      render: (schedule) => (
        <span className="text-sm whitespace-nowrap">
          {schedule.effectiveFrom}
        </span>
      ),
    },
    {
      key: "effectiveTo",
      header: t("schedules.columns.effectiveTo"),
      type: "date",
      sortKey: "effectiveTo",
      render: (schedule) => (
        <span className="text-sm whitespace-nowrap">
          {schedule.effectiveTo ?? "—"}
        </span>
      ),
    },
    {
      key: "workDays",
      header: t("schedules.columns.workDays"),
      type: "computed",
      sortKey: null,
      filter: false,
      render: (schedule) => (
        <span className="text-sm">
          {schedule.workDays
            .map((day) => tDays(attendanceDayKey(day)))
            .join(", ")}
        </span>
      ),
    },
    {
      key: "status",
      header: t("schedules.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: ACTIVE_FILTER_OPTIONS(t),
      },
      render: (schedule) => (
        <Badge variant={schedule.active ? "default" : "secondary"}>
          {schedule.active ? t("statuses.active") : t("statuses.archived")}
        </Badge>
      ),
    },
    ...(canManageSchedules
      ? [
          {
            key: "actions",
            header: tAll("common.actions"),
            type: "actions" as const,
            sortKey: null,
            filter: false as const,
            align: "right" as const,
            render: (schedule: ScheduleView) => (
              <ScheduleDialog
                key={schedule.id}
                mode="change"
                schedule={schedule}
                companies={companies}
                employees={employees}
                orgUnits={orgUnits}
                shifts={shifts}
              />
            ),
          },
        ]
      : []),
  ];
  const tableQuery = parseTableQuery(params, columns);
  const rows = filterAndSortTableRows(schedules, {
    query: tableQuery,
    columns,
    getValue: (schedule, key): InMemoryCellValue => {
      switch (key) {
        case "company":
          return schedule.companyId;
        case "companyLabel":
          return companyLabelById.get(schedule.companyId) ?? null;
        case "appliesTo":
          return scheduleScopeLabel(schedule);
        case "scope":
        case "scopeType":
          return schedule.scopeType;
        case "shift":
          return schedule.shiftId ?? null;
        case "shiftLabel":
          return schedule.shiftId
            ? (shiftLabelById.get(schedule.shiftId) ?? null)
            : null;
        case "effectiveFrom":
          return schedule.effectiveFrom;
        case "effectiveTo":
          return schedule.effectiveTo;
        case "status":
          return schedule.active ? "ACTIVE" : "ARCHIVED";
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-4">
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
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(schedule) => schedule.id}
        query={tableQuery}
        label={t("tabs.schedules")}
        resultCount={rows.length}
        emptyState={t("schedules.empty")}
      />
    </div>
  );
}
