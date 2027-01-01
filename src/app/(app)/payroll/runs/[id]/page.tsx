import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/common/page-header";
import { RouteTabs } from "@/components/common/route-tabs";
import { StatCard } from "@/components/common/stat-card";
import { DataTable } from "@/components/data-table/data-table";
import { AdjustmentDialog } from "@/components/payroll/adjustment-dialog";
import {
  MASKED_VALUE,
  formatDateTime,
  formatMoney,
  formatRunMoney,
  parsePayrollRunTab,
  periodMonthLabel,
  statusBadgeVariant,
  summarizeRunItems,
  type PayrollRunTab,
} from "@/components/payroll/helpers";
import { handlePayrollPageError } from "@/components/payroll/page-errors";
import {
  getPayrollCompanyMap,
  getPayrollEmployeeLabels,
} from "@/components/payroll/queries";
import { MonthlyValueBlock } from "@/components/payroll/monthly-value-block";
import { RunStepControls } from "@/components/payroll/run-step-controls";
import { VarianceBlock } from "@/components/payroll/variance-block";
import type {
  AdjustableRunOption,
  MonthlyValueView,
  PayrollAdjustmentView,
  PayrollRunStepState,
  RunReviewItem,
  RunSnapshotRow,
  VarianceView,
} from "@/components/payroll/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import { listAdjustments } from "@/lib/payroll/adjustments";
import { getRunVariance } from "@/lib/payroll/variance";
import { getMonthlyValue } from "@/lib/payroll/monthly-values";
import { getRun } from "@/lib/payroll/runs";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PayrollRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<SearchParams>;
}) {
  const [actor, routeParams, query] = await Promise.all([
    requireActor(),
    params,
    searchParams ?? Promise.resolve<SearchParams>({}),
  ]);
  if (!can(actor, "hris.payroll.run.read")) {
    redirect("/403");
  }
  const runId = routeParams.id;
  let run: Awaited<ReturnType<typeof getRun>>;
  try {
    run = await getRun(actor, runId);
  } catch (error) {
    handlePayrollPageError(error);
  }
  const canViewSalary = can(actor, "hris.salary.view", {
    tenantId: actor.tenantId,
  });
  const canAdjust = can(actor, "hris.payroll.adjust");
  const canReadAdjustments = can(actor, "hris.payroll.adjustment.read");
  const canReadMonthly = can(actor, "hris.payroll.monthlyvalue.read");
  const [t, tp, locale, companyMap] = await Promise.all([
    getTranslations("payroll"),
    getTranslations("payroll") as unknown as Promise<
      (key: string, values?: Record<string, string | number>) => string
    >,
    getLocale(),
    getPayrollCompanyMap(actor),
  ]);
  let variance: VarianceView = {
    currentRunId: run.id,
    previousRunId: null,
    threshold: "0",
    rows: [],
  };
  try {
    const result = await getRunVariance(actor, runId);
    variance = result.body;
  } catch (error) {
    handlePayrollPageError(error);
  }
  let monthlyValue: MonthlyValueView | null = null;
  if (canReadMonthly) {
    try {
      const result = await getMonthlyValue(actor, {
        companyId: run.companyId,
        periodMonth: run.period.periodMonth,
      });
      monthlyValue = result.body;
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  let adjustmentRows: PayrollAdjustmentView[] = [];
  if (canReadAdjustments) {
    try {
      const result = await listAdjustments(actor, {
        runId: run.id,
        limit: 100,
      });
      adjustmentRows = result.data.map((row) => ({
        id: row.id,
        runId: row.runId,
        employeeId: row.employeeId,
        adjustmentType: row.adjustmentType,
        amount:
          row.amount === null || row.amount === undefined
            ? null
            : row.amount.toFixed(2),
        reason: row.reason,
        status: row.status,
        requestedBy: row.requestedBy,
        createdAt: row.createdAt.toISOString(),
        appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
      }));
    } catch (error) {
      handlePayrollPageError(error);
    }
  }
  const snapshots: RunSnapshotRow[] = run.snapshots.map((snapshot) => ({
    employeeId: snapshot.employeeId,
    eligibility: snapshot.eligibility,
    snapshotAt: snapshot.snapshotAt.toISOString(),
  }));
  const items: RunReviewItem[] = run.items.map((item) => ({
    id: item.id,
    employeeId: item.employeeId,
    componentCode: item.componentCode,
    type: item.type,
    amount: item.amount === null ? null : item.amount.toFixed(2),
    prorationFlag: item.prorationFlag,
    status: item.status,
  }));
  const employeeIds = [
    ...new Set([
      ...snapshots.map((snapshot) => snapshot.employeeId),
      ...items.map((item) => item.employeeId),
    ]),
  ].sort();
  const labelEmployeeIds = [
    ...new Set([
      ...employeeIds,
      ...variance.rows.map((row) => row.employeeId),
      ...(monthlyValue?.rows.map((row) => row.employeeId) ?? []),
      ...adjustmentRows.map((row) => row.employeeId),
    ]),
  ];
  const employeeLabels = await getPayrollEmployeeLabels(
    actor,
    labelEmployeeIds,
  );
  const summaryByEmployee = summarizeRunItems(items);
  const itemsByEmployee = new Map<string, RunReviewItem[]>();
  for (const item of items) {
    const bucket = itemsByEmployee.get(item.employeeId) ?? [];
    bucket.push(item);
    itemsByEmployee.set(item.employeeId, bucket);
  }
  const snapshotByEmployee = new Map(
    snapshots.map((snapshot) => [snapshot.employeeId, snapshot]),
  );
  const company = companyMap.get(run.companyId);
  const currency = company?.currency ?? "IDR";
  const timezone = company?.timezone;
  const periodLabel = periodMonthLabel(run.period.periodMonth, locale);
  const stepState: PayrollRunStepState = {
    id: run.id,
    status: run.status,
    version: run.version,
    createdBy: run.createdBy ?? null,
    verifiedBy: run.verifiedBy ?? null,
    approvedBy: run.approvedBy ?? null,
    financeSignOffBy: run.financeSignOffBy ?? null,
    financeSignOffAt: run.financeSignOffAt
      ? run.financeSignOffAt.toISOString()
      : null,
    finalizedBy: run.finalizedBy ?? null,
  };
  const totalNet =
    canViewSalary && run.totalNet ? run.totalNet.toFixed(2) : null;
  const adjustableRuns: AdjustableRunOption[] =
    canAdjust && (run.status === "FINALIZED" || run.status === "PAID")
      ? [
          {
            id: run.id,
            periodMonth: run.period.periodMonth,
            companyName: company?.name ?? "—",
            runType: run.runType,
            status: run.status,
            expectedVersion: run.version,
            employees: employeeIds.map((id) => {
              const label = employeeLabels.get(id);
              return {
                id,
                label: label ? `${label.employeeCode} — ${label.name}` : id,
              };
            }),
          },
        ]
      : [];
  const visibleRunTabs: PayrollRunTab[] = [
    "review",
    "population",
    "variance",
    ...(monthlyValue ? (["monthly"] as const) : []),
    ...(canReadAdjustments || adjustableRuns.length > 0
      ? (["adjustments"] as const)
      : []),
  ];
  const requestedTab = parsePayrollRunTab(query.tab);
  const tab = visibleRunTabs.includes(requestedTab) ? requestedTab : "review";
  const runPath = `/payroll/runs/${run.id}`;
  const runTabLabels: Record<PayrollRunTab, string> = {
    review: t("runs.review.title"),
    population: t("runs.population.title"),
    variance: t("runs.variance.title"),
    monthly: t("runs.monthly.title"),
    adjustments: t("runs.adjustments.title"),
  };
  const employeeLabelFor = (employeeId: string): string => {
    const label = employeeLabels.get(employeeId);
    return label ? `${label.employeeCode} — ${label.name}` : "—";
  };
  type PopulationTableRow = {
    employeeId: string;
    employeeLabel: string;
    eligibility: string;
    snapshotAt: string;
  };
  const populationRows: PopulationTableRow[] = snapshots.map((snapshot) => ({
    employeeId: snapshot.employeeId,
    employeeLabel: employeeLabelFor(snapshot.employeeId),
    eligibility: snapshot.eligibility,
    snapshotAt: snapshot.snapshotAt,
  }));
  const populationColumns: DataTableColumn<PopulationTableRow>[] = [
    {
      key: "employee",
      header: t("runs.population.columns.employee"),
      type: "text",
      sortKey: "employee",
      render: (row) => row.employeeLabel,
    },
    {
      key: "eligibility",
      header: t("runs.population.columns.eligibility"),
      type: "enum",
      sortKey: "eligibility",
      filter: {
        kind: "enum",
        options: (["ELIGIBLE", "EXCLUDED", "JOINER", "RESIGNER"] as const).map(
          (value) => ({
            value,
            label: tp(`eligibility.${value}`),
          }),
        ),
      },
      render: (row) => (
        <Badge variant="outline">{tp(`eligibility.${row.eligibility}`)}</Badge>
      ),
    },
    {
      key: "snapshotAt",
      header: t("runs.population.columns.snapshotAt"),
      type: "datetime",
      sortKey: "snapshotAt",
      render: (row) => formatDateTime(row.snapshotAt, locale, timezone),
    },
  ];
  const populationQuery = parseTableQuery(query, populationColumns);
  const filteredPopulation = filterAndSortTableRows(populationRows, {
    query: populationQuery,
    columns: populationColumns,
    getValue: (row, key) =>
      key === "employee"
        ? row.employeeLabel
        : key === "eligibility"
          ? row.eligibility
          : key === "snapshotAt"
            ? row.snapshotAt
            : null,
  });

  type ReviewTableRow = {
    employeeId: string;
    employeeLabel: string;
    eligibility: string | null;
    items: RunReviewItem[];
    hasSummary: boolean;
    masked: boolean;
    earnings: number | null;
    deductions: number | null;
    employerCost: number | null;
    net: number | null;
  };
  const reviewRows: ReviewTableRow[] = employeeIds.map((employeeId) => {
    const summary = summaryByEmployee.get(employeeId);
    const snapshot = snapshotByEmployee.get(employeeId);
    return {
      employeeId,
      employeeLabel: employeeLabelFor(employeeId),
      eligibility: snapshot?.eligibility ?? null,
      items: itemsByEmployee.get(employeeId) ?? [],
      hasSummary: Boolean(summary),
      masked: Boolean(summary?.masked),
      earnings: summary && !summary.masked ? summary.earnings : null,
      deductions: summary && !summary.masked ? summary.deductions : null,
      employerCost: summary && !summary.masked ? summary.employerCost : null,
      net: summary && !summary.masked ? summary.net : null,
    };
  });
  const reviewAmountsMasked =
    !canViewSalary || reviewRows.some((row) => row.masked);
  const reviewAmount = (row: ReviewTableRow, value: number | null) => {
    if (!row.hasSummary) return "—";
    if (row.masked) return MASKED_VALUE;
    return formatMoney(value, currency, locale);
  };
  const reviewColumns: DataTableColumn<ReviewTableRow>[] = [
    {
      key: "employee",
      header: t("runs.review.columns.employee"),
      type: "text",
      sortKey: "employee",
      render: (row) => row.employeeLabel,
    },
    {
      key: "eligibility",
      header: t("runs.review.columns.eligibility"),
      type: "enum",
      sortKey: "eligibility",
      filter: {
        kind: "enum",
        options: (["ELIGIBLE", "EXCLUDED", "JOINER", "RESIGNER"] as const).map(
          (value) => ({
            value,
            label: tp(`eligibility.${value}`),
          }),
        ),
      },
      render: (row) =>
        row.eligibility ? tp(`eligibility.${row.eligibility}`) : "—",
    },
    {
      key: "components",
      header: t("runs.review.columns.components"),
      type: "longText",
      sortKey: null,
      filter: false,
      render: (row) =>
        row.items.length === 0 ? (
          "—"
        ) : (
          <div className="flex flex-col gap-1 text-xs">
            {row.items.map((item) => (
              <span key={item.id}>
                {item.componentCode}:{" "}
                {item.amount === null
                  ? MASKED_VALUE
                  : formatMoney(item.amount, currency, locale)}
                {item.prorationFlag ? ` (${t("runs.review.prorated")})` : ""}
              </span>
            ))}
          </div>
        ),
    },
    {
      key: "gross",
      header: t("runs.review.columns.gross"),
      type: "currency",
      sortKey: "earnings",
      align: "right",
      masked: reviewAmountsMasked,
      render: (row) => reviewAmount(row, row.earnings),
    },
    {
      key: "deductions",
      header: t("runs.review.columns.deductions"),
      type: "currency",
      sortKey: "deductions",
      align: "right",
      masked: reviewAmountsMasked,
      render: (row) => reviewAmount(row, row.deductions),
    },
    {
      key: "employerCost",
      header: t("runs.review.columns.employerCost"),
      type: "currency",
      sortKey: "employerCost",
      align: "right",
      masked: reviewAmountsMasked,
      render: (row) => reviewAmount(row, row.employerCost),
    },
    {
      key: "net",
      header: t("runs.review.columns.net"),
      type: "currency",
      sortKey: "net",
      align: "right",
      masked: reviewAmountsMasked,
      render: (row) => reviewAmount(row, row.net),
    },
  ];
  const reviewQuery = parseTableQuery(query, reviewColumns);
  const filteredReviewRows = filterAndSortTableRows(reviewRows, {
    query: reviewQuery,
    columns: reviewColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return row.employeeLabel;
        case "eligibility":
          return row.eligibility;
        case "gross":
        case "earnings":
          return row.earnings;
        case "deductions":
          return row.deductions;
        case "employerCost":
          return row.employerCost;
        case "net":
          return row.net;
        default:
          return null;
      }
    },
  });

  type RunAdjustmentRow = PayrollAdjustmentView & {
    employeeLabel: string;
  };
  const runAdjustmentRows: RunAdjustmentRow[] = adjustmentRows.map((row) => ({
    ...row,
    employeeLabel: employeeLabelFor(row.employeeId),
  }));
  const runAdjustmentMasked = runAdjustmentRows.some(
    (row) => row.amount === null,
  );
  const runAdjustmentColumns: DataTableColumn<RunAdjustmentRow>[] = [
    {
      key: "employee",
      header: t("adjustments.columns.employee"),
      type: "text",
      sortKey: "employee",
      render: (row) => row.employeeLabel,
    },
    {
      key: "type",
      header: t("adjustments.columns.type"),
      type: "enum",
      sortKey: "adjustmentType",
      filter: {
        kind: "enum",
        options: (["EARNING", "DEDUCTION"] as const).map((value) => ({
          value,
          label: tp(`adjustmentTypes.${value}`),
        })),
      },
      render: (row) => tp(`adjustmentTypes.${row.adjustmentType}`),
    },
    {
      key: "amount",
      header: t("adjustments.columns.amount"),
      type: "currency",
      sortKey: "amount",
      align: "right",
      masked: runAdjustmentMasked,
      render: (row) =>
        row.amount === null
          ? MASKED_VALUE
          : formatMoney(row.amount, currency, locale),
    },
    {
      key: "reason",
      header: t("adjustments.columns.reason"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs truncate",
      render: (row) => row.reason,
    },
    {
      key: "status",
      header: t("adjustments.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (
          ["PENDING_APPROVAL", "APPROVED", "REJECTED", "APPLIED"] as const
        ).map((value) => ({
          value,
          label: tp(`statuses.${value}`),
        })),
      },
      render: (row) => (
        <Badge variant={statusBadgeVariant(row.status)}>
          {tp(`statuses.${row.status}`)}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: t("adjustments.columns.createdAt"),
      type: "datetime",
      sortKey: "createdAt",
      render: (row) => formatDateTime(row.createdAt, locale, timezone),
    },
  ];
  const runAdjustmentQuery = parseTableQuery(query, runAdjustmentColumns);
  const filteredRunAdjustments = filterAndSortTableRows(runAdjustmentRows, {
    query: runAdjustmentQuery,
    columns: runAdjustmentColumns,
    getValue: (row, key) => {
      switch (key) {
        case "employee":
          return row.employeeLabel;
        case "type":
        case "adjustmentType":
          return row.adjustmentType;
        case "amount":
          return row.amount === null ? null : Number(row.amount);
        case "reason":
          return row.reason;
        case "status":
          return row.status;
        case "createdAt":
          return row.createdAt;
        default:
          return null;
      }
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("runs.detail.title", { period: periodLabel })}
        description={t("runs.detail.description", {
          company: company?.name ?? "—",
          type: tp(`runTypes.${run.runType}`),
        })}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/payroll" as Route}>{t("actions.backToRuns")}</Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label={t("runs.columns.status")}
          value={tp(`statuses.${run.status}`)}
          hint={`${t("runs.detail.version")}: ${run.version}`}
        />
        <StatCard
          label={t("runs.columns.employees")}
          value={run.employeeCount ?? "—"}
        />
        <StatCard
          label={t("runs.columns.gross")}
          value={formatRunMoney(
            run.totalGross ? run.totalGross.toFixed(2) : null,
            currency,
            locale,
            canViewSalary,
          )}
        />
        <StatCard
          label={t("runs.columns.net")}
          value={formatRunMoney(
            run.totalNet ? run.totalNet.toFixed(2) : null,
            currency,
            locale,
            canViewSalary,
          )}
        />
        <StatCard
          label={t("runs.detail.financeSignOff")}
          value={
            run.financeSignOffAt
              ? formatDateTime(
                  run.financeSignOffAt.toISOString(),
                  locale,
                  timezone,
                )
              : "—"
          }
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-medium">{t("runs.steps.title")}</h2>
          </CardTitle>
          <CardDescription>{t("runs.steps.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <RunStepControls
            run={stepState}
            actorUserId={actor.userId}
            permissions={[...actor.permissions]}
            totalNet={totalNet}
          />
        </CardContent>
      </Card>
      <RouteTabs
        tab={tab}
        tabs={visibleRunTabs.map((value) => ({
          value,
          label: runTabLabels[value],
          href: value === "review" ? runPath : `${runPath}?tab=${value}`,
        }))}
      />
      {tab === "population" ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">
                {t("runs.population.title")}
              </h2>
            </CardTitle>
            <CardDescription>
              {t("runs.population.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {snapshots.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("runs.population.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("runs.population.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={populationColumns}
                rows={filteredPopulation}
                rowKey={(row) => row.employeeId}
                query={populationQuery}
                label={t("runs.population.title")}
                resultCount={filteredPopulation.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "review" ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("runs.review.title")}</h2>
            </CardTitle>
            <CardDescription>{t("runs.review.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            {!canViewSalary ? (
              <p className="mb-3 text-sm text-muted-foreground">
                {t("runs.review.masked")}
              </p>
            ) : null}
            {employeeIds.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("runs.review.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("runs.review.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <DataTable
                columns={reviewColumns}
                rows={filteredReviewRows}
                rowKey={(row) => row.employeeId}
                query={reviewQuery}
                label={t("runs.review.title")}
                resultCount={filteredReviewRows.length}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
      {tab === "variance" ? (
        <VarianceBlock
          variance={variance}
          employeeLabels={employeeLabels}
          currency={currency}
          locale={locale}
          tableParams={query}
        />
      ) : null}
      {tab === "monthly" && monthlyValue ? (
        <MonthlyValueBlock
          monthlyValue={monthlyValue}
          employeeLabels={employeeLabels}
          currency={currency}
          locale={locale}
          tableParams={query}
        />
      ) : null}
      {tab === "adjustments" &&
      (canReadAdjustments || adjustableRuns.length > 0) ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <CardTitle>
                <h2 className="text-lg font-medium">
                  {t("runs.adjustments.title")}
                </h2>
              </CardTitle>
              <CardDescription>
                {t("runs.adjustments.description")}
              </CardDescription>
            </div>
            {canAdjust && adjustableRuns.length > 0 ? (
              <AdjustmentDialog
                runs={adjustableRuns}
                locale={locale}
                triggerVariant="outline"
              />
            ) : null}
          </CardHeader>
          <CardContent>
            {canReadAdjustments && adjustmentRows.length === 0 ? (
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyTitle>{t("runs.adjustments.empty")}</EmptyTitle>
                  <EmptyDescription>
                    {t("runs.adjustments.emptyHelper")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : canReadAdjustments ? (
              <DataTable
                columns={runAdjustmentColumns}
                rows={filteredRunAdjustments}
                rowKey={(row) => row.id}
                query={runAdjustmentQuery}
                label={t("runs.adjustments.title")}
                resultCount={filteredRunAdjustments.length}
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
