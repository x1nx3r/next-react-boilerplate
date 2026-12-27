import { Prisma } from "@/generated/prisma/client";
import type { Prisma as PrismaTypes } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { canViewSalary } from "@/lib/payroll/access";
import { toDecimal } from "@/lib/payroll/calc/money";
import { loadRunForActor } from "@/lib/payroll/runs";
export type VarianceItemInput = {
  employeeId: string;
  componentCode: string;
  amount: Prisma.Decimal | string | number;
};
export type VarianceRow = {
  employeeId: string;
  componentCode: string;
  current: string;
  previous: string;
  delta: string;
  deltaPct: number | null;
  flagged: boolean;
};
export type MaskedVarianceRow = Omit<
  VarianceRow,
  "current" | "previous" | "delta" | "deltaPct" | "flagged"
> & {
  current: null;
  previous: null;
  delta: null;
  deltaPct: null;
  flagged: null;
};
/**
 * Normalizes the configured variance threshold to a ratio. A value above 1
 * is interpreted as a percentage (10 -> 0.10); the default is 10%.
 */
export function normalizeVarianceThreshold(raw: unknown): Prisma.Decimal {
  const fallback = new Prisma.Decimal("0.1");
  if (raw === null || raw === undefined || raw === "") return fallback;
  let value: Prisma.Decimal;
  try {
    value = new Prisma.Decimal(raw as Prisma.Decimal | string | number);
  } catch {
    return fallback;
  }
  if (!value.isFinite() || value.lessThan(0)) return fallback;
  if (value.greaterThan(1)) return value.div(100);
  return value;
}
/** Pure variance computation per employee + component. */
export function computeRunVarianceRows(
  currentItems: readonly VarianceItemInput[],
  previousItems: readonly VarianceItemInput[],
  threshold: Prisma.Decimal,
): VarianceRow[] {
  type Bucket = {
    employeeId: string;
    componentCode: string;
    current: Prisma.Decimal;
    previous: Prisma.Decimal;
  };
  const buckets = new Map<string, Bucket>();
  const accumulate = (
    items: readonly VarianceItemInput[],
    field: "current" | "previous",
  ) => {
    for (const item of items) {
      const key = `${item.employeeId}\u0000${item.componentCode}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          employeeId: item.employeeId,
          componentCode: item.componentCode,
          current: new Prisma.Decimal(0),
          previous: new Prisma.Decimal(0),
        };
        buckets.set(key, bucket);
      }
      bucket[field] = bucket[field].plus(toDecimal(item.amount));
    }
  };
  accumulate(currentItems, "current");
  accumulate(previousItems, "previous");
  const rows = [...buckets.values()]
    .sort(
      (left, right) =>
        left.employeeId.localeCompare(right.employeeId) ||
        left.componentCode.localeCompare(right.componentCode),
    )
    .map((bucket) => {
      const current = bucket.current.toDecimalPlaces(
        2,
        Prisma.Decimal.ROUND_HALF_UP,
      );
      const previous = bucket.previous.toDecimalPlaces(
        2,
        Prisma.Decimal.ROUND_HALF_UP,
      );
      const delta = current
        .minus(previous)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      let deltaPct: number | null;
      let flagged: boolean;
      if (previous.isZero()) {
        deltaPct = current.isZero() ? 0 : null;
        flagged = !current.isZero();
      } else {
        deltaPct = delta
          .div(previous.abs())
          .times(100)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
          .toNumber();
        flagged = delta
          .abs()
          .div(previous.abs())
          .greaterThanOrEqualTo(threshold);
      }
      return {
        employeeId: bucket.employeeId,
        componentCode: bucket.componentCode,
        current: current.toFixed(2),
        previous: previous.toFixed(2),
        delta: delta.toFixed(2),
        deltaPct,
        flagged,
      };
    });
  return rows;
}
async function findPreviousFinalizedRun(
  db: PrismaTypes.TransactionClient,
  run: {
    id: string;
    tenantId: string;
    companyId: string;
    createdAt: Date;
    period: { cutOffDate: Date; periodMonth: string };
  },
) {
  return db.payrollRun.findFirst({
    where: {
      tenantId: run.tenantId,
      companyId: run.companyId,
      id: { not: run.id },
      status: { in: ["FINALIZED", "PAID"] },
      OR: [
        { period: { cutOffDate: { lt: run.period.cutOffDate } } },
        {
          AND: [
            { period: { cutOffDate: run.period.cutOffDate } },
            { createdAt: { lt: run.createdAt } },
          ],
        },
      ],
    },
    orderBy: [
      { period: { cutOffDate: "desc" } },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    select: { id: true },
  });
}
async function loadVarianceItems(
  db: PrismaTypes.TransactionClient,
  tenantId: string,
  runId: string,
  includeAmounts: boolean,
): Promise<VarianceItemInput[]> {
  if (!includeAmounts) {
    const rows = await db.payrollItem.findMany({
      where: { tenantId, runId },
      select: { employeeId: true, componentCode: true },
      distinct: ["employeeId", "componentCode"],
    });
    return rows.map((row) => ({
      employeeId: row.employeeId,
      componentCode: row.componentCode,
      amount: 0,
    }));
  }
  const groups = await db.payrollItem.groupBy({
    by: ["employeeId", "componentCode"],
    where: { tenantId, runId },
    _sum: { amount: true },
  });
  return groups.map((group) => ({
    employeeId: group.employeeId,
    componentCode: group.componentCode,
    amount: group._sum.amount ?? 0,
  }));
}
export async function getRunVariance(
  actor: ActorContext,
  runId: string,
  tx?: PrismaTypes.TransactionClient,
  options?: { limit?: number; offset?: number },
) {
  requirePermission(actor, "hris.payroll.run.read", {
    tenantId: actor.tenantId,
  });
  const db = tx ?? getPlatformPrisma();
  const run = await loadRunForActor(db, actor, runId);
  const previousRun = await findPreviousFinalizedRun(db, run);
  const salaryVisible = canViewSalary(actor);
  const [currentItems, previousItems, thresholdRaw] = await Promise.all([
    loadVarianceItems(db, actor.tenantId, run.id, salaryVisible),
    previousRun
      ? loadVarianceItems(db, actor.tenantId, previousRun.id, salaryVisible)
      : Promise.resolve([]),
    getConfig<unknown>(
      actor.tenantId,
      run.companyId,
      "PAYROLL",
      "variance_threshold",
      db,
    ),
  ]);
  const threshold = normalizeVarianceThreshold(thresholdRaw);
  const rows = previousRun
    ? computeRunVarianceRows(currentItems, previousItems, threshold)
    : [];
  const total = rows.length;
  const offset = Math.max(0, Math.trunc(options?.offset ?? 0));
  const limit = options?.limit;
  const pageRows =
    limit !== undefined
      ? rows.slice(offset, offset + Math.max(0, Math.trunc(limit)))
      : rows;
  if (!salaryVisible) {
    const masked: MaskedVarianceRow[] = pageRows.map((row) => ({
      employeeId: row.employeeId,
      componentCode: row.componentCode,
      current: null,
      previous: null,
      delta: null,
      deltaPct: null,
      flagged: null,
    }));
    return {
      status: 200,
      body: {
        currentRunId: run.id,
        previousRunId: previousRun?.id ?? null,
        threshold: threshold.toFixed(4),
        total,
        rows: masked,
        maskedFields: [
          "rows.current",
          "rows.previous",
          "rows.delta",
          "rows.deltaPct",
          "rows.flagged",
        ],
      },
    };
  }
  return {
    status: 200,
    body: {
      currentRunId: run.id,
      previousRunId: previousRun?.id ?? null,
      threshold: threshold.toFixed(4),
      total,
      rows: pageRows,
    },
  };
}
