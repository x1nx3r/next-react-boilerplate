import { Prisma } from "@/generated/prisma/client";
import {
  decimalString,
  divideHalfUp,
  roundHalfUp,
  sumDecimals,
  toDecimal,
  type MoneyInput,
} from "@/lib/payroll/calc/money";
import type { CalcResult, CalcTrace } from "@/lib/payroll/calc/types";

export type TaxMethod = "TER_MONTHLY" | "ANNUALIZED";

export type TerBracket = {
  min: number | string;
  max?: number | string | null;
  rate: number | string;
};

export type PtkpTable = Record<string, number | string>;

export const DEFAULT_PTKP_TABLE: PtkpTable = {
  "TK/0": 54000000,
  "TK/1": 58500000,
  "TK/2": 63000000,
  "TK/3": 67500000,
  "K/0": 58500000,
  "K/1": 63000000,
  "K/2": 67500000,
  "K/3": 72000000,
};

export const DEFAULT_TER_TABLE: TerBracket[] = [
  { min: 0, max: 5400000, rate: 0 },
  { min: 5400001, max: 5650000, rate: 0.0025 },
  { min: 5650001, max: 15000000, rate: 0.02 },
  { min: 15000001, max: 50000000, rate: 0.05 },
  { min: 50000001, max: null, rate: 0.07 },
];

/** Progressive annual PPh 21 brackets from the Indonesian income tax law. */
const ANNUAL_TAX_BRACKETS: ReadonlyArray<{
  lower: number;
  upper: number | null;
  rate: number;
}> = [
  { lower: 0, upper: 60000000, rate: 0.05 },
  { lower: 60000000, upper: 250000000, rate: 0.15 },
  { lower: 250000000, upper: 500000000, rate: 0.25 },
  { lower: 500000000, upper: 5000000000, rate: 0.3 },
  { lower: 5000000000, upper: null, rate: 0.35 },
];

export function resolvePtkpAmount(
  status: string | null | undefined,
  table?: PtkpTable | null,
): { status: string; amount: Prisma.Decimal } {
  const ptkpTable = table ?? DEFAULT_PTKP_TABLE;
  const normalized = (status ?? "").trim() || "TK/0";
  const raw =
    ptkpTable[normalized] ??
    ptkpTable[normalized.toUpperCase()] ??
    ptkpTable["TK/0"] ??
    0;
  return { status: normalized, amount: toDecimal(raw) };
}

export function resolveTerBracket(
  gross: Prisma.Decimal,
  terTable?: readonly TerBracket[] | null,
): {
  min: Prisma.Decimal;
  max: Prisma.Decimal | null;
  rate: Prisma.Decimal;
} | null {
  const table = terTable ?? DEFAULT_TER_TABLE;
  if (table.length === 0) return null;
  const brackets = table
    .map((bracket) => ({
      min: toDecimal(bracket.min),
      max:
        bracket.max === null || bracket.max === undefined
          ? null
          : toDecimal(bracket.max),
      rate: toDecimal(bracket.rate),
    }))
    .sort((left, right) => left.min.comparedTo(right.min));
  const exact = brackets.find(
    (bracket) =>
      gross.greaterThanOrEqualTo(bracket.min) &&
      (bracket.max === null || gross.lessThanOrEqualTo(bracket.max)),
  );
  if (exact) return exact;
  let fallback = brackets[0] ?? null;
  for (const bracket of brackets) {
    if (bracket.min.lessThanOrEqualTo(gross)) fallback = bracket;
  }
  return fallback;
}

export type Pph21Input = {
  gross: MoneyInput;
  method?: TaxMethod;
  terTable?: readonly TerBracket[] | null;
  ptkpStatus?: string | null;
  ptkpTable?: PtkpTable | null;
};

