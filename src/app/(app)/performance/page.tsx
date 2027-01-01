import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/data-table/data-table";
import { CycleDialog } from "@/components/performance/cycle-dialog";
import {
  CloseCycleDialog,
  PublishCycleDialog,
} from "@/components/performance/cycle-lifecycle-actions";
import type { TranslateFn } from "@/components/performance/helpers";
import {
  firstSearchParam,
  formatPeriod,
  parseCycleStatusFilter,
  type CycleStatusValue,
} from "@/components/performance/helpers";
import {
  listPerformanceCompanies,
  listPerformanceCycles,
  listPerformanceEmployeeLabels,
} from "@/components/performance/queries";
import type { PerformanceCycleView } from "@/components/performance/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listReviews } from "@/lib/performance/queries";
import { isOutstandingReviewStatus } from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { OutstandingReview } from "@/components/performance/types";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import {
  getTableListFilter,
  parseTableQuery,
  toSearchParams,
} from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

const CYCLE_STATUS_VALUES: readonly CycleStatusValue[] = [
  "DRAFT",
  "PUBLISHED",
  "IN_PROGRESS",
  "CALIBRATION",
  "FINALIZED",
  "CLOSED",
];

const CYCLE_FREQUENCIES = [
  "LIVE",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "SEMESTER",
  "ANNUAL",
] as const;

function statusVariant(status: string) {
  if (status === "CLOSED" || status === "FINALIZED")
    return "secondary" as const;
  if (status === "IN_PROGRESS" || status === "CALIBRATION")
    return "default" as const;
  if (status === "DRAFT") return "outline" as const;
  return "secondary" as const;
}

function legacyCycleStatusRedirect(params: SearchParams): string | null {
  const raw = firstSearchParam(params.status);
  if (!raw) return null;
  const status = parseCycleStatusFilter(raw);
  const search = toSearchParams(params);
  search.delete("status");
  if (status && !search.has("f.status")) search.set("f.status", status);
  const query = search.toString();
  return query ? `/performance?${query}` : "/performance";
}

