import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LeaveTypeStatusButton } from "@/components/attendance/leave-type-status-button";
import type { LeaveTypeView } from "@/components/attendance/types";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { listLeaveTypes } from "@/lib/attendance/leave-types";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import type { DataTableColumn } from "@/lib/table/columns";
import {
  filterAndSortTableRows,
  type InMemoryCellValue,
} from "@/lib/table/in-memory";
import {
  hasActiveTableFilters,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return (value ?? "").trim();
}

export default async function LeaveTypesPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
} = {}) {
  const [actor, params] = await Promise.all([
    requireActor(),
    (searchParams ?? Promise.resolve<SearchParams>({})).then((value) => value),
  ]);
  const canManage = can(actor, "hris.leave.policy.manage");
  if (!canManage && !can(actor, "hris.leave.read")) {
    redirect("/403");
  }
  const legacyStatus = firstParam(params.status);
  if (legacyStatus) {
    const canonical = toSearchParams(params);
    canonical.delete("status");
    if (!canonical.has("f.status")) {
      const normalized = legacyStatus.toLowerCase();
      if (normalized === "archived") canonical.set("f.status", "ARCHIVED");
      else if (normalized === "active") canonical.set("f.status", "ACTIVE");
    }
    const search = canonical.toString();
    redirect((search ? `/leave/types?${search}` : "/leave/types") as Route);
  }
  const [t, tAll, list] = await Promise.all([
    getTranslations("attendance.leaveTypes"),
    getTranslations(),
    listLeaveTypes(actor, { limit: 200 }),
  ]);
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
  const columns: DataTableColumn<LeaveTypeView>[] = [
    {
      key: "code",
      header: t("table.code"),
      type: "code",
      sortKey: "code",
      render: (leaveType) => (
        <span className="font-mono text-xs">{leaveType.code}</span>
      ),
    },
    {
      key: "name",
      header: t("table.name"),
      type: "text",
      sortKey: "name",
      render: (leaveType) => (
        <span className="font-medium">{leaveType.name}</span>
      ),
    },
    {
      key: "unit",
      header: t("table.unit"),
      type: "enum",
      sortKey: "unit",
      filter: {
        kind: "enum",
        options: (["DAY", "HOUR"] as const).map((value) => ({
          value,
          label: t(`units.${value}`),
        })),
      },
      render: (leaveType) => (
        <span className="text-sm">{t(`units.${leaveType.unit}`)}</span>
      ),
    },
    {
      key: "accrualMethod",
      header: t("table.accrualMethod"),
      type: "enum",
      sortKey: "accrualMethod",
      filter: {
        kind: "enum",
        options: (["ANNUAL_GRANT", "MONTHLY", "NONE"] as const).map(
          (value) => ({
            value,
            label: t(`accrualMethods.${value}`),
          }),
        ),
      },
      render: (leaveType) => (
        <span className="text-sm">
          {t(`accrualMethods.${leaveType.accrualMethod}`)}
        </span>
      ),
    },
    {
      key: "annualQuota",
      header: t("table.annualQuota"),
      type: "number",
      sortKey: "annualQuota",
      align: "right",
      render: (leaveType) => (
        <span className="text-sm">{leaveType.annualQuota ?? "—"}</span>
      ),
    },
    {
      key: "carryForwardCap",
      header: t("table.carryForwardCap"),
      type: "number",
      sortKey: "carryForwardCap",
      align: "right",
      render: (leaveType) => (
        <span className="text-sm">{leaveType.carryForwardCap ?? "—"}</span>
      ),
    },
    {
      key: "requiresAttachment",
      header: t("table.attachment"),
      type: "boolean",
      sortKey: "requiresAttachment",
      render: (leaveType) => (
        <span className="text-sm">
          {leaveType.requiresAttachment ? t("yes") : t("no")}
        </span>
      ),
    },
    {
      key: "status",
      header: t("table.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: [
          { value: "ACTIVE", label: t("statuses.ACTIVE") },
          { value: "ARCHIVED", label: t("statuses.ARCHIVED") },
        ],
      },
      render: (leaveType) => (
        <Badge variant={leaveType.active ? "default" : "secondary"}>
          {leaveType.active ? t("statuses.ACTIVE") : t("statuses.ARCHIVED")}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: tAll("common.actions"),
            type: "actions" as const,
            sortKey: null,
            filter: false as const,
            align: "right" as const,
            render: (leaveType: LeaveTypeView) => (
              <div className="flex flex-wrap justify-end gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/leave/types/${leaveType.id}/edit` as Route}>
                    {tAll("common.edit")}
                  </Link>
                </Button>
                <LeaveTypeStatusButton leaveType={leaveType} />
              </div>
            ),
          },
        ]
      : []),
  ];
  const tableQuery = parseTableQuery(params, columns);
  const numberOrNull = (value: string | null): number | null => {
    if (value === null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const visibleRows = filterAndSortTableRows(leaveTypes, {
    query: tableQuery,
    columns,
    getValue: (leaveType, key): InMemoryCellValue => {
      switch (key) {
        case "code":
          return leaveType.code;
        case "name":
          return leaveType.name;
        case "unit":
          return leaveType.unit;
        case "accrualMethod":
          return leaveType.accrualMethod;
        case "annualQuota":
          return numberOrNull(leaveType.annualQuota);
        case "carryForwardCap":
          return numberOrNull(leaveType.carryForwardCap);
        case "requiresAttachment":
          return leaveType.requiresAttachment;
        case "status":
          return leaveType.active ? "ACTIVE" : "ARCHIVED";
        default:
          return null;
      }
    },
  });
  const showEmptySource =
    leaveTypes.length === 0 && !hasActiveTableFilters(tableQuery);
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
              <Button asChild size="sm">
                <Link href={"/leave/types/new" as Route}>{t("new")}</Link>
              </Button>
            </div>
          ) : null
        }
      />
      {showEmptySource ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage ? (
            <EmptyContent>
              <Button asChild size="sm">
                <Link href={"/leave/types/new" as Route}>{t("new")}</Link>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DataTable
          columns={columns}
          rows={visibleRows}
          rowKey={(leaveType) => leaveType.id}
          query={tableQuery}
          label={t("title")}
          resultCount={visibleRows.length}
          emptyState={t("emptyTitle")}
        />
      )}
    </div>
  );
}