/**
 * PPh 21:
 * - TER_MONTHLY (default): monthlyTax = gross * TER bracket rate.
 * - ANNUALIZED: annualTaxable = gross * 12 - PTKP(status); progressive
 *   brackets 5/15/25/30/35%; monthlyTax = annualTax / 12.
 * All money results are rounded half-up to 2 decimals.
 */
export function calculatePph21(input: Pph21Input): CalcResult {
  const gross = toDecimal(input.gross);
  if (gross.isNegative()) {
    throw new RangeError("PPh 21 gross must not be negative.");
  }
  const method: TaxMethod = input.method ?? "TER_MONTHLY";
  if (method === "TER_MONTHLY") {
    const bracket = resolveTerBracket(gross, input.terTable);
    const rate = bracket?.rate ?? new Prisma.Decimal(0);
    const amount = roundHalfUp(gross.mul(rate), 2);
    const trace: CalcTrace = {
      formula: "gross * rate",
      inputs: {
        method,
        gross: gross.toFixed(2),
        rate: rate.toString(),
        bracket: bracket
          ? {
              min: bracket.min.toString(),
              max: bracket.max === null ? null : bracket.max.toString(),
              rate: bracket.rate.toString(),
            }
          : null,
        ptkpStatus: input.ptkpStatus ?? "TK/0",
      },
      result: decimalString(amount),
    };
    return { amount, trace };
  }

  const ptkp = resolvePtkpAmount(input.ptkpStatus, input.ptkpTable);
  const annualGross = gross.mul(12);
  const annualTaxable = annualGross.minus(ptkp.amount);
  if (annualTaxable.lessThanOrEqualTo(0)) {
    const trace: CalcTrace = {
      formula: "annualTaxable = gross * 12 - ptkp; monthlyTax = annualTax / 12",
      inputs: {
        method,
        gross: gross.toFixed(2),
        annualGross: annualGross.toFixed(2),
        ptkpStatus: ptkp.status,
        ptkp: ptkp.amount.toFixed(2),
        annualTaxable: "0.00",
        brackets: [],
      },
      result: "0.00",
    };
    return { amount: new Prisma.Decimal(0), trace };
  }

  let remaining = annualTaxable;
  const breakdown: Array<{
    lower: string;
    upper: string | null;
    rate: string;
    taxable: string;
    tax: string;
  }> = [];
  const taxParts: Prisma.Decimal[] = [];
  for (const bracket of ANNUAL_TAX_BRACKETS) {
    if (remaining.lessThanOrEqualTo(0)) break;
    const lower = new Prisma.Decimal(bracket.lower);
    const upper =
      bracket.upper === null ? null : new Prisma.Decimal(bracket.upper);
    const width = upper === null ? remaining : upper.minus(lower);
    const slice = remaining.lessThan(width) ? remaining : width;
    if (slice.lessThanOrEqualTo(0)) continue;
    const rate = new Prisma.Decimal(bracket.rate);
    const tax = slice.mul(rate);
    breakdown.push({
      lower: lower.toString(),
      upper: upper === null ? null : upper.toString(),
      rate: rate.toString(),
      taxable: decimalString(slice),
      tax: decimalString(roundHalfUp(tax, 2)),
    });
    taxParts.push(tax);
    remaining = remaining.minus(slice);
  }
  const annualTax = roundHalfUp(sumDecimals(taxParts), 2);
  const monthlyTax = divideHalfUp(annualTax, new Prisma.Decimal(12), 2);
  const trace: CalcTrace = {
    formula: "annualTaxable = gross * 12 - ptkp; monthlyTax = annualTax / 12",
    inputs: {
      method,
      gross: gross.toFixed(2),
      annualGross: annualGross.toFixed(2),
      ptkpStatus: ptkp.status,
      ptkp: ptkp.amount.toFixed(2),
      annualTaxable: decimalString(annualTaxable),
      annualTax: decimalString(annualTax),
      brackets: breakdown,
    },
    result: decimalString(monthlyTax),
  };
  return { amount: monthlyTax, trace };
}
