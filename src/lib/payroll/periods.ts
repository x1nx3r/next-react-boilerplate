import type { PayrollPeriod, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit/write";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  assertPayrollWritable,
  companyWideIds,
} from "@/lib/payroll/access";
import { decodeIdCursor, encodeIdCursor } from "@/lib/payroll/cursor";
import { isUniqueViolation } from "@/lib/payroll/errors";
import {
  runPayrollMutation,
  type PayrollMutationOptions,
} from "@/lib/payroll/mutation";
import {
  createPopulationSnapshots,
  loadPopulation,
} from "@/lib/payroll/population";
import {
  closePeriodSchema,
  openPeriodSchema,
  parsePayrollInput,
  periodBounds,
  type OpenPeriodInput,
} from "@/lib/payroll/schemas";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

type PeriodWithCompany = PayrollPeriod & {
  company: { id: string; tenantId: string; timezone: string; currency: string };
};

export async function loadPeriodForActor(
  db: Prisma.TransactionClient,
  actor: ActorContext,
  periodId: string,
): Promise<PeriodWithCompany> {
  if (typeof periodId !== "string" || periodId.trim().length === 0) {
    throw domainError("VALIDATION_FAILED", { periodId: "must_not_be_empty" });
  }
  const period = await db.payrollPeriod.findUnique({
    where: { id: periodId },
    include: {
      company: {
        select: { id: true, tenantId: true, timezone: true, currency: true },
      },
    },
  });
  if (!period) throw domainError("NOT_FOUND");
  if (period.tenantId !== actor.tenantId) {
    throw domainError("TENANT_SCOPE_VIOLATION");
  }
  if (!companyWideIds(actor).includes(period.companyId)) {
    throw domainError("FORBIDDEN_SCOPE");
  }
  return period;
}

