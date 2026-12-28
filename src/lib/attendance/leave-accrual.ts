import type { Prisma } from "@/generated/prisma/client";
import { ulid } from "ulid";
import { writeAudit } from "@/lib/audit/write";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import {
  computeAccrualGrant,
  computeAvailable,
  computeCarryForward,
  computeCarryForwardExpiry,
  toLeaveNumber,
  type LeaveBalanceAmounts,
} from "@/lib/attendance/leave-calc";
import {
  carryForwardLeaveBalance,
  expireLeaveBalance,
  getOrCreateLeaveBalance,
  grantLeaveBalance,
} from "@/lib/attendance/leave-balances";
type LeaveAccrualStats = {
  tenants: number;
  employees: number;
  grants: number;
  carryForwards: number;
  expiries: number;
};
type AccrualBalance = {
  id: string;
  opening: unknown;
  granted: unknown;
  carriedForward: unknown;
  used: unknown;
  pending: unknown;
  expired: unknown;
};
type AccrualLeaveType = {
  id: string;
  tenantId: string;
  code: string;
  accrualMethod: string;
  annualQuota: unknown;
  carryForwardCap: unknown;
  expiryPolicy: unknown;
  eligibleEmploymentTypes: string[];
};
function isEmploymentTypeEligible(
  eligibleEmploymentTypes: readonly string[],
  employmentTypeCode: string | null,
): boolean {
  if (eligibleEmploymentTypes.length === 0) return true;
  if (!employmentTypeCode) return false;
  const normalized = employmentTypeCode.trim().toUpperCase();
  return eligibleEmploymentTypes.some(
    (code) => code.trim().toUpperCase() === normalized,
  );
}
function pad2(value: number): string {
  return String(value).padStart(2, "0");
}
function datePartsInTimeZone(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const year = Number(parts.find((part) => part.type === "year")?.value);
    const month = Number(parts.find((part) => part.type === "month")?.value);
    const day = Number(parts.find((part) => part.type === "day")?.value);
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      return { year, month, day };
    }
  } catch {
    // fall through to UTC
  }
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}
function policyObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
function policyCarryForwardPct(type: AccrualLeaveType): number | null {
  const policy = policyObject(type.expiryPolicy);
  if (!policy) return null;
  const pct = policy.carryForwardPct;
  return typeof pct === "number" && Number.isFinite(pct) ? pct : null;
}
function policyExpiryText(type: AccrualLeaveType): string | null {
  const policy = policyObject(type.expiryPolicy);
  if (!policy) return null;
  const expiry = policy.expiry;
  return typeof expiry === "string" && /^\d{2}-\d{2}$/.test(expiry)
    ? expiry
    : null;
}
function parseMonthDay(text: unknown): { month: number; day: number } | null {
  if (typeof text !== "string") return null;
  const match = /^(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { month, day };
}
function balanceAmounts(balance: AccrualBalance): LeaveBalanceAmounts {
  return {
    opening: toLeaveNumber(balance.opening),
    granted: toLeaveNumber(balance.granted),
    carriedForward: toLeaveNumber(balance.carriedForward),
    used: toLeaveNumber(balance.used),
    pending: toLeaveNumber(balance.pending),
    expired: toLeaveNumber(balance.expired),
  };
}
async function hasLedgerMarker(
  db: Prisma.TransactionClient,
  marker: {
    tenantId: string;
    employeeId: string;
    leaveTypeId: string;
    bucket: string;
    referenceType: string;
    referenceId: string;
  },
): Promise<boolean> {
  const count = await db.leaveBalanceLedger.count({
    where: {
      tenantId: marker.tenantId,
      employeeId: marker.employeeId,
      leaveTypeId: marker.leaveTypeId,
      bucket: marker.bucket,
      referenceType: marker.referenceType,
      referenceId: marker.referenceId,
    },
  });
  return count > 0;
}
/**
 * Runs monthly accrual, period-start carry-forward and post-expiry cleanup for
 * every active employment. Safe to rerun: each grant/carry/expiry is guarded
 * by a ledger marker keyed to the employee, leave type and period.
 */
export async function runLeaveAccrualJob(
  now: Date,
  options: { tenantId?: string; tx?: Prisma.TransactionClient } = {},
): Promise<LeaveAccrualStats> {
  if (!options.tx) {
    return getPlatformPrisma().$transaction((tx) =>
      runLeaveAccrualJob(now, { ...options, tx }),
    );
  }
  const db: Prisma.TransactionClient = options.tx;
  const stats = {
    tenants: 0,
    employees: 0,
    grants: 0,
    carryForwards: 0,
    expiries: 0,
  };
  const tenantFilter = options.tenantId ? { tenantId: options.tenantId } : {};
  const [employees, leaveTypes] = await Promise.all([
    db.employee.findMany({
      where: {
        ...tenantFilter,
        status: { in: ["PROBATION", "ACTIVE", "NOTICE_PERIOD"] },
      },
      select: {
        id: true,
        tenantId: true,
        companyId: true,
        company: { select: { timezone: true } },
        employment: {
          select: {
            startDate: true,
            endDate: true,
            employmentType: { select: { code: true } },
          },
        },
      },
      orderBy: [{ tenantId: "asc" }, { id: "asc" }],
    }),
    db.leaveType.findMany({
      where: { ...tenantFilter, active: true },
      orderBy: [{ tenantId: "asc" }, { code: "asc" }],
    }),
  ]);
  const typesByTenant = new Map<string, AccrualLeaveType[]>();
  for (const type of leaveTypes) {
    const list = typesByTenant.get(type.tenantId);
    if (list) list.push(type);
    else typesByTenant.set(type.tenantId, [type]);
  }
  const seenTenants = new Set<string>();
  const tenantStats = new Map<
    string,
    {
      employees: number;
      grants: number;
      carryForwards: number;
      expiries: number;
    }
  >();
  const configCache = new Map<string, unknown>();
  async function configValue(
    tenantId: string,
    companyId: string | null,
    key: string,
  ): Promise<unknown> {
    const cacheKey = `${tenantId}|${companyId ?? "*"}|${key}`;
    if (configCache.has(cacheKey)) return configCache.get(cacheKey);
    const value = await getConfig<unknown>(
      tenantId,
      companyId,
      "LEAVE",
      key,
      options.tx,
    );
    configCache.set(cacheKey, value);
    return value;
  }
  for (const employee of employees) {
    const types = typesByTenant.get(employee.tenantId) ?? [];
    if (types.length === 0) continue;
    const parts = datePartsInTimeZone(now, employee.company.timezone);
    const nowDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    if (
      employee.employment?.startDate &&
      employee.employment.startDate.getTime() > nowDate.getTime()
    ) {
      continue;
    }
    if (
      employee.employment?.endDate &&
      employee.employment.endDate.getTime() < nowDate.getTime()
    ) {
      continue;
    }
    seenTenants.add(employee.tenantId);
    stats.employees += 1;
    let currentTenantStats = tenantStats.get(employee.tenantId);
    if (!currentTenantStats) {
      currentTenantStats = {
        employees: 0,
        grants: 0,
        carryForwards: 0,
        expiries: 0,
      };
      tenantStats.set(employee.tenantId, currentTenantStats);
    }
    currentTenantStats.employees += 1;
    const employmentTypeCode =
      employee.employment?.employmentType?.code ?? null;
    const quotaOverrides = await db.employeeLeaveQuotaOverride.findMany({
      where: {
        tenantId: employee.tenantId,
        employeeId: employee.id,
        periodYear: parts.year,
      },
      select: { leaveTypeId: true, annualQuota: true },
    });
    const overrideMap = new Map(
      quotaOverrides.map((row) => [row.leaveTypeId, row.annualQuota]),
    );
    for (const type of types) {
      if (
        !isEmploymentTypeEligible(
          type.eligibleEmploymentTypes,
          employmentTypeCode,
        )
      ) {
        continue;
      }
      const baseAnnualQuota =
        type.annualQuota === null || type.annualQuota === undefined
          ? null
          : toLeaveNumber(type.annualQuota);
      const overrideQuota = overrideMap.get(type.id);
      const annualQuota =
        overrideQuota === undefined
          ? baseAnnualQuota
          : toLeaveNumber(overrideQuota);
      const carryCap =
        type.carryForwardCap === null || type.carryForwardCap === undefined
          ? null
          : toLeaveNumber(type.carryForwardCap);
      if (
        type.accrualMethod === "MONTHLY" ||
        type.accrualMethod === "ANNUAL_GRANT"
      ) {
        const periodKey =
          type.accrualMethod === "MONTHLY"
            ? `${parts.year}-${pad2(parts.month)}`
            : `${parts.year}`;
        const marker = await hasLedgerMarker(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          leaveTypeId: type.id,
          bucket: "GRANT",
          referenceType: "LEAVE_ACCRUAL",
          referenceId: periodKey,
        });
        if (!marker && annualQuota !== null && annualQuota > 0) {
          const balance = await getOrCreateLeaveBalance(db, {
            tenantId: employee.tenantId,
            employeeId: employee.id,
            leaveTypeId: type.id,
            periodYear: parts.year,
          });
          const grant = computeAccrualGrant({
            accrualMethod: type.accrualMethod,
            annualQuota,
            granted: toLeaveNumber(balance.granted),
          });
          if (grant > 0) {
            await grantLeaveBalance(db, {
              balanceId: balance.id,
              days: grant,
              reason:
                type.accrualMethod === "MONTHLY"
                  ? `Monthly accrual ${periodKey}`
                  : `Annual grant ${periodKey}`,
              referenceType: "LEAVE_ACCRUAL",
              referenceId: periodKey,
            });
            stats.grants += 1;
            currentTenantStats.grants += 1;
          }
        }
      }
      const policyPct = policyCarryForwardPct(type);
      if (
        parts.month === 1 &&
        parts.day === 1 &&
        (carryCap !== null || policyPct !== null)
      ) {
        const previousYear = parts.year - 1;
        const marker = await hasLedgerMarker(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          leaveTypeId: type.id,
          bucket: "CARRY_FORWARD",
          referenceType: "LEAVE_CARRY_FORWARD",
          referenceId: `${previousYear}->${parts.year}`,
        });
        if (!marker) {
          const previous = await db.leaveBalance.findUnique({
            where: {
              employeeId_leaveTypeId_periodYear: {
                employeeId: employee.id,
                leaveTypeId: type.id,
                periodYear: previousYear,
              },
            },
          });
          if (previous) {
            const previousAvailable = computeAvailable(
              balanceAmounts(previous),
            );
            const rawPct = await configValue(
              employee.tenantId,
              employee.companyId,
              "carry_forward_default_pct",
            );
            const defaultPct =
              typeof rawPct === "number" && Number.isFinite(rawPct)
                ? rawPct
                : 50;
            const amount = computeCarryForward({
              previousAvailable,
              carryForwardPct: policyPct ?? defaultPct,
              carryForwardCap: carryCap,
            });
            if (amount > 0) {
              const balance = await getOrCreateLeaveBalance(db, {
                tenantId: employee.tenantId,
                employeeId: employee.id,
                leaveTypeId: type.id,
                periodYear: parts.year,
              });
              await carryForwardLeaveBalance(db, {
                balanceId: balance.id,
                days: amount,
                reason: `Carry forward ${previousYear}->${parts.year}`,
                referenceType: "LEAVE_CARRY_FORWARD",
                referenceId: `${previousYear}->${parts.year}`,
              });
              stats.carryForwards += 1;
              currentTenantStats.carryForwards += 1;
            }
          }
        }
      }
      const rawExpiry = await configValue(
        employee.tenantId,
        employee.companyId,
        "carry_forward_expiry",
      );
      const expiryText =
        policyExpiryText(type) ??
        (typeof rawExpiry === "string" ? rawExpiry : "03-31");
      const expiry = parseMonthDay(expiryText) ?? { month: 3, day: 31 };
      const afterExpiry =
        parts.month > expiry.month ||
        (parts.month === expiry.month && parts.day >= expiry.day);
      if (afterExpiry) {
        const referenceId = `${parts.year}-${pad2(expiry.month)}-${pad2(expiry.day)}`;
        const marker = await hasLedgerMarker(db, {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          leaveTypeId: type.id,
          bucket: "EXPIRE",
          referenceType: "LEAVE_CARRY_FORWARD_EXPIRY",
          referenceId,
        });
        if (!marker) {
          const balance = await db.leaveBalance.findUnique({
            where: {
              employeeId_leaveTypeId_periodYear: {
                employeeId: employee.id,
                leaveTypeId: type.id,
                periodYear: parts.year,
              },
            },
          });
          if (balance) {
            const amounts = balanceAmounts(balance);
            const amount = computeCarryForwardExpiry({
              carriedForward: amounts.carriedForward,
              expired: amounts.expired,
              availableBeforeExpiry: computeAvailable(amounts),
            });
            if (amount > 0) {
              await expireLeaveBalance(db, {
                balanceId: balance.id,
                days: amount,
                reason: `Carry forward expiry ${referenceId}`,
                referenceType: "LEAVE_CARRY_FORWARD_EXPIRY",
                referenceId,
              });
              stats.expiries += 1;
              currentTenantStats.expiries += 1;
            }
          }
        }
      }
    }
  }
  stats.tenants = seenTenants.size;
  const runId = ulid();
  for (const [tenantId, counts] of tenantStats) {
    const actions = counts.grants + counts.carryForwards + counts.expiries;
    if (actions === 0) continue;
    await writeAudit(db, {
      ctx: { tenantId },
      action: "LEAVE_ACCRUAL_COMPLETED",
      entityType: "LeaveAccrualRun",
      entityId: runId,
      after: {
        runId,
        triggeredAt: now.toISOString(),
        employees: counts.employees,
        grants: counts.grants,
        carryForwards: counts.carryForwards,
        expiries: counts.expiries,
      },
    });
  }
  return stats;
}
