import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ClickableTableRow } from "@/components/common/clickable-table-row";
import { PageHeader } from "@/components/common/page-header";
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
import { listReviews } from "@/lib/performance/queries";
import { isOutstandingReviewStatus } from "@/lib/performance/state";
import { redirectPerformancePageError } from "@/lib/performance/ui-page";
import type { OutstandingReview } from "@/components/performance/types";

type SearchParams = Record<string, string | string[] | undefined>;

function statusVariant(status: string) {
  if (status === "CLOSED" || status === "FINALIZED")
    return "secondary" as const;
  if (status === "IN_PROGRESS" || status === "CALIBRATION")
    return "default" as const;
  if (status === "DRAFT") return "outline" as const;
  return "secondary" as const;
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
  const statusFilter = parseCycleStatusFilter(firstSearchParam(params.status));
  const [tRaw, tAllRaw, companies, cycles] = await Promise.all([
    getTranslations("performance"),
    getTranslations(),
    listPerformanceCompanies(actor),
    listPerformanceCycles(actor, {
      includeDraft: true,
      status: statusFilter,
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
  const statuses: CycleStatusValue[] = [
    "DRAFT",
    "PUBLISHED",
    "IN_PROGRESS",
    "CALIBRATION",
    "FINALIZED",
    "CLOSED",
  ];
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
        <Button variant={statusFilter ? "ghost" : "outline"} size="sm" asChild>
          <Link
            href="/performance"
            aria-current={!statusFilter ? "page" : undefined}
          >
            {t("cycles.allStatuses")}
          </Link>
        </Button>
        {statuses.map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? "outline" : "ghost"}
            size="sm"
            asChild
          >
            <Link
              href={`/performance?status=${status}` as Route}
              aria-current={statusFilter === status ? "page" : undefined}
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
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("cycles.columns.name")}</TableHead>
                <TableHead>{t("cycles.columns.company")}</TableHead>
                <TableHead>{t("cycles.columns.period")}</TableHead>
                <TableHead>{t("cycles.columns.frequency")}</TableHead>
                <TableHead>{t("cycles.columns.scale")}</TableHead>
                <TableHead>{t("cycles.columns.calibration")}</TableHead>
                <TableHead>{t("cycles.columns.status")}</TableHead>
                <TableHead className="text-right">
                  {tAll("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cycles.map((cycle) => (
                <ClickableTableRow
                  key={cycle.id}
                  href={`/performance/cycles/${cycle.id}`}
                >
                  <TableCell className="font-medium">
                    <Link
                      href={`/performance/cycles/${cycle.id}` as Route}
                      className="underline-offset-4 hover:underline"
                    >
                      {cycle.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">
                    {companyLabels.get(cycle.companyId) ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {formatPeriod(cycle.periodStart, cycle.periodEnd)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {t(`enums.frequency.${cycle.frequency}`)}
                  </TableCell>
                  <TableCell className="text-sm">{cycle.ratingScale}</TableCell>
                  <TableCell className="text-sm">
                    {cycle.enableCalibration
                      ? t("cycles.enabled")
                      : t("cycles.disabled")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(cycle.status)}>
                      {t(`enums.cycleStatus.${cycle.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/performance/cycles/${cycle.id}` as Route}>
                          {t("cycles.viewDetail")}
                        </Link>
                      </Button>
                      {canManage && cycle.status === "DRAFT" ? (
                        <>
                          <CycleDialog
                            mode="edit"
                            cycle={cycle}
                            companies={companies}
                          />
                          <PublishCycleDialog cycle={cycle} />
                        </>
                      ) : null}
                      {canManage &&
                      (cycle.status === "IN_PROGRESS" ||
                        cycle.status === "CALIBRATION") ? (
                        <CloseCycleDialog
                          cycle={cycle}
                          outstanding={outstandingByCycle.get(cycle.id) ?? []}
                        />
                      ) : null}
                    </div>
                  </TableCell>
                </ClickableTableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
