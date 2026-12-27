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
  const [items, payslips] = await Promise.all([
    db.payrollItem.findMany({
      where: {
        tenantId: actor.tenantId,
        runId: { in: runIds },
      },
      select: {
        runId: true,
        employeeId: true,
        type: true,
        amount: true,
      },
    }),
    db.payslip.findMany({
      where: {
        tenantId: actor.tenantId,
        runId: { in: runIds },
      },
      select: { runId: true, employeeId: true, gross: true, net: true },
    }),
  ]);
  const itemStats = new Map<
    string,
    {
      employees: Set<string>;
      gross: Prisma.Decimal;
      deductions: Prisma.Decimal;
    }
  >();
  for (const item of items) {
    let stats = itemStats.get(item.runId);
    if (!stats) {
      stats = {
        employees: new Set<string>(),
        gross: new Prisma.Decimal(0),
        deductions: new Prisma.Decimal(0),
      };
      itemStats.set(item.runId, stats);
    }
    stats.employees.add(item.employeeId);
    if (item.type === "EARNING") stats.gross = stats.gross.plus(item.amount);
    if (item.type === "DEDUCTION") {
      stats.deductions = stats.deductions.plus(item.amount);
    }
  }
  const payslipStats = new Map<
    string,
    {
      employees: Set<string>;
      gross: Prisma.Decimal;
      net: Prisma.Decimal;
    }
  >();
  for (const payslip of payslips) {
    let stats = payslipStats.get(payslip.runId);
    if (!stats) {
      stats = {
        employees: new Set<string>(),
        gross: new Prisma.Decimal(0),
        net: new Prisma.Decimal(0),
      };
      payslipStats.set(payslip.runId, stats);
    }
    stats.employees.add(payslip.employeeId);
    stats.gross = stats.gross.plus(payslip.gross);
    stats.net = stats.net.plus(payslip.net);
  }
  const rows = runs.map((run) => {
    const stats = itemStats.get(run.id);
    const slipStats = payslipStats.get(run.id);
    const employeeCount =
      run.employeeCount ??
      stats?.employees.size ??
      slipStats?.employees.size ??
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
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
export async function payrollVarianceReport(
  actor: ActorContext,
  filters: FilterInput = {},
  tx?: DbClient,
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
  const result = await getRunVariance(
    actor,
    runId,
    tx as PrismaTypes.TransactionClient,
  );
  const body = result.body as {
    currentRunId: string;
    previousRunId: string | null;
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
  return { rows, total: rows.length, asOf: new Date().toISOString() };
}