export async function listPeriods(
  actor: ActorContext,
  filter: {
    companyId?: string | null;
    status?: string;
    periodMonth?: string;
    limit?: number;
    cursor?: string;
  } = {},
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.period.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  let companyIds = companyWideIds(actor);
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    companyIds = [company.id];
  }
  const where: Prisma.PayrollPeriodWhereInput = {
    tenantId: actor.tenantId,
    companyId: { in: companyIds },
  };
  if (filter.status) {
    if (filter.status !== "OPEN" && filter.status !== "CLOSED") {
      throw domainError("VALIDATION_FAILED", {
        status: "validation.invalid_status",
      });
    }
    where.status = filter.status;
  }
  if (filter.periodMonth) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.periodMonth.trim())) {
      throw domainError("VALIDATION_FAILED", {
        periodMonth: "validation.period_month",
      });
    }
    where.periodMonth = filter.periodMonth.trim();
  }
  const rawLimit = Number(filter.limit ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const cursorId = filter.cursor ? decodeIdCursor(filter.cursor) : null;
  const rows = await db.payrollPeriod.findMany({
    where,
    orderBy: [{ periodMonth: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    data: page,
    nextCursor:
      hasMore && page.length > 0
        ? encodeIdCursor(page[page.length - 1].id)
        : null,
  };
}

export async function getPeriod(
  actor: ActorContext,
  periodId: string,
  tx?: Prisma.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.period.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const period = await loadPeriodForActor(
    db as Prisma.TransactionClient,
    actor,
    periodId,
  );
  const populationCount = await db.populationSnapshot.count({
    where: { tenantId: actor.tenantId, periodId: period.id, runId: null },
  });
  const { company: _company, ...rest } = period;
  void _company;
  return { ...rest, populationCount };
}

/**
 * Opens a payroll period for one company. periodMonth is YYYY-MM and unique
 * per company; cutOffDate defaults to the last day of the month and must stay
 * inside the period (no overlapping period for the same company/month).
 */
export async function openPeriod(
  actor: ActorContext,
  input: OpenPeriodInput,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.period.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(openPeriodSchema, input);
  if (
    parsed.periodType !== undefined &&
    parsed.periodType !== null &&
    parsed.periodType.trim().length > 0
  ) {
    throw domainError("VALIDATION_FAILED", {
      periodType: "validation.not_supported",
    });
  }
  const { start, end } = periodBounds(parsed.periodMonth);
  const cutOffDate = parsed.cutOffDate ?? end;
  if (
    cutOffDate.getTime() < start.getTime() ||
    cutOffDate.getTime() > end.getTime()
  ) {
    throw domainError("VALIDATION_FAILED", {
      cutOffDate: "must_be_inside_period",
    });
  }
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{ status: number; body: { period: PayrollPeriod } }> => {
    const company = await assertCompanyAccess(db, actor, parsed.companyId);
    const existing = await db.payrollPeriod.findUnique({
      where: {
        companyId_periodMonth: {
          companyId: company.id,
          periodMonth: parsed.periodMonth,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw domainError("CONFLICT_STATE", {
        periodMonth: "period_already_exists",
      });
    }
    const timezone =
      parsed.timezone?.trim() || company.timezone || "Asia/Jakarta";
    let period: PayrollPeriod;
    try {
      period = await db.payrollPeriod.create({
        data: {
          tenantId: actor.tenantId,
          companyId: company.id,
          periodMonth: parsed.periodMonth,
          cutOffDate,
          timezone,
          status: "OPEN",
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw domainError("CONFLICT_STATE", {
          periodMonth: "period_already_exists",
        });
      }
      throw error;
    }
    await writeAudit(db, {
      ctx: actor,
      companyId: company.id,
      action: "PAYROLL_PERIOD_OPENED",
      entityType: "PayrollPeriod",
      entityId: period.id,
      after: {
        companyId: company.id,
        periodMonth: period.periodMonth,
        cutOffDate: period.cutOffDate.toISOString().slice(0, 10),
        timezone: period.timezone,
        status: period.status,
      },
    });
    return { status: 201, body: { period } };
  };
  return runPayrollMutation(
    actor,
    "POST /api/v1/payroll/periods",
    {
      companyId: parsed.companyId,
      periodMonth: parsed.periodMonth,
      cutOffDate: cutOffDate.toISOString(),
      timezone: parsed.timezone ?? null,
    },
    options,
    execute,
  );
}

/**
 * Closes an OPEN period: rejects when an active (non-FINALIZED/PAID) run
 * exists, takes the immutable PopulationSnapshot for the company, and locks
 * the period. Re-closing a CLOSED period is CONFLICT_STATE.
 */
export async function closePeriod(
  actor: ActorContext,
  periodId: string,
  options?: Prisma.TransactionClient | PayrollMutationOptions,
) {
  requirePermission(actor, "hris.payroll.period.manage", {
    tenantId: actor.tenantId,
  });
  assertPayrollWritable(actor);
  const parsed = parsePayrollInput(closePeriodSchema, {});
  void parsed;
  const execute = async (
    db: Prisma.TransactionClient,
  ): Promise<{
    status: number;
    body: { period: PayrollPeriod; populationCount: number };
  }> => {
    const period = await loadPeriodForActor(db, actor, periodId);
    if (period.status === "CLOSED") {
      throw domainError("CONFLICT_STATE", { periodId: "already_closed" });
    }
    const activeRun = await db.payrollRun.findFirst({
      where: {
        tenantId: actor.tenantId,
        periodId: period.id,
        status: { notIn: ["FINALIZED", "PAID"] },
      },
      select: { id: true, status: true },
    });
    if (activeRun) {
      throw domainError(
        "CONFLICT_STATE",
        { runs: "active_run_exists" },
        "Cannot close a period with an active payroll run.",
      );
    }
    const bounds = periodBounds(period.periodMonth);
    const members = await loadPopulation(db, {
      tenantId: actor.tenantId,
      companyId: period.companyId,
      periodStart: bounds.start,
      periodEnd: bounds.end,
      cutOffDate: period.cutOffDate,
    });
    const snapshotAt = new Date();
    const populationCount = await createPopulationSnapshots(db, {
      tenantId: actor.tenantId,
      periodId: period.id,
      runId: null,
      members,
      snapshotAt,
    });
    const updated = await db.payrollPeriod.update({
      where: { id: period.id },
      data: { status: "CLOSED", closedAt: snapshotAt },
    });
    await writeAudit(db, {
      ctx: actor,
      companyId: period.companyId,
      action: "PAYROLL_PERIOD_CLOSED",
      entityType: "PayrollPeriod",
      entityId: period.id,
      before: {
        periodMonth: period.periodMonth,
        status: "OPEN",
      },
      after: {
        periodMonth: updated.periodMonth,
        status: updated.status,
        closedAt: snapshotAt.toISOString(),
        populationCount,
      },
    });
    return {
      status: 200,
      body: { period: updated, populationCount },
    };
  };
  return runPayrollMutation(
    actor,
    `POST /api/v1/payroll/periods/${periodId}/close`,
    { periodId },
    options,
    execute,
  );
}
