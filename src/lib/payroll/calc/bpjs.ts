import { Prisma } from "@/generated/prisma/client";
import {
  decimalString,
  roundHalfUp,
  sumDecimals,
  toDecimal,
  type MoneyInput,
} from "@/lib/payroll/calc/money";
import type { CalcResult, CalcTrace } from "@/lib/payroll/calc/types";

const BPJS_CATEGORIES = ["KESEHATAN", "JHT", "JP"] as const;
export type BpjsCategory = "KESEHATAN" | "JHT" | "JP";

export type BpjsCategoryRates = {
  employee?: number | string;
  employer?: number | string;
  cap?: number | string | null;
};

export type BpjsRates = Partial<
  Record<"kesehatan" | "jht" | "jp", BpjsCategoryRates>
> & {
  KESEHATAN?: BpjsCategoryRates;
  JHT?: BpjsCategoryRates;
  JP?: BpjsCategoryRates;
};

export const DEFAULT_BPJS_RATES: BpjsRates = {
  kesehatan: { employee: 0.01, employer: 0.04, cap: 12000000 },
  jht: { employee: 0.02, employer: 0.037 },
  jp: { employee: 0.01, employer: 0.02, cap: 10000000 },
};

function rateKeyFor(category: BpjsCategory): "kesehatan" | "jht" | "jp" {
  return category.toLowerCase() as "kesehatan" | "jht" | "jp";
}

export function bpjsCategoryRates(
  rates: BpjsRates | null | undefined,
  category: BpjsCategory,
): BpjsCategoryRates {
  const source = rates ?? DEFAULT_BPJS_RATES;
  const key = rateKeyFor(category);
  return source[key] ?? source[category] ?? {};
}

export type BpjsShareInput = {
  base: MoneyInput;
  rate?: number | string | null;
  ceiling?: MoneyInput | null;
  category?: BpjsCategory;
  share?: "employee" | "employer";
};

/**
 * share = min(base, ceiling) * rate, rounded half-up to 2 decimals.
 * Without a positive ceiling the whole base is used.
 */
export function calculateBpjsShare(input: BpjsShareInput): CalcResult {
  const base = toDecimal(input.base);
  if (base.isNegative()) {
    throw new RangeError("BPJS base must not be negative.");
  }
  const ceiling =
    input.ceiling === null || input.ceiling === undefined
      ? null
      : toDecimal(input.ceiling);
  const cappedBase =
    ceiling !== null && ceiling.greaterThan(0) && base.greaterThan(ceiling)
      ? ceiling
      : base;
  const rate = toDecimal(input.rate ?? 0);
  if (rate.isNegative()) {
    throw new RangeError("BPJS rate must not be negative.");
  }
  const amount = roundHalfUp(cappedBase.mul(rate), 2);
  const trace: CalcTrace = {
    formula: "min(base, ceiling) * rate",
    inputs: {
      base: base.toFixed(2),
      ceiling:
        ceiling === null || ceiling.lessThanOrEqualTo(0)
          ? null
          : ceiling.toFixed(2),
      cappedBase: cappedBase.toFixed(2),
      rate: rate.toString(),
      category: input.category ?? null,
      share: input.share ?? null,
    },
    result: decimalString(amount),
  };
  return { amount, trace };
}

export type BpjsCategoryBreakdown = {
  category: BpjsCategory;
  employee: Prisma.Decimal;
  employer: Prisma.Decimal;
  employeeTrace: CalcTrace;
  employerTrace: CalcTrace;
};

export type BpjsBreakdown = {
  items: BpjsCategoryBreakdown[];
  employeeTotal: Prisma.Decimal;
  employerTotal: Prisma.Decimal;
};

/**
 * Computes employee and employer shares for Kesehatan, JHT and JP based on the
 * configured rates (PAYROLL.bpjs_rates). Employee shares are deductions;
 * employer shares are EMPLOYER_COST items and never reduce net pay.
 */
export function calculateBpjs(input: {
  base: MoneyInput;
  rates?: BpjsRates | null;
}): BpjsBreakdown {
  const items: BpjsCategoryBreakdown[] = BPJS_CATEGORIES.map((category) => {
    const rates = bpjsCategoryRates(input.rates, category);
    const employee = calculateBpjsShare({
      base: input.base,
      rate: rates.employee,
      ceiling: rates.cap ?? null,
      category,
      share: "employee",
    });
    const employer = calculateBpjsShare({
      base: input.base,
      rate: rates.employer,
      ceiling: rates.cap ?? null,
      category,
      share: "employer",
    });
    return {
      category,
      employee: employee.amount,
      employer: employer.amount,
      employeeTrace: employee.trace,
      employerTrace: employer.trace,
    };
  });
  return {
    items,
    employeeTotal: sumDecimals(items.map((item) => item.employee)),
    employerTotal: sumDecimals(items.map((item) => item.employer)),
  };
}
