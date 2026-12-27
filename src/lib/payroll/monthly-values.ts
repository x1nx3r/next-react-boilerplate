import { Prisma } from "@/generated/prisma/client";
import type { Prisma as PrismaTypes } from "@/generated/prisma/client";
import type { ActorContext } from "@/lib/identity/actor-core";
import { requirePermission } from "@/lib/identity/authorize";
import { getConfig } from "@/lib/platform/config";
import { getPlatformPrisma } from "@/lib/platform/db";
import { domainError } from "@/lib/platform/errors";
import {
  assertCompanyAccess,
  canViewSalary,
  companyWideIds,
} from "@/lib/payroll/access";
import { roundHalfUp, toDecimal } from "@/lib/payroll/calc/money";
import { loadPopulation } from "@/lib/payroll/population";
import { periodBounds } from "@/lib/payroll/schemas";
const PERIOD_MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
export type MonthlyizationMethod = "MONTHLY" | "ANNUAL_DIV_12" | "ANNUAL";
export type MonthlyValueComponent = {
  componentCode: string;
  amount: string;
};
export type MonthlyValueRow = {
  companyId: string;
  employeeId: string;
  periodMonth: string;
  effectiveDate: string;
  monthlyizationMethod: MonthlyizationMethod;
  components: MonthlyValueComponent[];
  amount: string;
};
function normalizeMethod(value: unknown): MonthlyizationMethod {
  const normalized =
    typeof value === "string" ? value.trim().toUpperCase() : "";
  if (normalized === "ANNUAL_DIV_12" || normalized === "ANNUAL") {
    return normalized;
  }
  return "MONTHLY";
}
/** Applies the configured monthlyization method to a money amount. */
export function monthlyizeAmount(
  amount: Prisma.Decimal,
  method: unknown,
): Prisma.Decimal {
  const normalized = normalizeMethod(method);
  const value = toDecimal(amount);
  if (normalized === "ANNUAL_DIV_12" || normalized === "ANNUAL") {
    return roundHalfUp(value.div(12), 2);
  }
  return roundHalfUp(value, 2);
}
function snakeUpper(value: string): string {
  return value
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}
type ComponentLookup = {
  code: string;
  name: string;
  type: string;
  defaultAmount: Prisma.Decimal | null;
  pph21Flag: boolean;
  bpjsCategory: string | null;
};
function resolveAllowanceCode(
  components: readonly ComponentLookup[],
  rawCode: string,
): string {
  const upper = snakeUpper(rawCode || "ALLOWANCE");
  const exact = components.find(
    (component) => snakeUpper(component.code) === upper,
  );
  if (exact) return exact.code;
  const prefixed = components.find(
    (component) =>
      component.type === "EARNING" &&
      snakeUpper(component.code) === `ALLOWANCE_${upper}`,
  );
  if (prefixed) return prefixed.code;
  const suffix = components.find(
    (component) =>
      component.type === "EARNING" &&
      snakeUpper(component.code).endsWith(`_${upper}`),
  );
  if (suffix) return suffix.code;
  return `ALLOWANCE_${upper}`;
}
function collectCompensationComponents(
  components: readonly ComponentLookup[],
  compensation: {
    baseSalary: Prisma.Decimal;
    allowances: Prisma.JsonValue;
  },
): MonthlyValueComponent[] {
  const totals = new Map<string, Prisma.Decimal>();
  totals.set("BASIC", compensation.baseSalary);
  const add = (code: string, amount: Prisma.Decimal) => {
    totals.set(code, (totals.get(code) ?? new Prisma.Decimal(0)).plus(amount));
  };
  const rawAllowances = compensation.allowances;
  if (rawAllowances !== null && rawAllowances !== undefined) {
    if (Array.isArray(rawAllowances)) {
      for (const entry of rawAllowances) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          continue;
        }
        const record = entry as Record<string, unknown>;
        const rawCode =
          typeof record.code === "string" && record.code.trim().length > 0
            ? record.code
            : "ALLOWANCE";
        try {
          add(
            resolveAllowanceCode(components, rawCode),
            toDecimal(record.amount as Prisma.Decimal | string | number),
          );
        } catch {
          // Skip malformed allowance entries; calculation validates them.
        }
      }
    } else if (typeof rawAllowances === "object" && rawAllowances !== null) {
      for (const [rawCode, value] of Object.entries(
        rawAllowances as Record<string, unknown>,
      )) {
        try {
          add(
            resolveAllowanceCode(components, rawCode),
            toDecimal(value as Prisma.Decimal | string | number),
          );
        } catch {
          // Skip malformed allowance entries; calculation validates them.
        }
      }
    }
  } else {
    for (const component of components) {
      if (component.type !== "EARNING") continue;
      if (component.pph21Flag || component.bpjsCategory) continue;
      if (snakeUpper(component.code) === "BASIC") continue;
      if (!component.defaultAmount || component.defaultAmount.lte(0)) continue;
      add(component.code, component.defaultAmount);
    }
  }
  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([componentCode, amount]) => ({
      componentCode,
      amount: roundHalfUp(amount, 2).toFixed(2),
    }));
}
export async function getMonthlyValue(
  actor: ActorContext,
  filter: {
    companyId?: string | null;
    periodMonth?: string;
    employeeId?: string;
  } = {},
  tx?: PrismaTypes.TransactionClient,
) {
  requirePermission(actor, "hris.payroll.monthlyvalue.read", {
    tenantId: actor.tenantId,
  });
  const periodMonth = filter.periodMonth?.trim() ?? "";
  if (!PERIOD_MONTH_PATTERN.test(periodMonth)) {
    throw domainError("VALIDATION_FAILED", {
      periodMonth: "validation.period_month",
    });
  }
  const db = tx ?? getPlatformPrisma();
  let companyIds = companyWideIds(actor);
  if (filter.companyId) {
    const company = await assertCompanyAccess(db, actor, filter.companyId);
    companyIds = [company.id];
  }
  const bounds = periodBounds(periodMonth);
  const rawComponents = await db.salaryComponent.findMany({
    where: { tenantId: actor.tenantId, status: "ACTIVE" },
    orderBy: { code: "asc" },
    select: {
      code: true,
      name: true,
      type: true,
      defaultAmount: true,
      pph21Flag: true,
      bpjsCategory: true,
    },
  });
  const components: ComponentLookup[] = rawComponents.map((component) => ({
    code: component.code,
    name: component.name,
    type: component.type,
    defaultAmount: component.defaultAmount,
    pph21Flag: component.pph21Flag,
    bpjsCategory: component.bpjsCategory,
  }));
  const method = normalizeMethod(
    await getConfig<unknown>(
      actor.tenantId,
      filter.companyId ?? (companyIds.length === 1 ? companyIds[0] : null),
      "PAYROLL",
      "monthlyization_method",
      db,
    ),
  );
  const rows: MonthlyValueRow[] = [];
  for (const companyId of companyIds) {
    const period = await db.payrollPeriod.findUnique({
      where: {
        companyId_periodMonth: { companyId, periodMonth },
      },
      select: { cutOffDate: true },
    });
    const cutOffDate = period?.cutOffDate ?? bounds.end;
    const members = await loadPopulation(db, {
      tenantId: actor.tenantId,
      companyId,
      periodStart: bounds.start,
      periodEnd: bounds.end,
      cutOffDate,
      ...(filter.employeeId ? { employeeIds: [filter.employeeId] } : {}),
    });
    const employeeIds = members.map((member) => member.employeeId);
    if (employeeIds.length === 0) continue;
    const employees = await db.employee.findMany({
      where: {
        tenantId: actor.tenantId,
        id: { in: employeeIds },
      },
      select: {
        id: true,
        compensations: {
          where: { effectiveDate: { lte: cutOffDate } },
          orderBy: { effectiveDate: "asc" },
          select: { effectiveDate: true, baseSalary: true, allowances: true },
        },
      },
    });
    for (const employee of employees) {
      const latest = employee.compensations[employee.compensations.length - 1];
      if (!latest) continue;
      const rawComponentsForEmployee = collectCompensationComponents(
        components,
        latest,
      );
      const monthlyizedComponents: MonthlyValueComponent[] =
        rawComponentsForEmployee.map((component) => ({
          componentCode: component.componentCode,
          amount: monthlyizeAmount(toDecimal(component.amount), method).toFixed(
            2,
          ),
        }));
      const total = roundHalfUp(
        monthlyizedComponents.reduce(
          (sum, component) => sum.plus(toDecimal(component.amount)),
          new Prisma.Decimal(0),
        ),
        2,
      );
      rows.push({
        companyId,
        employeeId: employee.id,
        periodMonth,
        effectiveDate: latest.effectiveDate.toISOString().slice(0, 10),
        monthlyizationMethod: method,
        components: monthlyizedComponents,
        amount: total.toFixed(2),
      });
    }
  }
  rows.sort(
    (left, right) =>
      left.companyId.localeCompare(right.companyId) ||
      left.employeeId.localeCompare(right.employeeId),
  );
  if (!canViewSalary(actor)) {
    return {
      status: 200,
      body: {
        periodMonth,
        monthlyizationMethod: method,
        rows: rows.map((row) => ({
          companyId: row.companyId,
          employeeId: row.employeeId,
          periodMonth: row.periodMonth,
          effectiveDate: row.effectiveDate,
          monthlyizationMethod: row.monthlyizationMethod,
          components: row.components.map((component) => ({
            componentCode: component.componentCode,
            amount: null,
          })),
          amount: null,
        })),
        maskedFields: ["rows.amount", "rows.components.amount"],
      },
    };
  }
  return {
    status: 200,
    body: {
      periodMonth,
      monthlyizationMethod: method,
      rows,
    },
  };
}
