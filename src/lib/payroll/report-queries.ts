import { Prisma } from "@/generated/prisma/client";
import type { Prisma as PrismaTypes } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  canViewSalary,
  companyWideIds,
} from "@/lib/payroll/access";
import { getRunVariance } from "@/lib/payroll/variance";
import {
  sliceReportPage,
  type ReportPageRequest,
} from "@/lib/reporting/pagination";
import {
  applyReportRowQuery,
  hasReportRowQuery,
  reportDateFilter,
  reportDateTimeRange,
  reportNumberRange,
  reportRangeFilter,
  reportStringValues,
  reportText,
} from "@/lib/reporting/query";
import type { TableQueryState } from "@/lib/table/query";
type DbClient = PrismaTypes.TransactionClient;
type FilterInput = Record<string, unknown>;
function filterString(
  filters: FilterInput,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = filters[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
  }
  return undefined;
}
function filterInteger(
  filters: FilterInput,
  ...keys: string[]
): number | undefined {
  const raw = filterString(filters, ...keys);
  if (raw === undefined) return undefined;
  if (!/^-?\d+$/.test(raw)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    throw domainError("VALIDATION_FAILED", { [keys[0]]: "invalid_integer" });
  }
  return parsed;
}
export async function payrollSummaryReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.payroll.run.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const companyFilter = filterString(filters, "companyId");
  let companyIds = companyWideIds(actor);
  if (companyFilter) {
    const company = await assertCompanyAccess(
      db as PrismaTypes.TransactionClient,
      actor,
      companyFilter,
    );
    companyIds = [company.id];
  }
  const periodId = filterString(filters, "periodId");
  if (periodId) {
    const period = await db.payrollPeriod.findUnique({
      where: { id: periodId },
      select: { id: true, tenantId: true, companyId: true },
    });
    if (!period) throw domainError("NOT_FOUND");
    if (period.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!companyIds.includes(period.companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  const runId = filterString(filters, "runId");
  const statusFilter = filterString(filters, "status");
  if (statusFilter) {
    const statuses = [
      "DRAFT",
      "CALCULATING",
      "REVIEW",
      "VERIFIED",
      "APPROVED",
      "FINALIZED",
      "PAID",
    ];
    if (!statuses.includes(statusFilter)) {
      throw domainError("VALIDATION_FAILED", { status: "invalid_status" });
    }
  }
  if (runId) {
    const run = await db.payrollRun.findUnique({
      where: { id: runId },
      select: { id: true, tenantId: true, companyId: true },
    });
    if (!run) throw domainError("NOT_FOUND");
    if (run.tenantId !== actor.tenantId) {
      throw domainError("TENANT_SCOPE_VIOLATION");
    }
    if (!companyIds.includes(run.companyId)) {
      throw domainError("FORBIDDEN_SCOPE");
    }
  }
  const year = filterInteger(filters, "year");
  if (year !== undefined && (year < 1900 || year > 2200)) {
    throw domainError("VALIDATION_FAILED", { year: "invalid_year" });
  }
  const periodMonth = filterString(filters, "month", "periodMonth");
  const where: PrismaTypes.PayrollRunWhereInput = {
    tenantId: actor.tenantId,
    companyId: { in: companyIds },
    status: { in: ["FINALIZED", "PAID"] },
  };
  if (periodId) where.periodId = periodId;
  if (runId) where.id = runId;
  if (statusFilter) {
    where.status =
      statusFilter === "FINALIZED" || statusFilter === "PAID"
        ? statusFilter
        : { in: [] };
  }
  const periodWhere: PrismaTypes.PayrollPeriodWhereInput = {};
  if (year !== undefined) periodWhere.periodMonth = { startsWith: `${year}-` };
  if (periodMonth) periodWhere.periodMonth = periodMonth;
  if (Object.keys(periodWhere).length > 0) where.period = { is: periodWhere };
  const runAnd: PrismaTypes.PayrollRunWhereInput[] = [];
  const companyNameFilter = reportText(tableQuery, "companyName");
  if (companyNameFilter) {
    runAnd.push({
      company: {
        is: {
          name: { contains: companyNameFilter, mode: "insensitive" },
        },
      },
    });
  }
  const companyCodeFilter = reportText(tableQuery, "companyCode");
  if (companyCodeFilter) {
    runAnd.push({
      company: {
        is: {
          code: { contains: companyCodeFilter, mode: "insensitive" },
        },
      },
    });
  }
  const typedPeriodMonth = reportText(tableQuery, "periodMonth");
  if (typedPeriodMonth) {
    runAnd.push({
      period: {
        is: {
          periodMonth: {
            contains: typedPeriodMonth,
            mode: "insensitive",
          },
        },
      },
    });
  }
  const typedStatuses = reportStringValues(tableQuery, "status").filter(
    (value) =>
      [
        "DRAFT",
        "CALCULATING",
        "REVIEW",
        "VERIFIED",
        "APPROVED",
        "FINALIZED",
        "PAID",
      ].includes(value),
  );
  if (typedStatuses.length > 0) {
    runAnd.push({
      status: {
        in: typedStatuses as Array<
          | "DRAFT"
          | "CALCULATING"
          | "REVIEW"
          | "VERIFIED"
          | "APPROVED"
          | "FINALIZED"
          | "PAID"
        >,
      },
    });
  }
  const finalizedRange = reportDateFilter(
    reportDateTimeRange(tableQuery, "finalizedAt"),
  );
  if (finalizedRange) runAnd.push({ finalizedAt: finalizedRange });
  const employeeCountRange = reportRangeFilter(
    reportNumberRange(tableQuery, "employeeCount"),
  );
  if (employeeCountRange) {
    runAnd.push({ employeeCount: employeeCountRange });
  }
  if (runAnd.length > 0) where.AND = runAnd;
  const runs = await db.payrollRun.findMany({
    where,
    include: {
      period: { select: { id: true, periodMonth: true } },
      company: { select: { id: true, name: true, code: true } },
    },
    orderBy: [{ period: { periodMonth: "desc" } }, { createdAt: "desc" }],
  });
  const salaryVisible = canViewSalary(actor);
  const runIds = runs.map((run) => run.id);
  if (runIds.length === 0) {
    return { rows: [], total: 0, asOf: new Date().toISOString() };
  }
  const missingEmployeeCountRunIds = runs
    .filter((run) => run.employeeCount === null)
    .map((run) => run.id);
  const [itemGroups, payslipGroups, itemEmployeeRows] = await Promise.all([
    db.payrollItem.groupBy({
      by: ["runId", "type"],
      where: {
        tenantId: actor.tenantId,
        runId: { in: runIds },
      },
      _sum: { amount: true },
    }),
    db.payslip.groupBy({
      by: ["runId"],
      where: {
        tenantId: actor.tenantId,
        runId: { in: runIds },
      },
      _sum: { gross: true, net: true },
      _count: { _all: true },
    }),
    missingEmployeeCountRunIds.length > 0
      ? db.payrollItem.findMany({
          where: {
            tenantId: actor.tenantId,
            runId: { in: missingEmployeeCountRunIds },
          },
          select: { runId: true, employeeId: true },
          distinct: ["runId", "employeeId"],
        })
      : Promise.resolve([]),
  ]);
  const itemEmployeeSets = new Map<string, Set<string>>();
  for (const row of itemEmployeeRows) {
    const employees = itemEmployeeSets.get(row.runId) ?? new Set<string>();
    employees.add(row.employeeId);
    itemEmployeeSets.set(row.runId, employees);
  }
  const itemStats = new Map<
    string,
    {
      gross: Prisma.Decimal;
      deductions: Prisma.Decimal;
    }
  >();
  for (const group of itemGroups) {
    let stats = itemStats.get(group.runId);
    if (!stats) {
      stats = {
        gross: new Prisma.Decimal(0),
        deductions: new Prisma.Decimal(0),
      };
      itemStats.set(group.runId, stats);
    }
    const amount = new Prisma.Decimal(group._sum.amount ?? 0);
    if (group.type === "EARNING") stats.gross = stats.gross.plus(amount);
    if (group.type === "DEDUCTION") {
      stats.deductions = stats.deductions.plus(amount);
    }
  }
  const payslipStats = new Map<
    string,
    {
      employees: number;
      gross: Prisma.Decimal;
      net: Prisma.Decimal;
    }
  >();
  for (const group of payslipGroups) {
    payslipStats.set(group.runId, {
      employees: group._count._all,
      gross: new Prisma.Decimal(group._sum.gross ?? 0),
      net: new Prisma.Decimal(group._sum.net ?? 0),
    });
  }
  const rows = runs.map((run) => {
    const stats = itemStats.get(run.id);
    const slipStats = payslipStats.get(run.id);
    const employeeCount =
      run.employeeCount ??
      itemEmployeeSets.get(run.id)?.size ??
      slipStats?.employees ??
      0;
    let gross: Prisma.Decimal | null = run.totalGross;
    let net: Prisma.Decimal | null = run.totalNet;
    let deductions: Prisma.Decimal | null = null;
    if (gross === null && stats) gross = stats.gross;
    if (gross === null && slipStats) gross = slipStats.gross;
    if (net === null && slipStats) net = slipStats.net;
    if (net === null && stats) {
      if (gross !== null) net = gross.minus(stats.deductions);
      else net = stats.gross.minus(stats.deductions);
    }
    if (gross !== null && net !== null) {
      deductions = gross.minus(net);
    } else if (stats) {
      deductions = stats.deductions;
    }
    return {
      runId: run.id,
      companyId: run.companyId,
      companyName: run.company.name,
      companyCode: run.company.code,
      periodId: run.periodId,
      periodMonth: run.period.periodMonth,
      status: run.status,
      finalizedAt: run.finalizedAt ? run.finalizedAt.toISOString() : null,
      employeeCount,
      gross: salaryVisible && gross ? gross.toFixed(2) : null,
      deductions: salaryVisible && deductions ? deductions.toFixed(2) : null,
      net: salaryVisible && net ? net.toFixed(2) : null,
    };
  });
  const filteredRows = applyReportRowQuery(rows, tableQuery, [
    { key: "companyName", type: "text" },
    { key: "companyCode", type: "code" },
    { key: "periodMonth", type: "code" },
    { key: "status", type: "enum" },
    { key: "finalizedAt", type: "datetime" },
    { key: "employeeCount", type: "number" },
    { key: "gross", type: "currency" },
    { key: "deductions", type: "currency" },
    { key: "net", type: "currency" },
  ]);
  if (!page) {
    return {
      rows: filteredRows,
      total: filteredRows.length,
      asOf: new Date().toISOString(),
    };
  }
  const sliced = sliceReportPage(filteredRows, page);
  return {
    rows: sliced.rows,
    total: sliced.total,
    asOf: new Date().toISOString(),
  };
}
export async function payrollVarianceReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
  page?: ReportPageRequest,
  tableQuery?: TableQueryState,
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  asOf: string;
}> {
  requirePermission(actor, "hris.payroll.run.read", {
    tenantId: actor?.tenantId ?? undefined,
  });
  if (!actor.tenantId) throw domainError("UNAUTHORIZED");
  const db = tx ?? getPlatformPrisma();
  const companyFilter = filterString(filters, "companyId");
  let companyIds = companyWideIds(actor);
  if (companyFilter) {
    const company = await assertCompanyAccess(
      db as PrismaTypes.TransactionClient,
      actor,
      companyFilter,
    );
    companyIds = [company.id];
  }
  let runId = filterString(filters, "runId", "currentRunId");
  if (!runId) {
    const latest = await db.payrollRun.findFirst({
      where: {
        tenantId: actor.tenantId,
        companyId: { in: companyIds },
        status: { in: ["FINALIZED", "PAID"] },
      },
      orderBy: [{ period: { cutOffDate: "desc" } }, { createdAt: "desc" }],
      select: { id: true },
    });
    runId = latest?.id;
  }
  if (!runId) {
    return { rows: [], total: 0, asOf: new Date().toISOString() };
  }
  const hasTypedQuery = hasReportRowQuery(tableQuery);
  const result = await getRunVariance(
    actor,
    runId,
    tx as PrismaTypes.TransactionClient,
    hasTypedQuery
      ? undefined
      : page
        ? { limit: page.limit, offset: page.offset }
        : undefined,
  );
  const body = result.body as {
    currentRunId: string;
    previousRunId: string | null;
    total?: number;
    rows: Array<{
      employeeId: string;
      componentCode: string;
      current: string | null;
      previous: string | null;
      delta: string | null;
      deltaPct: number | null;
      flagged: boolean | null;
    }>;
  };
  const rows = body.rows.map((row) => ({
    runId: body.currentRunId,
    previousRunId: body.previousRunId,
    employeeId: row.employeeId,
    componentCode: row.componentCode,
    current: row.current,
    previous: row.previous,
    delta: row.delta,
    deltaPct: row.deltaPct,
    flagged: row.flagged,
  }));
  if (hasTypedQuery) {
    const filteredRows = applyReportRowQuery(rows, tableQuery, [
      { key: "componentCode", type: "code" },
      { key: "current", type: "currency" },
      { key: "previous", type: "currency" },
      { key: "delta", type: "currency" },
      { key: "deltaPct", type: "number" },
      { key: "flagged", type: "boolean" },
    ]);
    const total = filteredRows.length;
    const paged = page
      ? filteredRows.slice(page.offset, page.offset + page.limit)
      : filteredRows;
    return {
      rows: paged,
      total,
      asOf: new Date().toISOString(),
    };
  }
  return {
    rows,
    total: body.total ?? rows.length,
    asOf: new Date().toISOString(),
  };
}