export default async function PerformanceCyclesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  const canManage = can(actor, "hris.performance.cycle.manage");
  const canCalibrate = can(actor, "hris.performance.calibrate");
  const canRead = can(actor, "hris.performance.cycle.read");
  if (!canRead || (!canManage && !canCalibrate)) {
    redirect("/403");
  }
  const legacyRedirect = legacyCycleStatusRedirect(params);
  if (legacyRedirect) redirect(legacyRedirect as Route);
  const [tRaw, tAllRaw, companies, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    listPerformanceCompanies(actor),
    listPerformanceCycles(actor, {
      includeDraft: true,
    }).catch(redirectPerformancePageError),
  ]);
  const t = tRaw as unknown as TranslateFn;
  const tAll = tAllRaw as unknown as TranslateFn;
  const companyLabels = new Map(
    companies.map((company) => [
      company.id,
      `${company.code} — ${company.name}`,
    ]),
  );
  const closeableCycles = cycles.filter(
    (cycle) => cycle.status === "IN_PROGRESS" || cycle.status === "CALIBRATION",
  );
  const outstandingByCycle = new Map<string, OutstandingReview[]>();
  const employeeIds = new Set<string>();
  await Promise.all(
    closeableCycles.map(async (cycle) => {
      const reviews = await listReviews(actor, {
        cycleId: cycle.id,
        limit: 100,
      }).catch(redirectPerformancePageError);
      const outstanding = reviews.data.filter((review) =>
        isOutstandingReviewStatus(review.status as never),
      );
      for (const review of outstanding) employeeIds.add(review.employeeId);
      outstandingByCycle.set(
        cycle.id,
        outstanding.map((review) => ({
          id: review.id,
          employeeId: review.employeeId,
          employeeLabel: "—",
          reviewType: review.reviewType,
          status: review.status,
        })),
      );
    }),
  );
  const employeeLabels = await listPerformanceEmployeeLabels(actor, [
    ...employeeIds,
  ]);
  for (const [cycleId, outstanding] of outstandingByCycle) {
    outstandingByCycle.set(
      cycleId,
      outstanding.map((review) => ({
        ...review,
        employeeLabel: employeeLabels[review.employeeId] ?? "—",
      })),
    );
  }
  const statuses: CycleStatusValue[] = [...CYCLE_STATUS_VALUES];
  const columns: DataTableColumn<PerformanceCycleView>[] = [
    {
      key: "name",
      header: t("cycles.columns.name"),
      type: "text",
      sortKey: "name",
      className: "font-medium",
      render: (cycle) => (
        <Link
          href={`/performance/cycles/${cycle.id}` as Route}
          className="underline-offset-4 hover:underline"
        >
          {cycle.name}
        </Link>
      ),
    },
    {
      key: "company",
      header: t("cycles.columns.company"),
      type: "text",
      sortKey: "company",
      render: (cycle) => companyLabels.get(cycle.companyId) ?? "—",
    },
    {
      key: "period",
      header: t("cycles.columns.period"),
      type: "text",
      sortKey: "periodStart",
      render: (cycle) => formatPeriod(cycle.periodStart, cycle.periodEnd),
    },
    {
      key: "frequency",
      header: t("cycles.columns.frequency"),
      type: "enum",
      sortKey: "frequency",
      filter: {
        kind: "enum",
        options: CYCLE_FREQUENCIES.map((value) => ({
          value,
          label: t(`enums.frequency.${value}`),
        })),
      },
      render: (cycle) => t(`enums.frequency.${cycle.frequency}`),
    },
    {
      key: "scale",
      header: t("cycles.columns.scale"),
      type: "number",
      sortKey: "ratingScale",
      render: (cycle) => cycle.ratingScale,
    },
    {
      key: "calibration",
      header: t("cycles.columns.calibration"),
      type: "boolean",
      sortKey: "enableCalibration",
      render: (cycle) =>
        cycle.enableCalibration ? t("cycles.enabled") : t("cycles.disabled"),
    },
    {
      key: "status",
      header: t("cycles.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: statuses.map((value) => ({
          value,
          label: t(`enums.cycleStatus.${value}`),
        })),
      },
      render: (cycle) => (
        <Badge variant={statusVariant(cycle.status)}>
          {t(`enums.cycleStatus.${cycle.status}`)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (cycle) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/performance/cycles/${cycle.id}` as Route}>
              {t("cycles.viewDetail")}
            </Link>
          </Button>
          {canManage && cycle.status === "DRAFT" ? (
            <>
              <CycleDialog mode="edit" cycle={cycle} companies={companies} />
              <PublishCycleDialog cycle={cycle} />
            </>
          ) : null}
          {canManage &&
          (cycle.status === "IN_PROGRESS" || cycle.status === "CALIBRATION") ? (
            <CloseCycleDialog
              cycle={cycle}
              outstanding={outstandingByCycle.get(cycle.id) ?? []}
            />
          ) : null}
        </div>
      ),
    },
  ];
  const tableQuery = parseTableQuery(params, columns);
  const selectedStatuses = getTableListFilter(tableQuery, "status");
  const filteredCycles = filterAndSortTableRows(cycles, {
    query: tableQuery,
    columns,
    getValue: (cycle, key) => {
      switch (key) {
        case "name":
          return cycle.name;
        case "company":
          return companyLabels.get(cycle.companyId) ?? "—";
        case "period":
          return formatPeriod(cycle.periodStart, cycle.periodEnd);
        case "periodStart":
          return cycle.periodStart;
        case "frequency":
          return cycle.frequency;
        case "scale":
        case "ratingScale":
          return cycle.ratingScale;
        case "calibration":
        case "enableCalibration":
          return cycle.enableCalibration;
        case "status":
          return cycle.status;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("cycles.title")}
        description={t("cycles.description")}
        actions={
          canManage ? <CycleDialog mode="create" companies={companies} /> : null
        }
      />
      <div
        role="group"
        className="flex flex-wrap gap-2"
        aria-label={t("cycles.statusFilter")}
      >
        <Button
          variant={selectedStatuses.length === 0 ? "outline" : "ghost"}
          size="sm"
          asChild
        >
          <Link
            href="/performance"
            aria-current={selectedStatuses.length === 0 ? "page" : undefined}
          >
            {t("cycles.allStatuses")}
          </Link>
        </Button>
        {statuses.map((status) => (
          <Button
            key={status}
            variant={
              selectedStatuses.length === 1 && selectedStatuses[0] === status
                ? "outline"
                : "ghost"
            }
            size="sm"
            asChild
          >
            <Link
              href={`/performance?f.status=${status}` as Route}
              aria-current={
                selectedStatuses.length === 1 && selectedStatuses[0] === status
                  ? "page"
                  : undefined
              }
            >
              {t(`enums.cycleStatus.${status}`)}
            </Link>
          </Button>
        ))}
      </div>
      {cycles.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyTitle>{t("cycles.empty")}</EmptyTitle>
            <EmptyDescription>{t("cycles.emptyHelper")}</EmptyDescription>
          </EmptyHeader>
          {canManage ? (
            <EmptyContent>
              <CycleDialog mode="create" companies={companies} />
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredCycles}
          rowKey={(cycle) => cycle.id}
          query={tableQuery}
          label={t("cycles.title")}
          resultCount={filteredCycles.length}
          rowHref={(cycle) => `/performance/cycles/${cycle.id}`}
        />
      )}
    </div>
  );
}
